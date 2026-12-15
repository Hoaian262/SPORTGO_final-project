-- Apply after 2026121601_cancellation_approval_flow.sql and
-- 2026121602_cancellation_refund_notifications.sql.
BEGIN;
SET LOCAL lock_timeout = '3s';

CREATE OR REPLACE FUNCTION public.request_booking_cancellation(
    p_actor_id uuid,
    p_booking_id uuid,
    p_reason text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    b public.bookings%ROWTYPE;
    p public.payments%ROWTYPE;
    r public.cancellation_requests%ROWTYPE;
    f public.refunds%ROWTYPE;
BEGIN
    IF p_reason IS NULL OR char_length(btrim(p_reason)) = 0 OR char_length(p_reason) > 1000 THEN
        RAISE EXCEPTION 'INVALID_CANCELLATION_REASON';
    END IF;
    IF NOT EXISTS (
        SELECT 1 FROM public.profiles
        WHERE id = p_actor_id AND role = 'customer' AND is_active
    ) THEN
        RAISE EXCEPTION 'INVALID_CUSTOMER';
    END IF;

    SELECT * INTO b
    FROM public.bookings
    WHERE id = p_booking_id
    FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'BOOKING_NOT_FOUND'; END IF;
    IF b.customer_id <> p_actor_id THEN RAISE EXCEPTION 'ACCESS_DENIED'; END IF;
    IF b.status <> 'confirmed' THEN RAISE EXCEPTION 'CANCELLATION_NOT_ALLOWED'; END IF;
    IF EXISTS (
        SELECT 1 FROM public.booking_items
        WHERE booking_id = b.id AND start_at <= clock_timestamp()
    ) THEN
        RAISE EXCEPTION 'BOOKING_ALREADY_STARTED';
    END IF;

    SELECT * INTO p
    FROM public.payments
    WHERE booking_id = b.id AND status = 'success'
    ORDER BY created_at DESC, id DESC
    LIMIT 1
    FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'SUCCESSFUL_PAYMENT_NOT_FOUND'; END IF;

    IF EXISTS (
        SELECT 1 FROM public.cancellation_requests
        WHERE booking_id = b.id AND status = 'pending'
    ) THEN
        RAISE EXCEPTION 'CANCELLATION_REQUEST_ALREADY_PENDING';
    END IF;

    INSERT INTO public.cancellation_requests(booking_id, customer_id, reason)
    VALUES (b.id, p_actor_id, btrim(p_reason))
    RETURNING * INTO r;

    UPDATE public.bookings
    SET status = 'cancelled_refund_pending',
        cancelled_at = clock_timestamp(),
        cancelled_by = p_actor_id,
        cancellation_reason = r.reason
    WHERE id = b.id;

    UPDATE public.court_slots cs
    SET status = 'available', held_by = NULL, held_until = NULL
    WHERE cs.status = 'booked'
      AND EXISTS (
          SELECT 1 FROM public.booking_items bi
          WHERE bi.booking_id = b.id AND bi.slot_id = cs.id
      );

    INSERT INTO public.refunds(payment_id, booking_id, requested_by, amount, reason)
    VALUES (p.id, b.id, r.customer_id, p.amount, r.reason)
    ON CONFLICT (payment_id) DO UPDATE SET reason = EXCLUDED.reason
    RETURNING * INTO f;

    RETURN jsonb_build_object(
        'success', true,
        'requestId', r.id,
        'requestStatus', r.status,
        'bookingStatus', 'cancelled_refund_pending',
        'refundId', f.id,
        'refundStatus', f.status,
        'createdAt', r.created_at
    );
END;
$$;

REVOKE ALL ON FUNCTION public.request_booking_cancellation(uuid, uuid, text)
    FROM PUBLIC, anon, authenticated;

COMMIT;

BEGIN;

CREATE OR REPLACE FUNCTION public.abandon_pending_booking(p_customer_id uuid, p_booking_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
    v_booking public.bookings%ROWTYPE;
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM public.profiles
        WHERE id = p_customer_id
          AND role = 'customer'
          AND is_active = TRUE
    ) THEN
        RAISE EXCEPTION 'INVALID_CUSTOMER';
    END IF;

    SELECT *
    INTO v_booking
    FROM public.bookings
    WHERE id = p_booking_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'BOOKING_NOT_FOUND';
    END IF;

    IF v_booking.customer_id <> p_customer_id THEN
        RAISE EXCEPTION 'ACCESS_DENIED';
    END IF;

    IF v_booking.status <> 'pending_payment' THEN
        RAISE EXCEPTION 'INVALID_BOOKING_STATUS';
    END IF;

    -- Never remove an order once a payment attempt exists; a gateway callback
    -- could still confirm it after the customer navigates away.
    IF EXISTS (
        SELECT 1
        FROM public.payments
        WHERE booking_id = p_booking_id
    ) THEN
        RAISE EXCEPTION 'PAYMENT_ALREADY_INITIATED';
    END IF;

    -- Lock slots in the same stable order used by booking creation/payment.
    PERFORM cs.id
    FROM public.court_slots cs
    JOIN public.booking_items bi ON bi.slot_id = cs.id
    WHERE bi.booking_id = p_booking_id
    ORDER BY cs.id
    FOR UPDATE OF cs;

    UPDATE public.court_slots cs
    SET status = 'available', held_by = NULL, held_until = NULL
    WHERE cs.status = 'held'
      AND cs.held_by = p_customer_id
      AND EXISTS (
          SELECT 1
          FROM public.booking_items bi
          WHERE bi.booking_id = p_booking_id
            AND bi.slot_id = cs.id
      );

    DELETE FROM public.cancellation_requests WHERE booking_id = p_booking_id;
    DELETE FROM public.reviews WHERE booking_id = p_booking_id;
    DELETE FROM public.voucher_usages WHERE booking_id = p_booking_id;
    DELETE FROM public.booking_services WHERE booking_id = p_booking_id;
    DELETE FROM public.booking_items WHERE booking_id = p_booking_id;
    DELETE FROM sportgo_mail.outbox WHERE booking_id = p_booking_id;

    IF pg_catalog.to_regclass('public.user_notifications') IS NOT NULL THEN
        EXECUTE 'DELETE FROM public.user_notifications WHERE entity_type = ''booking'' AND entity_id = $1'
        USING p_booking_id;
    END IF;

    DELETE FROM public.bookings WHERE id = p_booking_id;

    RETURN jsonb_build_object('success', TRUE);
END;
$function$;

REVOKE ALL ON FUNCTION public.abandon_pending_booking(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.abandon_pending_booking(uuid, uuid) TO service_role;

COMMIT;

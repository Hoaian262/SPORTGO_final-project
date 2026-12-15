-- Apply after 2026121601_cancellation_approval_flow.sql.
BEGIN;
SET LOCAL lock_timeout = '3s';

ALTER TABLE sportgo_mail.outbox
    DROP CONSTRAINT IF EXISTS outbox_kind_check;
ALTER TABLE sportgo_mail.outbox
    ADD CONSTRAINT outbox_kind_check
    CHECK (kind IN ('booking', 'payment', 'host', 'cancel', 'refund'));

CREATE OR REPLACE FUNCTION sportgo_mail.on_booking() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
    times text;
    location_name text;
    owner_id uuid;
BEGIN
    SELECT string_agg(i.court_name || ' · ' ||
        to_char(i.start_at AT TIME ZONE 'Asia/Ho_Chi_Minh', 'DD/MM/YYYY HH24:MI') ||
        ' – ' || to_char(i.end_at AT TIME ZONE 'Asia/Ho_Chi_Minh', 'DD/MM/YYYY HH24:MI'),
        E'\n' ORDER BY i.start_at, i.court_name)
    INTO times
    FROM public.booking_items i
    WHERE i.booking_id = NEW.id;

    SELECT v.name, v.host_id
    INTO location_name, owner_id
    FROM public.venues v
    WHERE v.id = NEW.venue_id;

    INSERT INTO sportgo_mail.outbox(booking_id, kind, recipient, reference, venue, schedule, amount)
    SELECT NEW.id, k.kind, u.email, NEW.booking_code, location_name, times, NEW.total_amount
    FROM (VALUES
        ('booking', NEW.customer_id),
        ('payment', NEW.customer_id),
        ('host', owner_id),
        ('cancel', NEW.customer_id),
        ('refund', NEW.customer_id)
    ) AS k(kind, uid)
    JOIN auth.users u ON u.id = k.uid AND u.email_confirmed_at IS NOT NULL
    WHERE u.email IS NOT NULL
      AND u.deleted_at IS NULL
      AND (
          (NEW.status::text IN ('cancelled', 'cancelled_refund_pending') AND k.kind = 'cancel') OR
          (NEW.status::text = 'refunded' AND k.kind = 'refund') OR
          (NEW.status::text = 'confirmed' AND k.kind IN ('booking', 'host')) OR
          (NEW.status::text = 'confirmed' AND k.kind = 'payment' AND EXISTS (
              SELECT 1
              FROM public.payments p
              WHERE p.booking_id = NEW.id
                AND p.provider = 'vnpay'
                AND p.status = 'success'
                AND p.response_code = '00'
                AND p.transaction_status = '00'
                AND p.amount = NEW.total_amount
                AND p.currency = 'VND'
                AND p.paid_at IS NOT NULL
                AND p.provider_transaction_no IS NOT NULL
          ))
      )
    ON CONFLICT (booking_id, kind) DO NOTHING;

    RETURN NEW;
EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'SportGo mail queue error: %', SQLSTATE;
    RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION sportgo_mail.on_booking() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS sportgo_booking_mail ON public.bookings;
CREATE TRIGGER sportgo_booking_mail
AFTER UPDATE OF status ON public.bookings
FOR EACH ROW
WHEN (OLD.status IS DISTINCT FROM NEW.status
      AND NEW.status::text IN ('confirmed', 'cancelled', 'cancelled_refund_pending', 'refunded'))
EXECUTE FUNCTION sportgo_mail.on_booking();

CREATE OR REPLACE FUNCTION public.notify_booking_refunded() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_catalog AS $$
BEGIN
    IF OLD.status IS DISTINCT FROM NEW.status AND NEW.status::text = 'refunded' THEN
        INSERT INTO public.user_notifications(recipient_id, kind, title, message, entity_type, entity_id)
        VALUES (
            NEW.customer_id,
            'booking_refunded',
            'Đơn đã hủy và đã hoàn tiền',
            'Đơn đặt sân đã được hủy và khoản thanh toán đã được hoàn tiền thành công.',
            'booking',
            NEW.id
        );
    END IF;
    RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.notify_booking_refunded() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS booking_refunded_notification ON public.bookings;
CREATE TRIGGER booking_refunded_notification
AFTER UPDATE OF status ON public.bookings
FOR EACH ROW
WHEN (OLD.status IS DISTINCT FROM NEW.status AND NEW.status::text = 'refunded')
EXECUTE FUNCTION public.notify_booking_refunded();

COMMIT;

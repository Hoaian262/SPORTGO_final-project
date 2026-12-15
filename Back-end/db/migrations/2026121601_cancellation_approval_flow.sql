ALTER TYPE public.booking_status ADD VALUE IF NOT EXISTS 'cancelled_refund_pending';
ALTER TYPE public.booking_status ADD VALUE IF NOT EXISTS 'refunded';
ALTER TYPE public.refund_status ADD VALUE IF NOT EXISTS 'completed';

BEGIN;
DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'cancellation_request_status') THEN
        CREATE TYPE public.cancellation_request_status AS ENUM ('pending', 'approved', 'rejected');
    END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.cancellation_requests (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    booking_id uuid NOT NULL REFERENCES public.bookings(id),
    customer_id uuid NOT NULL REFERENCES public.profiles(id),
    reason text NOT NULL CHECK (char_length(btrim(reason)) BETWEEN 1 AND 1000),
    status public.cancellation_request_status NOT NULL DEFAULT 'pending',
    rejection_reason text,
    reviewed_by uuid REFERENCES public.profiles(id),
    reviewed_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS cancellation_requests_one_pending
    ON public.cancellation_requests(booking_id) WHERE status = 'pending';
CREATE INDEX IF NOT EXISTS cancellation_requests_status_created
    ON public.cancellation_requests(status, created_at DESC);
ALTER TABLE public.refunds ADD COLUMN IF NOT EXISTS failure_reason text;
CREATE TABLE IF NOT EXISTS public.user_notifications (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), recipient_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    kind text NOT NULL, title text NOT NULL, message text NOT NULL, entity_type text, entity_id uuid,
    is_read boolean NOT NULL DEFAULT false, created_at timestamptz NOT NULL DEFAULT now()
);

CREATE OR REPLACE FUNCTION public.request_booking_cancellation(p_actor_id uuid, p_booking_id uuid, p_reason text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_catalog AS $$
DECLARE b public.bookings%ROWTYPE; p public.payments%ROWTYPE; r public.cancellation_requests%ROWTYPE;
BEGIN
    IF p_reason IS NULL OR char_length(btrim(p_reason)) = 0 OR char_length(p_reason) > 1000 THEN RAISE EXCEPTION 'INVALID_CANCELLATION_REASON'; END IF;
    IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id=p_actor_id AND role='customer' AND is_active) THEN RAISE EXCEPTION 'INVALID_CUSTOMER'; END IF;
    SELECT * INTO b FROM public.bookings WHERE id=p_booking_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'BOOKING_NOT_FOUND'; END IF;
    IF b.customer_id <> p_actor_id THEN RAISE EXCEPTION 'ACCESS_DENIED'; END IF;
    IF b.status <> 'confirmed' THEN RAISE EXCEPTION 'CANCELLATION_NOT_ALLOWED'; END IF;
    IF EXISTS (SELECT 1 FROM public.booking_items WHERE booking_id=b.id AND start_at <= clock_timestamp()) THEN RAISE EXCEPTION 'BOOKING_ALREADY_STARTED'; END IF;
    SELECT * INTO p FROM public.payments WHERE booking_id=b.id AND status='success' ORDER BY created_at DESC LIMIT 1 FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'SUCCESSFUL_PAYMENT_NOT_FOUND'; END IF;
    IF EXISTS (SELECT 1 FROM public.cancellation_requests WHERE booking_id=b.id AND status='pending') THEN RAISE EXCEPTION 'CANCELLATION_REQUEST_ALREADY_PENDING'; END IF;
    INSERT INTO public.cancellation_requests(booking_id, customer_id, reason) VALUES (b.id,p_actor_id,btrim(p_reason)) RETURNING * INTO r;
    RETURN jsonb_build_object('success',true,'requestId',r.id,'requestStatus',r.status,'bookingStatus',b.status,'paymentStatus',p.status,'createdAt',r.created_at);
END $$;

CREATE OR REPLACE FUNCTION public.approve_booking_cancellation(p_actor_id uuid, p_request_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_catalog AS $$
DECLARE r public.cancellation_requests%ROWTYPE; b public.bookings%ROWTYPE; p public.payments%ROWTYPE; f public.refunds%ROWTYPE;
BEGIN
    IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id=p_actor_id AND role='admin' AND is_active) THEN RAISE EXCEPTION 'INVALID_ACTOR'; END IF;
    SELECT * INTO r FROM public.cancellation_requests WHERE id=p_request_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'CANCELLATION_REQUEST_NOT_FOUND'; END IF;
    IF r.status <> 'pending' THEN RAISE EXCEPTION 'CANCELLATION_REQUEST_ALREADY_PROCESSED'; END IF;
    SELECT * INTO b FROM public.bookings WHERE id=r.booking_id FOR UPDATE;
    IF b.status <> 'confirmed' THEN RAISE EXCEPTION 'BOOKING_STATUS_CHANGED'; END IF;
    SELECT * INTO p FROM public.payments WHERE booking_id=b.id AND status='success' ORDER BY created_at DESC LIMIT 1 FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'SUCCESSFUL_PAYMENT_NOT_FOUND'; END IF;
    UPDATE public.cancellation_requests SET status='approved', reviewed_by=p_actor_id, reviewed_at=clock_timestamp(), updated_at=clock_timestamp() WHERE id=r.id;
    UPDATE public.bookings SET status='cancelled_refund_pending', cancelled_at=clock_timestamp(), cancelled_by=p_actor_id, cancellation_reason=r.reason WHERE id=b.id;
    UPDATE public.court_slots cs SET status='available', held_by=NULL, held_until=NULL WHERE cs.status='booked' AND EXISTS (SELECT 1 FROM public.booking_items bi WHERE bi.booking_id=b.id AND bi.slot_id=cs.id);
    INSERT INTO public.refunds(payment_id,booking_id,requested_by,amount,reason) VALUES(p.id,b.id,r.customer_id,p.amount,r.reason) ON CONFLICT(payment_id) DO UPDATE SET reason=EXCLUDED.reason RETURNING * INTO f;
    RETURN jsonb_build_object('success',true,'requestStatus','approved','bookingStatus','cancelled_refund_pending','refundId',f.id,'refundStatus',f.status);
END $$;

CREATE OR REPLACE FUNCTION public.reject_booking_cancellation(p_actor_id uuid, p_request_id uuid, p_reason text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_catalog AS $$
BEGIN
    IF p_reason IS NULL OR char_length(btrim(p_reason))=0 THEN RAISE EXCEPTION 'INVALID_REJECTION_REASON'; END IF;
    IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id=p_actor_id AND role='admin' AND is_active) THEN RAISE EXCEPTION 'INVALID_ACTOR'; END IF;
    IF NOT EXISTS (SELECT 1 FROM public.cancellation_requests WHERE id=p_request_id AND status='pending') THEN RAISE EXCEPTION 'CANCELLATION_REQUEST_ALREADY_PROCESSED'; END IF;
    UPDATE public.cancellation_requests SET status='rejected', rejection_reason=btrim(p_reason), reviewed_by=p_actor_id, reviewed_at=clock_timestamp(), updated_at=clock_timestamp() WHERE id=p_request_id;
    RETURN jsonb_build_object('success',true,'requestStatus','rejected');
END $$;

CREATE OR REPLACE FUNCTION public.notify_cancellation_request() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_catalog AS $$
BEGIN
    IF to_regclass('public.user_notifications') IS NOT NULL AND TG_OP='INSERT' THEN
        INSERT INTO public.user_notifications(recipient_id,kind,title,message,entity_type,entity_id)
        SELECT p.id,'cancellation_request','Có yêu cầu hủy đặt sân mới',format('Đơn %s đang chờ Admin xét duyệt.',b.booking_code),'booking',NEW.booking_id
        FROM public.profiles p JOIN public.bookings b ON b.id=NEW.booking_id WHERE p.role='admin' AND p.is_active;
    ELSIF to_regclass('public.user_notifications') IS NOT NULL AND TG_OP='UPDATE' AND NEW.status <> OLD.status THEN
        INSERT INTO public.user_notifications(recipient_id,kind,title,message,entity_type,entity_id)
        SELECT NEW.customer_id, 'cancellation_request_' || NEW.status::text,
               CASE WHEN NEW.status::text='approved' THEN 'Yêu cầu hủy đã được chấp nhận' ELSE 'Yêu cầu hủy bị từ chối' END,
               CASE WHEN NEW.status::text='approved' THEN 'Đơn đã được hủy và đang chờ hoàn tiền.' ELSE 'Lý do: ' || COALESCE(NEW.rejection_reason, 'Không có lý do.') END,
               'booking', NEW.booking_id;
    END IF;
    RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS cancellation_request_notification ON public.cancellation_requests;
CREATE TRIGGER cancellation_request_notification AFTER INSERT OR UPDATE OF status ON public.cancellation_requests FOR EACH ROW EXECUTE FUNCTION public.notify_cancellation_request();
COMMIT;

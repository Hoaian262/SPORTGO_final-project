-- Generate short booking references with the Vietnam-local creation date and a daily sequence.
-- Existing booking codes stay unchanged; only new rows without an explicit code are assigned one.
BEGIN;
SET LOCAL lock_timeout = '3s';

CREATE TABLE IF NOT EXISTS public.booking_code_counters (
    booking_day date PRIMARY KEY,
    last_sequence bigint NOT NULL CHECK (last_sequence > 0)
);

ALTER TABLE public.booking_code_counters ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.booking_code_counters FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.assign_booking_code()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
    v_booking_day date;
    v_sequence bigint;
    v_sequence_text text;
BEGIN
    IF NEW.booking_code IS NOT NULL THEN
        RETURN NEW;
    END IF;

    v_booking_day := (COALESCE(NEW.created_at, pg_catalog.transaction_timestamp())
        AT TIME ZONE 'Asia/Ho_Chi_Minh')::date;

    INSERT INTO public.booking_code_counters AS counter (booking_day, last_sequence)
    VALUES (v_booking_day, 1)
    ON CONFLICT (booking_day) DO UPDATE
        SET last_sequence = counter.last_sequence + 1
    RETURNING last_sequence INTO v_sequence;

    v_sequence_text := v_sequence::text;
    NEW.booking_code := 'SG-' || pg_catalog.to_char(v_booking_day, 'YYYYMMDD') || '-'
        || pg_catalog.lpad(v_sequence_text,
            GREATEST(4, pg_catalog.char_length(v_sequence_text)), '0');

    RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.assign_booking_code() FROM PUBLIC, anon, authenticated;
ALTER TABLE public.bookings ALTER COLUMN booking_code DROP DEFAULT;

DROP TRIGGER IF EXISTS bookings_assign_booking_code ON public.bookings;
CREATE TRIGGER bookings_assign_booking_code
BEFORE INSERT ON public.bookings
FOR EACH ROW EXECUTE FUNCTION public.assign_booking_code();

COMMENT ON COLUMN public.bookings.booking_code IS
    'Human-readable reference: SG-YYYYMMDD-NNNN, using the Vietnam-local creation date and daily sequence. Existing codes are retained.';

COMMIT;

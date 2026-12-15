CREATE TYPE "public"."booking_status" AS ENUM (
    'pending_payment',
    'confirmed',
    'in_progress',
    'completed',
    'cancelled',
    'cancelled_refund_pending',
    'refunded',
    'expired'
);

CREATE TYPE "public"."discount_type" AS ENUM (
    'percentage',
    'fixed_amount'
);

CREATE TYPE "public"."payment_status" AS ENUM (
    'pending',
    'success',
    'failed',
    'cancelled',
    'expired',
    'refunded',
    'requires_review'
);

CREATE TYPE "public"."refund_status" AS ENUM (
    'pending',
    'processing',
    'success',
    'completed',
    'failed',
    'rejected'
);

CREATE TYPE "public"."slot_status" AS ENUM (
    'available',
    'held',
    'booked',
    'blocked'
);

CREATE TYPE "public"."user_role" AS ENUM (
    'customer',
    'host',
    'admin'
);

CREATE TYPE "public"."venue_status" AS ENUM (
    'draft',
    'pending',
    'approved',
    'rejected',
    'suspended'
);

CREATE TABLE IF NOT EXISTS "public"."booking_code_counters" (
    "booking_day" date NOT NULL,
    "last_sequence" bigint NOT NULL,
    CONSTRAINT "booking_code_counters_last_sequence_check" CHECK (("last_sequence" > 0)),
    CONSTRAINT "booking_code_counters_pkey" PRIMARY KEY ("booking_day")
);

ALTER TABLE "public"."booking_code_counters" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE "public"."booking_code_counters" FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION "public"."assign_booking_code"() RETURNS trigger
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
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

REVOKE ALL ON FUNCTION "public"."assign_booking_code"() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION "public"."can_read_booking"("p_booking_id" "uuid") RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
    SELECT EXISTS (
        SELECT 1
        FROM public.bookings b
        WHERE b.id = p_booking_id
          AND (
              public.is_admin()
              OR public.owns_venue(b.venue_id)
              OR (
                  b.customer_id = auth.uid()
                  AND public.current_user_role() = 'customer'
              )
          )
    );
$$;

CREATE OR REPLACE FUNCTION "public"."can_read_court"("p_court_id" "uuid") RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
    SELECT EXISTS (
        SELECT 1
        FROM public.courts c
        JOIN public.sports s ON s.id = c.sport_id
        WHERE c.id = p_court_id
          AND (
              public.is_admin()
              OR public.owns_venue(c.venue_id)
              OR (
                  c.is_active = TRUE
                  AND s.is_active = TRUE
                  AND public.is_public_venue(c.venue_id)
              )
          )
    );
$$;

CREATE OR REPLACE FUNCTION "public"."cancel_booking"("p_actor_id" "uuid", "p_booking_id" "uuid", "p_reason" "text") RETURNS "jsonb"
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
DECLARE
    v_actor RECORD;
    v_booking RECORD;
    v_payment RECORD;
    v_refund_id UUID;
    v_released_slots INTEGER := 0;
    v_expected_slots INTEGER := 0;
    v_valid_slots INTEGER := 0;
BEGIN

    -- Validate cancellation reason
    IF p_reason IS NULL
       OR btrim(p_reason) = ''
       OR char_length(p_reason) > 1000
    THEN
        RAISE EXCEPTION
            'INVALID_CANCELLATION_REASON';
    END IF;

    -- Validate actor
    SELECT *
    INTO v_actor
    FROM public.profiles
    WHERE id = p_actor_id
      AND is_active = TRUE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'INVALID_ACTOR';
    END IF;

    -- Lock booking
    SELECT *
    INTO v_booking
    FROM public.bookings
    WHERE id = p_booking_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'BOOKING_NOT_FOUND';
    END IF;

    -- Customer ownership
    IF v_actor.role = 'customer'
       AND v_booking.customer_id <> p_actor_id
    THEN
        RAISE EXCEPTION 'ACCESS_DENIED';
    END IF;

    -- Host ownership
    IF v_actor.role = 'host'
       AND NOT EXISTS (
           SELECT 1
           FROM public.venues
           WHERE id = v_booking.venue_id
             AND host_id = p_actor_id
       )
    THEN
        RAISE EXCEPTION 'ACCESS_DENIED';
    END IF;

    -- Idempotent cancellation
    IF v_booking.status = 'cancelled' THEN
        RETURN jsonb_build_object(
            'success', TRUE,
            'already_cancelled', TRUE,
            'booking_id', p_booking_id
        );
    END IF;

    -- Validate booking status
    IF v_booking.status NOT IN (
        'pending_payment',
        'confirmed'
    ) THEN
        RAISE EXCEPTION
            'BOOKING_CANNOT_BE_CANCELLED';
    END IF;

    -- A customer may request cancellation and refund for a paid booking.
    -- The refund remains pending until an admin confirms it.

    -- Lock related slots
    PERFORM cs.id
    FROM public.court_slots cs
    JOIN public.booking_items bi
        ON bi.slot_id = cs.id
    WHERE bi.booking_id = p_booking_id
    ORDER BY cs.id
    FOR UPDATE OF cs;

    -- Prevent cancellation after usage starts
    IF EXISTS (
        SELECT 1
        FROM public.booking_items
        WHERE booking_id = p_booking_id
          AND start_at <= clock_timestamp()
    ) THEN
        RAISE EXCEPTION 'BOOKING_ALREADY_STARTED';
    END IF;

    -- Lock successful payment, if any
    SELECT *
    INTO v_payment
    FROM public.payments
    WHERE booking_id = p_booking_id
      AND status = 'success'
    FOR UPDATE;

    IF v_booking.status = 'confirmed' THEN

        IF NOT FOUND THEN
            RAISE EXCEPTION
                'SUCCESSFUL_PAYMENT_NOT_FOUND';
        END IF;

        -- Verify booked slots
        SELECT COUNT(*)
        INTO v_expected_slots
        FROM public.booking_items
        WHERE booking_id = p_booking_id;

        SELECT COUNT(*)
        INTO v_valid_slots
        FROM public.court_slots cs
        JOIN public.booking_items bi
            ON bi.slot_id = cs.id
        WHERE bi.booking_id = p_booking_id
          AND cs.status = 'booked';

        IF v_expected_slots = 0
           OR v_expected_slots <> v_valid_slots
        THEN
            RAISE EXCEPTION
                'BOOKING_SLOT_INCONSISTENCY';
        END IF;

        -- Create refund request
        INSERT INTO public.refunds (
            payment_id,
            booking_id,
            requested_by,
            amount,
            reason
        )
        VALUES (
            v_payment.id,
            p_booking_id,
            p_actor_id,
            v_payment.amount,
            p_reason
        )
        RETURNING id INTO v_refund_id;

        -- Release booked slots
        UPDATE public.court_slots cs
        SET
            status = 'available',
            held_by = NULL,
            held_until = NULL
        WHERE cs.status = 'booked'
          AND EXISTS (
              SELECT 1
              FROM public.booking_items bi
              WHERE bi.booking_id = p_booking_id
                AND bi.slot_id = cs.id
          );

        GET DIAGNOSTICS
            v_released_slots = ROW_COUNT;

    ELSE

        -- Pending booking must not have a
        -- successful payment
        IF FOUND THEN
            RAISE EXCEPTION
                'PAYMENT_STATUS_INCONSISTENCY';
        END IF;

        -- Release only this booking's held slots
        UPDATE public.court_slots cs
        SET
            status = 'available',
            held_by = NULL,
            held_until = NULL
        WHERE cs.status = 'held'
          AND cs.held_by = v_booking.customer_id
          AND cs.held_until = v_booking.expires_at
          AND EXISTS (
              SELECT 1
              FROM public.booking_items bi
              WHERE bi.booking_id = p_booking_id
                AND bi.slot_id = cs.id
          );

        GET DIAGNOSTICS
            v_released_slots = ROW_COUNT;

    END IF;

    -- Cancel pending payment attempts
    UPDATE public.payments
    SET status = 'cancelled'
    WHERE booking_id = p_booking_id
      AND status = 'pending';

    -- Release unused voucher reservations
    UPDATE public.voucher_usages
    SET status = 'released'
    WHERE booking_id = p_booking_id
      AND status = 'reserved';

    -- Update booking status
    UPDATE public.bookings
    SET
        status = 'cancelled',
        cancelled_at = clock_timestamp(),
        cancelled_by = p_actor_id,
        cancellation_reason = p_reason
    WHERE id = p_booking_id;

    RETURN jsonb_build_object(
        'success', TRUE,
        'booking_id', p_booking_id,
        'booking_status', 'cancelled',
        'released_slots', v_released_slots,
        'refund_required', v_refund_id IS NOT NULL,
        'refund_id', v_refund_id
    );

END;
$$;

CREATE OR REPLACE FUNCTION "public"."confirm_booking_payment"("p_transaction_ref" "text", "p_amount" numeric, "p_response_code" "text", "p_transaction_status" "text", "p_provider_transaction_no" "text", "p_bank_code" "text" DEFAULT NULL::"text", "p_gateway_response" "jsonb" DEFAULT NULL::"jsonb") RETURNS "jsonb"
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
DECLARE
    v_booking_id UUID;
    v_booking RECORD;
    v_payment RECORD;
    v_slot_count INTEGER;
    v_valid_slot_count INTEGER;
BEGIN

    -- Find booking from transaction reference
    SELECT booking_id
    INTO v_booking_id
    FROM public.payments
    WHERE transaction_ref = p_transaction_ref
      AND provider = 'vnpay';

    IF NOT FOUND THEN
        RAISE EXCEPTION 'PAYMENT_NOT_FOUND';
    END IF;

    -- Lock booking first
    SELECT *
    INTO v_booking
    FROM public.bookings
    WHERE id = v_booking_id
    FOR UPDATE;

    -- Lock booking slots
    PERFORM cs.id
    FROM public.court_slots cs
    JOIN public.booking_items bi
        ON bi.slot_id = cs.id
    WHERE bi.booking_id = v_booking_id
    ORDER BY cs.id
    FOR UPDATE OF cs;

    -- Lock payment
    SELECT *
    INTO v_payment
    FROM public.payments
    WHERE transaction_ref = p_transaction_ref
      AND provider = 'vnpay'
    FOR UPDATE;

    -- Validate payment amount
    IF p_amount IS NULL
       OR p_amount <> v_payment.amount
    THEN
        RAISE EXCEPTION 'PAYMENT_AMOUNT_MISMATCH';
    END IF;

    -- Prevent duplicate processing
    IF v_payment.status IN (
        'success',
        'refunded',
        'requires_review'
    ) THEN
        RETURN jsonb_build_object(
            'success', TRUE,
            'already_processed', TRUE,
            'payment_status', v_payment.status,
            'booking_status', v_booking.status
        );
    END IF;

    -- Handle failed transaction
    IF p_response_code IS DISTINCT FROM '00'
       OR p_transaction_status IS DISTINCT FROM '00'
    THEN

        UPDATE public.payments
        SET
            status = 'failed',
            response_code = p_response_code,
            transaction_status =
                p_transaction_status,
            bank_code = p_bank_code,
            gateway_response =
                p_gateway_response
        WHERE id = v_payment.id
          AND status = 'pending';

        RETURN jsonb_build_object(
            'success', FALSE,
            'payment_status', 'failed',
            'booking_status', v_booking.status
        );

    END IF;

    -- Successful payments need provider reference
    IF p_provider_transaction_no IS NULL
       OR btrim(p_provider_transaction_no) = ''
    THEN
        RAISE EXCEPTION
            'INVALID_PROVIDER_TRANSACTION';
    END IF;

    -- Count expected booking slots
    SELECT COUNT(*)
    INTO v_slot_count
    FROM public.booking_items
    WHERE booking_id = v_booking_id;

    -- Check that slots are still held
    SELECT COUNT(*)
    INTO v_valid_slot_count
    FROM public.court_slots cs
    JOIN public.booking_items bi
        ON bi.slot_id = cs.id
    WHERE bi.booking_id = v_booking_id
      AND cs.status = 'held'
      AND cs.held_by = v_booking.customer_id
      AND cs.held_until = v_booking.expires_at
      AND cs.start_at > clock_timestamp();

    -- Late or inconsistent successful payment
    IF v_booking.status <> 'pending_payment'
       OR v_booking.expires_at <= clock_timestamp()
       OR v_payment.status <> 'pending'
       OR v_payment.amount <> v_booking.total_amount
       OR v_slot_count = 0
       OR v_slot_count <> v_valid_slot_count
    THEN

        UPDATE public.payments
        SET
            status = 'requires_review',
            provider_transaction_no =
                p_provider_transaction_no,
            response_code = p_response_code,
            transaction_status =
                p_transaction_status,
            bank_code = p_bank_code,
            gateway_response =
                p_gateway_response,
            paid_at = clock_timestamp()
        WHERE id = v_payment.id;

        RETURN jsonb_build_object(
            'success', FALSE,
            'payment_status', 'requires_review',
            'booking_status', v_booking.status,
            'message',
                'PAYMENT_REQUIRES_RECONCILIATION'
        );

    END IF;

    -- Confirm successful payment
    UPDATE public.payments
    SET
        status = 'success',
        provider_transaction_no =
            p_provider_transaction_no,
        response_code = p_response_code,
        transaction_status =
            p_transaction_status,
        bank_code = p_bank_code,
        gateway_response =
            p_gateway_response,
        paid_at = clock_timestamp()
    WHERE id = v_payment.id;

    -- Confirm booked slots
    UPDATE public.court_slots cs
    SET
        status = 'booked',
        held_by = NULL,
        held_until = NULL
    WHERE EXISTS (
        SELECT 1
        FROM public.booking_items bi
        WHERE bi.booking_id = v_booking_id
          AND bi.slot_id = cs.id
    );

    -- Redeem reserved voucher
    UPDATE public.voucher_usages
    SET
        status = 'redeemed',
        used_at = clock_timestamp()
    WHERE booking_id = v_booking_id
      AND status = 'reserved';

    -- Confirm booking
    UPDATE public.bookings
    SET
        status = 'confirmed',
        confirmed_at = clock_timestamp()
    WHERE id = v_booking_id;

    RETURN jsonb_build_object(
        'success', TRUE,
        'booking_id', v_booking_id,
        'booking_code', v_booking.booking_code,
        'payment_id', v_payment.id,
        'payment_status', 'success',
        'booking_status', 'confirmed',
        'amount', v_payment.amount
    );

END;
$$;

CREATE OR REPLACE FUNCTION "public"."create_booking"("p_customer_id" "uuid", "p_venue_id" "uuid", "p_slot_ids" "uuid"[], "p_contact_name" "text", "p_contact_phone" "text", "p_contact_email" "text" DEFAULT NULL::"text", "p_customer_note" "text" DEFAULT NULL::"text") RETURNS "jsonb"
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
DECLARE
    v_booking_id UUID;
    v_booking_code TEXT;
    v_slot RECORD;
    v_slot_count INTEGER := 0;
    v_court_subtotal NUMERIC(14,0) := 0;
    v_expires_at TIMESTAMPTZ;
BEGIN

    -- 01. Validate customer
    IF NOT EXISTS (
        SELECT 1
        FROM public.profiles
        WHERE id = p_customer_id
          AND role = 'customer'
          AND is_active = TRUE
    ) THEN
        RAISE EXCEPTION 'INVALID_CUSTOMER';
    END IF;

    -- 02. Validate contact information
    IF p_contact_name IS NULL
       OR btrim(p_contact_name) = ''
       OR p_contact_phone IS NULL
       OR btrim(p_contact_phone) = ''
    THEN
        RAISE EXCEPTION 'INVALID_CONTACT_INFORMATION';
    END IF;

    -- 03. Validate requested slots
    IF p_slot_ids IS NULL
       OR cardinality(p_slot_ids) = 0
       OR cardinality(p_slot_ids) > 12
    THEN
        RAISE EXCEPTION 'INVALID_SLOT_SELECTION';
    END IF;

    IF cardinality(p_slot_ids) <> (
        SELECT COUNT(DISTINCT x)
        FROM unnest(p_slot_ids) AS t(x)
    ) THEN
        RAISE EXCEPTION 'DUPLICATE_OR_NULL_SLOT';
    END IF;

    -- 04. Validate venue
    IF NOT public.is_public_venue(p_venue_id) THEN
        RAISE EXCEPTION 'VENUE_NOT_AVAILABLE';
    END IF;

    -- 05. Lock requested slots
    -- Deterministic ordering reduces deadlock risk

    FOR v_slot IN
        SELECT
            cs.id,
            cs.status,
            cs.start_at,
            cs.end_at,
            cs.price,
            c.venue_id,
            c.is_active AS court_active,
            s.is_active AS sport_active
        FROM public.court_slots cs
        JOIN public.courts c
            ON c.id = cs.court_id
        JOIN public.sports s
            ON s.id = c.sport_id
        WHERE cs.id = ANY(p_slot_ids)
        ORDER BY cs.id
        FOR UPDATE OF cs
    LOOP

        v_slot_count := v_slot_count + 1;

        IF v_slot.venue_id <> p_venue_id THEN
            RAISE EXCEPTION 'SLOT_VENUE_MISMATCH';
        END IF;

        IF NOT v_slot.court_active
           OR NOT v_slot.sport_active
        THEN
            RAISE EXCEPTION 'COURT_NOT_AVAILABLE';
        END IF;

        IF v_slot.start_at <= clock_timestamp() THEN
            RAISE EXCEPTION 'SLOT_IN_THE_PAST';
        END IF;

        IF v_slot.status <> 'available' THEN
            RAISE EXCEPTION 'SLOT_NOT_AVAILABLE';
        END IF;

        v_court_subtotal :=
            v_court_subtotal + v_slot.price;

    END LOOP;

    -- 06. Verify all requested slots exist
    IF v_slot_count <> cardinality(p_slot_ids) THEN
        RAISE EXCEPTION 'SLOT_NOT_FOUND';
    END IF;

    -- Recheck start time after acquiring all locks
    IF EXISTS (
        SELECT 1
        FROM public.court_slots
        WHERE id = ANY(p_slot_ids)
          AND start_at <= clock_timestamp()
    ) THEN
        RAISE EXCEPTION 'SLOT_IN_THE_PAST';
    END IF;

    -- 07. Calculate booking expiration
    v_expires_at :=
        clock_timestamp() + INTERVAL '10 minutes';

    -- 08. Create booking
    INSERT INTO public.bookings (
        customer_id,
        venue_id,
        status,
        contact_name,
        contact_phone,
        contact_email,
        court_subtotal,
        service_subtotal,
        discount_amount,
        customer_note,
        expires_at
    )
    VALUES (
        p_customer_id,
        p_venue_id,
        'pending_payment',
        p_contact_name,
        p_contact_phone,
        p_contact_email,
        v_court_subtotal,
        0,
        0,
        p_customer_note,
        v_expires_at
    )
    RETURNING id, booking_code
    INTO v_booking_id, v_booking_code;

    -- 09. Save booking details
    INSERT INTO public.booking_items (
        booking_id,
        slot_id,
        court_name,
        start_at,
        end_at,
        unit_price
    )
    SELECT
        v_booking_id,
        cs.id,
        c.name,
        cs.start_at,
        cs.end_at,
        cs.price
    FROM public.court_slots cs
    JOIN public.courts c
        ON c.id = cs.court_id
    WHERE cs.id = ANY(p_slot_ids);

    -- 10. Hold selected slots
    UPDATE public.court_slots
    SET
        status = 'held',
        held_by = p_customer_id,
        held_until = v_expires_at
    WHERE id = ANY(p_slot_ids);

    -- 11. Return booking information
    RETURN jsonb_build_object(
        'success', TRUE,
        'booking_id', v_booking_id,
        'booking_code', v_booking_code,
        'status', 'pending_payment',
        'slot_count', v_slot_count,
        'court_subtotal', v_court_subtotal,
        'total_amount', v_court_subtotal,
        'expires_at', v_expires_at
    );

END;
$$;

CREATE OR REPLACE FUNCTION "public"."current_user_role"() RETURNS "public"."user_role"
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
    SELECT role
    FROM public.profiles
    WHERE id = auth.uid()
      AND is_active = TRUE;
$$;

CREATE OR REPLACE FUNCTION "public"."handle_new_user"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
BEGIN
    INSERT INTO public.profiles (
        id,
        full_name
    )
    VALUES (
        NEW.id,
        COALESCE(
            NEW.raw_user_meta_data ->> 'full_name',
            ''
        )
    );

    RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION "public"."initiate_payment"("p_customer_id" "uuid", "p_booking_id" "uuid") RETURNS "jsonb"
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
DECLARE
    v_booking RECORD;
    v_payment RECORD;
    v_transaction_ref TEXT;
BEGIN

    -- Validate customer
    IF NOT EXISTS (
        SELECT 1
        FROM public.profiles
        WHERE id = p_customer_id
          AND role = 'customer'
          AND is_active = TRUE
    ) THEN
        RAISE EXCEPTION 'INVALID_CUSTOMER';
    END IF;

    -- Lock booking
    SELECT *
    INTO v_booking
    FROM public.bookings
    WHERE id = p_booking_id
      AND customer_id = p_customer_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'BOOKING_NOT_FOUND';
    END IF;

    IF v_booking.status <> 'pending_payment' THEN
        RAISE EXCEPTION 'INVALID_BOOKING_STATUS';
    END IF;

    IF v_booking.expires_at <= clock_timestamp() THEN
        RAISE EXCEPTION 'BOOKING_EXPIRED';
    END IF;

    IF v_booking.total_amount <= 0 THEN
        RAISE EXCEPTION 'INVALID_PAYMENT_AMOUNT';
    END IF;

    -- Reuse existing pending transaction
    SELECT *
    INTO v_payment
    FROM public.payments
    WHERE booking_id = p_booking_id
      AND status = 'pending'
    FOR UPDATE;

    IF FOUND THEN
        RETURN jsonb_build_object(
            'success', TRUE,
            'payment_id', v_payment.id,
            'transaction_ref',
                v_payment.transaction_ref,
            'amount', v_payment.amount,
            'expires_at', v_booking.expires_at,
            'reused', TRUE
        );
    END IF;

    -- Generate unique transaction reference
    v_transaction_ref :=
        'SG' || UPPER(
            REPLACE(
                gen_random_uuid()::TEXT,
                '-',
                ''
            )
        );

    -- Create payment transaction
    INSERT INTO public.payments (
        booking_id,
        transaction_ref,
        provider,
        amount,
        currency,
        status
    )
    VALUES (
        p_booking_id,
        v_transaction_ref,
        'vnpay',
        v_booking.total_amount,
        'VND',
        'pending'
    )
    RETURNING *
    INTO v_payment;

    RETURN jsonb_build_object(
        'success', TRUE,
        'payment_id', v_payment.id,
        'booking_id', p_booking_id,
        'transaction_ref',
            v_payment.transaction_ref,
        'amount', v_payment.amount,
        'vnp_amount', v_payment.amount * 100,
        'expires_at', v_booking.expires_at,
        'reused', FALSE
    );

END;
$$;

CREATE OR REPLACE FUNCTION "public"."is_admin"() RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
    SELECT COALESCE(
        public.current_user_role() = 'admin',
        FALSE
    );
$$;

CREATE OR REPLACE FUNCTION "public"."is_public_venue"("p_venue_id" "uuid") RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
    SELECT EXISTS (
        SELECT 1
        FROM public.venues v
        JOIN public.profiles p
            ON p.id = v.host_id
        WHERE v.id = p_venue_id
          AND v.status = 'approved'
          AND p.role = 'host'
          AND p.is_active = TRUE
    );
$$;

CREATE OR REPLACE FUNCTION "public"."owns_venue"("p_venue_id" "uuid") RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
    SELECT EXISTS (
        SELECT 1
        FROM public.venues v
        JOIN public.profiles p
            ON p.id = v.host_id
        WHERE v.id = p_venue_id
          AND v.host_id = auth.uid()
          AND p.role = 'host'
          AND p.is_active = TRUE
    );
$$;

CREATE OR REPLACE FUNCTION "public"."release_expired_bookings"() RETURNS "jsonb"
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
DECLARE
    v_booking RECORD;
    v_booking_count INTEGER := 0;
    v_slot_count INTEGER := 0;
    v_payment_count INTEGER := 0;
    v_voucher_count INTEGER := 0;
    v_affected INTEGER;
BEGIN

    -- 01. Find and lock expired bookings
    FOR v_booking IN
        SELECT
            b.id,
            b.customer_id,
            b.expires_at
        FROM public.bookings b
        WHERE b.status = 'pending_payment'
          AND b.expires_at <= clock_timestamp()
        ORDER BY b.expires_at, b.id
        LIMIT 100
        FOR UPDATE SKIP LOCKED
    LOOP

        -- 02. Lock related slots
        PERFORM cs.id
        FROM public.court_slots cs
        JOIN public.booking_items bi
            ON bi.slot_id = cs.id
        WHERE bi.booking_id = v_booking.id
        ORDER BY cs.id
        FOR UPDATE OF cs;

        -- 03. Release held slots
        UPDATE public.court_slots cs
        SET
            status = 'available',
            held_by = NULL,
            held_until = NULL
        WHERE cs.status = 'held'
          AND cs.held_by = v_booking.customer_id
          AND cs.held_until = v_booking.expires_at
          AND cs.held_until <= clock_timestamp()
          AND EXISTS (
              SELECT 1
              FROM public.booking_items bi
              WHERE bi.booking_id = v_booking.id
                AND bi.slot_id = cs.id
          );

        GET DIAGNOSTICS v_affected = ROW_COUNT;

        v_slot_count :=
            v_slot_count + v_affected;

        -- 04. Expire pending payments
        UPDATE public.payments
        SET status = 'expired'
        WHERE booking_id = v_booking.id
          AND status = 'pending';

        GET DIAGNOSTICS v_affected = ROW_COUNT;

        v_payment_count :=
            v_payment_count + v_affected;

        -- 05. Release reserved vouchers
        UPDATE public.voucher_usages
        SET status = 'released'
        WHERE booking_id = v_booking.id
          AND status = 'reserved';

        GET DIAGNOSTICS v_affected = ROW_COUNT;

        v_voucher_count :=
            v_voucher_count + v_affected;

        -- 06. Expire booking
        UPDATE public.bookings
        SET status = 'expired'
        WHERE id = v_booking.id
          AND status = 'pending_payment';

        v_booking_count :=
            v_booking_count + 1;

    END LOOP;

    -- 07. Return execution summary
    RETURN jsonb_build_object(
        'success', TRUE,
        'expired_bookings', v_booking_count,
        'released_slots', v_slot_count,
        'expired_payments', v_payment_count,
        'released_vouchers', v_voucher_count,
        'executed_at', clock_timestamp()
    );

END;
$$;

CREATE OR REPLACE FUNCTION "public"."set_updated_at"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION "public"."update_booking_checkout"("p_customer_id" "uuid", "p_booking_id" "uuid", "p_services" "jsonb" DEFAULT '[]'::"jsonb", "p_voucher_code" "text" DEFAULT NULL::"text") RETURNS "jsonb"
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
DECLARE
    v_booking RECORD;
    v_service RECORD;
    v_item RECORD;
    v_voucher RECORD;
    v_service_subtotal NUMERIC(14,0) := 0;
    v_order_amount NUMERIC(14,0);
    v_discount NUMERIC(14,0) := 0;
    v_usage_count INTEGER;
    v_user_usage_count INTEGER;
    v_voucher_id UUID;
    v_total NUMERIC(14,0);
BEGIN

    -- 01. Validate customer
    IF NOT EXISTS (
        SELECT 1
        FROM public.profiles
        WHERE id = p_customer_id
          AND role = 'customer'
          AND is_active = TRUE
    ) THEN
        RAISE EXCEPTION 'INVALID_CUSTOMER';
    END IF;

    -- 02. Lock booking
    SELECT *
    INTO v_booking
    FROM public.bookings
    WHERE id = p_booking_id
      AND customer_id = p_customer_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'BOOKING_NOT_FOUND';
    END IF;

    IF v_booking.status <> 'pending_payment' THEN
        RAISE EXCEPTION 'INVALID_BOOKING_STATUS';
    END IF;

    IF v_booking.expires_at <= clock_timestamp() THEN
        RAISE EXCEPTION 'BOOKING_EXPIRED';
    END IF;

    -- 03. Prevent changes after payment initiation
    IF EXISTS (
        SELECT 1
        FROM public.payments
        WHERE booking_id = p_booking_id
          AND status IN ('pending', 'success')
    ) THEN
        RAISE EXCEPTION 'PAYMENT_ALREADY_INITIATED';
    END IF;

    -- 04. Validate services input
    IF p_services IS NULL
       OR jsonb_typeof(p_services) <> 'array'
    THEN
        RAISE EXCEPTION 'INVALID_SERVICES';
    END IF;

    IF jsonb_array_length(p_services) > 20 THEN
        RAISE EXCEPTION 'TOO_MANY_SERVICES';
    END IF;

    -- 05. Replace existing service selection
    DELETE FROM public.booking_services
    WHERE booking_id = p_booking_id;

    FOR v_item IN
        SELECT *
        FROM jsonb_to_recordset(p_services)
        AS x(service_id UUID, quantity INTEGER)
        ORDER BY service_id
    LOOP

        IF v_item.service_id IS NULL
           OR v_item.quantity IS NULL
           OR v_item.quantity < 1
           OR v_item.quantity > 20
        THEN
            RAISE EXCEPTION 'INVALID_SERVICE_QUANTITY';
        END IF;

        SELECT *
        INTO v_service
        FROM public.services
        WHERE id = v_item.service_id
          AND venue_id = v_booking.venue_id
          AND is_active = TRUE
        FOR UPDATE;

        IF NOT FOUND THEN
            RAISE EXCEPTION 'SERVICE_NOT_AVAILABLE';
        END IF;

        IF v_service.stock_quantity IS NOT NULL THEN
            RAISE EXCEPTION
                'LIMITED_STOCK_SERVICE_NOT_SUPPORTED';
        END IF;

        IF EXISTS (
            SELECT 1
            FROM public.booking_services
            WHERE booking_id = p_booking_id
              AND service_id = v_item.service_id
        ) THEN
            RAISE EXCEPTION 'DUPLICATE_SERVICE';
        END IF;

        INSERT INTO public.booking_services (
            booking_id,
            service_id,
            service_name,
            quantity,
            unit_price
        )
        VALUES (
            p_booking_id,
            v_service.id,
            v_service.name,
            v_item.quantity,
            v_service.price
        );

        v_service_subtotal :=
            v_service_subtotal
            + v_service.price * v_item.quantity;

    END LOOP;

    -- 06. Calculate order subtotal
    v_order_amount :=
        v_booking.court_subtotal
        + v_service_subtotal;

    -- 07. Lock old and new vouchers consistently
    PERFORM v.id
    FROM public.vouchers v
    WHERE v.id IN (
        SELECT vu.voucher_id
        FROM public.voucher_usages vu
        WHERE vu.booking_id = p_booking_id
    )
    OR v.code = UPPER(btrim(p_voucher_code))
    ORDER BY v.id
    FOR UPDATE;

    -- 08. Release previous voucher
    UPDATE public.voucher_usages
    SET status = 'released'
    WHERE booking_id = p_booking_id
      AND status = 'reserved';

    -- 09. Validate requested voucher
    IF p_voucher_code IS NOT NULL
       AND btrim(p_voucher_code) <> ''
    THEN

        SELECT *
        INTO v_voucher
        FROM public.vouchers
        WHERE code = UPPER(btrim(p_voucher_code))
          AND is_active = TRUE
          AND starts_at <= clock_timestamp()
          AND expires_at > clock_timestamp()
          AND (
              venue_id IS NULL
              OR venue_id = v_booking.venue_id
          )
        FOR UPDATE;

        IF NOT FOUND THEN
            RAISE EXCEPTION 'INVALID_VOUCHER';
        END IF;

        IF v_order_amount < v_voucher.min_order_amount
        THEN
            RAISE EXCEPTION 'MIN_ORDER_NOT_MET';
        END IF;

        -- 10. Check total usage limit
        SELECT COUNT(*)
        INTO v_usage_count
        FROM public.voucher_usages
        WHERE voucher_id = v_voucher.id
          AND status IN ('reserved', 'redeemed');

        IF v_voucher.usage_limit IS NOT NULL
           AND v_usage_count >= v_voucher.usage_limit
        THEN
            RAISE EXCEPTION 'VOUCHER_USAGE_LIMIT';
        END IF;

        -- 11. Check per-user limit
        SELECT COUNT(*)
        INTO v_user_usage_count
        FROM public.voucher_usages
        WHERE voucher_id = v_voucher.id
          AND customer_id = p_customer_id
          AND status IN ('reserved', 'redeemed');

        IF v_user_usage_count >=
           v_voucher.per_user_limit
        THEN
            RAISE EXCEPTION 'USER_VOUCHER_LIMIT';
        END IF;

        -- 12. Calculate discount
        IF v_voucher.discount_type = 'percentage'
        THEN
            v_discount := ROUND(
                v_order_amount
                * v_voucher.discount_value / 100
            );
        ELSE
            v_discount := v_voucher.discount_value;
        END IF;

        IF v_voucher.max_discount IS NOT NULL THEN
            v_discount := LEAST(
                v_discount,
                v_voucher.max_discount
            );
        END IF;

        v_discount := LEAST(
            v_discount,
            v_order_amount
        );

        IF v_discount <= 0 THEN
            RAISE EXCEPTION 'INVALID_DISCOUNT_AMOUNT';
        END IF;

        v_voucher_id := v_voucher.id;

        -- 13. Reserve voucher
        INSERT INTO public.voucher_usages (
            voucher_id,
            booking_id,
            customer_id,
            discount_amount,
            status
        )
        VALUES (
            v_voucher.id,
            p_booking_id,
            p_customer_id,
            v_discount,
            'reserved'
        )
        ON CONFLICT (booking_id)
        DO UPDATE SET
            voucher_id = EXCLUDED.voucher_id,
            discount_amount = EXCLUDED.discount_amount,
            status = 'reserved',
            used_at = NULL;

    END IF;

    -- 14. Recheck expiration
    IF v_booking.expires_at <= clock_timestamp() THEN
        RAISE EXCEPTION 'BOOKING_EXPIRED';
    END IF;

    -- 15. Update booking totals
    UPDATE public.bookings
    SET
        service_subtotal = v_service_subtotal,
        discount_amount = v_discount
    WHERE id = p_booking_id
    RETURNING total_amount INTO v_total;

    -- 16. Return checkout result
    RETURN jsonb_build_object(
        'success', TRUE,
        'booking_id', p_booking_id,
        'court_subtotal', v_booking.court_subtotal,
        'service_subtotal', v_service_subtotal,
        'discount_amount', v_discount,
        'voucher_id', v_voucher_id,
        'total_amount', v_total,
        'expires_at', v_booking.expires_at
    );

END;
$$;

CREATE TABLE IF NOT EXISTS "public"."amenities" (
    "id" bigint NOT NULL,
    "name" "text" NOT NULL,
    "icon" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);

ALTER TABLE "public"."amenities" ALTER COLUMN "id" ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME "public"."amenities_id_seq"
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

CREATE TABLE IF NOT EXISTS "public"."booking_items" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "booking_id" "uuid" NOT NULL,
    "slot_id" "uuid" NOT NULL,
    "court_name" "text" NOT NULL,
    "start_at" timestamp with time zone NOT NULL,
    "end_at" timestamp with time zone NOT NULL,
    "unit_price" numeric(12,0) NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "booking_items_check" CHECK (("end_at" > "start_at")),
    CONSTRAINT "booking_items_unit_price_check" CHECK (("unit_price" >= (0)::numeric))
);

CREATE TABLE IF NOT EXISTS "public"."booking_services" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "booking_id" "uuid" NOT NULL,
    "service_id" "uuid" NOT NULL,
    "service_name" "text" NOT NULL,
    "quantity" integer NOT NULL,
    "unit_price" numeric(12,0) NOT NULL,
    "subtotal" numeric(18,0) GENERATED ALWAYS AS ((("quantity")::numeric * "unit_price")) STORED,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "booking_services_quantity_check" CHECK (("quantity" > 0)),
    CONSTRAINT "booking_services_unit_price_check" CHECK (("unit_price" >= (0)::numeric))
);

CREATE TABLE IF NOT EXISTS "public"."bookings" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "booking_code" "text" NOT NULL,
    "customer_id" "uuid" NOT NULL,
    "venue_id" "uuid" NOT NULL,
    "status" "public"."booking_status" DEFAULT 'pending_payment'::"public"."booking_status" NOT NULL,
    "contact_name" "text" NOT NULL,
    "contact_phone" "text" NOT NULL,
    "contact_email" "text",
    "court_subtotal" numeric(14,0) DEFAULT 0 NOT NULL,
    "service_subtotal" numeric(14,0) DEFAULT 0 NOT NULL,
    "discount_amount" numeric(14,0) DEFAULT 0 NOT NULL,
    "total_amount" numeric(14,0) GENERATED ALWAYS AS ((("court_subtotal" + "service_subtotal") - "discount_amount")) STORED,
    "customer_note" "text",
    "cancellation_reason" "text",
    "expires_at" timestamp with time zone DEFAULT ("now"() + '00:10:00'::interval) NOT NULL,
    "confirmed_at" timestamp with time zone,
    "cancelled_at" timestamp with time zone,
    "completed_at" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "cancelled_by" "uuid",
    CONSTRAINT "bookings_check" CHECK (("discount_amount" <= ("court_subtotal" + "service_subtotal"))),
    CONSTRAINT "bookings_court_subtotal_check" CHECK (("court_subtotal" >= (0)::numeric)),
    CONSTRAINT "bookings_discount_amount_check" CHECK (("discount_amount" >= (0)::numeric)),
    CONSTRAINT "bookings_service_subtotal_check" CHECK (("service_subtotal" >= (0)::numeric))
);

CREATE TRIGGER "bookings_assign_booking_code"
    BEFORE INSERT ON "public"."bookings"
    FOR EACH ROW EXECUTE FUNCTION "public"."assign_booking_code"();

COMMENT ON COLUMN "public"."bookings"."booking_code" IS
    'Human-readable reference: SG-YYYYMMDD-NNNN, using the Vietnam-local creation date and daily sequence. Existing codes are retained.';

CREATE TABLE IF NOT EXISTS "public"."cart_items" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "cart_id" "uuid" NOT NULL,
    "slot_id" "uuid" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);

CREATE TABLE IF NOT EXISTS "public"."cart_services" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "cart_id" "uuid" NOT NULL,
    "service_id" "uuid" NOT NULL,
    "quantity" integer DEFAULT 1 NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "cart_services_quantity_check" CHECK (("quantity" > 0))
);

CREATE TABLE IF NOT EXISTS "public"."carts" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "customer_id" "uuid" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);

CREATE TABLE IF NOT EXISTS "public"."court_schedules" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "court_id" "uuid" NOT NULL,
    "day_of_week" smallint NOT NULL,
    "open_time" time without time zone NOT NULL,
    "close_time" time without time zone NOT NULL,
    "slot_duration" integer DEFAULT 60 NOT NULL,
    "is_active" boolean DEFAULT true NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "court_schedules_check" CHECK (("close_time" > "open_time")),
    CONSTRAINT "court_schedules_day_of_week_check" CHECK ((("day_of_week" >= 0) AND ("day_of_week" <= 6))),
    CONSTRAINT "court_schedules_slot_duration_check" CHECK (("slot_duration" = ANY (ARRAY[30, 60, 90, 120])))
);

CREATE TABLE IF NOT EXISTS "public"."court_slots" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "court_id" "uuid" NOT NULL,
    "start_at" timestamp with time zone NOT NULL,
    "end_at" timestamp with time zone NOT NULL,
    "price" numeric(12,0) NOT NULL,
    "status" "public"."slot_status" DEFAULT 'available'::"public"."slot_status" NOT NULL,
    "held_by" "uuid",
    "held_until" timestamp with time zone,
    "blocked_reason" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "court_slots_check" CHECK (("end_at" > "start_at")),
    CONSTRAINT "court_slots_check1" CHECK (((("status" = 'held'::"public"."slot_status") AND ("held_by" IS NOT NULL) AND ("held_until" IS NOT NULL)) OR (("status" <> 'held'::"public"."slot_status") AND ("held_by" IS NULL) AND ("held_until" IS NULL)))),
    CONSTRAINT "court_slots_price_check" CHECK (("price" >= (0)::numeric))
);

CREATE TABLE IF NOT EXISTS "public"."courts" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "venue_id" "uuid" NOT NULL,
    "sport_id" bigint NOT NULL,
    "name" "text" NOT NULL,
    "description" "text",
    "surface_type" "text",
    "is_indoor" boolean DEFAULT false NOT NULL,
    "capacity" integer,
    "base_price" numeric(12,0) NOT NULL,
    "is_active" boolean DEFAULT true NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "courts_base_price_check" CHECK (("base_price" >= (0)::numeric)),
    CONSTRAINT "courts_capacity_check" CHECK (("capacity" > 0))
);

CREATE TABLE IF NOT EXISTS "public"."payments" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "booking_id" "uuid" NOT NULL,
    "transaction_ref" "text" NOT NULL,
    "provider" "text" DEFAULT 'vnpay'::"text" NOT NULL,
    "provider_transaction_no" "text",
    "amount" numeric(14,0) NOT NULL,
    "currency" "text" DEFAULT 'VND'::"text" NOT NULL,
    "status" "public"."payment_status" DEFAULT 'pending'::"public"."payment_status" NOT NULL,
    "bank_code" "text",
    "response_code" "text",
    "transaction_status" "text",
    "gateway_response" "jsonb",
    "paid_at" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "payments_amount_check" CHECK (("amount" > (0)::numeric)),
    CONSTRAINT "payments_currency_check" CHECK (("currency" = 'VND'::"text"))
);

CREATE TABLE IF NOT EXISTS "public"."pricing_rules" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "court_id" "uuid" NOT NULL,
    "name" "text" NOT NULL,
    "day_of_week" smallint,
    "start_time" time without time zone NOT NULL,
    "end_time" time without time zone NOT NULL,
    "price_per_hour" numeric(12,0) NOT NULL,
    "priority" integer DEFAULT 0 NOT NULL,
    "effective_from" "date",
    "effective_to" "date",
    "is_active" boolean DEFAULT true NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "pricing_rules_check" CHECK (("end_time" > "start_time")),
    CONSTRAINT "pricing_rules_check1" CHECK ((("effective_to" IS NULL) OR ("effective_from" IS NULL) OR ("effective_to" >= "effective_from"))),
    CONSTRAINT "pricing_rules_day_of_week_check" CHECK ((("day_of_week" >= 0) AND ("day_of_week" <= 6))),
    CONSTRAINT "pricing_rules_price_per_hour_check" CHECK (("price_per_hour" >= (0)::numeric))
);

CREATE TABLE IF NOT EXISTS "public"."profiles" (
    "id" "uuid" NOT NULL,
    "full_name" "text" DEFAULT ''::"text" NOT NULL,
    "phone" "text",
    "avatar_url" "text",
    "role" "public"."user_role" DEFAULT 'customer'::"public"."user_role" NOT NULL,
    "is_active" boolean DEFAULT true NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);

CREATE TABLE IF NOT EXISTS "public"."refunds" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "payment_id" "uuid" NOT NULL,
    "booking_id" "uuid" NOT NULL,
    "requested_by" "uuid" NOT NULL,
    "amount" numeric(14,0) NOT NULL,
    "reason" "text" NOT NULL,
    "status" "public"."refund_status" DEFAULT 'pending'::"public"."refund_status" NOT NULL,
    "provider_refund_no" "text",
    "failure_reason" "text",
    "processed_by" "uuid",
    "processed_at" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "refunds_amount_check" CHECK (("amount" > (0)::numeric))
);

CREATE TABLE IF NOT EXISTS "public"."reviews" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "booking_id" "uuid" NOT NULL,
    "customer_id" "uuid" NOT NULL,
    "venue_id" "uuid" NOT NULL,
    "rating" smallint NOT NULL,
    "comment" "text",
    "host_reply" "text",
    "is_visible" boolean DEFAULT true NOT NULL,
    "replied_at" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "reviews_comment_check" CHECK (("char_length"("comment") <= 2000)),
    CONSTRAINT "reviews_rating_check" CHECK ((("rating" >= 1) AND ("rating" <= 5)))
);

CREATE TABLE IF NOT EXISTS "public"."services" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "venue_id" "uuid" NOT NULL,
    "name" "text" NOT NULL,
    "description" "text",
    "image_url" "text",
    "price" numeric(12,0) NOT NULL,
    "unit" "text" DEFAULT 'item'::"text" NOT NULL,
    "stock_quantity" integer,
    "is_active" boolean DEFAULT true NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "services_price_check" CHECK (("price" >= (0)::numeric)),
    CONSTRAINT "services_stock_quantity_check" CHECK (("stock_quantity" >= 0))
);

CREATE TABLE IF NOT EXISTS "public"."sports" (
    "id" bigint NOT NULL,
    "name" "text" NOT NULL,
    "slug" "text" NOT NULL,
    "icon_url" "text",
    "is_active" boolean DEFAULT true NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);

ALTER TABLE "public"."sports" ALTER COLUMN "id" ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME "public"."sports_id_seq"
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

CREATE TABLE IF NOT EXISTS "public"."venue_amenities" (
    "venue_id" "uuid" NOT NULL,
    "amenity_id" bigint NOT NULL
);

CREATE TABLE IF NOT EXISTS "public"."venue_images" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "venue_id" "uuid" NOT NULL,
    "image_url" "text" NOT NULL,
    "alt_text" "text",
    "sort_order" integer DEFAULT 0 NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);

CREATE TABLE IF NOT EXISTS "public"."venues" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "host_id" "uuid" NOT NULL,
    "name" "text" NOT NULL,
    "slug" "text" NOT NULL,
    "description" "text",
    "address" "text" NOT NULL,
    "ward" "text",
    "district" "text",
    "city" "text" DEFAULT 'Ho Chi Minh City'::"text" NOT NULL,
    "latitude" numeric(9,6),
    "longitude" numeric(9,6),
    "phone" "text",
    "cover_image" "text",
    "status" "public"."venue_status" DEFAULT 'draft'::"public"."venue_status" NOT NULL,
    "rejection_reason" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "venues_latitude_check" CHECK ((("latitude" >= ('-90'::integer)::numeric) AND ("latitude" <= (90)::numeric))),
    CONSTRAINT "venues_longitude_check" CHECK ((("longitude" >= ('-180'::integer)::numeric) AND ("longitude" <= (180)::numeric)))
);

CREATE TABLE IF NOT EXISTS "public"."voucher_usages" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "voucher_id" "uuid" NOT NULL,
    "booking_id" "uuid" NOT NULL,
    "customer_id" "uuid" NOT NULL,
    "discount_amount" numeric(14,0) NOT NULL,
    "status" "text" DEFAULT 'reserved'::"text" NOT NULL,
    "used_at" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "voucher_usages_discount_amount_check" CHECK (("discount_amount" > (0)::numeric)),
    CONSTRAINT "voucher_usages_status_check" CHECK (("status" = ANY (ARRAY['reserved'::"text", 'redeemed'::"text", 'released'::"text"])))
);

CREATE TABLE IF NOT EXISTS "public"."vouchers" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "code" "text" NOT NULL,
    "name" "text" NOT NULL,
    "description" "text",
    "venue_id" "uuid",
    "created_by" "uuid" NOT NULL,
    "discount_type" "public"."discount_type" NOT NULL,
    "discount_value" numeric(14,0) NOT NULL,
    "max_discount" numeric(14,0),
    "min_order_amount" numeric(14,0) DEFAULT 0 NOT NULL,
    "usage_limit" integer,
    "per_user_limit" integer DEFAULT 1 NOT NULL,
    "starts_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "expires_at" timestamp with time zone NOT NULL,
    "is_active" boolean DEFAULT true NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "vouchers_check" CHECK (("expires_at" > "starts_at")),
    CONSTRAINT "vouchers_check1" CHECK ((("discount_type" <> 'percentage'::"public"."discount_type") OR ("discount_value" <= (100)::numeric))),
    CONSTRAINT "vouchers_code_check" CHECK (("code" = "upper"("code"))),
    CONSTRAINT "vouchers_discount_value_check" CHECK (("discount_value" > (0)::numeric)),
    CONSTRAINT "vouchers_max_discount_check" CHECK (("max_discount" > (0)::numeric)),
    CONSTRAINT "vouchers_min_order_amount_check" CHECK (("min_order_amount" >= (0)::numeric)),
    CONSTRAINT "vouchers_per_user_limit_check" CHECK (("per_user_limit" > 0)),
    CONSTRAINT "vouchers_usage_limit_check" CHECK (("usage_limit" > 0))
);

CREATE TABLE IF NOT EXISTS "public"."wishlists" (
    "customer_id" "uuid" NOT NULL,
    "venue_id" "uuid" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);

ALTER TABLE ONLY "public"."amenities"
    ADD CONSTRAINT "amenities_name_key" UNIQUE ("name");

ALTER TABLE ONLY "public"."amenities"
    ADD CONSTRAINT "amenities_pkey" PRIMARY KEY ("id");

ALTER TABLE ONLY "public"."booking_items"
    ADD CONSTRAINT "booking_items_booking_id_slot_id_key" UNIQUE ("booking_id", "slot_id");

ALTER TABLE ONLY "public"."booking_items"
    ADD CONSTRAINT "booking_items_pkey" PRIMARY KEY ("id");

ALTER TABLE ONLY "public"."booking_services"
    ADD CONSTRAINT "booking_services_booking_id_service_id_key" UNIQUE ("booking_id", "service_id");

ALTER TABLE ONLY "public"."booking_services"
    ADD CONSTRAINT "booking_services_pkey" PRIMARY KEY ("id");

ALTER TABLE ONLY "public"."bookings"
    ADD CONSTRAINT "bookings_booking_code_key" UNIQUE ("booking_code");

ALTER TABLE ONLY "public"."bookings"
    ADD CONSTRAINT "bookings_pkey" PRIMARY KEY ("id");

ALTER TABLE ONLY "public"."cart_items"
    ADD CONSTRAINT "cart_items_cart_id_slot_id_key" UNIQUE ("cart_id", "slot_id");

ALTER TABLE ONLY "public"."cart_items"
    ADD CONSTRAINT "cart_items_pkey" PRIMARY KEY ("id");

ALTER TABLE ONLY "public"."cart_services"
    ADD CONSTRAINT "cart_services_cart_id_service_id_key" UNIQUE ("cart_id", "service_id");

ALTER TABLE ONLY "public"."cart_services"
    ADD CONSTRAINT "cart_services_pkey" PRIMARY KEY ("id");

ALTER TABLE ONLY "public"."carts"
    ADD CONSTRAINT "carts_customer_id_key" UNIQUE ("customer_id");

ALTER TABLE ONLY "public"."carts"
    ADD CONSTRAINT "carts_pkey" PRIMARY KEY ("id");

ALTER TABLE ONLY "public"."court_schedules"
    ADD CONSTRAINT "court_schedules_court_id_day_of_week_key" UNIQUE ("court_id", "day_of_week");

ALTER TABLE ONLY "public"."court_schedules"
    ADD CONSTRAINT "court_schedules_pkey" PRIMARY KEY ("id");

ALTER TABLE ONLY "public"."court_slots"
    ADD CONSTRAINT "court_slots_court_id_start_at_end_at_key" UNIQUE ("court_id", "start_at", "end_at");

ALTER TABLE ONLY "public"."court_slots"
    ADD CONSTRAINT "court_slots_no_overlap" EXCLUDE USING "gist" ("court_id" WITH =, "tstzrange"("start_at", "end_at", '[)'::"text") WITH &&);

ALTER TABLE ONLY "public"."court_slots"
    ADD CONSTRAINT "court_slots_pkey" PRIMARY KEY ("id");

ALTER TABLE ONLY "public"."courts"
    ADD CONSTRAINT "courts_pkey" PRIMARY KEY ("id");

ALTER TABLE ONLY "public"."courts"
    ADD CONSTRAINT "courts_venue_id_name_key" UNIQUE ("venue_id", "name");

ALTER TABLE ONLY "public"."payments"
    ADD CONSTRAINT "payments_pkey" PRIMARY KEY ("id");

ALTER TABLE ONLY "public"."payments"
    ADD CONSTRAINT "payments_provider_provider_transaction_no_key" UNIQUE ("provider", "provider_transaction_no");

ALTER TABLE ONLY "public"."payments"
    ADD CONSTRAINT "payments_transaction_ref_key" UNIQUE ("transaction_ref");

ALTER TABLE ONLY "public"."pricing_rules"
    ADD CONSTRAINT "pricing_rules_pkey" PRIMARY KEY ("id");

ALTER TABLE ONLY "public"."profiles"
    ADD CONSTRAINT "profiles_pkey" PRIMARY KEY ("id");

ALTER TABLE ONLY "public"."refunds"
    ADD CONSTRAINT "refunds_payment_id_key" UNIQUE ("payment_id");

ALTER TABLE ONLY "public"."refunds"
    ADD CONSTRAINT "refunds_pkey" PRIMARY KEY ("id");

ALTER TABLE ONLY "public"."reviews"
    ADD CONSTRAINT "reviews_booking_id_key" UNIQUE ("booking_id");

ALTER TABLE ONLY "public"."reviews"
    ADD CONSTRAINT "reviews_pkey" PRIMARY KEY ("id");

ALTER TABLE ONLY "public"."services"
    ADD CONSTRAINT "services_pkey" PRIMARY KEY ("id");

ALTER TABLE ONLY "public"."services"
    ADD CONSTRAINT "services_venue_id_name_key" UNIQUE ("venue_id", "name");

ALTER TABLE ONLY "public"."sports"
    ADD CONSTRAINT "sports_name_key" UNIQUE ("name");

ALTER TABLE ONLY "public"."sports"
    ADD CONSTRAINT "sports_pkey" PRIMARY KEY ("id");

ALTER TABLE ONLY "public"."sports"
    ADD CONSTRAINT "sports_slug_key" UNIQUE ("slug");

ALTER TABLE ONLY "public"."venue_amenities"
    ADD CONSTRAINT "venue_amenities_pkey" PRIMARY KEY ("venue_id", "amenity_id");

ALTER TABLE ONLY "public"."venue_images"
    ADD CONSTRAINT "venue_images_pkey" PRIMARY KEY ("id");

ALTER TABLE ONLY "public"."venues"
    ADD CONSTRAINT "venues_pkey" PRIMARY KEY ("id");

ALTER TABLE ONLY "public"."venues"
    ADD CONSTRAINT "venues_slug_key" UNIQUE ("slug");

ALTER TABLE ONLY "public"."voucher_usages"
    ADD CONSTRAINT "voucher_usages_booking_id_key" UNIQUE ("booking_id");

ALTER TABLE ONLY "public"."voucher_usages"
    ADD CONSTRAINT "voucher_usages_pkey" PRIMARY KEY ("id");

ALTER TABLE ONLY "public"."vouchers"
    ADD CONSTRAINT "vouchers_code_key" UNIQUE ("code");

ALTER TABLE ONLY "public"."vouchers"
    ADD CONSTRAINT "vouchers_pkey" PRIMARY KEY ("id");

ALTER TABLE ONLY "public"."wishlists"
    ADD CONSTRAINT "wishlists_pkey" PRIMARY KEY ("customer_id", "venue_id");

CREATE INDEX "idx_booking_items_slot" ON "public"."booking_items" USING "btree" ("slot_id");

CREATE INDEX "idx_booking_services_service" ON "public"."booking_services" USING "btree" ("service_id");

CREATE INDEX "idx_bookings_created" ON "public"."bookings" USING "btree" ("created_at" DESC);

CREATE INDEX "idx_bookings_customer" ON "public"."bookings" USING "btree" ("customer_id");

CREATE INDEX "idx_bookings_expiry" ON "public"."bookings" USING "btree" ("expires_at") WHERE ("status" = 'pending_payment'::"public"."booking_status");

CREATE INDEX "idx_bookings_status" ON "public"."bookings" USING "btree" ("status");

CREATE INDEX "idx_bookings_venue" ON "public"."bookings" USING "btree" ("venue_id");

CREATE INDEX "idx_courts_price" ON "public"."courts" USING "btree" ("base_price");

CREATE INDEX "idx_courts_sport" ON "public"."courts" USING "btree" ("sport_id");

CREATE INDEX "idx_courts_venue" ON "public"."courts" USING "btree" ("venue_id");

CREATE UNIQUE INDEX "idx_payment_one_pending" ON "public"."payments" USING "btree" ("booking_id") WHERE ("status" = 'pending'::"public"."payment_status");

CREATE UNIQUE INDEX "idx_payment_one_success" ON "public"."payments" USING "btree" ("booking_id") WHERE ("status" = 'success'::"public"."payment_status");

CREATE INDEX "idx_payments_booking" ON "public"."payments" USING "btree" ("booking_id");

CREATE INDEX "idx_payments_status" ON "public"."payments" USING "btree" ("status");

CREATE INDEX "idx_pricing_court" ON "public"."pricing_rules" USING "btree" ("court_id");

CREATE INDEX "idx_refunds_booking" ON "public"."refunds" USING "btree" ("booking_id");

CREATE INDEX "idx_refunds_status" ON "public"."refunds" USING "btree" ("status");

CREATE INDEX "idx_reviews_customer" ON "public"."reviews" USING "btree" ("customer_id");

CREATE INDEX "idx_reviews_venue" ON "public"."reviews" USING "btree" ("venue_id");

CREATE INDEX "idx_schedules_court" ON "public"."court_schedules" USING "btree" ("court_id");

CREATE INDEX "idx_services_venue" ON "public"."services" USING "btree" ("venue_id");

CREATE INDEX "idx_slots_court_start" ON "public"."court_slots" USING "btree" ("court_id", "start_at");

CREATE INDEX "idx_slots_expired_holds" ON "public"."court_slots" USING "btree" ("held_until") WHERE ("status" = 'held'::"public"."slot_status");

CREATE INDEX "idx_slots_status" ON "public"."court_slots" USING "btree" ("status");

CREATE INDEX "idx_venue_images_venue" ON "public"."venue_images" USING "btree" ("venue_id");

CREATE INDEX "idx_venues_host" ON "public"."venues" USING "btree" ("host_id");

CREATE INDEX "idx_venues_location" ON "public"."venues" USING "btree" ("city", "district");

CREATE INDEX "idx_venues_status" ON "public"."venues" USING "btree" ("status");

CREATE INDEX "idx_voucher_usages_customer" ON "public"."voucher_usages" USING "btree" ("customer_id");

CREATE INDEX "idx_voucher_usages_voucher" ON "public"."voucher_usages" USING "btree" ("voucher_id");

CREATE INDEX "idx_vouchers_venue" ON "public"."vouchers" USING "btree" ("venue_id");

CREATE INDEX "idx_wishlists_venue" ON "public"."wishlists" USING "btree" ("venue_id");

CREATE OR REPLACE TRIGGER "bookings_updated_at" BEFORE UPDATE ON "public"."bookings" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();

CREATE OR REPLACE TRIGGER "carts_updated_at" BEFORE UPDATE ON "public"."carts" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();

CREATE OR REPLACE TRIGGER "courts_updated_at" BEFORE UPDATE ON "public"."courts" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();

CREATE OR REPLACE TRIGGER "payments_updated_at" BEFORE UPDATE ON "public"."payments" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();

CREATE OR REPLACE TRIGGER "pricing_updated_at" BEFORE UPDATE ON "public"."pricing_rules" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();

CREATE OR REPLACE TRIGGER "profiles_updated_at" BEFORE UPDATE ON "public"."profiles" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();

CREATE OR REPLACE TRIGGER "refunds_updated_at" BEFORE UPDATE ON "public"."refunds" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();

CREATE OR REPLACE TRIGGER "reviews_updated_at" BEFORE UPDATE ON "public"."reviews" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();

CREATE OR REPLACE TRIGGER "schedules_updated_at" BEFORE UPDATE ON "public"."court_schedules" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();

CREATE OR REPLACE TRIGGER "services_updated_at" BEFORE UPDATE ON "public"."services" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();

CREATE OR REPLACE TRIGGER "slots_updated_at" BEFORE UPDATE ON "public"."court_slots" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();

CREATE OR REPLACE TRIGGER "venues_updated_at" BEFORE UPDATE ON "public"."venues" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();

CREATE OR REPLACE TRIGGER "vouchers_updated_at" BEFORE UPDATE ON "public"."vouchers" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();

ALTER TABLE ONLY "public"."booking_items"
    ADD CONSTRAINT "booking_items_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "public"."bookings"("id");

ALTER TABLE ONLY "public"."booking_items"
    ADD CONSTRAINT "booking_items_slot_id_fkey" FOREIGN KEY ("slot_id") REFERENCES "public"."court_slots"("id");

ALTER TABLE ONLY "public"."booking_services"
    ADD CONSTRAINT "booking_services_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "public"."bookings"("id");

ALTER TABLE ONLY "public"."booking_services"
    ADD CONSTRAINT "booking_services_service_id_fkey" FOREIGN KEY ("service_id") REFERENCES "public"."services"("id");

ALTER TABLE ONLY "public"."bookings"
    ADD CONSTRAINT "bookings_cancelled_by_fkey" FOREIGN KEY ("cancelled_by") REFERENCES "public"."profiles"("id");

ALTER TABLE ONLY "public"."bookings"
    ADD CONSTRAINT "bookings_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "public"."profiles"("id");

ALTER TABLE ONLY "public"."bookings"
    ADD CONSTRAINT "bookings_venue_id_fkey" FOREIGN KEY ("venue_id") REFERENCES "public"."venues"("id");

ALTER TABLE ONLY "public"."cart_items"
    ADD CONSTRAINT "cart_items_cart_id_fkey" FOREIGN KEY ("cart_id") REFERENCES "public"."carts"("id") ON DELETE CASCADE;

ALTER TABLE ONLY "public"."cart_items"
    ADD CONSTRAINT "cart_items_slot_id_fkey" FOREIGN KEY ("slot_id") REFERENCES "public"."court_slots"("id") ON DELETE CASCADE;

ALTER TABLE ONLY "public"."cart_services"
    ADD CONSTRAINT "cart_services_cart_id_fkey" FOREIGN KEY ("cart_id") REFERENCES "public"."carts"("id") ON DELETE CASCADE;

ALTER TABLE ONLY "public"."cart_services"
    ADD CONSTRAINT "cart_services_service_id_fkey" FOREIGN KEY ("service_id") REFERENCES "public"."services"("id");

ALTER TABLE ONLY "public"."carts"
    ADD CONSTRAINT "carts_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "public"."profiles"("id") ON DELETE CASCADE;

ALTER TABLE ONLY "public"."court_schedules"
    ADD CONSTRAINT "court_schedules_court_id_fkey" FOREIGN KEY ("court_id") REFERENCES "public"."courts"("id") ON DELETE CASCADE;

ALTER TABLE ONLY "public"."court_slots"
    ADD CONSTRAINT "court_slots_court_id_fkey" FOREIGN KEY ("court_id") REFERENCES "public"."courts"("id");

ALTER TABLE ONLY "public"."court_slots"
    ADD CONSTRAINT "court_slots_held_by_fkey" FOREIGN KEY ("held_by") REFERENCES "public"."profiles"("id");

ALTER TABLE ONLY "public"."courts"
    ADD CONSTRAINT "courts_sport_id_fkey" FOREIGN KEY ("sport_id") REFERENCES "public"."sports"("id");

ALTER TABLE ONLY "public"."courts"
    ADD CONSTRAINT "courts_venue_id_fkey" FOREIGN KEY ("venue_id") REFERENCES "public"."venues"("id") ON DELETE CASCADE;

ALTER TABLE ONLY "public"."payments"
    ADD CONSTRAINT "payments_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "public"."bookings"("id");

ALTER TABLE ONLY "public"."pricing_rules"
    ADD CONSTRAINT "pricing_rules_court_id_fkey" FOREIGN KEY ("court_id") REFERENCES "public"."courts"("id") ON DELETE CASCADE;

ALTER TABLE ONLY "public"."profiles"
    ADD CONSTRAINT "profiles_id_fkey" FOREIGN KEY ("id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;

ALTER TABLE ONLY "public"."refunds"
    ADD CONSTRAINT "refunds_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "public"."bookings"("id");

ALTER TABLE ONLY "public"."refunds"
    ADD CONSTRAINT "refunds_payment_id_fkey" FOREIGN KEY ("payment_id") REFERENCES "public"."payments"("id");

ALTER TABLE ONLY "public"."refunds"
    ADD CONSTRAINT "refunds_processed_by_fkey" FOREIGN KEY ("processed_by") REFERENCES "public"."profiles"("id");

ALTER TABLE ONLY "public"."refunds"
    ADD CONSTRAINT "refunds_requested_by_fkey" FOREIGN KEY ("requested_by") REFERENCES "public"."profiles"("id");

ALTER TABLE ONLY "public"."reviews"
    ADD CONSTRAINT "reviews_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "public"."bookings"("id");

ALTER TABLE ONLY "public"."reviews"
    ADD CONSTRAINT "reviews_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "public"."profiles"("id");

ALTER TABLE ONLY "public"."reviews"
    ADD CONSTRAINT "reviews_venue_id_fkey" FOREIGN KEY ("venue_id") REFERENCES "public"."venues"("id");

ALTER TABLE ONLY "public"."services"
    ADD CONSTRAINT "services_venue_id_fkey" FOREIGN KEY ("venue_id") REFERENCES "public"."venues"("id");

ALTER TABLE ONLY "public"."venue_amenities"
    ADD CONSTRAINT "venue_amenities_amenity_id_fkey" FOREIGN KEY ("amenity_id") REFERENCES "public"."amenities"("id") ON DELETE CASCADE;

ALTER TABLE ONLY "public"."venue_amenities"
    ADD CONSTRAINT "venue_amenities_venue_id_fkey" FOREIGN KEY ("venue_id") REFERENCES "public"."venues"("id") ON DELETE CASCADE;

ALTER TABLE ONLY "public"."venue_images"
    ADD CONSTRAINT "venue_images_venue_id_fkey" FOREIGN KEY ("venue_id") REFERENCES "public"."venues"("id") ON DELETE CASCADE;

ALTER TABLE ONLY "public"."venues"
    ADD CONSTRAINT "venues_host_id_fkey" FOREIGN KEY ("host_id") REFERENCES "public"."profiles"("id");

ALTER TABLE ONLY "public"."voucher_usages"
    ADD CONSTRAINT "voucher_usages_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "public"."bookings"("id");

ALTER TABLE ONLY "public"."voucher_usages"
    ADD CONSTRAINT "voucher_usages_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "public"."profiles"("id");

ALTER TABLE ONLY "public"."voucher_usages"
    ADD CONSTRAINT "voucher_usages_voucher_id_fkey" FOREIGN KEY ("voucher_id") REFERENCES "public"."vouchers"("id");

ALTER TABLE ONLY "public"."vouchers"
    ADD CONSTRAINT "vouchers_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "public"."profiles"("id");

ALTER TABLE ONLY "public"."vouchers"
    ADD CONSTRAINT "vouchers_venue_id_fkey" FOREIGN KEY ("venue_id") REFERENCES "public"."venues"("id");

ALTER TABLE ONLY "public"."wishlists"
    ADD CONSTRAINT "wishlists_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "public"."profiles"("id") ON DELETE CASCADE;

ALTER TABLE ONLY "public"."wishlists"
    ADD CONSTRAINT "wishlists_venue_id_fkey" FOREIGN KEY ("venue_id") REFERENCES "public"."venues"("id") ON DELETE CASCADE;

CREATE POLICY "Users can read own profile" ON "public"."profiles" FOR SELECT TO "authenticated" USING (("auth"."uid"() = "id"));

CREATE POLICY "Users can update own profile" ON "public"."profiles" FOR UPDATE TO "authenticated" USING ((("auth"."uid"() = "id") AND ("is_active" = true))) WITH CHECK ((("auth"."uid"() = "id") AND ("is_active" = true)));

CREATE POLICY "admin_profiles_read" ON "public"."profiles" FOR SELECT TO "authenticated" USING ("public"."is_admin"());

ALTER TABLE "public"."amenities" ENABLE ROW LEVEL SECURITY;

CREATE POLICY "amenities_read" ON "public"."amenities" FOR SELECT TO "authenticated", "anon" USING (true);

ALTER TABLE "public"."booking_items" ENABLE ROW LEVEL SECURITY;

CREATE POLICY "booking_items_read" ON "public"."booking_items" FOR SELECT TO "authenticated" USING ("public"."can_read_booking"("booking_id"));

ALTER TABLE "public"."booking_services" ENABLE ROW LEVEL SECURITY;

CREATE POLICY "booking_services_read" ON "public"."booking_services" FOR SELECT TO "authenticated" USING ("public"."can_read_booking"("booking_id"));

ALTER TABLE "public"."bookings" ENABLE ROW LEVEL SECURITY;

CREATE POLICY "bookings_read" ON "public"."bookings" FOR SELECT TO "authenticated" USING ("public"."can_read_booking"("id"));

ALTER TABLE "public"."cart_items" ENABLE ROW LEVEL SECURITY;

CREATE POLICY "cart_items_read" ON "public"."cart_items" FOR SELECT TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM "public"."carts" "c"
  WHERE (("c"."id" = "cart_items"."cart_id") AND ("c"."customer_id" = "auth"."uid"()) AND ("public"."current_user_role"() = 'customer'::"public"."user_role")))));

ALTER TABLE "public"."cart_services" ENABLE ROW LEVEL SECURITY;

CREATE POLICY "cart_services_read" ON "public"."cart_services" FOR SELECT TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM "public"."carts" "c"
  WHERE (("c"."id" = "cart_services"."cart_id") AND ("c"."customer_id" = "auth"."uid"()) AND ("public"."current_user_role"() = 'customer'::"public"."user_role")))));

ALTER TABLE "public"."carts" ENABLE ROW LEVEL SECURITY;

CREATE POLICY "carts_read" ON "public"."carts" FOR SELECT TO "authenticated" USING ((("customer_id" = "auth"."uid"()) AND ("public"."current_user_role"() = 'customer'::"public"."user_role")));

ALTER TABLE "public"."court_schedules" ENABLE ROW LEVEL SECURITY;

ALTER TABLE "public"."court_slots" ENABLE ROW LEVEL SECURITY;

ALTER TABLE "public"."courts" ENABLE ROW LEVEL SECURITY;

CREATE POLICY "courts_read" ON "public"."courts" FOR SELECT TO "authenticated", "anon" USING ("public"."can_read_court"("id"));

ALTER TABLE "public"."payments" ENABLE ROW LEVEL SECURITY;

CREATE POLICY "payments_read" ON "public"."payments" FOR SELECT TO "authenticated" USING (("public"."is_admin"() OR (EXISTS ( SELECT 1
   FROM "public"."bookings" "b"
  WHERE (("b"."id" = "payments"."booking_id") AND ("b"."customer_id" = "auth"."uid"()) AND ("public"."current_user_role"() = 'customer'::"public"."user_role"))))));

CREATE POLICY "pricing_read" ON "public"."pricing_rules" FOR SELECT TO "authenticated", "anon" USING ("public"."can_read_court"("court_id"));

ALTER TABLE "public"."pricing_rules" ENABLE ROW LEVEL SECURITY;

ALTER TABLE "public"."profiles" ENABLE ROW LEVEL SECURITY;

ALTER TABLE "public"."refunds" ENABLE ROW LEVEL SECURITY;

CREATE POLICY "refunds_read" ON "public"."refunds" FOR SELECT TO "authenticated" USING (("public"."is_admin"() OR (EXISTS ( SELECT 1
   FROM "public"."bookings" "b"
  WHERE (("b"."id" = "refunds"."booking_id") AND ("b"."customer_id" = "auth"."uid"()) AND ("public"."current_user_role"() = 'customer'::"public"."user_role"))))));

ALTER TABLE "public"."reviews" ENABLE ROW LEVEL SECURITY;

CREATE POLICY "reviews_read" ON "public"."reviews" FOR SELECT TO "authenticated", "anon" USING (((("is_visible" = true) AND "public"."is_public_venue"("venue_id")) OR "public"."owns_venue"("venue_id") OR "public"."is_admin"() OR (("customer_id" = "auth"."uid"()) AND ("public"."current_user_role"() = 'customer'::"public"."user_role"))));

CREATE POLICY "schedules_read" ON "public"."court_schedules" FOR SELECT TO "authenticated", "anon" USING ("public"."can_read_court"("court_id"));

ALTER TABLE "public"."services" ENABLE ROW LEVEL SECURITY;

CREATE POLICY "services_read" ON "public"."services" FOR SELECT TO "authenticated", "anon" USING (((("is_active" = true) AND "public"."is_public_venue"("venue_id")) OR "public"."owns_venue"("venue_id") OR "public"."is_admin"()));

CREATE POLICY "slots_read" ON "public"."court_slots" FOR SELECT TO "authenticated", "anon" USING ("public"."can_read_court"("court_id"));

ALTER TABLE "public"."sports" ENABLE ROW LEVEL SECURITY;

CREATE POLICY "sports_read" ON "public"."sports" FOR SELECT TO "authenticated", "anon" USING ((("is_active" = true) OR "public"."is_admin"()));

ALTER TABLE "public"."venue_amenities" ENABLE ROW LEVEL SECURITY;

CREATE POLICY "venue_amenities_read" ON "public"."venue_amenities" FOR SELECT TO "authenticated", "anon" USING (("public"."is_public_venue"("venue_id") OR "public"."owns_venue"("venue_id") OR "public"."is_admin"()));

ALTER TABLE "public"."venue_images" ENABLE ROW LEVEL SECURITY;

CREATE POLICY "venue_images_read" ON "public"."venue_images" FOR SELECT TO "authenticated", "anon" USING (("public"."is_public_venue"("venue_id") OR "public"."owns_venue"("venue_id") OR "public"."is_admin"()));

ALTER TABLE "public"."venues" ENABLE ROW LEVEL SECURITY;

CREATE POLICY "venues_read" ON "public"."venues" FOR SELECT TO "authenticated", "anon" USING (("public"."is_public_venue"("id") OR "public"."owns_venue"("id") OR "public"."is_admin"()));

ALTER TABLE "public"."voucher_usages" ENABLE ROW LEVEL SECURITY;

CREATE POLICY "voucher_usages_read" ON "public"."voucher_usages" FOR SELECT TO "authenticated" USING (("public"."is_admin"() OR (("customer_id" = "auth"."uid"()) AND ("public"."current_user_role"() = 'customer'::"public"."user_role"))));

ALTER TABLE "public"."vouchers" ENABLE ROW LEVEL SECURITY;

CREATE POLICY "vouchers_management_read" ON "public"."vouchers" FOR SELECT TO "authenticated" USING (("public"."is_admin"() OR "public"."owns_venue"("venue_id")));

ALTER TABLE "public"."wishlists" ENABLE ROW LEVEL SECURITY;

CREATE POLICY "wishlists_delete" ON "public"."wishlists" FOR DELETE TO "authenticated" USING ((("customer_id" = "auth"."uid"()) AND ("public"."current_user_role"() = 'customer'::"public"."user_role")));

CREATE POLICY "wishlists_insert" ON "public"."wishlists" FOR INSERT TO "authenticated" WITH CHECK ((("customer_id" = "auth"."uid"()) AND ("public"."current_user_role"() = 'customer'::"public"."user_role") AND "public"."is_public_venue"("venue_id")));

CREATE POLICY "wishlists_read" ON "public"."wishlists" FOR SELECT TO "authenticated" USING ((("customer_id" = "auth"."uid"()) AND ("public"."current_user_role"() = 'customer'::"public"."user_role")));

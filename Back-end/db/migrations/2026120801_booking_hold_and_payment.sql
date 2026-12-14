-- Patch derived from the live SportGo RPC definitions on 2026-12-08.
-- Retains signatures and existing execute grants. Review and verify on a staging copy.
BEGIN;

CREATE OR REPLACE FUNCTION public.create_booking(p_customer_id uuid, p_venue_id uuid, p_slot_ids uuid[], p_contact_name text, p_contact_phone text, p_contact_email text DEFAULT NULL::text, p_customer_note text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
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
        LEAST(
        clock_timestamp() + INTERVAL '10 minutes',
        (SELECT min(cs.start_at) FROM public.court_slots cs WHERE cs.id = ANY(p_slot_ids))
    );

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
$function$;

CREATE OR REPLACE FUNCTION public.initiate_payment(p_customer_id uuid, p_booking_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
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

    -- Lock and verify all booking slots in the same order used by confirmation.
    PERFORM cs.id
    FROM public.court_slots cs
    JOIN public.booking_items bi ON bi.slot_id = cs.id
    WHERE bi.booking_id = p_booking_id
    ORDER BY cs.id
    FOR UPDATE OF cs;

    IF NOT EXISTS (
        SELECT 1 FROM public.booking_items bi WHERE bi.booking_id = p_booking_id
    ) OR EXISTS (
        SELECT 1
        FROM public.booking_items bi
        JOIN public.court_slots cs ON cs.id = bi.slot_id
        WHERE bi.booking_id = p_booking_id
          AND (cs.status <> 'held'
               OR cs.held_by IS DISTINCT FROM p_customer_id
               OR cs.held_until IS DISTINCT FROM v_booking.expires_at
               OR cs.held_until <= clock_timestamp()
               OR cs.start_at <= clock_timestamp())
    ) THEN
        RAISE EXCEPTION 'SLOT_NOT_AVAILABLE';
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
            'booking_id', p_booking_id,
            'vnp_amount', v_payment.amount * 100,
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
$function$;

COMMIT;

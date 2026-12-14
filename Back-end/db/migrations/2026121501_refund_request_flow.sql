-- Allow the customer who owns a confirmed booking to request cancellation and refund.
-- The booking stays cancelled and the refund stays pending until Admin processes it.
BEGIN;

DO $migration$
DECLARE
    function_definition text;
BEGIN
    SELECT pg_get_functiondef('public.cancel_booking(uuid,uuid,text)'::regprocedure)
    INTO function_definition;

    function_definition := replace(function_definition,
        $$    -- Only Admin can cancel paid bookings
    IF v_booking.status = 'confirmed'
       AND v_actor.role <> 'admin'
    THEN
        RAISE EXCEPTION
            'ADMIN_APPROVAL_REQUIRED';
    END IF;$$,
        $$    -- Customers may request cancellation and refund for their own paid booking.
    -- The refund remains pending until an admin confirms it.$$);

    EXECUTE function_definition;
END
$migration$;

COMMIT;

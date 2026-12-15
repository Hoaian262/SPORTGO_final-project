-- Allow the customer who owns a confirmed booking to request cancellation and refund.
-- The booking stays cancelled and the refund stays pending until Admin processes it.
BEGIN;

DO $migration$
DECLARE
    function_definition text;
BEGIN
    SELECT pg_get_functiondef('public.cancel_booking(uuid,uuid,text)'::regprocedure)
    INTO function_definition;

    -- Older installations contain an Admin-only guard. Remove that guard using
    -- whitespace-tolerant matching so customers can submit their own request.
    function_definition := regexp_replace(function_definition,
        $$\s*-- Only Admin can cancel paid bookings\s*IF v_booking\.status = 'confirmed'\s*AND v_actor\.role <> 'admin'\s*THEN\s*RAISE EXCEPTION\s*'ADMIN_APPROVAL_REQUIRED';\s*END IF;$$,
        E'\n', 'g');

    EXECUTE function_definition;
END
$migration$;

COMMIT;

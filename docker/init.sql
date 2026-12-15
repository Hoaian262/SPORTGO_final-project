\set ON_ERROR_STOP on
SELECT pg_advisory_lock(20261213);
SELECT to_regclass('public.profiles') IS NULL AS fresh \gset
\if :fresh
BEGIN;
SET LOCAL check_function_bodies = off;
\ir schema.sql
CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();
COMMIT;
\endif
SELECT to_regclass('sportgo_mail.outbox') IS NULL AS needs_mail \gset
\if :needs_mail
\i /migrations/2026121301_transactional_mail.sql
\endif
\i /migrations/2026121501_refund_request_flow.sql
\i /migrations/2026121502_venue_review_notifications.sql
\i /migrations/2026121503_service_categories.sql
\i /migrations/2026121601_cancellation_approval_flow.sql
\i /migrations/2026121701_abandon_pending_booking.sql
BEGIN;
CREATE TABLE IF NOT EXISTS public.dev_seed(version int PRIMARY KEY);
SELECT NOT EXISTS(SELECT FROM public.dev_seed WHERE version=1) AS seed \gset
\if :seed
\ir seed.sql
INSERT INTO public.dev_seed VALUES(1);
\endif
COMMIT;

-- Run before deploying the API that reads services.category.
-- No classification guesses and no changes to existing units or prices.
BEGIN;
SET LOCAL lock_timeout = '3s';
ALTER TABLE public.services
    ADD COLUMN IF NOT EXISTS category text NOT NULL DEFAULT 'unclassified';
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint
        WHERE conrelid = 'public.services'::regclass AND conname = 'services_category_check') THEN
        ALTER TABLE public.services ADD CONSTRAINT services_category_check
            CHECK (category IN ('equipment', 'drinks', 'amenities', 'other', 'unclassified'));
    END IF;
END $$;
COMMENT ON COLUMN public.services.category IS
    'Service group, independent of unit. Legacy services remain unclassified until reviewed by their host.';
COMMIT;

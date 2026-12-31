-- Run once after 004_fridge_invitations.sql. Commit both changes together.
BEGIN;

-- One row per purchase, so two batches of milk may expire on different days.
-- Access follows fridge membership. Keep the original metric reference even
-- when another member edits the amount or the unit is hidden from the picker.
CREATE TABLE public.item (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    fridge_id uuid NOT NULL REFERENCES public.fridge(id) ON DELETE CASCADE,
    name text NOT NULL CHECK (name = btrim(name) AND name ~ '[^[:space:]]'),
    metric_id uuid NOT NULL REFERENCES public.metric(id) ON DELETE RESTRICT,
    amount numeric(15,3) NOT NULL CHECK (amount > 0 AND amount <> 'NaN'),
    category text NOT NULL CHECK (category IN ('consumable', 'ingredient')),
    -- Calendar day on the package, independent of server time zone.
    expiration_date date NOT NULL
);

-- Read a fridge in expiry order with a stable tie breaker for same-day batches.
CREATE INDEX item_fridge_expiry_idx ON public.item(fridge_id, expiration_date, id);

-- Locate batches that use a metric when checking references on deletion.
CREATE INDEX item_metric_idx ON public.item(metric_id);

-- Make the complete inventory schema visible together.
COMMIT;

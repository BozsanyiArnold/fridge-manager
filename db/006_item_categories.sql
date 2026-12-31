-- Run once after 005_inventory.sql. Upgrade existing batches and the fridge
-- picker together so an old batch never loses its classification.
BEGIN;

-- One reusable display label per fridge. Keep suggestions even after the
-- last batch using one is removed. Deleting the fridge clears its suggestions.
CREATE TABLE public.fridge_category (
    fridge_id uuid NOT NULL REFERENCES public.fridge(id) ON DELETE CASCADE,
    label text NOT NULL CHECK (label = btrim(label) AND length(label) BETWEEN 1 AND 50)
);

-- "Dairy" and "dairy" represent the same choice within one fridge.
CREATE UNIQUE INDEX fridge_category_label_idx
    ON public.fridge_category(fridge_id, lower(label));

-- Replace the old two-value constraint and preserve each previous selection
-- as a one-element list. Keep the existing NOT NULL requirement.
ALTER TABLE public.item
    DROP CONSTRAINT item_category_check,
    ALTER COLUMN category TYPE text[] USING ARRAY[initcap(category)];

-- Name the field consistently with the API's multi-select payload.
ALTER TABLE public.item RENAME COLUMN category TO categories;

-- Every batch must have at least one label and no missing entries.
ALTER TABLE public.item ADD CONSTRAINT item_categories_present CHECK (
    array_ndims(categories) = 1 AND cardinality(categories) BETWEEN 1 AND 20
    AND array_position(categories, NULL) IS NULL
);

-- Seed the picker from existing batches. New fridges also get the two
-- built-in options from the item form before they have any purchases.
INSERT INTO public.fridge_category(fridge_id, label)
SELECT DISTINCT fridge_id, unnest(categories) FROM public.item;

-- Publish the new picker and converted batches in a single transaction.
COMMIT;

-- Upgrade the original token_hash schema only. Skip on fresh installs.
-- Select the intended Neon branch and database in the SQL Editor.
-- Existing cookies cannot authenticate with the new JWT flow. Users must sign in again.
BEGIN;

-- Assign each existing login a distinct UUID for the JWT sid claim.
-- Keep user_id, its foreign key and index, and the original expires_at values.
ALTER TABLE public.user_session
    ADD COLUMN id uuid NOT NULL DEFAULT gen_random_uuid();

-- Remove the old digest and its primary key and length check together.
-- Abort if another table depends on the digest.
ALTER TABLE public.user_session DROP COLUMN token_hash;

-- Enforce unique session IDs and index them for JWT lookup and logout.
ALTER TABLE public.user_session ADD PRIMARY KEY (id);

-- Save all changes together. Any error rolls back the migration.
COMMIT;

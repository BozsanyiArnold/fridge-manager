-- On Neon, select the target branch and database before running this script once.
-- Start a transaction so the schema and indexes are installed together.
BEGIN;

-- One account per generated UUID. Registration stores a unique, trimmed,
-- lowercase email for login and an Argon2id hash for password verification.
CREATE TABLE app_user (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    email text NOT NULL UNIQUE CHECK (email <> '' AND email = lower(btrim(email))),
    password_hash text NOT NULL
);

-- One named fridge per generated UUID. Membership determines access.
-- Create the first membership in the same transaction as the fridge.
CREATE TABLE fridge (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name text NOT NULL CHECK (name ~ '[^[:space:]]')
);

-- Each unique fridge and user UUID pair grants access to that fridge.
-- Both sides can have many memberships. Deleting either side removes its links.
CREATE TABLE fridge_member (
    fridge_id uuid NOT NULL REFERENCES fridge(id) ON DELETE CASCADE,
    user_id uuid NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
    PRIMARY KEY (fridge_id, user_id)
);

-- Each UUID identifies a personal unit label belonging to one user.
-- Set deleted_at to hide the label while preserving existing references.
CREATE TABLE metric (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_id uuid NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
    label text NOT NULL CHECK (label = btrim(label) AND label ~ '[^[:space:]]'),
    deleted_at timestamptz,
    UNIQUE (id, owner_id)
);

-- Each login gets a stable UUID carried in the signed JWT's sid claim.
-- Match user_id to sub and reject expired rows. Only explicit user actions
-- move expires_at to 168 hours from the action. Background reads never renew.
-- Delete the row on logout and all of a user's rows on password reset.
CREATE TABLE user_session (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
    expires_at timestamptz NOT NULL DEFAULT (CURRENT_TIMESTAMP + INTERVAL '168 hours')
);

-- One pending reset link per user UUID. Replace its unique SHA-256 digest
-- on each request. Require an unexpired link and consume it on success.
-- The one-hour deadline applies only to password recovery.
CREATE TABLE password_reset (
    user_id uuid PRIMARY KEY REFERENCES app_user(id) ON DELETE CASCADE,
    token_hash bytea NOT NULL UNIQUE CHECK (octet_length(token_hash) = 32),
    expires_at timestamptz NOT NULL DEFAULT (CURRENT_TIMESTAMP + INTERVAL '1 hour')
);

-- List a user’s fridges efficiently by indexing memberships by user first.
CREATE INDEX fridge_member_user_idx ON fridge_member (user_id, fridge_id);
-- Prevent duplicate active labels per user regardless of case.
-- Excluding deleted labels allows users to reuse their names.
CREATE UNIQUE INDEX metric_owner_active_label_idx ON metric (owner_id, lower(label))
    WHERE deleted_at IS NULL;
-- Find all sessions for an account quickly when revoking access.
CREATE INDEX user_session_user_idx ON user_session (user_id);

-- Persist all tables and indexes together if every statement succeeded.
COMMIT;

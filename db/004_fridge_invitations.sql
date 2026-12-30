-- Run once after 002_users.sql on the intended Neon branch.
-- Optional preflight: find fridges that need an explicit owner decision.
-- SELECT f.id, f.name, array_agg(m.user_id) FILTER (WHERE m.user_id IS NOT NULL) AS members
-- FROM public.fridge f LEFT JOIN public.fridge_member m ON m.fridge_id = f.id
-- GROUP BY f.id HAVING count(m.user_id) <> 1;

-- Keep ownership backfill, constraints and invitations atomic.
BEGIN;

-- Existing memberships start as members. Future inserts must choose a role.
ALTER TABLE public.fridge_member
    ADD COLUMN role text NOT NULL DEFAULT 'member' CHECK (role IN ('owner', 'member'));
ALTER TABLE public.fridge_member ALTER COLUMN role DROP DEFAULT;

-- A single member is the only unambiguous owner candidate.
UPDATE public.fridge_member SET role = 'owner'
WHERE fridge_id IN (
    SELECT fridge_id FROM public.fridge_member GROUP BY fridge_id HAVING count(*) = 1
);

-- For each shared fridge, uncomment and repeat with confirmed UUIDs before running.
-- UPDATE public.fridge_member SET role = 'owner'
-- WHERE fridge_id = '<fridge UUID>' AND user_id = '<confirmed member UUID>';
-- For a fridge with no members, confirm the account first, then use:
-- INSERT INTO public.fridge_member (fridge_id, user_id, role)
-- VALUES ('<fridge UUID>', '<confirmed account UUID>', 'owner');

-- Never choose an arbitrary owner or leave an existing fridge without one.
DO $$
DECLARE
    unresolved uuid;
BEGIN
    SELECT id INTO unresolved FROM public.fridge f
    WHERE NOT EXISTS (
        SELECT 1 FROM public.fridge_member WHERE fridge_id = f.id AND role = 'owner'
    ) LIMIT 1;
    IF FOUND THEN
        RAISE EXCEPTION 'Confirm an owner for fridge % before migrating', unresolved;
    END IF;
END $$;

-- A fridge can have many members, but at most one owner.
CREATE UNIQUE INDEX fridge_single_owner_idx ON public.fridge_member (fridge_id)
    WHERE role = 'owner';

-- Check at commit so a transaction can create a fridge and its owner, or
-- demote the old owner before promoting a new one. Deleting the fridge is OK.
CREATE FUNCTION public.require_fridge_owner() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
    target_id uuid;
BEGIN
    IF TG_TABLE_NAME = 'fridge' THEN
        target_id := NEW.id;
    ELSE
        target_id := OLD.fridge_id;
    END IF;
    IF EXISTS (SELECT 1 FROM public.fridge WHERE id = target_id)
       AND NOT EXISTS (
           SELECT 1 FROM public.fridge_member WHERE fridge_id = target_id AND role = 'owner'
       ) THEN
        RAISE EXCEPTION 'Fridge % requires an owner', target_id USING ERRCODE = '23514';
    END IF;
    RETURN NULL;
END $$;

-- A newly created fridge must have its first owner by commit.
CREATE CONSTRAINT TRIGGER fridge_owner_required
    AFTER INSERT OR UPDATE OF id ON public.fridge
    DEFERRABLE INITIALLY DEFERRED FOR EACH ROW
    EXECUTE FUNCTION public.require_fridge_owner();

-- Also protect against removing an owner via account deletion or moving the link.
CREATE CONSTRAINT TRIGGER fridge_owner_preserved
    AFTER DELETE OR UPDATE OF role, fridge_id ON public.fridge_member
    DEFERRABLE INITIALLY DEFERRED FOR EACH ROW
    WHEN (OLD.role = 'owner')
    EXECUTE FUNCTION public.require_fridge_owner();

-- One outstanding invitation per fridge and normalized email. No recipient
-- account is required until acceptance. Store only a SHA-256 token digest.
-- Resend by replacing the digest and timestamps. Delete on acceptance,
-- decline or cancellation. Check expires_at > now() when consuming a link.
CREATE TABLE public.fridge_invitation (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    fridge_id uuid NOT NULL,
    email text NOT NULL CHECK (email = lower(btrim(email)) AND email ~ '[^[:space:]]'),
    invited_by uuid NOT NULL,
    token_hash bytea NOT NULL UNIQUE CHECK (octet_length(token_hash) = 32),
    created_at timestamptz NOT NULL DEFAULT now(),
    expires_at timestamptz NOT NULL CHECK (expires_at > created_at),
    UNIQUE (fridge_id, email),
    -- Removing the inviter's membership or deleting the fridge cancels its invitations.
    FOREIGN KEY (fridge_id, invited_by)
        REFERENCES public.fridge_member(fridge_id, user_id) ON DELETE CASCADE
);

-- Look up invitations for the signed-in email across fridges.
CREATE INDEX fridge_invitation_email_idx ON public.fridge_invitation (email, expires_at);

COMMIT;

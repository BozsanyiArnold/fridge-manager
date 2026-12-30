# Dashboard and fridge invitations

Planned flow for shared fridges. The current sign-in page still redirects to /fridges.

## Dashboard

- After sign-in, open /dashboard. Preserve / as a redirect to /landing. Redirect old /fridges bookmarks to /dashboard. Keep the API collection at /api/fridges.
- Show pending invitations first, with the fridge name, inviter and Accept and Decline buttons. An invitation alone grants no inventory access.
- Show Use soon and Expired totals across accessible fridges. Opening a count lists matching batches with the fridge name. Exclude pending invitations and revoked memberships.
- Under My fridges, show one card per accessible fridge with its name, the viewer's role, owner, item count and expiry counts. Open /fridges/:fridgeId on selection. Show a member's own and shared fridges together.
- With no memberships, keep pending invitations visible and offer Create your first fridge. Accepting an invite never requires creating a personal fridge.

## Email invitation

1. An owner enters an email address. Normalize it using the same rules as account lookup. Send an expiring invitation link whether or not an account exists. Give the owner the same acknowledgement in both cases.
2. Opening the link shows the invitation without changing membership. Offer Sign in and Create account. If another account is signed in, offer Switch account. Never grant access based on the link alone or silently accept on page load.
3. Preserve the invitation across signup and the separate login step. Keep the token out of logs, browser storage and analytics. For an email link, put the random token in the URL fragment, remove it from the address bar and retain it in memory during navigation. If that state is lost, reopen the original email link.
4. Require the signed-in account's normalized email to match the invitation. For an unverified address, require proof of mailbox control via the emailed token before acceptance. A matching typed address alone is insufficient. Offer a fresh email link when opening an unverified invitation from the dashboard.
5. On explicit acceptance, atomically consume the valid invitation and insert a member relationship. Return to /dashboard and refresh the list. Existing memberships remain intact and concurrent accepts cannot duplicate a card or demote an owner.
6. Declining, expiry or owner cancellation ends the invitation without granting access. Removing a member revokes access on the next API request. Refresh the dashboard when the visitor returns to the tab without extending the session.

## Data and permissions

[Migration 004](../../db/004_fridge_invitations.sql) implements the schema. Pass the role explicitly when inserting memberships. Only an owner may issue an invitation. Verify that the inviter still owns the fridge at acceptance and cancel outstanding invitations when transferring ownership.

- Add a role to fridge_member (owner or member). Keep the composite primary key. Use a partial unique index on fridge_id for owners and create the first owner in the fridge creation transaction. Before migration, confirm ownership where there is no unique creator. Prevent removal of the last owner without transfer or explicit fridge deletion.
- Add fridge_invitation with fridge_id, normalized recipient email, inviter ID, unique token digest and expiration. Keep one pending invitation per fridge and recipient. Resending replaces the digest so older links stop working. Never store a raw token.
- Owners manage invitations, membership and fridge deletion. Owners and members can manage inventory. Check the authenticated membership on every protected fridge endpoint. Return 404 for inaccessible fridges.
- Test new and existing recipients, wrong-account sign-in, unverified email, expired and replaced links, simultaneous acceptance, revocation and dashboard totals across shared fridges.

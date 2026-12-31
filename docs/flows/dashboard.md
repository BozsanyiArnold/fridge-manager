# Dashboard and fridge invitations

The dashboard lists owned and shared fridges using existing memberships. Email invitations and membership administration are planned separately.

## Dashboard

- After sign-in, open /dashboard. Preserve / as a redirect to /landing. Redirect old /fridges bookmarks to /dashboard. Keep the API collection at /api/fridges.
- Show Use soon and Expired totals across accessible fridges. Opening a count lists matching batches with the fridge name. Exclude pending invitations and revoked memberships.
- Under My fridges, show one card per accessible fridge with its name, the viewer's role, owner, item count and expiry counts. Open /fridges/:fridgeId on selection. Show a member's own and shared fridges together.
- With no memberships, offer Create your first fridge. POST /api/fridges saves the fridge and owner membership together and opens the new fridge.

## Supplies

Run [005_inventory.sql](../../db/005_inventory.sql) after migration 004, then run [006_item_categories.sql](../../db/006_item_categories.sql). Each item represents one batch. Owners and members can add, edit and remove batches. The API checks membership on every request and returns 404 when access is missing.

- GET /api/fridges returns each accessible fridge with role, owner email and batch summaries. Count expired batches before the local calendar day and use-soon batches from today through four days ahead. Open the appropriate fridge from a matching batch. Recalculate both the totals and the inventory warnings at local midnight and on tab return. The clock update reads only browser time.
- GET /api/fridges/:fridgeId/items returns the inventory in expiration order. GET /api/metrics returns the viewer's active units. Use a saved unit or type a new one. The API saves new units and batches atomically. Editing without a unit change keeps the original label, including another member's unit.
- POST to the items collection to add a batch. PATCH an individual batch to correct the name, quantity, unit, categories or date. Compare edits with the original draft and send only changed fields. A name correction preserves another member’s quantity update. Close an unchanged draft without sending PATCH. Confirm removal by name before DELETE. Expired items remain visible until removed.
- Recheck the session and memberships when the user returns to the tab. Redirect an expired session to /login. See [session renewal](login.md).

## Categories

The picker starts with Ingredient selected. Match built-in, saved and selected labels by trimmed lowercase text and display the spelling saved in the fridge. Select Consumable as well to apply both, or remove Ingredient. Type a label and select Add to include a new category. Saving an item makes that choice reusable by everyone in the fridge. Cancelling leaves the saved list unchanged. Removing a batch keeps the suggestions.

GET /api/fridges/:fridgeId/categories lists saved labels for members only. POST requires a `categories` array of 1–20 unique labels, up to 50 characters each. Trim spaces and match existing labels case-insensitively. PATCH replaces the selection when supplied and keeps it when omitted. The item and new choices save in one transaction. Inventory displays every selected label.

## Planned email invitation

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

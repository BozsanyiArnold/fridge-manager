# Fridge management

A user opens a fridge on their phone to answer two questions at a glance. What should they use soon, and what has already expired? They keep the inventory current by adding purchases, correcting entries, and removing items they have used or discarded.

## What users can do

| Feature | Required behavior |
| --- | --- |
| Register and sign in | Create an account with an email address and password, then sign in. A session survives closing and reopening the browser and lasts seven days from login. The user can sign out earlier. |
| Recover a password | Request a reset link by email, choose a new password, and sign in with it. Completing a reset invalidates existing sessions. |
| Create a fridge | Enter a name, such as “Kitchen”. The system generates the fridge ID and assigns the fridge to its creator. A user can have several fridges and can open only their own. |
| Manage metrics | View, add, rename, or delete personal units in a separate **Manage metrics** screen. Each account starts with g, kg, mL, L, and pieces. A user's metrics are available in all their fridges. |
| Add an item | Choose a fridge and enter a name, select or add a metric, then enter an amount, category, and expiration date. Each entry represents one batch. Two cartons of milk with different dates can be tracked separately. |
| View inventory | See each item's name, amount and metric, category, expiration date, and any expiry warning. Sort by earliest expiration first. An empty fridge offers an **Add item** action. |
| Edit an item | Change any item field. Saving an edit updates the inventory and its warning immediately. |
| Remove an item | Manually remove an entry after using or discarding it. An expired item stays visible until the user removes it. |

### Item fields

| Field | Rule | Example |
| --- | --- | --- |
| Name | Required text, trimmed before saving | Greek yogurt |
| Choose / add new metric | Required unit of measure. Pick a saved unit or type a new one in the item form. | kg, pieces, bottle |
| Amount | Number input immediately after the metric field. Enter a positive decimal with up to three decimal places. | 0.5 |
| Category | One category per item. Initial choices are `consumable` and `ingredient`. | ingredient |
| Expiration date | Required calendar date. Accept past dates so users can record what's already in the fridge. | 2026-06-14 |

### Choosing or adding a metric

- **Empty list.** If the user has no saved metrics, show a text input labeled **Choose / add new metric**. The user can type any nonblank unit name and continue to **Amount**.
- **Saved metrics.** Open a dropdown with a search field and a selectable chip for each matching unit. Show all saved units when the search is empty. If the user types a nonblank name with no exact match after trimming and ignoring case, show an **Add as new** chip alongside any partial matches. Tapping the chip selects the typed name as the item's unit.
- **Saving the item.** Save a newly typed metric in the background when the item saves, then make it available in every fridge owned by the user. Closing the form or failing to save leaves the metric list as it was.
- **Deleting a metric.** In **Manage metrics**, let the user delete a unit. Remove it from the picker and keep its label and amounts on existing items. When editing one of those items, show the current unit with a **Removed** label and let the user keep it or choose a replacement.

### Expiry highlights

Use the calendar date on the user's device. The warning starts **four days before** the recorded date. An item becomes expired on the **following** calendar day. Always show the date and pair each warning color with text.

| Expiration date relative to today | Inventory treatment | Example if today is June 10 |
| --- | --- | --- |
| Before today | Red warning with **Expired — do not consume** | June 9 or earlier |
| Today | Amber warning with **Expires today** | June 10 |
| 1–4 days ahead, inclusive | Amber warning with **Expires in 1 day** through **Expires in 4 days** | June 11–14 |
| 5 or more days ahead | Standard styling with the expiration date | June 15 or later |

### Inventory flow

```mermaid
flowchart TD
    Open[Open app] --> Session{Valid session?}
    Session -->|Yes| Fridges[My fridges]
    Session -->|No| Login[Sign in]
    Register[Register] --> Login
    Reset[Reset password by email] --> Login
    Login -->|Success| Fridges
    Fridges --> Create[Create a named fridge]
    Fridges --> Select[Select an existing fridge]
    Fridges --> Metrics[Manage metrics]
    Metrics --> MetricActions[Add, rename, or delete a unit]
    Create --> List[View inventory]
    Select --> List
    List --> Add[Add item]
    List --> Edit[Edit item]
    List --> Remove[Remove item]
    Add -->|Save| List
    Edit -->|Save| List
    Remove -->|Confirm| List
```

### Using a metric on an item

```mermaid
flowchart TD
    Form[Choose / add new metric] --> Saved{Any saved metrics?}
    Saved -->|No| Type[Type a unit name]
    Saved -->|Yes| Search[Search metric chips]
    Search --> Select[Choose a saved chip]
    Search -->|No exact match| Add[Tap Add as new]
    Type --> Amount[Enter amount]
    Select --> Amount
    Add --> Amount
    Amount --> Save[Save item and any new metric]
    Save --> Inventory[Show amount and unit]
```

## Technical design

Angular provides the mobile-first interface. NestJS exposes a JSON API under `/api`, authenticates requests, and enforces fridge and metric ownership. PostgreSQL stores the inventory, personal metrics, and authentication records. Serve Angular and the API on the same origin so the browser can use a session cookie.

```mermaid
erDiagram
    direction LR
    app_user ||--o{ fridge : owns
    app_user ||--o{ metric : owns
    fridge ||--o{ item : contains
    metric ||--o{ item : "is used by"
    app_user ||--o{ user_session : opens
    app_user ||--o| password_reset : requests
    app_user {
        uuid id PK
        text email UK
        text password_hash
    }
    fridge {
        uuid id PK
        uuid owner_id FK
        text name
    }
    metric {
        uuid id PK
        uuid owner_id FK
        text label
        timestamptz deleted_at "set when removed from the picker"
    }
    item {
        uuid id PK
        uuid fridge_id FK "references fridge with owner_id"
        uuid owner_id FK "part of both foreign keys"
        text name
        numeric amount
        uuid metric_id FK "references metric with owner_id"
        text category
        date expiration_date
    }
    user_session {
        bytea token_hash PK
        uuid user_id FK
        timestamptz expires_at
    }
    password_reset {
        uuid user_id PK, FK
        bytea token_hash UK
        timestamptz expires_at
    }
```

Each item stores a metric ID. Composite foreign keys enforce that the fridge, item, and metric belong to the same user. Renaming an active metric updates its label on every item that uses it and preserves the amounts. Deleting a metric sets `deleted_at` so existing items can still reference it. Reusing the label later creates a new active metric with its own ID.

### Database setup

During implementation, connect to the maintenance database (`postgres`) with a role that can create databases. Run this statement once, outside a transaction.

```sql
CREATE DATABASE fridge_management;
```

Reconnect to `fridge_management` and run the following schema in one transaction. With `psql`, switch databases using `\connect fridge_management`. [PostgreSQL connection commands](https://www.postgresql.org/docs/current/app-psql.html)

```sql
BEGIN;

CREATE TABLE app_user (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    email text NOT NULL UNIQUE CHECK (email <> '' AND email = lower(btrim(email))),
    password_hash text NOT NULL
);

CREATE TABLE fridge (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_id uuid NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
    name text NOT NULL CHECK (name ~ '[^[:space:]]'),
    UNIQUE (id, owner_id)
);

CREATE TABLE metric (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_id uuid NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
    label text NOT NULL CHECK (label = btrim(label) AND label ~ '[^[:space:]]'),
    deleted_at timestamptz,
    UNIQUE (id, owner_id)
);

CREATE TABLE item (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    fridge_id uuid NOT NULL,
    owner_id uuid NOT NULL,
    name text NOT NULL CHECK (name ~ '[^[:space:]]'),
    amount numeric NOT NULL CHECK (
        amount > 0 AND amount < 'Infinity'::numeric AND amount = round(amount, 3)
    ),
    metric_id uuid NOT NULL,
    category text NOT NULL CHECK (category IN ('consumable', 'ingredient')),
    expiration_date date NOT NULL CHECK (isfinite(expiration_date)),
    FOREIGN KEY (fridge_id, owner_id) REFERENCES fridge(id, owner_id) ON DELETE CASCADE,
    FOREIGN KEY (metric_id, owner_id) REFERENCES metric(id, owner_id)
);

CREATE TABLE user_session (
    token_hash bytea PRIMARY KEY CHECK (octet_length(token_hash) = 32),
    user_id uuid NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
    expires_at timestamptz NOT NULL DEFAULT (CURRENT_TIMESTAMP + INTERVAL '168 hours')
);

CREATE TABLE password_reset (
    user_id uuid PRIMARY KEY REFERENCES app_user(id) ON DELETE CASCADE,
    token_hash bytea NOT NULL UNIQUE CHECK (octet_length(token_hash) = 32),
    expires_at timestamptz NOT NULL DEFAULT (CURRENT_TIMESTAMP + INTERVAL '1 hour')
);

CREATE INDEX fridge_owner_idx ON fridge (owner_id);
CREATE UNIQUE INDEX metric_owner_active_label_idx ON metric (owner_id, lower(label))
    WHERE deleted_at IS NULL;
CREATE INDEX item_fridge_expiry_idx ON item (fridge_id, expiration_date, id);
CREATE INDEX item_metric_idx ON item (metric_id, owner_id);
CREATE INDEX user_session_user_idx ON user_session (user_id);

COMMIT;
```

### Implementation steps

1. **Connect NestJS to PostgreSQL.** Use the schema above as the initial migration. Create modules for authentication, fridges, metrics, and items. Apply a global validation pipe to incoming requests. Validate email format, required fields, positive amounts, category values, and real calendar dates. Use `YYYY-MM-DD` strings for expiration dates across the API. [NestJS request validation](https://docs.nestjs.com/techniques/validation)
2. **Implement registration and sessions.** Normalize email addresses before lookup and hash passwords with Argon2id. Create the account and its starter metrics in one transaction. On successful login, generate a random 32-byte session token, store its SHA-256 digest in `user_session`, and send the token in an `HttpOnly`, `Secure`, `SameSite=Lax` cookie with a seven-day lifetime. On each protected request, look up the digest and require `expires_at > now()`. Keep the original deadline across requests. On logout, delete the session and clear the cookie. Protect state-changing cookie requests against CSRF.
3. **Implement password recovery.** Return the same acknowledgement for every reset request. For a registered email, generate a random token, replace that user's stored reset digest, and email a one-hour link. When the user submits a new password, consume the valid token, update the password hash, and revoke the user's sessions in one transaction. Rate-limit login and recovery requests.
4. **Implement the metric endpoints.** Derive the owner from the authenticated session. List and rename only active metrics owned by that user. Trim labels, reject blanks, and return `409` for an explicit add or rename that duplicates an active label for that user, ignoring case. On delete, set `deleted_at` if it is null and return `204`, including for repeated deletes by the owner. Return `404` for IDs unavailable to the user.
5. **Implement the fridge and item endpoints.** Scope fridge and item queries by the authenticated owner. When assigning a saved metric, check that it is active and lock its row in the same transaction as the item save so a concurrent deletion cannot invalidate the assignment. When the request supplies a new label, create the metric and save the item in one transaction. If a concurrent request already saved the same active label, reuse that metric. Return `401` for an invalid session and `404` when a requested fridge, item, or metric is unavailable to the user. Order inventory by `expiration_date, id` and include the metric details even if the metric was removed.
6. **Build the Angular screens.** Provide registration, login, password recovery, fridge creation and selection, a separate metrics screen, and inventory. Use the same item form for add and edit. Build the metric dropdown with a labeled search input and single-select chips that support taps and keyboard selection. Place a number input (`type="number"`, `step="0.001"`) labeled **Amount** directly after the metric picker. Keep form values when changing the metric or retrying a failed save. Use a single-column inventory on phones with visible add, edit, and remove controls. Confirm removal using the item's name. [Angular reactive forms](https://angular.dev/guide/forms/reactive-forms)
7. **Apply the expiry rules in the inventory view.** Compare calendar dates at day precision to avoid timezone or daylight-saving shifts. Derive warnings when rendering, after edits, at local midnight, and when the app returns to the foreground. Use the same rule and labels at every screen size.

### API routes

All paths below are relative to `/api`. Item requests use `name`, `amount`, `category`, and `expirationDate` alongside either `metricId` for a saved unit or `newMetricLabel` for typed input. On creation exactly one metric field is required. On an update, omit both fields to keep the current unit, including a removed unit. Reject requests that supply both fields. Item responses include a `metric` object with `id`, `label`, and `deletedAt` (null for active metrics).

| Method and path | Behavior |
| --- | --- |
| `POST /auth/register`, `POST /auth/login` | Create an account or establish a session using email and password. |
| `GET /auth/me`, `POST /auth/logout` | Restore the signed-in view on reload or end the current session. |
| `POST /auth/forgot-password`, `POST /auth/reset-password` | Request a reset email or submit the token and new password. |
| `GET /fridges`, `POST /fridges` | List the signed-in user's fridges or create one from a name. |
| `GET /metrics`, `POST /metrics` | List the signed-in user's active metrics or create one from a label in **Manage metrics**. |
| `PATCH /metrics/:metricId`, `DELETE /metrics/:metricId` | Rename or delete a metric owned by the signed-in user. |
| `GET /fridges/:fridgeId/items`, `POST /fridges/:fridgeId/items` | List items or add one batch to the selected fridge. |
| `PATCH /fridges/:fridgeId/items/:itemId`, `DELETE /fridges/:fridgeId/items/:itemId` | Update the supplied fields or remove the selected item. |

## Acceptance checks

- **Returning user.** Sign in, close the browser, and reopen it six days later. The inventory is accessible. At exactly 168 hours after login, the next protected request requires sign-in.
- **Recovery.** Request two reset links. Only the newer one works, once, within one hour. After reset, the new password works and a previously signed-in browser must authenticate again.
- **Fridge isolation.** Create fridges for two users. With the first user's session, direct requests to list, add, edit, or remove items in the second user's fridge return `404`. An item ID from a different fridge also returns `404` under the wrong fridge path.
- **Item lifecycle.** In an empty fridge, add two batches of the same ingredient with different dates. Edit one batch's name, amount, metric, category, and date, then reload. Verify both batches independently and remove one. Reject a zero amount or missing expiration date with a field error.
- **Metric picker with saved units.** Verify the starter units appear as chips. Search for “KG” and tap the existing “kg” chip. Search for “bottle” and tap **Add as new**. Enter the amount in the next field and save. Verify that “bottle” is selectable in a second fridge.
- **Metric picker with no saved units.** Delete all saved units, open a new item form, type “bunch”, enter an amount, and save. Verify the unit now appears in **Manage metrics** and the picker. Repeat with a different label, then cancel or submit an invalid amount. The new label does not appear in the saved list.
- **Metric management.** Rename “bottle” to “bottles” and verify the items using it display the new label with their original amounts. Delete it and verify it disappears from the picker, remains visible on those items, and can be kept when editing another field. Add “bottles” again and verify it has a new ID and the original items still reference the old ID. A duplicate active label submitted in **Manage metrics** returns `409` even when the case differs. Another user can use the same label and receives `404` when attempting to rename, delete, or assign the first user's metric.
- **Date boundaries.** With the device date set to June 10, enter June 9, 10, 11, 14, and 15 and verify each against the expiry table. Keep the list open past midnight and confirm June 10 becomes expired. Edit its date to June 16 and confirm the warning clears.
- **Mobile use.** At a 320 CSS-pixel viewport width, complete login, fridge creation, and item entry, editing, and removal without horizontal scrolling. Every expiry warning remains understandable with color disabled.

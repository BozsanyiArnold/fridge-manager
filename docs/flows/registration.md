# Registration

A visitor creates an account with an email address and password, then signs in separately. Registration also creates five personal units. The first release skips email verification, so the address remains unverified.

## From the landing page to sign-in

1. At `/landing`, show a fridge illustration, the headline “What’s in your fridge?” and a short explanation of expiry tracking. Use a prominent Material UI **Sign up** button linking to `/signup` and a secondary **Sign in** link. Stack the layout on narrow screens.
2. On `/signup`, use a React form with Material UI TextFields labelled **Email** and **Password**. Set autocomplete to `email` and `new-password`. Mask the password by default, provide an accessible visibility toggle and allow paste and password managers.
3. Display password requirements before submission. Associate errors with their fields, focus the first invalid field and announce submission feedback. Disable **Create account** while the request is pending. Re-enable it on failure.
4. After a successful response, clear the password and navigate to `/login` with the message “Account created. Sign in to continue.” Keep the email in memory for prefilling. Only successful login creates a session.

## Request and validation

Send one HTTPS request from the configured frontend origin to `POST /api/auth/registration` with `Content-Type: application/json`. Use a Vite proxy to NestJS during development. HTTPS protects the password in transit. Send it directly in the JSON body and hash it in NestJS. Keep credentials out of URLs, browser storage, logs, traces and analytics. Only NestJS holds the Neon connection string.

```json
{
  "email": "alex@example.com",
  "password": "<password entered by the user>"
}
```

React provides immediate feedback. NestJS independently enforces the following rules before writing to Neon.

- Accept only a JSON object with two required string fields. Reject unknown fields and requests from unexpected browser origins. Limit the body to 16 KiB.
- Trim and lowercase the email before validating its format and checking uniqueness. Use the same normalization on login and password recovery.
- Accept 15–128 Unicode code points, including spaces. Require at least one uppercase letter, lowercase letter, decimal digit and punctuation mark or symbol. Spaces do not count as special characters. Preserve the password exactly. Reject common or compromised passwords using a local blocklist.
- Rate-limit registration by client IP and normalized email before expensive hashing. Apply the same limits to new and existing addresses.

### Why the minimum is 15 characters

Fridge Manager uses a password as the sole sign-in factor. [NIST SP 800-63B-4, section 3.1.1.2](https://pages.nist.gov/800-63-4/sp800-63b.html#passwordver) specifies a minimum of 15 characters for this setup. The team considers 10 characters sufficient for this app. Both the signup form and the API currently enforce 15.

## How NestJS creates the account

Hash the password with Argon2id using a library-generated random salt. Start with 19 MiB memory, two iterations and parallelism one. Store the encoded hash including its salt and parameters in `app_user.password_hash`. Hash before opening the transaction to keep the database connection free during hashing.

Use one database connection and parameterized queries for the entire transaction.

1. Begin a transaction. Insert the normalized email and encoded hash into `app_user` with `ON CONFLICT (email) DO NOTHING RETURNING id`. The unique constraint handles concurrent submissions.
2. If the insert returns a UUID, use it as `metric.owner_id` to insert **g, kg, mL, L, pieces**. If the email already exists, skip this step so the existing account and its units stay intact.
3. Commit before responding. Roll back on failure and release the connection in all cases. Registration creates no fridge, membership, session or JWT.

## Response handling

| HTTP status | Frontend behavior |
| --- | --- |
| 201 Created | Go to sign-in after the new account and units commit. |
| 409 Conflict | Show “This email is already registered” with sign-in and password recovery links. This reveals account existence. |
| 400 Bad Request | Show field errors without echoing the password. |
| 429 Too Many Requests | Show when the user can retry using Retry-After. |
| Network error or server failure | Show a retry option. If the outcome is uncertain, also offer sign-in because the transaction may have committed. |

## Acceptance checks

- Register with mixed-case email and surrounding spaces. Verify one normalized account, an Argon2id hash that verifies the original password, five units and no session cookie.
- Submit two concurrent requests for the same normalized email. Expect one creation and one conflict, with a single set of units.
- Force a unit insert failure and verify the account rolls back. Retry successfully.
- Bypass browser validation and test malformed input, short passwords, extra fields and throttling. Verify credentials stay out of responses and logs.
- Complete the flow by keyboard at 320 CSS pixels wide. Verify that sign-in starts the seven-day session and background requests leave its deadline unchanged.

Security references include the [OWASP Authentication Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html) and [OWASP Password Storage Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html).

## Registration deployment

The API allows ten attempts per minute per client IP and separately per normalized valid email. Counters live in each API process. The IP limit returns `Retry-After` in seconds and the named email limit returns `Retry-After-email`. A validation failure can include `fields.email` and `fields.password` as display strings.

Vite forwards the client address. For local development with a loopback-only proxy, set `TRUSTED_PROXIES=loopback` in the root `.env.local` and restart Nest. In deployment, set this to a comma-separated list of trusted proxy IPs or CIDRs only. Ensure the proxy appends or overwrites the forwarded address. Leave it unset for direct connections.

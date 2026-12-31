# Sign-in and sessions

## Configuration

Cloud Run loads DATABASE_URL and JWT_SECRET from pinned Secret Manager versions at instance startup. See [runtime setup and rotation](../../backend/README.md#cloud-run-runtime-secrets).

Set DATABASE_URL and JWT_SECRET in the repository root .env.local or supply them to Nest through the environment. Generate a separate signing key per environment with `openssl rand -hex 48`. Keep it stable across API instances and restarts. A missing key or one shorter than 32 characters disables authentication with 503. Changing it invalidates issued tokens.

Use http://localhost:5173 for local development. Set APP_ORIGIN to the exact browser origin when deploying and serve the frontend and API on the same origin or sibling HTTPS subdomains. For a separate API origin, set VITE_API_BASE_URL before building the frontend. See [proxy configuration](registration.md#registration-deployment) for client IP throttling.

## Firebase Hosting

Live sign-in uses relative /api paths. Hosting forwards only the cookie named `__session` to Cloud Run. Keep it host-only, Secure, HttpOnly, SameSite=Lax and scoped to /. Old `__Host-fridge` cookies are ignored. Sign in again after migration. Keep the exact APP_ORIGIN check for writes and prevent caching of personalized responses.

## Browser flow

Opening / always redirects to /landing without a session check, including for returning users. Sign-in opens /dashboard. Opening /dashboard or /fridges/:fridgeId restores the session. Old /fridges bookmarks redirect to /dashboard. Direct links to /landing, /signup and /login remain public. Signup passes the normalized email in React memory to the next login form. Preserve the password exactly as typed and allow password managers.

- POST /api/auth/login with the configured frontend Origin header and JSON email and password. Normalize the email, apply IP and email throttling, and verify Argon2id. Return 401 for incorrect credentials and 429 for throttled requests. Success returns 200 with only the email and sets a persistent host-only Secure, HttpOnly, SameSite=Lax cookie. Never store the JWT in JavaScript storage.
- GET /api/auth/me returns 200 with the account email for a valid signed token and matching live session. On either protected page, a 401 sends the visitor to /login. Network failures allow retry by reloading. The current My fridges view displays the signed-in email and a sign-out button.
- Send X-User-Activity: 1 only for deliberate authenticated actions. Update the session deadline to 168 hours from the action and reissue the signed cookie. Selecting a fridge marks the initial session check as activity. Inventory writes also renew the session. Reloading, tab focus, history restoration and automatic inventory reads leave the deadline unchanged.
- POST /api/auth/logout with the same browser origin deletes the current session and clears its cookie with 204. Other devices stay signed in. If the session has already expired, treat 401 as signed out. Keep the retry option on network failure.

Test with the isolated database via `npm run test:cov`. For a manual check, sign in, reload /dashboard, sign out and revisit /dashboard. The last visit should redirect to /login.

Sign-in and email throttling accept previously registered addresses using the original email format, including addresses such as `alex@example-.com`. New registrations still reject trailing domain hyphens. Leaving a pending login or signup page cancels its redirect and email handoff. The server may still finish the request.

Returning to a visible tab checks the account in the background without renewing the deadline. Keep the current screen and drafts visible during the check. A 401 redirects to sign-in. Clear the previous view when the account changes and ignore superseded responses.

# Cosy Corner Guest House

A React and TanStack Start website for the guesthouse in Hlalanikahle, eMalahleni. It includes real room photos, a pool and grounds page, GPS directions, WhatsApp booking requests and the Lindo AI concierge.

## Local setup

Use Node.js 22 or newer.

```sh
npm ci
cp .env.example .env
npm run dev
```

The map embeds existing GPS coordinates and does not need an API key. Keep the pin unchanged unless the owner requests a correction.

## Booking flow

The guest fills in the form, reviews a clean request, opens WhatsApp and presses Send. Opening WhatsApp alone does not deliver the request. The owner checks availability, explains room arrangements for groups, provides the final price and payment instructions, and confirms the booking manually after payment.

The 3 and 4+ guest options are intentional. Each room holds at most two guests; larger groups need arrangements with the owner. Night and full day bookings require a later departure date. Day, short and pool visits can use the same date. Dates use South African time.

Breakfast is R70 or R90 per person. Hot chocolate costs an additional R11 per serving. There is no automatic quote, charge or payment processing.

Lindo collects details in chat. Prepare Booking Summary extracts the guest-provided fields, validates them and displays the summary inside the chat. Missing details and corrections are handled in the same conversation. The guest reviews it before opening WhatsApp. The standalone booking form remains available. The chat hands off only server-validated booking details or a server-formatted summary. The guest sends the request through the official WhatsApp link after reviewing it.

## Chat deployment

Apply the migration before deploying the updated function:

```sh
supabase db push
supabase functions deploy thandi-chat
```

Set server secrets in the target Supabase project:

* `LOVABLE_API_KEY`: AI gateway key.
* `CHAT_ALLOWED_ORIGINS`: comma-separated exact live origins, such as `https://your-domain.co.za`. Add localhost only for local development.
* `CHAT_CONVERSATION_SIGNING_KEY`: a dedicated 32-byte random secret encoded as 64 hex characters. Generate it with `openssl rand -hex 32` and set it in the Edge Function environment. Keep it separate from the rate-limit salt and client configuration. Set it before releasing the matching frontend and function. Rotating it invalidates active chat state.
* `CHAT_RATE_LIMIT_SALT`: a long random server-only value used to hash network identifiers.
* Supabase supplies `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` to hosted functions. Never put the service role key or other server secrets in VITE variables.

The database RPC permits 12 requests per network identifier per ten-minute window and 100 requests total per UTC day. The global count includes blocked attempts and is a conservative cost guard, not a guaranteed currency spend limit. It resets at midnight UTC. Tune both limits to the owner's traffic and budget.

Confirm that the platform overwrites `x-forwarded-for` at its trusted ingress. Per-network limiting is weaker if that header can be forged; the global quota still applies. Origin checks limit browser access but are not authentication and do not stop direct scripted requests. For higher traffic or active abuse, add a verified bot challenge and provider-level spending controls.

The browser sends only the newest guest message and an optional server-signed conversation token. The function verifies an origin-bound HMAC-SHA-256 signature before using prior turns. State expires 30 minutes after the last successful turn and retains up to 11 recent exchanges, subject to the byte limit. The page keeps the token in memory. The token is signed and can contain guest text, so treat it as sensitive and keep it out of logs. The function does not store transcripts. Stateless tokens can be replayed until expiration, and each valid request still goes through the existing quota checks.

Requests reject browser-authored role/history fields, invalid JSON, bodies over 24 KB and individual messages over 2,000 characters. The AI request has a 20-second timeout and a 900-token output cap. Missing quota or signing configuration fails closed and the guest can still use WhatsApp. The new website and function use a different request format from the previous version. Release them together after review and verify a fresh browser session.

## Checks

```sh
npm test
npm run build
npm run typecheck
```

GitHub Actions runs these checks on pushes and pull requests and checks the Deno edge function. Docker is not required. Unit tests cover booking rules, group requests, WhatsApp encoding and chat validation. These are not a substitute for real device and deployed service checks.

## Before release

1. Apply the migration and configure the origins and server secrets before deploying the function.
2. Review the privacy notice with the owner and confirm the provider terms and actual correspondence retention practices. The notice is not a claim of full legal compliance.
3. Verify the live booking link on Android and iPhone, including pressing Send and owner receipt.
4. Verify successful chat, invalid requests, limits and a simulated AI outage in the target Supabase project.
5. Confirm business facts and review attribution with the owner. Testimonials mentioning unavailable treatments have been removed rather than rewritten.
6. Publish the website and verify the pool and privacy routes. The former treatments page is now `/pool`.

## Owner dashboard prototype

Run the development server with Node.js 22 or newer from the feature branch:

```sh
git fetch origin feature/owner-dashboard
git switch --track origin/feature/owner-dashboard
npm ci
npm run dev
```

Open `/admin` at the URL printed by Vite (normally `http://localhost:5173/admin`). The dashboard starts with fictional guests and reservations relative to the current South African date. It is available in development mode and all edits reset when the page refreshes. Use fictional information only.

Full Day & Night runs for 24 hours from the selected arrival time. Reception hours are informational and independent of package schedules. Checking out or cancelling releases the room for new reservations. Payment entries track total amounts received. Cancellation fees, refunds and transaction histories are outside this prototype. Reports group booked, collected and outstanding amounts by arrival date and exclude cancellations.

Run `npm test`, `npm run typecheck` and `npm run build` to verify changes.

### Connected owner dashboard test

The development route can also use a separate Supabase test project. Leave both owner test variables unset to use the in-memory demo. Keep fictional data in both modes.

1. In a dedicated test project, run the SQL in `supabase/migrations/20261203043839_owner_dashboard_workspace.sql` as the project administrator. Disable public and anonymous sign-ups.
2. Create a test owner in **Authentication → Users** with a test email and password. In the test project's SQL editor, provision that user's workspace with its Auth user UUID:

   ```sql
   insert into public.owner_dashboard_workspace (owner_id)
   values ('REPLACE_WITH_TEST_OWNER_AUTH_UUID');
   ```

3. Set these in `.env.local` and use the test project's **publishable** key:

   ```dotenv
   VITE_OWNER_TEST_SUPABASE_URL=https://YOUR_TEST_PROJECT.supabase.co
   VITE_OWNER_TEST_SUPABASE_PUBLISHABLE_KEY=sb_publishable_REPLACE_ME
   ```

4. Restart `npm run dev` and open `/admin` at the localhost URL Vite prints. Sign in as the test owner, add a demo guest, and create a reservation. Record a payment, then reload to verify the reservation and balance persisted.

The test workspace starts empty. Supabase verifies the owner session, and the workspace policies restrict access to the provisioned owner UUID. Saves use a revision check so an older browser tab cannot overwrite a newer save. The database records signed payment changes with timestamps, including corrections. The current dashboard report still groups displayed totals by arrival date.

## Netlify deployment

The root `netlify.toml` defines the Bun build command, Node.js 24 and the Nitro `netlify` preset. The Netlify preset writes public assets to `dist` and generates the server-rendering function in `.netlify/functions-internal`. Publish `dist`; publishing only `dist/client` does not match this adapter's output. No single-page-app catch-all redirect is needed because the generated function handles page requests.

If a deploy fails during dependency installation, inspect the log after `Installing dependencies` for the actual package-manager error. A log ending at that line does not identify a failed dependency or build error.

## Lovable sync and Vercel deployment

The production website is deployed from GitHub `main` to Vercel. Lovable's project editor also syncs the connected `main` branch, but incoming GitHub commits do not automatically deploy the Lovable Cloud/Supabase Edge Function or apply database migrations. Check the Lovable Git sync status before making editor changes, and deploy/test `thandi-chat` separately before relying on new concierge behavior.

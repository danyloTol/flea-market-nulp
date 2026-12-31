# FleaMarket NULP

FleaMarket NULP is a student marketplace for Lviv Polytechnic National University. Students can list items for sale or give them away, search the catalog, and contact sellers directly.

## v1.0 release candidate

The portfolio branch extends the university beta (`v0.1.0-beta.1`) with seller profiles, favorites, account recovery, session revocation, listing moderation and managed media cleanup. The previous university deployment is recorded in Git at commit `0a6521d`. The production service is upgraded in place.

### Deployment checklist

1. Use a dedicated PostgreSQL database and Cloudinary folder. Configure secrets from `server/.env.example` outside Git. Run `npm ci`, `npx prisma generate`, `npm run build`, `npx prisma migrate deploy`, then `npx prisma db seed` from `server`. Start with `npm start`.
2. Set `NODE_ENV=production` and `APP_ORIGIN` to the exact HTTPS frontend origin. Set `API_ORIGIN` for Swagger on a separate API host. Configure `TRUSTED_PROXIES` only for verified proxy IPs/CIDRs. Confirm independent visitors have separate limits.
3. The existing Render service at `https://flea-market-nulp-api.onrender.com` is reused. Before merging to `main`, coordinate automatic deployments, back up the previous database and verify the Render database, secrets and media folder. Deploy the API with migrations before switching the client. Preserve the API rewrite before the SPA fallback. Build `client` with `npm ci` and `npm run build`, publish `dist` and leave `VITE_API_BASE_URL` unset.
4. Check the deployed frontend with `node scripts/check-deploy.mjs https://your-frontend.example`. Verify mobile navigation, login, session renewal, photo upload, listing visibility across accounts and logout. Use a verified sender to test recovery with a second recipient.
5. Run both test suites and browser tests before tagging. Do not point preview builds at the university database.

### API limits

JSON bodies are limited to 32 KiB. Each upload accepts one image under 5 MiB. Per IP and route, the 15-minute limits are 5 registrations, 20 login attempts, password changes or reports, and 60 avatar or listing uploads. Counters are in memory per server process. Origin checks apply to browser writes. Native clients without an Origin still require normal authentication.

### What you can do

- Browse, search, and filter the catalog without signing in.
- Open a listing by its direct link to see photos, price, location, and the seller’s available contact details.
- Sign in and publish a listing with a category, location, price, and up to three photos.
- View your active and sold listings in your profile, mark an item as sold, or delete your own listing.

Sold items remain in the seller’s profile and disappear from the active catalog.

## Account recovery

Apply the migrations in `server` with `npx prisma migrate deploy`. Set `APP_ORIGIN` to the frontend origin (HTTPS in production), `RESEND_API_KEY` to a server-only sending key and `RESEND_FROM` to the sender address. Restart the API. For local testing, use `http://localhost:5173` and `onboarding@resend.dev` with your own Resend account email. Verify a sending domain before using other recipients. Disable email link tracking for reset links.

Open “Забули пароль?” on the login page. Only the latest issued link works for 15 minutes. Opening it does not consume it. After a successful reset, sign in again. Existing sessions are revoked. Password changes and bans invalidate pending links.

Delivery runs in the API process after the generic 202 response, without a durable queue. Requests are limited per process to 3 per email and 20 per IP per 15 minutes, with a 60-second per-account cooldown in PostgreSQL. Reset attempts are limited to 30 per IP per 15 minutes. Check proxy addressing before deployment and use a shared limiter for multiple instances.

## Cloudinary cleanup

Run `npx prisma migrate deploy` in `server` before starting this version. Use a dedicated database and Cloudinary folder per environment. Do not copy production media records into another environment with matching Cloudinary credentials and folder.

Each new upload reserves a random public ID in PostgreSQL before contacting Cloudinary. A listing accepts new URLs only from the seller's own unused listing uploads for 24 hours. Existing photos can be kept or reordered. Saving the listing and linking its photos happen in one transaction.

Replacing an avatar, removing a photo or deleting a listing or account detaches the corresponding records. Hiding a listing or marking it sold keeps the photos. Files uploaded before this migration are outside automatic cleanup.

The API checks up to 20 detached assets at startup, after successful PUT, PATCH or DELETE requests and every 30 minutes while running. Abandoned uploads become eligible after 24 hours. A failed deletion becomes eligible for retry after 10 minutes. Cleanup only processes records matching the configured cloud and folder. It never scans Cloudinary for files.

## Content moderation

Apply migrations with `npx prisma migrate deploy` from `server` before starting the updated API. The migration includes a partial unique index that allows one pending report per reporter and listing.

Signed-in users can report another seller's active listing. Moderators can dismiss a report, hide a listing with a reason or restore it. They cannot resolve their own reports or moderate their own listings. Hiding closes pending reports for that listing and preserves its sale status. The owner can see the reason and delete the listing. Public views and favorites exclude hidden listings.

The moderation history records listing decisions, bans, unbans and account deletions. Banning an account requires a reason.

## Catalog and listing details

Run `npx prisma migrate deploy` from `server/` against the portfolio database before starting the new API. Migration `20261229190000_add_product_condition` leaves existing listings unclassified. Owners can choose new, used or unspecified when creating or editing a listing.

Sort by price or publication date in either direction. Listing links preserve the source page, filters and sorting when navigating back in the app. Details include a swipeable full-screen gallery, sharing and up to four other active listings in the same category.

## Public sellers

Open a seller from a listing or visit `/users/:id`. The public API (`GET /api/users/:id?page=1&sort=newest`) returns basic profile information and 12 active listings per page. Use `sort=asc` or `sort=desc` for price order. Blocked and missing sellers both return 404.

## Account settings (portfolio branch)

Apply the `20261228150000_add_profile_settings` migration before starting the updated API. Open the settings tab in your profile to edit your name, institute, Telegram, contact visibility, avatar and password. Email and Telegram are public on listing details by default. Catalog and favorites summaries omit both contacts.

Changing the password revokes all sessions, including the current one. Account deletion requires the current password and permanently removes the account, its listings, saved items and sessions.

## Editing listings

Owners can open `/product/:id/edit` from their profile. The editor sends only changed fields to `PATCH /api/products/:id` and skips the request if nothing changed. Status changes use a separate endpoint.

Keep, remove or reorder up to three photos. The first photo is the cover. Only new files are uploaded. If saving fails, retry in the same form to reuse completed uploads.

## Favorites (portfolio branch)

Sign in and select the heart on a listing to save it to your account. Open
**Обране** in the navigation bar (`/favorites`) to see saved items, newest
first, 12 per page. Select the heart again to remove an item. Sold listings
remain marked **Продано**. A seller ban hides their listings until the ban
is lifted. Deleting a listing or account removes its related favorites.

For an existing development database, follow step 3 below before starting
the updated server. The `20261223170000_add_favorites` migration adds an empty
table without modifying existing listings. The composite primary key prevents
duplicate saves for the same account and listing.

## Local development

These instructions target the portfolio branch. Use Node.js 24 or newer, npm
and a development PostgreSQL database separate from the university deployment.

1. Run `npm ci` in both `server/` and `client/`.
2. If you do not already have `server/.env`, copy `server/.env.example` to it.
   Configure `DATABASE_URL` and a private, stable `JWT_SECRET`. For photo uploads,
   set the Cloudinary cloud name, API key, API secret and folder on the server.
3. In `server/`, check the database target, then run:

   ```bash
   npx prisma generate
   npx prisma migrate deploy
   npx prisma migrate status
   npx prisma db seed
   ```

4. Run `npm run dev` in each directory in separate terminals. Open the URL printed
   by Vite. A request to `/api/health` should return `{"status":"ok","message":"FleaMarket NULP Server is running!"}`.

### Catalog data and migration

The catalog directory migration adds 64 meeting places and upserts 14 categories.
It moves listings from the former `free` category to `other` without changing prices.
Zero price identifies free items. Existing location strings remain filterable while
visible listings use them. New locations must match a directory name exactly.
The [campus directory](https://lpnu.ua/adresy-korpusiv) and
[residence list](https://lpnu.ua/studentske-mistechko/poselennia-v-hurtozhytky/vartist-prozhyvannia)
are the reference sources. Review names before updating the directory.

### Choosing a seed

The default `npx prisma db seed` creates missing categories and updates their names
by slug. It does not create accounts or listings.

To populate a demo catalog, verify that `DATABASE_URL` targets a development
database. From `server/`, run:

```bash
npm run seed:demo -- --confirm-demo
```

The demo seed adds a seller, missing categories and ten sample listings in one
transaction. It skips existing fixture IDs, preserves edited and sold listings,
and restores deleted fixtures on the next run. Older demo rows with different
IDs can coexist with these fixtures. Register your own account to test sign-in.

The command refuses to run without confirmation or when `NODE_ENV=production`.
It cannot detect a production database from its URL. Never point it at live data.

## Session management

The client keeps a 15-minute access JWT in memory. On reload it exchanges an
HttpOnly refresh cookie for a new JWT and loads the profile from `/api/auth/me`.
Each refresh replaces the previous cookie without extending the original 14-day
deadline. Signing out revokes the current session. Other devices stay signed in.

Serve the client and API through the same origin. In production use HTTPS and
set `NODE_ENV=production` on the server to enable Secure cookies. When upgrading
from the beta, sign in again. Beta tokens have no session ID and are rejected.

See [the API guide](FRONTEND_API.md) for request examples and browser checks.

## Interactive API documentation

Start the backend with `npm run dev` from `server/`. With the default port, open
[Swagger UI](http://localhost:5000/api/docs/) or download the
[OpenAPI 3.0.3 JSON](http://localhost:5000/api/openapi.json).
If you change `PORT`, use that port in both links.

**Try it out sends real requests.** Use a development database and test accounts.
Uploads use the configured Cloudinary account. Deleting a user also removes
their listings and sessions.

1. Run `GET /health` to check Express, then `GET /categories` to read the database.
2. Run `POST /auth/login` with a test account. Copy the response's `token` into
   **Authorize → bearerAuth** without the `Bearer` prefix.
3. Run `GET /auth/me` or `GET /products/mine`. Moderation requires a moderator account.
4. The browser sends the HttpOnly refresh cookie automatically on the same origin.
   After `POST /auth/refresh`, replace the bearer token in **Authorize**.
   To finish, run `POST /auth/logout` and clear the bearer token in **Authorize**.

## Tech stack

- **Frontend:** React, TypeScript, Vite, Tailwind CSS
- **Backend:** Node.js, Express, Prisma
- **Database:** PostgreSQL
- **Photo storage:** Cloudinary

## Release checks

The pull request workflow runs both Node suites, frontend lint and build, a headless
browser check, and PostgreSQL migration, seed and ownership checks against an
ephemeral database. No production credentials are needed. It does not send email
or upload files. Verify those integrations separately before tagging a release.

## Server checks

Run `npm test` from `server/` with Node.js 24 or newer and installed dependencies.
This builds the server and tests the Express routes with in-memory persistence.
It does not apply migrations or exercise PostgreSQL concurrency. The separate
`npm run test:seed` command requires a disposable PostgreSQL database configured
through `TEST_DATABASE_URL`.

For an integration check against a running test API, set `TEST_API_URL` to its origin
and run `node tests/product-ownership.mjs` from `server/`. This creates two accounts.
The optional `node tests/auth-upload.mjs` creates another account and uploads an
image to Cloudinary. Use disposable data and a separate media folder.

Run `npm run test:coverage` separately in each package. Node reports only modules
loaded by the tests. Client coverage excludes React views, and the server report
covers loaded compiled modules under `dist`. Browser and database checks are separate.

## Frontend checks

The home page has a search box, a category carousel, recent listings and free items.
The catalog at `/catalog` keeps search, filters, sort and pagination in the URL.
On mobile, filters open in a drawer. Sign out from Profile → Settings → Current session.

Run from `client`:

```bash
npm run build
npm run lint -- --deny-warnings
npm test
npm run test:browser
```

Browser tests use the production build and controlled API responses. Build first.
The backend is not required. Chrome or Edge must be installed, or its executable
path supplied through `CHROME_BIN`.

Local `/api` requests are proxied to `http://127.0.0.1:5000`; `API_PORT` can override
the backend port. Leave `VITE_API_BASE_URL` empty for the same-origin proxy.
A cross-origin URL alone does not configure credentialed CORS or cookie delivery.
Existing Vercel rewrites cover the API and SPA routes,
including direct navigation and refresh at `/catalog`.

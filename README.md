# FleaMarket NULP

FleaMarket NULP is a student marketplace for Lviv Polytechnic National University. Students can list items for sale or give them away, search the catalog, and contact sellers directly.

## Beta release

**Version `v0.1.0-beta.1`** is the first beta release of the marketplace. It covers the core listing workflow from publishing an item with photos to marking it as sold.

### What you can do

- Browse, search, and filter the catalog without signing in.
- Open a listing by its direct link to see photos, price, location, and the seller’s available contact details.
- Sign in and publish a listing with a category, location, price, and up to three photos.
- View your active and sold listings in your profile, mark an item as sold, or delete your own listing.

Sold items remain in the seller’s profile and disappear from the active catalog.

## Session management (portfolio branch, after the beta)

The client keeps a 15-minute access JWT in memory. On reload it exchanges an
HttpOnly refresh cookie for a new JWT and loads the profile from `/api/auth/me`.
Each refresh replaces the previous cookie without extending the original 14-day
deadline. Signing out revokes the current session. Other devices stay signed in.

### Upgrade from the beta

1. Use the portfolio PostgreSQL database for `DATABASE_URL` in `server/.env`.
   Set a private `JWT_SECRET` and keep it stable across restarts.
2. From `server/`, run `npx prisma generate`, `npx prisma migrate deploy` and
   `npx prisma migrate status` before starting the new server.
3. Serve the client and API through the same origin. In production use HTTPS
   and set `NODE_ENV=production` on the server to enable Secure cookies.
4. Sign in again. Beta tokens have no session ID and are rejected.

See [the API guide](FRONTEND_API.md) for request examples and browser checks.

## Tech stack

- **Frontend:** React, TypeScript, Vite, Tailwind CSS
- **Backend:** Node.js, Express, Prisma
- **Database:** PostgreSQL
- **Photo storage:** Cloudinary

## Server checks

Run `npm test` from `server/` with Node.js 24 or newer and installed dependencies.
This builds the server and tests the Express routes with in-memory persistence.
It does not apply migrations or exercise PostgreSQL concurrency.

## Frontend checks

The catalog has its own page at `/catalog`. Both the home page and catalog use
the shared product catalog component, including API search, filters, pagination,
responsive layouts, and dark mode. Query parameters survive page refreshes.

Run from `client`:

```bash
npm run build
npm run lint
npm test
npm run test:browser
```

Browser tests use the production build and controlled API responses. Build first;
the backend is not required. Chrome or Edge must be installed, or its executable
path supplied through `CHROME_BIN`.

Local `/api` requests are proxied to `http://127.0.0.1:5000`; `API_PORT` can override
the backend port. Leave `VITE_API_BASE_URL` empty for the same-origin proxy.
A cross-origin URL alone does not configure credentialed CORS or cookie delivery.
Existing Vercel rewrites cover the API and SPA routes,
including direct navigation and refresh at `/catalog`.

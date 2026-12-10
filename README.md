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

### Known limitation

Session restoration is still being finalized. If a protected action fails after refreshing the page, sign out and sign in again.

## Tech stack

- **Frontend:** React, TypeScript, Vite, Tailwind CSS
- **Backend:** Node.js, Express, Prisma
- **Database:** PostgreSQL
- **Photo storage:** Cloudinary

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
the backend port. For a separate deployment API, set `VITE_API_BASE_URL` as shown
in `client/.env.example`. Existing Vercel rewrites cover the API and SPA routes,
including direct navigation and refresh at `/catalog`.

# Jules For Her

The Jules For Her storefront and boutique admin run on Vite, React, TypeScript, TanStack Router, TanStack Query, and Tailwind CSS. Supabase handles the database and admin authentication.

## Run locally

```powershell
npm.cmd install
npm.cmd run dev
```

For a production build, run `npm.cmd run build`. The built files live in `dist/`. The included `_redirects` file configures Netlify to serve the app for direct links. Other static hosts need an equivalent fallback to `index.html`.

## Supabase

Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` in the local `.env` file. The browser uses the project's publishable key. Git ignores local environment files. The bundled catalog is available when no Supabase key is configured. Checkout, contact submissions, and admin sign-in require the Supabase connection.

The linked project uses the migrations in `supabase/migrations/`. They support the previous JSONB collections and populate empty catalog collections from the original repository snapshot. To set up another project, link to it with the Supabase CLI and apply the migrations with `supabase db push`.

Sign in at `/admin/login` with a verified Supabase Auth user whose app metadata has `jules_admin: true`. The linked project's demo account is `admin@julesforher.co.za`. Manage its password in Supabase Auth.

Checkout calculates prices, validates inventory, and saves orders and customers in one database transaction. Guest order confirmations reload in the browser tab that placed the order. WhatsApp, EFT, and cash on delivery are the existing payment options.

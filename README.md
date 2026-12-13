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

The migrations in `supabase/migrations/` create and seed a new database, then migrate the original document rows to regular PostgreSQL tables. To set up another project, link to it with the Supabase CLI and apply the migrations with `supabase db push`.

### Store tables

- `products` and `categories` hold catalog fields such as price, stock, and display order. Product image URLs are a PostgreSQL text array.
- `orders` and `order_items` hold order totals, payment and delivery details, and one row per line item. Each item keeps its checkout name, price, image, and original product ID so catalog edits preserve order history.
- `customers`, `contact_messages`, `faqs`, and `settings` hold the remaining store data. Set store-wide values on the `settings` row with key `site`.

The current tables are in the `public` schema. The original rows are preserved in the private `jules_legacy` schema as a snapshot from the migration. Older storefront builds can still read the catalog through PostgREST computed fields that derive their values from the current tables.

Sign in at `/admin/login` with a verified Supabase Auth user whose app metadata has `jules_admin: true`. The linked project's demo account is `admin@julesforher.co.za`. Manage its password in Supabase Auth.

Checkout calculates prices, validates inventory, and saves orders and customers in one database transaction. Guest order confirmations reload in the browser tab that placed the order. WhatsApp, EFT, and cash on delivery are the existing payment options.

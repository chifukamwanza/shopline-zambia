# Shopline

A marketplace app for buying and selling products globally.

## Local development

1. Copy the example environment file:
   ```bash
   cp .env.example .env
   ```
2. Fill in your Supabase project values in `.env`:
   ```env
   VITE_SUPABASE_URL=https://your-project.supabase.co
   VITE_SUPABASE_ANON_KEY=your-anon-key
   ```
3. Install dependencies:
   ```bash
   npm install
   ```
4. Start the app:
   ```bash
   npm run dev
   ```

## Supabase setup

1. In the Supabase SQL Editor for your project, run [`supabase/migrations/20261211000000_marketplace.sql`](supabase/migrations/20261211000000_marketplace.sql).
2. Enable email/password sign-up in **Authentication → Providers → Email** and keep email confirmation enabled.
3. Set the project **Site URL** to your deployed site. Add the deployed URL and `http://localhost:3000` to the **Redirect URLs** allowlist.
4. Configure custom SMTP before inviting real users; Supabase's default email sender has low-volume limits.
5. Add the project URL and publishable/anon key as `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in Vercel for Production, Preview, and Development, then redeploy.

The migration creates marketplace profiles/listings, a public product image bucket, and row-level policies. Listing creation and image uploads require a confirmed email; users can only change or remove their own listings and files.

Do not use a Supabase service-role key in the browser or commit real `.env` values. The previous browser-only accounts and listings are not imported; users need to sign up again, and old local listings must be reposted.

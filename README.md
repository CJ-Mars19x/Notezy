# Notezy

A lightweight, local-first notes app built with plain HTML, CSS and JavaScript. It runs without a personal server. Optional cloud accounts and sync are powered by Supabase.

## Run locally

1. Keep `index.html`, `style.css`, and `app.js` in the same folder.
2. Open a terminal in this folder.
3. Run a local static server (recommended):

   ```bash
   npx serve .
   ```

   Or use the VS Code Live Server extension. Then open the local URL it prints.

   Note: the app imports Supabase's browser library as an ES module, so use a local web server rather than opening `index.html` directly with `file://`.

Local notes are stored in this browser's `localStorage`. They stay on this device and in this browser profile. Clearing browser site data can erase them, so export/backup is a useful future feature.

## Optional cloud setup (no laptop server required)

The cloud feature uses Supabase's hosted service. Your laptop only runs the frontend during development.

1. Create a project at https://supabase.com/.
2. In the Supabase project dashboard, open **SQL Editor** and run the contents of `schema.sql`.
3. Open **Project Settings → API**. Copy the Project URL and the publishable/anon client key.
4. In `app.js`, fill in:

   ```js
   const SUPABASE_URL = "https://YOUR-PROJECT.supabase.co";
   const SUPABASE_ANON_KEY = "YOUR_PUBLIC_ANON_KEY";
   ```

   The publishable/anon key is designed for browser use when Row Level Security is enabled. **Never put a Supabase service-role/secret key in frontend code.**
5. In Supabase Authentication settings, configure your site's allowed redirect URLs. For local development, add the local URL shown by your dev server (for example `http://localhost:3000/**`). For deployment, add your deployed site URL.
6. Create an account from Notezy's Cloud account window. If email confirmation is enabled, confirm the email before signing in.
7. Sign in and press **Sync now**. Notes are also kept locally.

## Cloud sync behavior

- Each account can access only its own rows (enforced by Row Level Security).
- Local notes are merged with cloud notes by ID and latest `updated_at`.
- Deletions are stored as tombstones (`deleted_at`) so they can sync.
- This starter is intentionally simple. It does not yet provide end-to-end encryption, offline conflict resolution, or automatic background sync across devices. Do not store highly sensitive information in it.

## Deploying

You can deploy the static frontend to a static hosting provider such as Cloudflare Pages, Netlify, or GitHub Pages. The cloud database and authentication remain hosted by Supabase. No always-on laptop server is needed.

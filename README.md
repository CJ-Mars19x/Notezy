# Notezy

A lightweight, local-first notes app built with plain HTML, CSS and JavaScript.
It runs without a personal server. Optional cloud accounts and sync are powered
by Supabase.

> **Fixed in this version:**
> - The Supabase library now loads with a fallback CDN inside a safe loader, so
>   the app and every button still work in local mode even if the CDN is blocked.
> - **Create account** no longer falsely shows "Cloud connected" when email
>   confirmation is still pending; it tells you to verify the email, then Sign in.
> - **Sign in / Create account / Sync now** show clear messages instead of doing
>   nothing when cloud isn't configured or the network fails. Pressing Enter in
>   the email/password fields now works too.
> - A `package.json` was added so you can start the server with `npm start`.
> - `schema.sql` now grants table-level privileges in addition to the RLS policies,
>   fixing `permission denied for table notes`.

---

## 1. Prerequisites (one-time setup)

1. **Install Node.js LTS** (it includes `npm` and `npx`) from
   <https://nodejs.org/en/download> — use the installer matching your operating
   system, accept the defaults, then reopen VS Code or your terminal.
2. **Install VS Code** from <https://code.visualstudio.com/> if you don't have it.
   Optional but recommended: the **Live Server** extension (search "Live Server"
   in Extensions, by Ritwick Dey) as an alternative to `npx serve`.

Verify Node works by opening the VS Code integrated terminal and running:

```bash
node --version
npm --version
```

Both should print version numbers. If the shell reports the command as unknown,
the installer did not finish or the terminal was open during installation —
reinstall and reopen the terminal.

## 2. Run the app locally

Important: **`npx serve .` does NOT open VS Code.** VS Code is the editor you
open separately; the command only starts a small local web server that prints a
URL (e.g. `http://localhost:3000`) which you then open in your browser.

### Option A — terminal command (recommended)

1. Open VS Code.
2. **File → Open Folder…** and select the `notezy` folder (the one containing
   `index.html`, `app.js`, and `style.css`).
3. Open the terminal inside VS Code: menu **Terminal → New Terminal**
   (or press `` Ctrl+` ``).
4. Confirm the terminal path ends in `notezy` (list the files with `ls` or `dir`
   and you should see `index.html`). Then run:

   ```bash
   npm start
   ```

   This runs `npx --yes serve .` and never asks the interactive
   `Ok to proceed? (y)` question. The raw command works too:

   ```bash
   npx --yes serve .
   ```

5. Ctrl/Cmd-click the printed URL (normally `http://localhost:3000`), or paste it
   into your browser. Notezy opens there.
6. Stop the server with **Ctrl + C** in the terminal when you're done.

### Option B — Live Server extension (no terminal command)

1. Open the `notezy` folder in VS Code.
2. Right-click `index.html` → **Open with Live Server**.
3. The browser opens automatically on `http://127.0.0.1:5500`.

### Why you must use a server (not double-clicking the file)

The app loads Supabase's browser library as an ES module. Opening `index.html`
directly (`file://…`) is blocked by browsers for modules, which can break the
buttons. Always use `http://localhost:…`.

### Troubleshooting the local server

| Symptom | Cause | Fix |
|---|---|---|
| `npx` / `npm` reported as unknown command | Node.js not installed or not on PATH | Install Node.js LTS, close and reopen VS Code/terminal |
| Prompt `Ok to proceed? (y)` then nothing moves | `serve` package not cached; waiting for input | Use `npx --yes serve .` or `npm start` |
| Browser shows a directory list, no app | Terminal opened in the wrong folder (parent of `notezy`) | Change directory into the folder that contains `index.html`, then run the command again |
| `Port 3000 is already in use` | Another app uses the port | Run `npx --yes serve . -l 3100` and open `http://localhost:3100` |
| Page loads but buttons do nothing | Opened via `file://`, or CDN blocked | Use the server URL; this version keeps local buttons working offline anyway |
| Changes don't appear in the browser | Old tab / server from another folder | Hard-refresh (**Ctrl+F5** or **Cmd+Shift+R**); confirm the terminal folder contains `index.html` |
| Shell refuses to run the npm/npx wrapper ("running scripts is disabled on this system") | Script execution policy blocks the wrapper | Run `npm.cmd start` (or `npx.cmd --yes serve .`); or allow local unsigned scripts for the current user and reopen the terminal; or switch VS Code to a different built-in terminal profile |

## 3. Local mode (works with zero setup)

Leave the two keys at the top of `app.js` empty and the app runs purely on your
device. Notes are saved in the browser's `localStorage` for this browser profile.
Clearing browser site data can erase them, so keep backups (export/backup is a
planned future feature).

## 4. Optional cloud setup with Supabase (no personal server required)

**Follow the step-by-step walkthrough in [`SETUP-SUPABASE.md`](./SETUP-SUPABASE.md)**
—it includes every click, expected result, and a troubleshooting table.

Short version:

1. Create a free project at <https://supabase.com/dashboard>.
2. **SQL Editor → New query**: paste all of `schema.sql`, click **Run** ("Success").
3. **Settings → API Keys**: copy the **Project URL** and the **publishable / anon
   key** (older labels: `anon`, `public`; newer keys start `sb_publishable_…`).
   The **secret** (`sb_secret_…` / `service_role`) key never goes in browser code.
4. Paste them at the top of `app.js`:

   ```js
   const SUPABASE_URL = "https://abcdefgh.supabase.co";
   const SUPABASE_ANON_KEY = "sb_publishable_your-key-here";
   ```

5. Stop the terminal with **Ctrl+C**, run `npm start` again, and hard-refresh the tab.
6. For fast first testing, turn off **Authentication → Sign In / Providers →
   Email → Confirm email → Save**; turn it back on before public launch.
7. In Notezy: **Cloud account → Create account → Sync now**.

Email/password sign-in does **not** need redirect-URL configuration (that
setting is for OAuth providers like "Sign in with Google"). If you later enable
OAuth, add your local URL (e.g. `http://localhost:3000/**`) under
**Authentication → URL Configuration → Redirect URLs**.

### Common account errors (shown in plain language by the app)

- "Wrong email or password" → retype; Caps Lock on, or password typo.
- "That email already has an account" → click **Sign in** instead of Create account.
- "Please confirm your email first" → open the inbox/spam folder, verify, then Sign in.
- "Sync failed: … relation `notes` does not exist" → `schema.sql` was not run (step 2).
- "Sync failed: permission denied for table notes" → missing table grants; re-run
  the current `schema.sql`, which includes the required `grant` statements.
- "Sync failed: … JWT / API key invalid" → the two values were swapped, or a
  service_role/secret key was pasted; replace with the publishable/anon key and URL.

## 5. Cloud sync behavior

- Each account can read/write only its own rows (enforced by Row Level Security).
- Local notes merge with cloud notes by ID and the latest `updated_at`.
- Deletions are stored as tombstones (`deleted_at`) so they can sync.
- This starter intentionally has no end-to-end encryption, offline conflict
  resolution, or automatic background sync. Don't store highly sensitive data.

## 6. Deploying (optional)

Deploy the static files to Cloudflare Pages, Netlify, Vercel, or GitHub Pages.
Supabase still hosts the database and auth; no always-on personal server is needed.

## 7. Publishing to GitHub

The repository contains only static files. Before pushing, keep secrets out of
the commit: the publishable/anon key is designed for browser code, but the
**secret key must never be committed**, and `app.js` ships with the keys blank.

```bash
git init
git add .
git commit -m "Notezy: local-first notes app with optional Supabase sync"
git branch -M main
git remote add origin https://github.com/<your-username>/<repository-name>.git
git push -u origin main
```

Create the empty repository on GitHub first (do not initialize it with a README
if you want these files to be the initial commit). The first push may open a
browser sign-in; on terminals without browser support, use a personal access
token as the password. `.gitignore` excludes dependency folders, editor junk,
and local environment files.

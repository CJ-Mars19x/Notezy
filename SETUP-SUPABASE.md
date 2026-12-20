# Notezy — Detailed Supabase Setup (beginner-friendly)

This guide walks through turning on Notezy's optional cloud sync one click at a
time. Total time: about 15–20 minutes. No personal server on your machine is
ever needed — Supabase hosts the accounts and the database; your local machine
only runs the frontend.

## 0. The big picture (read once, then skip around)

Supabase does three small jobs for Notezy:

| Job | Where it lives in Supabase | What Notezy calls it |
|---|---|---|
| Creates and signs in user accounts | **Authentication** | "Cloud account" window |
| Stores the notes in a `notes` table | **Database → Table Editor / SQL Editor** | "Sync now" data |
| Locks each user to their own rows | **Row Level Security (RLS)** policies | (automatic, invisible) |

What you need from Supabase: **two text values** pasted into `app.js` — the
**Project URL** and the **publishable (anon) key**. Nothing else touches code.

**Checklist before you start**

- [ ] Node.js installed and `npm start` opens Notezy at `http://localhost:3000`
- [ ] A free Supabase account at <https://supabase.com/dashboard/sign-up>
- [ ] A notebook window open to copy the two keys into (password manager works)
- [ ] `schema.sql` open from this folder, ready to copy its contents

---

## 1. Create the Supabase project

1. Go to <https://supabase.com/dashboard> and sign in (GitHub or email works).
2. Click **New project** (or **New Project → New Project**).
3. Fill in the form:
   - **Name:** e.g. `notezy` (you can rename later; this label is yours alone).
   - **Database password:** click **Generate a password**, then **copy and save
     it** somewhere safe (password manager). This password is only for direct
     database access — Notezy never uses it, but losing it means resets.
   - **Region:** pick the one nearest you (e.g. **Southeast Asia (Singapore)**,
     **Tokyo**, or **Hong Kong**). Farther regions = slower sync.
   - Leave the PostgreSQL version default.
4. Click **Create new project**. Wait about **1–2 minutes** while Supabase
   provisions it; the left sidebar appears when ready. Do not run the SQL yet.

## 2. Create the `notes` table (run `schema.sql`)

This creates the table and the four security policies that keep users apart.

1. In the left sidebar click **SQL Editor**, then **New query**.
2. Open `schema.sql` from this folder in VS Code, press **Ctrl+A → Ctrl+C**, and
   paste everything into the Supabase query editor.
3. Click **Run** (top-right button, or **Ctrl+Enter**).
4. **Good result:** a green success banner ("Success. No rows returned." or
   similar) with no red error text.
5. Verify: click **Table Editor** in the sidebar → you should see a table named
   `notes`. Open it; the columns are `id`, `user_id`, `title`, `content`,
   `created_at`, `updated_at`, `deleted_at`. It will be empty (that's normal —
   no notes synced yet).

**If you get an error**, read the message:

- `relation "notes" already exists` — the table exists; just run the rest (the
  updated `schema.sql` drops and recreates policies safely, so you can also Run
  the whole file again as-is).
- `policy ... already exists` — same: re-run the current `schema.sql` file,
  which deletes old policies before recreating them.
- `permission denied` — you are on a different project; switch back.

**Verify security is on:** open the `notes` table → **Policies** (or
**Authentication → Policies**) should list four policies: select, insert,
update, delete, each checking `auth.uid() = user_id`. Table settings must show
**Row Level Security enabled**. The `schema.sql` turns this on automatically.

The same file also grants table-level access (`grant select, insert, update,
delete on public.notes to authenticated`). These grants are checked before the
RLS policies; if they are missing you get `permission denied for table notes`
even with correct policies — re-run the current `schema.sql` to fix it.

### What RLS policies are, in plain English

**Row Level Security (RLS)** is a security switch on the database table. It
means security is decided **per row**, not per whole table. Every note row
carries an owner column, `user_id`. A policy is a small rule that asks the
database, for each request: *"Is the currently signed-in user the owner of this
row? Yes → allow. No → reject."*

Analogy: the publishable (anon) key is the **building entrance key** — it lets
the app reach the database, but nothing more. Each apartment door is a policy;
only the resident whose ID matches `user_id` can open that unit. If the locks
were removed, anyone with the building entrance key could walk into every unit.

Your four policies, translated:

| Policy in `schema.sql` | Command | Plain-English rule |
|---|---|---|
| `Users can read their own notes` | `SELECT` | Show a note only if its `user_id` equals me. |
| `Users can insert their own notes` | `INSERT` | Save a new note only if it names me as owner. |
| `Users can update their own notes` | `UPDATE` | Change a note only if I own it. |
| `Users can delete their own notes` | `DELETE` | Remove a note only if I own it. |

Details worth knowing:

- `auth.uid()` means "the user id from the signed-in session token." It comes
  from Supabase after Sign in, so it cannot be faked by editing the browser's
  JavaScript.
- `to authenticated` means these rules apply only to logged-in sessions; a
  logged-out request receives no rows.
- The app code also filters with `.eq("user_id", currentUser.id)`. That is just
  efficiency (less data downloaded); **RLS is the actual lock** — it rejects
  unauthorized rows inside the database even if the frontend code were abused.
- Once RLS is enabled, the default answer for any request with no matching
  policy is **deny everything**. That is why running `schema.sql` (which adds
  the four policies) is required: RLS on with no policy = the app cannot sync.
- If a sync error mentions RLS / permission denied, a policy is missing or RLS
  is off — re-run `schema.sql` and check the Policies list.

## 3. Copy the Project URL and the publishable key

### Route A — fastest: the **Connect** dialog

1. Open your project in the dashboard.
2. Click the **Connect** button near the top of the page.
3. It shows the **Project URL** and the **publishable** key ready to copy.
   Click the small copy icon (two overlapping squares) next to a field, or click
   inside the field, press **Ctrl+A**, then **Ctrl+C**.

### Route B — full key list: **Settings → API Keys**

1. In the left sidebar open **Settings → API Keys** (older dashboards show
   **Project Settings → API**; there is no separate "API" page in the new UI).
2. Copy these two values:

   | Value on screen | Looks like | Paste into |
   |---|---|---|
   | **Project URL** | `https://abcd1234efgh.supabase.co` | `SUPABASE_URL` |
   | **Publishable key** (labeled `anon` / `public` on old projects; new keys start `sb_publishable_…`, legacy keys are a long `eyJ…` JWT) | one long line | `SUPABASE_ANON_KEY` |

**Copy tips that avoid mistakes:**

- Use the field's copy icon instead of dragging the mouse over the long key —
  dragging can drop the first or last few characters.
- If the key is hidden behind an eye/**Reveal** icon, click it first, then copy.
- Paste into VS Code with **Ctrl+V**; the key must stay on one line.
- **Do not copy the Secret key.** The page also lists a **Secret key**
  (`sb_secret_…`; old name `service_role`). It bypasses all RLS rules, does not
  work in a browser, and must never go into `app.js` or this folder.

## 4. Paste the two values into `app.js`

1. Open `app.js` in VS Code. Near the very top you will see:

   ```js
   const SUPABASE_URL = "";
   const SUPABASE_ANON_KEY = "";
   ```

2. Put the quotes exactly where shown, and paste between them:

   ```js
   const SUPABASE_URL = "https://abcd1234efgh.supabase.co";
   const SUPABASE_ANON_KEY = "sb_publishable_xxxxxxxxxxxxxxxx";
   ```

   Rules to avoid the most common mistakes:
   - Keep the double quotes `"..."`; only replace what is inside them.
   - No spaces at the ends; do not paste the key across two lines.
   - The URL starts with `https://` and ends with `.supabase.co`. It is **not**
     the dashboard URL in your browser address bar (that ends with
     `/project/...`).
   - The key starts with `sb_publishable_…` or `eyJ…` — never `sb_secret_…` or
     `service_role`.
3. Save the file (**Ctrl+S**).

## 5. Restart the local server so the new keys load

The browser and server read `app.js` only on startup:

1. In the VS Code terminal where the server runs, press **Ctrl+C** to stop it.
2. Run `npm start` again (or `npx --yes serve .`).
3. In the browser tab press **Ctrl+F5** (hard refresh) to clear the old page.

## 6. Decide about email confirmation (important for your first test)

By default Supabase requires users to click a confirmation link emailed after
sign-up before they can sign in. Hosted projects have verification **on** by
default<RichMediaReference>["https://supabase.com/docs/guides/auth/passwords"]</RichMediaReference>.

### Recommended for the first test: turn it off temporarily

1. Sidebar: **Authentication → Sign In / Providers** (some dashboards label it
   **Providers**) → open the **Email** section.
2. Turn off the **Confirm email** switch (User Signups area).
3. Click **Save changes**.

With this off, "Create account" signs you in immediately, which makes testing
fast. Notezy's updated signup screen tells you exactly what to do either way.

### If you leave confirmation ON (closer to real launch)

- After clicking **Create account**, Notezy says: *"Open the confirmation
  email, verify it, then press Sign in."*
- Open the inbox of the email you used (check **Spam/Promotions** too). Default
  Supabase sending has a low hourly quota and promotional filtering, so the
  link can be delayed or filed as spam<RichMediaReference>["https://www.rapidevelopers.com/supabase-tutorial/how-to-implement-email-verification-in-supabase"]</RichMediaReference>.
- Click the confirmation link, return to Notezy, and press **Sign in**.

Before you publish the app to other people, turn **Confirm email back on** and
ideally connect a custom SMTP provider so mail lands reliably.

## 7. End-to-end test (this proves the whole setup)

1. In Notezy, click **☁ Cloud account** (bottom of the left sidebar).
2. **Create account:** enter an email you can open and a password of at least
   6 characters (e.g. `notezy-demo-1`). Click **Create account**.
   - Confirmation off: the view switches to **Cloud connected** immediately.
   - Confirmation on: follow step 6, then use **Sign in**.
3. Click **Sync now**. Expected message: `Synced 0 note(s).`
4. Click **New note**, type a title and a few lines, click **Save note**.
5. Click **☁ Cloud account → Sync now** again. Expected: `Synced 1 note(s).`
6. Verify in Supabase: **Table Editor → `notes`** — your note row is there, and
   its `user_id` matches your account. **Authentication → Users** lists your
   email.
7. Click **Sign out**, then **Sign in** with the same email/password, and press
   **Sync now** — the note comes back down from the cloud.

## 8. What each on-screen message means (troubleshooting)

| Message in Notezy | Meaning / fix |
|---|---|
| "Cloud isn't set up yet…" | Keys still blank or wrong in `app.js`; repeat sections 4–5. Make sure you saved the file and restarted the server. |
| "Wrong email or password." | Typo, Caps Lock on, or you never created that account — use **Create account** first. |
| "That email already has an account — press Sign in instead." | Same address was used before; click **Sign in**. To retry fresh, delete the user under **Authentication → Users**. |
| "Please confirm your email first…" | Open the inbox/spam folder and click the link; then **Sign in**. Or temporarily disable Confirm email (section 6). |
| `Sync failed: relation "notes" does not exist` | `schema.sql` was not run successfully on this project — redo section 2. |
| `Sync failed: … invalid API key …` / JWT errors | You pasted the **secret** key, swapped the URL and key, or left a missing quote. Use the publishable/anon key only (section 3). |
| `Sync failed: permission denied for table notes` | Missing table-level GRANT (checked before RLS). Open **SQL Editor → New query**, run the updated `schema.sql` (it now includes `grant select, insert, update, delete on table public.notes to authenticated;`), then **Sync now** again. |
| `Sync failed: … new row … violates RLS` | A policy rejects the write. Re-run `schema.sql`; confirm all four policies exist and RLS is enabled on `notes`. |
| "Network error: …" | No internet, or the CDN was blocked. Local notes remain safe; buttons still work. Retry once the connection returns. |
| `Synced 0 note(s).` after sync | Normal before any note exists. Create a note, save it, then Sync now. |
| Table Editor shows rows you can't open / empty after refresh | You are viewing a different project, or not signed in; rows are private per account (this is the RLS working as intended). |

## 9. Security rules (read once)

- The **publishable/anon key is designed to be visible** in page source. Row
  Level Security guarantees it can only read/write rows belonging to the
  currently signed-in user<RichMediaReference>["https://supabase.com/docs/guides/getting-started/api-keys"]</RichMediaReference>.
- The **secret key bypasses RLS** = full control of the database. Never put it
  in `app.js`, screenshots, chat, or a public GitHub repo.
- Keep `schema.sql`'s four policies; do not enable "anonymous (anon) read" on
  the table — this app only uses authenticated access.
- This starter does not encrypt note contents; do not store passwords,
  financial details, or private ID documents in it.

## 10. Optional extras

- **Redirect URLs:** the redirect-URL setting under Authentication matters only
  for OAuth providers such as "Sign in with Google". Email/password sign-in
  works without it. If you later add OAuth, add your local URL
  (`http://localhost:3000/**`) and your deployed site URL there.
- **Production launch:** turn Confirm email back on; connect custom SMTP; deploy
  the static files to Cloudflare Pages / Netlify / GitHub Pages; add the hosted
  URL to the allowed redirect list if you use OAuth.
- **Local reset:** to wipe the demo account/notes from the browser, open
  DevTools (F12) → Application → Local Storage → delete the `notezy.*` keys,
  then refresh.

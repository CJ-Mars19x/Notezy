// Notezy: local-first notes app with optional Supabase cloud sync.
//
// The Supabase browser library is loaded DYNAMICALLY (with a fallback CDN)
// inside a try/catch. This means if the CDN is blocked, slow, or you are
// offline, the rest of the app and every button still works in local mode.
// A hard static `import` at the top of the file used to crash the whole
// module, which made every button on the page dead.

// ---------------------------------------------------------------------------
// 1) Supabase configuration
//    Leave both strings empty to run in local-only mode (no account needed).
//    To enable cloud sync, follow README.md and paste your project values here:
//      SUPABASE_URL      = Supabase → Project Settings → API → Project URL
//      SUPABASE_ANON_KEY = Supabase → Project Settings → API → anon/public key
//    NEVER paste the service_role / secret key here — it is unsafe in browser code.
// ---------------------------------------------------------------------------
const SUPABASE_URL = "https://aqjdorruurwhypqtpijg.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_ajVkbebk-6DxOY78-vCigw_bugsZa4A";

const $ = (id) => document.getElementById(id);
const STORAGE_KEY = "notezy.notes.v1";
const USER_KEY = "notezy.user.v1";

let supabase = null;
let notes = loadNotes();
let editingId = null;
let currentUser = null;
let toastTimer;
let authBusy = false;

function loadNotes() {
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]"); }
  catch { return []; }
}
function saveLocal() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(notes));
  renderNotes();
}
function makeId() {
  return crypto.randomUUID
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}
function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, c =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}
function formatDate(value) {
  return new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", year: "numeric" })
    .format(new Date(value));
}
function showToast(message) {
  $("toast").textContent = message;
  $("toast").classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $("toast").classList.remove("show"), 2200);
}

// Load Supabase only when the keys are present, with two CDN fallbacks.
async function initSupabase() {
  if (!SUPABASE_URL.trim() || !SUPABASE_ANON_KEY.trim()) return null;

  let createClient = null;
  const sources = [
    "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm",
    "https://esm.sh/@supabase/supabase-js@2",
  ];
  for (const src of sources) {
    try {
      const mod = await import(src);
      createClient = mod.createClient;
      if (createClient) break;
    } catch (err) {
      console.warn(`Supabase library could not be loaded from ${src}:`, err);
    }
  }
  if (!createClient) {
    console.warn("Supabase library unavailable — running in local-only mode.");
    return null;
  }
  try {
    return createClient(SUPABASE_URL.trim(), SUPABASE_ANON_KEY.trim(), {
      auth: { persistSession: true, autoRefreshToken: true },
    });
  } catch (err) {
    console.warn("Supabase client failed to initialize:", err);
    return null;
  }
}

function renderNotes() {
  const query = $("searchInput").value.trim().toLowerCase();
  const visible = notes
    .filter(n => !n.deleted_at && `${n.title} ${n.content}`.toLowerCase().includes(query))
    .sort((a, b) => new Date(b.updated_at) - new Date(a.updated_at));
  $("noteCount").textContent = notes.filter(n => !n.deleted_at).length;
  $("notesGrid").innerHTML = visible.map(n => `
    <button class="note-card" data-id="${escapeHTML(n.id)}">
      <h3>${escapeHTML(n.title || "Untitled note")}</h3>
      <p>${escapeHTML(n.content || "No additional text")}</p>
      <span class="note-date">${formatDate(n.updated_at)}</span>
    </button>`).join("");
  $("emptyState").classList.toggle("hidden", visible.length !== 0);
  $("notesGrid").classList.toggle("hidden", visible.length === 0);
  $("listSubheading").textContent = query
    ? `${visible.length} matching note${visible.length === 1 ? "" : "s"}.`
    : "Your ideas, all in one place.";
  document.querySelectorAll(".note-card").forEach(card =>
    card.addEventListener("click", () => openEditor(card.dataset.id)));
}

function openEditor(id = null) {
  editingId = id;
  const note = notes.find(n => n.id === id);
  $("editorLabel").textContent = note ? "EDIT NOTE" : "NEW NOTE";
  $("noteTitle").value = note?.title || "";
  $("noteBody").value = note?.content || "";
  $("deleteNoteBtn").classList.toggle("hidden", !note);
  $("saveStatus").textContent = "Saved on this device";
  $("editorBackdrop").classList.remove("hidden");
  $("noteTitle").focus();
}
function closeEditor() {
  $("editorBackdrop").classList.add("hidden");
  editingId = null;
}
function saveNote() {
  const title = $("noteTitle").value.trim() || "Untitled note";
  const content = $("noteBody").value.trim();
  const now = new Date().toISOString();
  if (editingId) {
    const note = notes.find(n => n.id === editingId);
    if (note) Object.assign(note, { title, content, updated_at: now, deleted_at: null });
  } else {
    notes.push({ id: makeId(), title, content, created_at: now, updated_at: now, deleted_at: null });
  }
  saveLocal();
  closeEditor();
  showToast("Note saved on this device");
  if (currentUser) syncNotes();
}
function deleteNote() {
  const note = notes.find(n => n.id === editingId);
  if (!note) return;
  note.deleted_at = new Date().toISOString();
  note.updated_at = note.deleted_at;
  saveLocal();
  closeEditor();
  showToast("Note deleted");
  if (currentUser) syncNotes();
}

function setCloudStatus(connected) {
  $("storageTitle").textContent = connected ? "Cloud account connected" : "Saved on this device";
  $("storageSubtitle").textContent = connected
    ? "Local + cloud sync"
    : (supabase ? "Signed out — local mode" : "Local mode");
}

function openAccount() {
  $("accountBackdrop").classList.remove("hidden");
  $("authMessage").textContent = supabase
    ? ""
    : "Cloud is not configured yet: paste your Supabase URL and anon key at the top of app.js (see README.md).";
  $("signedOutView").classList.toggle("hidden", !!currentUser);
  $("signedInView").classList.toggle("hidden", !currentUser);
  if (currentUser) $("signedInEmail").textContent = `Signed in as ${currentUser.email}`;
}

function friendlyAuthError(err) {
  if (!err) return "Something went wrong. Please try again.";
  const msg = String(err.message || "").toLowerCase();
  if (msg.includes("invalid login credentials"))
    return "Wrong email or password. Please try again.";
  if (msg.includes("already registered"))
    return "That email already has an account — press Sign in instead.";
  if (msg.includes("email not confirmed") || msg.includes("not confirmed"))
    return "Please confirm your email first (check your inbox/spam), then sign in.";
  return err.message || "Something went wrong. Please try again.";
}

async function authenticate(mode) {
  if (authBusy) return;
  if (!supabase) {
    $("authMessage").textContent =
      "Cloud isn't set up yet: add your Supabase URL and anon key at the top of app.js (see README.md).";
    return;
  }
  const email = $("emailInput").value.trim();
  const password = $("passwordInput").value;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    $("authMessage").textContent = "Enter a valid email address.";
    return;
  }
  if (password.length < 6) {
    $("authMessage").textContent = "Password must be at least 6 characters.";
    return;
  }

  authBusy = true;
  $("authMessage").textContent = "Please wait...";
  $("signInBtn").disabled = true;
  $("signUpBtn").disabled = true;
  try {
    const result = mode === "signup"
      ? await supabase.auth.signUp({ email, password })
      : await supabase.auth.signInWithPassword({ email, password });

    if (result.error) {
      $("authMessage").textContent = friendlyAuthError(result.error);
      return;
    }

    const { user, session } = result.data || {};

    // No session usually means "email confirmation required". Stay on the
    // sign-in screen instead of falsely showing "Cloud connected".
    if (!session) {
      $("authMessage").textContent = mode === "signup"
        ? "Account created! Open the confirmation email (check spam too), verify it, then come back and press Sign in."
        : "No active session yet — confirm your email address first, then sign in.";
      return;
    }

    currentUser = user;
    localStorage.setItem(USER_KEY, user.id);
    $("authMessage").textContent = "";
    $("signedOutView").classList.add("hidden");
    $("signedInView").classList.remove("hidden");
    $("signedInEmail").textContent = `Signed in as ${user.email}`;
    setCloudStatus(true);
    await syncNotes();
  } catch (err) {
    $("authMessage").textContent = `Network error: ${err.message || err}. Check your internet connection.`;
  } finally {
    authBusy = false;
    $("signInBtn").disabled = false;
    $("signUpBtn").disabled = false;
  }
}

async function syncNotes() {
  if (!supabase || !currentUser) return;
  const { data: sessionData } = await supabase.auth.getSession();
  if (!sessionData.session) {
    $("syncMessage").textContent = "You are signed out. Press Sign in to sync.";
    setCloudStatus(false);
    return;
  }

  $("syncMessage").textContent = "Syncing notes...";
  try {
    const { data: cloudNotes, error } = await supabase
      .from("notes").select("*").eq("user_id", currentUser.id);
    if (error) throw error;

    const byId = new Map(notes.map(n => [n.id, n]));
    for (const cloud of cloudNotes || []) {
      const local = byId.get(cloud.id);
      if (!local || new Date(cloud.updated_at) > new Date(local.updated_at)) {
        byId.set(cloud.id, {
          id: cloud.id, title: cloud.title, content: cloud.content,
          created_at: cloud.created_at, updated_at: cloud.updated_at,
          deleted_at: cloud.deleted_at,
        });
      }
    }
    notes = [...byId.values()];
    saveLocal();

    const payload = notes.map(n => ({ ...n, user_id: currentUser.id }));
    if (payload.length) {
      const { error: upsertError } = await supabase
        .from("notes").upsert(payload, { onConflict: "id" });
      if (upsertError) throw upsertError;
    }
    $("syncMessage").textContent =
      `Synced ${notes.filter(n => !n.deleted_at).length} note(s).`;
    setCloudStatus(true);
  } catch (error) {
    $("syncMessage").textContent = `Sync failed: ${error.message || error}`;
    showToast("Cloud sync failed; local notes are safe");
  }
}

async function signOut() {
  try { if (supabase) await supabase.auth.signOut(); } catch { /* already signed out */ }
  currentUser = null;
  localStorage.removeItem(USER_KEY);
  setCloudStatus(false);
  $("signedInView").classList.add("hidden");
  $("signedOutView").classList.remove("hidden");
  $("accountBackdrop").classList.add("hidden");
  showToast("Signed out. Local notes remain on this device.");
}

// ---------------------------------------------------------------------------
// Button wiring (runs regardless of Supabase status)
// ---------------------------------------------------------------------------
$("newNoteBtn").addEventListener("click", () => openEditor());
$("emptyNewBtn").addEventListener("click", () => openEditor());
$("closeEditorBtn").addEventListener("click", closeEditor);
$("saveNoteBtn").addEventListener("click", saveNote);
$("deleteNoteBtn").addEventListener("click", deleteNote);
$("editorBackdrop").addEventListener("click", e => {
  if (e.target === $("editorBackdrop")) closeEditor();
});
$("searchInput").addEventListener("input", renderNotes);
$("themeBtn").addEventListener("click", () => {
  document.body.classList.toggle("dark");
  localStorage.setItem("notezy.theme", document.body.classList.contains("dark") ? "dark" : "light");
  $("themeBtn").textContent = document.body.classList.contains("dark") ? "☀" : "☾";
});
$("accountBtn").addEventListener("click", openAccount);
$("closeAccountBtn").addEventListener("click", () => $("accountBackdrop").classList.add("hidden"));
$("accountBackdrop").addEventListener("click", e => {
  if (e.target === $("accountBackdrop")) $("accountBackdrop").classList.add("hidden");
});
$("signInBtn").addEventListener("click", () => authenticate("signin"));
$("signUpBtn").addEventListener("click", () => authenticate("signup"));
$("syncNowBtn").addEventListener("click", syncNotes);
$("signOutBtn").addEventListener("click", signOut);
$("allNotesBtn").addEventListener("click", () => {
  $("searchInput").value = "";
  renderNotes();
});
["emailInput", "passwordInput"].forEach(id =>
  $(id).addEventListener("keydown", e => { if (e.key === "Enter") authenticate("signin"); })
);

if (localStorage.getItem("notezy.theme") === "dark") {
  document.body.classList.add("dark");
  $("themeBtn").textContent = "☀";
}

renderNotes();
setCloudStatus(false);

// Restore an existing session after the Supabase client is ready.
supabase = await initSupabase();
if (supabase) {
  const { data } = await supabase.auth.getSession();
  if (data.session?.user) {
    currentUser = data.session.user;
    setCloudStatus(true);
    await syncNotes();
  }
}

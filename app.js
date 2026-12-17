// Notezy: local-first notes app with optional Supabase cloud sync.
import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";

// Add your Supabase project values here after following README.md.
// Leave these blank to use Notezy in local-only mode.
const SUPABASE_URL = "";
const SUPABASE_ANON_KEY = "";
const supabase = SUPABASE_URL && SUPABASE_ANON_KEY
  ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY)
  : null;

const $ = (id) => document.getElementById(id);
const STORAGE_KEY = "notezy.notes.v1";
const USER_KEY = "notezy.user.v1";
let notes = loadNotes();
let editingId = null;
let currentUser = null;
let toastTimer;

function loadNotes() {
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]"); }
  catch { return []; }
}
function saveLocal() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(notes));
  renderNotes();
}
function makeId() {
  return crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}
function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, c => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[c]));
}
function formatDate(value) {
  return new Intl.DateTimeFormat(undefined, { month:"short", day:"numeric", year:"numeric" }).format(new Date(value));
}
function showToast(message) {
  $("toast").textContent = message;
  $("toast").classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $("toast").classList.remove("show"), 2200);
}
function renderNotes() {
  const query = $("searchInput").value.trim().toLowerCase();
  const visible = notes.filter(n => !n.deleted_at && `${n.title} ${n.content}`.toLowerCase().includes(query))
    .sort((a,b) => new Date(b.updated_at) - new Date(a.updated_at));
  $("noteCount").textContent = notes.filter(n => !n.deleted_at).length;
  $("notesGrid").innerHTML = visible.map(n => `
    <button class="note-card" data-id="${escapeHTML(n.id)}">
      <h3>${escapeHTML(n.title || "Untitled note")}</h3>
      <p>${escapeHTML(n.content || "No additional text")}</p>
      <span class="note-date">${formatDate(n.updated_at)}</span>
    </button>`).join("");
  $("emptyState").classList.toggle("hidden", visible.length !== 0);
  $("notesGrid").classList.toggle("hidden", visible.length === 0);
  $("listSubheading").textContent = query ? `${visible.length} matching note${visible.length === 1 ? "" : "s"}.` : "Your ideas, all in one place.";
  document.querySelectorAll(".note-card").forEach(card => card.addEventListener("click", () => openEditor(card.dataset.id)));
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
function closeEditor() { $("editorBackdrop").classList.add("hidden"); editingId = null; }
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
  $("storageSubtitle").textContent = connected ? "Local + cloud sync" : (supabase ? "Cloud not connected" : "Local mode");
  $("accountBtn").innerHTML = connected ? "☁ <span>Cloud account</span>" : "☁ <span>Cloud account</span>";
}
function openAccount() {
  $("accountBackdrop").classList.remove("hidden");
  $("authMessage").textContent = supabase ? "" : "Cloud is not configured yet. Follow the setup guide in README.md.";
  $("signedOutView").classList.toggle("hidden", !!currentUser);
  $("signedInView").classList.toggle("hidden", !currentUser);
  if (currentUser) $("signedInEmail").textContent = `Signed in as ${currentUser.email}`;
}
async function authenticate(mode) {
  if (!supabase) return;
  const email = $("emailInput").value.trim();
  const password = $("passwordInput").value;
  if (!email || password.length < 6) { $("authMessage").textContent = "Enter a valid email and a password with at least 6 characters."; return; }
  $("authMessage").textContent = "Please wait...";
  const result = mode === "signup"
    ? await supabase.auth.signUp({ email, password })
    : await supabase.auth.signInWithPassword({ email, password });
  if (result.error) { $("authMessage").textContent = result.error.message; return; }
  currentUser = result.data.user;
  if (!currentUser) {
    $("authMessage").textContent = "Check your email to confirm your account, then sign in.";
    return;
  }
  localStorage.setItem(USER_KEY, currentUser.id);
  $("signedOutView").classList.add("hidden");
  $("signedInView").classList.remove("hidden");
  $("signedInEmail").textContent = `Signed in as ${currentUser.email}`;
  setCloudStatus(true);
  await syncNotes();
}
async function syncNotes() {
  if (!supabase || !currentUser) return;
  $("syncMessage").textContent = "Syncing notes...";
  try {
    const { data: cloudNotes, error } = await supabase.from("notes").select("*").eq("user_id", currentUser.id);
    if (error) throw error;
    const byId = new Map(notes.map(n => [n.id, n]));
    for (const cloud of cloudNotes || []) {
      const local = byId.get(cloud.id);
      if (!local || new Date(cloud.updated_at) > new Date(local.updated_at)) {
        byId.set(cloud.id, { id:cloud.id, title:cloud.title, content:cloud.content, created_at:cloud.created_at, updated_at:cloud.updated_at, deleted_at:cloud.deleted_at });
      }
    }
    notes = [...byId.values()];
    saveLocal();
    const payload = notes.map(n => ({ ...n, user_id: currentUser.id }));
    if (payload.length) {
      const { error: upsertError } = await supabase.from("notes").upsert(payload, { onConflict:"id" });
      if (upsertError) throw upsertError;
    }
    $("syncMessage").textContent = `Synced ${notes.filter(n => !n.deleted_at).length} notes.`;
    setCloudStatus(true);
  } catch (error) {
    $("syncMessage").textContent = `Sync failed: ${error.message}`;
    showToast("Cloud sync failed; local notes are safe");
  }
}
async function signOut() {
  if (supabase) await supabase.auth.signOut();
  currentUser = null;
  localStorage.removeItem(USER_KEY);
  setCloudStatus(false);
  $("signedInView").classList.add("hidden");
  $("signedOutView").classList.remove("hidden");
  $("accountBackdrop").classList.add("hidden");
  showToast("Signed out. Local notes remain on this device.");
}

$("newNoteBtn").addEventListener("click", () => openEditor());
$("emptyNewBtn").addEventListener("click", () => openEditor());
$("closeEditorBtn").addEventListener("click", closeEditor);
$("saveNoteBtn").addEventListener("click", saveNote);
$("deleteNoteBtn").addEventListener("click", deleteNote);
$("editorBackdrop").addEventListener("click", e => { if (e.target === $("editorBackdrop")) closeEditor(); });
$("searchInput").addEventListener("input", renderNotes);
$("themeBtn").addEventListener("click", () => {
  document.body.classList.toggle("dark");
  localStorage.setItem("notezy.theme", document.body.classList.contains("dark") ? "dark" : "light");
  $("themeBtn").textContent = document.body.classList.contains("dark") ? "☀" : "☾";
});
$("accountBtn").addEventListener("click", openAccount);
$("closeAccountBtn").addEventListener("click", () => $("accountBackdrop").classList.add("hidden"));
$("accountBackdrop").addEventListener("click", e => { if (e.target === $("accountBackdrop")) $("accountBackdrop").classList.add("hidden"); });
$("signInBtn").addEventListener("click", () => authenticate("signin"));
$("signUpBtn").addEventListener("click", () => authenticate("signup"));
$("syncNowBtn").addEventListener("click", syncNotes);
$("signOutBtn").addEventListener("click", signOut);
$("allNotesBtn").addEventListener("click", () => { $("searchInput").value = ""; renderNotes(); });

if (localStorage.getItem("notezy.theme") === "dark") {
  document.body.classList.add("dark");
  $("themeBtn").textContent = "☀";
}
renderNotes();
setCloudStatus(false);

if (supabase) {
  const { data } = await supabase.auth.getSession();
  currentUser = data.session?.user || null;
  if (currentUser) {
    setCloudStatus(true);
    await syncNotes();
  }
}

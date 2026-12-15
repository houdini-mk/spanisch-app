// Abgleich über Firebase (Google-Anmeldung + Firestore), Ablage users/{uid}/es/{meta, own, cards0…7}.
// Dasselbe Firebase-Projekt wie die Chinesisch-App, aber ein eigener Bereich: deren Daten werden hier nie gelesen oder geschrieben.
import { store, toDocs, fromDoc, mergeStates, hasContent, DOCS } from './core/state.js';
import { ask, bridge, isApp, onAppEvent } from './platform.js';

const CDN = 'https://www.gstatic.com/firebasejs/10.12.2/';
const RETRY_MS = 30000;

export const sync = { status: 'nocfg', user: null, error: '', signIn: null, signOut: null };
let backend = null, rerender = () => {};
const timers = new Map(), failed = new Set();
let pending = 0;

const setStatus = (s, err = '') => { sync.status = s; sync.error = err; window.dispatchEvent(new Event('es-sync')); };
/** Reihenfolge-unabhängiger Vergleich */
const canonical = (x) => JSON.stringify(x, (_, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, v[k]])) : v));

/** Entferntes Dokument einmischen; lädt hoch, wenn lokal mehr oder Neueres vorliegt */
function receive(name, data) {
  const before = canonical(toDocs(store.state)[name]);
  store.merge(fromDoc(name, data));
  const local = toDocs(store.state)[name];
  if (data ? canonical(local) !== canonical(data) : hasContent(name, local)) schedule(name, 600);
  if (before !== canonical(local)) rerender();
}
function schedule(name, ms) {
  if (!sync.user) return;
  clearTimeout(timers.get(name));
  setStatus('busy');
  timers.set(name, setTimeout(async () => {
    timers.delete(name);
    pending++;
    try { await backend.write(name); failed.delete(name); pending--; settle(); }
    catch (e) { failed.add(name); pending--; setStatus('error', e.code || String(e.message || e)); }
  }, ms));
}
function settle() { if (!pending && !timers.size && !failed.size) setStatus('idle'); }
function retryFailed() {
  if (!sync.user || document.hidden) return;
  for (const name of failed) if (!timers.has(name)) schedule(name, 500);
}
function onUser(user) { sync.user = user; failed.clear(); setStatus(user ? 'busy' : 'off'); }
function watchLocal() {
  store.onChange(() => { for (const name of store.dirty) schedule(name, 4000); store.dirty.clear(); });
  window.addEventListener('online', retryFailed);
  document.addEventListener('visibilitychange', retryFailed);
  setInterval(retryFailed, RETRY_MS);
}

async function webBackend(cfg) {
  const [app, auth, fs] = await Promise.all(['app', 'auth', 'firestore'].map((m) => import(`${CDN}firebase-${m}.js`)));
  const a = app.initializeApp(cfg), au = auth.getAuth(a), db = fs.getFirestore(a);
  let uid = null, stop = null;
  const ref = (name) => fs.doc(db, 'users', uid, 'es', name);
  auth.onAuthStateChanged(au, (user) => {
    stop?.(); stop = null;
    uid = user?.uid || null;
    onUser(user ? { name: user.displayName || user.email || '' } : null);
    if (!user) return;
    let first = true;
    stop = fs.onSnapshot(fs.collection(db, 'users', uid, 'es'), { includeMetadataChanges: true }, (snap) => {
      if (snap.metadata.hasPendingWrites) return;
      if (first) {
        // Ohne Netz liefert Firestore zunächst einen leeren Zwischenstand
        if (snap.metadata.fromCache) return;
        first = false;
        const remote = new Map(snap.docs.map((d) => [d.id, d.data()]));
        DOCS.forEach((n) => receive(n, remote.get(n) || null));
      } else snap.docChanges().forEach((c) => { if (DOCS.includes(c.doc.id) && c.type !== 'removed') receive(c.doc.id, c.doc.data()); });
      settle();
    }, (e) => setStatus('error', e.code || String(e)));
  });
  sync.signIn = async () => {
    try { await auth.signInWithPopup(au, new auth.GoogleAuthProvider()); }
    catch (e) { if (e.code !== 'auth/popup-closed-by-user') setStatus('error', e.code || String(e)); }
  };
  sync.signOut = () => auth.signOut(au);
  return {
    async write(name) {
      if (!uid) return;
      await fs.runTransaction(db, async (tx) => {
        const snap = await tx.get(ref(name));
        tx.set(ref(name), toDocs(mergeStates(store.state, fromDoc(name, snap.exists() ? snap.data() : null)))[name]);
      });
    },
  };
}

function appBackend() {
  onAppEvent('auth', (p) => { const o = JSON.parse(p); if (o.error) return setStatus('error', o.error); onUser(o.name ? { name: o.name } : null); });
  onAppEvent('doc', (p) => { const o = JSON.parse(p); receive(o.name, o.data); settle(); });
  onAppEvent('syncError', (m) => setStatus('error', m));
  sync.signIn = () => bridge.signIn();
  sync.signOut = () => bridge.signOut();
  // Die App hat den entfernten Stand zuvor geliefert (receive hat gemischt), daher genügt Schreiben
  return { write: (name) => ask('writeDoc', name, JSON.stringify(toDocs(store.state)[name])) };
}

export async function initSync(onRemoteChange) {
  rerender = onRemoteChange;
  if (isApp) {
    if (!bridge.syncAvailable?.()) return setStatus('nocfg');
    setStatus('off');
    backend = appBackend(); watchLocal(); bridge.syncStart();
    return;
  }
  let cfg = null;
  try { cfg = (await import('../firebase-config.js')).firebaseConfig; } catch { /* keine Konfiguration */ }
  if (!cfg) return setStatus('nocfg');
  setStatus('off');
  try { backend = await webBackend(cfg); watchLocal(); } catch (e) { setStatus('error', String(e.message || e)); }
}

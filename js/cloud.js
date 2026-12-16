/*
 * Petasia — optional cloud save with Google sign-in (Firebase Auth + Firestore).
 * The game is local-first: it always saves to this device. When you are signed in and online,
 * the save is also copied to the cloud; if you were offline, it is sent as soon as the connection returns.
 * The Firebase SDK is loaded from Google's CDN only when a config exists (js/firebase-config.js).
 */
(function (G) {
  'use strict';
  const PT = G.PT;
  const SDK = 'https://www.gstatic.com/firebasejs/10.14.1/';
  const C = (PT.cloud = {
    enabled: !!G.PETASIA_FIREBASE, status: G.PETASIA_FIREBASE ? 'loading' : 'off', user: null, lastPush: 0, dirty: false,
    hooks: { getState: null, adopt: null, choose: null, changed: null },
  });
  let fb = null, auth = null, db = null, loading = null, pushing = false;

  function set(status) { C.status = status; if (C.hooks.changed) C.hooks.changed(); }

  async function load() {
    if (fb) return fb;
    if (!loading) loading = Promise.all([import(SDK + 'firebase-app.js'), import(SDK + 'firebase-auth.js'), import(SDK + 'firebase-firestore.js')])
      .then(([app, au, fs]) => {
        const a = app.initializeApp(G.PETASIA_FIREBASE);
        auth = au.getAuth(a); db = fs.getFirestore(a);
        fb = { au, fs };
        au.onAuthStateChanged(auth, onUser);
        return fb;
      }).catch((e) => { loading = null; throw e; });
    return loading;
  }

  C.init = function () {
    if (!C.enabled) return;
    if (!navigator.onLine) { set('offline'); return; }
    load().catch(() => set('offline'));
  };

  async function onUser(user) {
    C.user = user ? { uid: user.uid, name: user.displayName || 'Player', email: user.email || '', photo: user.photoURL || '' } : null;
    if (!user) { set('signed-out'); return; }
    await C.sync();
  }

  C.signIn = async function () {
    if (!C.enabled) return;
    try {
      const { au } = await load();
      const provider = new au.GoogleAuthProvider();
      try { await au.signInWithPopup(auth, provider); }
      catch (e) {
        // Popups are blocked in some in-app browsers and installed apps: fall back to a full-page redirect.
        if (e && (e.code === 'auth/popup-blocked' || e.code === 'auth/operation-not-supported-in-this-environment')) await au.signInWithRedirect(auth, provider);
        else if (e && (e.code === 'auth/popup-closed-by-user' || e.code === 'auth/cancelled-popup-request')) return;
        else throw e;
      }
    } catch (e) { set(navigator.onLine ? 'error' : 'offline'); C.error = (e && e.message) || String(e); throw e; }
  };
  C.signOut = async function () {
    if (!fb) return;
    await C.push(true).catch(() => {});
    await fb.au.signOut(auth);
  };

  // First contact after sign-in: decide between this device's save and the cloud's.
  C.sync = async function () {
    if (!fb || !C.user) return;
    if (syncing) return;
    syncing = true; set('syncing');
    try {
      const ref = fb.fs.doc(db, 'saves', C.user.uid);
      const snap = await fb.fs.getDoc(ref);
      const local = C.hooks.getState();
      const remote = snap.exists() ? safeParse(snap.data().json) : null;
      if (remote && remote.started) {
        const sameGame = local.started && local.createdAt === remote.createdAt;
        if (!local.started) C.hooks.adopt(remote, 'Loaded your cloud save.');
        else if (sameGame) { if (PT.isAhead(remote, local)) C.hooks.adopt(remote, 'Cloud save was further ahead: loaded it.'); }
        else {
          const keep = await C.hooks.choose(local, remote);
          if (keep === 'cloud') C.hooks.adopt(remote, 'Loaded your cloud save.');
        }
      }
      syncing = false; C.dirty = true;
      await C.push(true);
    } catch (e) { C.error = (e && e.message) || String(e); set(navigator.onLine ? 'error' : 'offline'); }
    finally { syncing = false; }
  };

  C.push = async function (force) {
    if (!fb || !C.user || pushing || syncing) return; // never write to the cloud while a sync is still deciding which save wins
    if (!force && (!C.dirty || Date.now() - C.lastPush < 45000)) return;
    if (!navigator.onLine) { set('offline'); return; }
    const s = C.hooks.getState();
    if (!s || !s.started) return;
    pushing = true;
    try {
      s.cloud.uid = C.user.uid; s.cloud.lastSync = Date.now();
      await fb.fs.setDoc(fb.fs.doc(db, 'saves', C.user.uid), { json: JSON.stringify(s), score: PT.progressScore(s), updatedAt: Date.now(), v: s.v });
      C.lastPush = Date.now(); C.dirty = false; set('synced');
    } catch (e) { C.error = (e && e.message) || String(e); set(navigator.onLine ? 'error' : 'offline'); }
    finally { pushing = false; }
  };

  let syncing = false;
  function safeParse(json) { try { const s = PT.migrate(JSON.parse(json)); return PT.validSave(s) ? s : null; } catch (e) { return null; } }

  if (G.addEventListener) {
    G.addEventListener('online', () => { if (!C.enabled) return; if (!fb) C.init(); else if (C.user) { C.dirty = true; C.push(true); } });
    G.addEventListener('offline', () => { if (C.enabled) set('offline'); });
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);

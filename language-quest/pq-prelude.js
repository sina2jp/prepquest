/* PrepQuest prelude (runs first, before the quest). Keeps each learner's saved data apart on this device: every storage
   name gets the learner's own prefix, and the names that change are noted so pq-sync.js can save them to the learner's
   account. Nobody signed in on this device: the quest runs as a guest (saved on this device only, under its own prefix,
   with a small banner offering a grown-up's sign-in). Signed in but no learner chosen: the page goes to the Account page.
   Nothing in this file talks to a network. */
(function () {
  'use strict';
  var W = window, APP = 'language', ACCOUNT = '../account/', EDITION = 'public';
  var realLS = null, realSS = null;
  try { realLS = W.localStorage; realLS.getItem('x'); } catch (e) { realLS = null; }
  try { realSS = W.sessionStorage; realSS.getItem('x'); } catch (e) { realSS = null; }
  W.__PQ_REAL = realLS; W.__PQ_REAL_SS = realSS;

  // ---- who is playing on this device (chosen on the sign-in page) ----
  var s = null;
  try { s = JSON.parse(realLS.getItem('pq.session')); } catch (e) {}
  var lid = s && s.v === 1 && typeof s.lid === 'string' && /^[A-Za-z0-9_-]{6,64}$/.test(s.lid) ? s.lid : '';
  var testing = /[?&]pqtest=1\b/.test(location.search) && /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  if (EDITION.indexOf('__') === 0) EDITION = 'public';
  // a grown-up is signed in on this device when the Account page has left its sign-in note (pq.auth)
  var signedIn = false;
  try { var au = JSON.parse(realLS.getItem('pq.auth')); signedIn = !!(au && au.uid && au.rt); } catch (e) {}
  // nobody signed in: play as a guest. Progress stays on this device; no sign-in, sync or AI calls (D1)
  var guest = !lid && !testing && !!realLS && !signedIn && EDITION !== 'family';
  var NS = (EDITION === 'family' ? 'pqf:' : 'pq:') + (lid || (guest ? 'guest' : '_none')) + ':';
  var pending = !!(s && s.pending);
  W.__PQ_NS = NS; W.__PQ_LID = lid; W.__PQ_APP = APP; W.__PQ_EDITION = EDITION; W.__PQ_GUEST = guest;
  W.__PQ_FROZEN = false;                    // true: drop the quest's writes (no learner yet, or about to reload)
  W.__PQ_PREPULL = !!lid && !pending;       // true until this learner's saved progress has been brought down
  W.__PQ_PL = Date.now().toString(36) + Math.random().toString(36).slice(2, 6); // this page load
  if (!lid && realLS && !testing && !guest) {               // signed in, nobody chosen yet: "Who's playing?"
    W.__PQ_FROZEN = true;
    try { location.replace(new URL(ACCOUNT + '?return=' + encodeURIComponent(location.href), location.href).href); } catch (e) {}
  }

  // ---- what changed, for the sync (kept in the browser's own storage, outside every learner's prefix) ----
  var DIRTY = 'pq.dirty:' + EDITION + ':' + lid, dirty = {}, timer = 0;
  try { dirty = JSON.parse(realLS.getItem(DIRTY)) || {}; } catch (e) { dirty = {}; }
  function persist() { timer = 0; try { realLS.setItem(DIRTY, JSON.stringify(dirty)); } catch (e) {} }
  function note(k) {
    if (!lid) return;
    var first = !dirty[k];
    // a change made before this learner's progress arrived, or while the page is in the background, comes from an old copy:
    // it never replaces a newer change from another device
    var stale = W.__PQ_PREPULL || document.visibilityState === 'hidden';
    dirty[k] = [Date.now(), stale ? W.__PQ_PL : 0];
    if (first) persist(); else if (!timer) timer = setTimeout(persist, 400);
    try { W.dispatchEvent(new Event('pq:dirty')); } catch (e) {}
  }
  W.__PQ_FLUSH_DIRTY = function () { if (timer) { clearTimeout(timer); persist(); } };
  W.__PQ_TAKE_DIRTY = function () { W.__PQ_FLUSH_DIRTY(); try { return JSON.parse(realLS.getItem(DIRTY)) || {}; } catch (e) { return {}; } };
  W.__PQ_MARK_DIRTY = function (k, stamp) { if (!dirty[k]) { dirty[k] = stamp; persist(); } };
  W.__PQ_CLEAR_DIRTY = function (k, was) { var d = dirty[k]; if (d && (!was || (d[0] === was[0] && d[1] === was[1]))) { delete dirty[k]; persist(); } };
  W.addEventListener('pagehide', function () { W.__PQ_FLUSH_DIRTY(); });

  // the sign-in itself (Firebase) keeps its own names, shared by every learner on this device
  function shared(k) { return typeof k === 'string' && (k.indexOf('firebase:') === 0 || k === '__sak'); }
  // no "bring your own AI key" in the public edition: the key's name reads as empty and is never saved (D3)
  function banned(k) { return EDITION !== 'family' && /^familyApps\.anthropicKey\b/.test(String(k)); }
  try {   // PrepQuest's own old copies only (pq:<learner>:...); the family apps' plain names are never touched
    for (var bi = realLS ? realLS.length - 1 : -1; bi >= 0; bi--) { var bk = realLS.key(bi); if (bk && /^pq:[^:]+:familyApps\.anthropicKey\b/.test(bk)) realLS.removeItem(bk); }
  } catch (e) {}
  function wrap(real, track) {
    function keys() { var out = []; try { for (var i = 0; i < real.length; i++) { var k = real.key(i); if (k && k.indexOf(NS) === 0 && !banned(k.slice(NS.length))) out.push(k.slice(NS.length)); } } catch (e) {} return out; }
    function name(k) { k = String(k); return shared(k) ? k : NS + k; }
    function set(k, v) { k = String(k); if ((W.__PQ_FROZEN && !shared(k)) || banned(k)) return; real.setItem(name(k), String(v)); if (track && !shared(k)) note(k); }
    function del(k) { k = String(k); if ((W.__PQ_FROZEN && !shared(k)) || banned(k)) return; var had = real.getItem(name(k)) !== null; real.removeItem(name(k)); if (track && had && !shared(k)) note(k); }
    var api = {
      getItem: function (k) { return banned(k) ? null : real.getItem(name(k)); },
      setItem: set,
      removeItem: del,
      clear: function () { keys().forEach(del); },
      key: function (i) { var ks = keys(); return i >= 0 && i < ks.length ? ks[i] : null; },
    };
    var own = Object.prototype.hasOwnProperty, base = Object.prototype;
    function isApi(p) { return typeof p === 'string' && own.call(api, p); }
    if (typeof Proxy !== 'function') { Object.defineProperty(api, 'length', { configurable: true, get: function () { return keys().length; } }); return api; }
    // An empty target: every name is answered by the traps, so listing keys (Object.keys, for-in, JSON.stringify,
    // hasOwnProperty) works the way it does on the browser's own storage object.
    var proto = null; try { proto = Object.getPrototypeOf(real); } catch (e) {}
    var target = Object.create(proto || base);
    function stored(p) { if (typeof p !== 'string' || banned(p)) return null; try { return real.getItem(name(p)); } catch (e) { return null; } }
    return new Proxy(target, {
      get: function (t, p) {
        if (isApi(p)) return api[p];
        if (p === 'length') return keys().length;
        if (p in base) return base[p];
        var v = stored(p); return v === null ? undefined : v;
      },
      set: function (t, p, v) { if (typeof p === 'string' && !isApi(p) && p !== 'length') set(p, v); return true; },
      deleteProperty: function (t, p) { if (typeof p === 'string') del(p); return true; },
      has: function (t, p) { return isApi(p) || p === 'length' || p in base || stored(p) !== null; },
      ownKeys: function () { var seen = {}, out = []; keys().forEach(function (k) { if (!own.call(seen, k)) { seen[k] = 1; out.push(k); } }); return out; },
      getOwnPropertyDescriptor: function (t, p) { var v = stored(p); return v === null ? undefined : { value: v, writable: true, enumerable: true, configurable: true }; },
      defineProperty: function (t, p, d) { if (typeof p !== 'string' || !d || d.configurable === false || !('value' in d)) return false; set(p, d.value); return true; },
    });
  }
  [['localStorage', realLS, true], ['sessionStorage', realSS, false]].forEach(function (x) {
    if (!x[1]) return; // no storage (a sandbox): the quest already copes
    var mine = wrap(x[1], x[2]);
    try { Object.defineProperty(W, x[0], { configurable: true, get: function () { return mine; } }); } catch (e) {}
  });

  // ---- the learner's prefix has to be really in place ------------------------------------------
  // PrepQuest shares this site with the family apps, so every name it saves must carry the prefix above. If the browser
  // would not let this page put its own storage in front of the browser's, the quest would save under the plain names
  // the family apps use. Rather than risk that, the quest stops here: storage is switched off for this page and a short
  // note replaces it. PQ_GUARD_V1
  if (realLS && W.localStorage === realLS) {
    W.__PQ_FROZEN = true;
    try {                                     // no reads either: the plain names stay unreadable from this page
      var SP = Object.getPrototypeOf(realLS);
      SP.getItem = function () { return null; };
      SP.key = function () { return null; };
      SP.setItem = SP.removeItem = SP.clear = function () {};
    } catch (e) {}
    var stop = function () {
      try {
        var el = document.documentElement; while (el.firstChild) el.removeChild(el.firstChild);
        var p = document.createElement('p');
        p.setAttribute('style', 'margin:2em auto;max-width:34em;padding:0 1em;font:17px/1.5 system-ui,-apple-system,Segoe UI,sans-serif;color:#2b2b2b');
        p.textContent = 'This browser will not let PrepQuest keep its saved work separate from the other apps on this site, so the quest has stopped instead of risking a mix-up. Please try another browser.';
        el.appendChild(p);
      } catch (e) {}
    };
    if (document.body) stop(); else document.addEventListener('DOMContentLoaded', stop);
    return;
  }
  // other tabs: pass on only this learner's own changes, with their plain names (the sign-in's own names pass as they are)
  W.addEventListener('storage', function (e) {
    if (e.__pq || shared(e.key)) return;
    e.stopImmediatePropagation();
    if (e.key !== null && String(e.key).indexOf(NS) !== 0) return;
    try { var ev = new StorageEvent('storage', { key: e.key === null ? null : e.key.slice(NS.length), oldValue: e.oldValue, newValue: e.newValue, url: e.url }); ev.__pq = true; W.dispatchEvent(ev); } catch (x) {}
  }, true);
  function sharedDb(n) { return /^firebase/.test(String(n)); }
  try {
    var idb = W.indexedDB;
    if (idb) {
      var open = idb.open.bind(idb), delDb = idb.deleteDatabase.bind(idb);
      idb.open = function (n, v) { var m = sharedDb(n) ? n : NS + n; return v === undefined ? open(m) : open(m, v); };
      idb.deleteDatabase = function (n) { return delDb(sharedDb(n) ? n : NS + n); };
    }
  } catch (e) {}
  try {
    var BC = W.BroadcastChannel;
    if (BC) { var B = function (n) { return new BC(NS + n); }; B.prototype = BC.prototype; W.BroadcastChannel = B; }
  } catch (e) {}
  try {
    var LK = navigator.locks;
    if (LK && LK.request) { var req = LK.request.bind(LK); LK.request = function (n) { var a = Array.prototype.slice.call(arguments); a[0] = NS + n; return req.apply(null, a); }; }
  } catch (e) {}

  // ---- a new release took over this page (its service worker changed): save, then reload once so old and new files
  // never run together. Only when an older worker controlled the page; at most once a minute (no reload loops).
  try {
    var swc = navigator.serviceWorker;
    if (swc && swc.controller) {
      swc.addEventListener('controllerchange', function () {
        var last = 0; try { last = Number(realSS && realSS.getItem('pq.swReload')) || 0; } catch (e) {}
        if (Date.now() - last < 60000) return;
        try { realSS && realSS.setItem('pq.swReload', String(Date.now())); } catch (e) {}
        try { W.__PQ_FLUSH_DIRTY(); } catch (e) {}
        W.__PQ_FROZEN = true;
        location.reload();
      });
    }
  } catch (e) {}

  // ---- a guest sees one calm line about where progress is kept, with a grown-up's way to sign in (D1) ----
  if (guest) {
    var showGuest = function () {
      try {
        if (!document.body || document.getElementById('pq-guest') || (realSS && realSS.getItem('pq.guestBannerOff'))) return;
        var bar = document.createElement('div'); bar.id = 'pq-guest'; bar.setAttribute('role', 'note');
        bar.setAttribute('style', 'display:block;margin:0;padding:7px 48px 7px 12px;position:relative;'
          + 'background:#fff8e1;color:#2b2b2b;border-bottom:1px solid #ecd9a4;font:14px/1.4 system-ui,-apple-system,Segoe UI,sans-serif;text-align:left;z-index:2');
        var t = document.createElement('span'); t.textContent = 'Playing as a guest. A grown-up can sign in to save progress on every device.';
        var a = document.createElement('a'); a.textContent = 'Sign in';
        a.href = new URL(ACCOUNT + '?return=' + encodeURIComponent(location.href), location.href).href;
        a.setAttribute('style', 'color:#1f4f8a;font-weight:700;display:inline-block;padding:12px 6px;margin:-12px 0');
        var x = document.createElement('button'); x.type = 'button'; x.textContent = '\u00d7'; x.setAttribute('aria-label', 'Hide this note');
        x.setAttribute('style', 'position:absolute;right:2px;top:50%;transform:translateY(-50%);width:44px;height:44px;border:0;background:none;font-size:22px;line-height:1;color:#555;cursor:pointer');
        x.onclick = function () { try { realSS && realSS.setItem('pq.guestBannerOff', '1'); } catch (e) {} if (bar.parentNode) bar.parentNode.removeChild(bar); };
        bar.appendChild(t); bar.appendChild(document.createTextNode(' ')); bar.appendChild(a); bar.appendChild(x);
        document.body.insertBefore(bar, document.body.firstChild);
      } catch (e) {}
    };
    if (document.body) showGuest(); else document.addEventListener('DOMContentLoaded', showGuest);
  }

  // ---- until this learner's progress is here, the page stays covered (the quest must not start from an old copy) ----
  if (W.__PQ_PREPULL && !testing) {
    var root = document.documentElement, cover = null, waitTimer = 0, offTimer = 0;
    try { root.style.visibility = 'hidden'; } catch (e) {}
    var done = function () {
      W.__PQ_PREPULL = false; clearTimeout(waitTimer); clearTimeout(offTimer);
      try { if (cover && cover.parentNode) cover.parentNode.removeChild(cover); root.style.visibility = ''; } catch (e) {}
    };
    W.__PQ_READY = done;
    // no answer: offer to play on this device only (what is saved here goes up next time); after 20 seconds, just play
    W.__PQ_GO_OFFLINE = function () { W.__PQ_OFFLINE = true; done(); };
    var showCover = function () {
      if (!W.__PQ_PREPULL || cover || !document.body) return;
      cover = document.createElement('div');
      var st = cover.style;
      st.visibility = 'visible'; st.position = 'fixed'; st.top = st.left = st.right = st.bottom = '0'; st.zIndex = '2147483647'; st.background = '#fbfaf7'; st.color = '#2b2b2b';
      st.display = 'flex'; st.flexDirection = 'column'; st.alignItems = 'center'; st.justifyContent = 'center'; st.gap = '14px';
      st.font = '17px system-ui, -apple-system, Segoe UI, sans-serif';
      var p = document.createElement('p'); p.textContent = 'Loading ' + ((s && s.name) || 'your') + (s && s.name ? '’s' : '') + ' progress…'; p.style.margin = '0';
      cover.appendChild(p); document.body.appendChild(cover);
      waitTimer = setTimeout(function () {
        if (!cover) return;
        var b = document.createElement('button'); b.type = 'button'; b.textContent = 'Play on this device for now';
        b.style.font = 'inherit'; b.style.padding = '10px 16px'; b.style.borderRadius = '10px'; b.style.border = '1px solid #999'; b.style.background = '#fff'; b.style.cursor = 'pointer';
        b.onclick = W.__PQ_GO_OFFLINE; cover.appendChild(b);
      }, 6000);
    };
    if (document.body) showCover(); else document.addEventListener('DOMContentLoaded', showCover);
    offTimer = setTimeout(function () { if (W.__PQ_PREPULL) W.__PQ_GO_OFFLINE(); }, 20000);
  } else {
    W.__PQ_READY = function () { W.__PQ_PREPULL = false; };
  }

  // ---- the daily plan follows the quests a learner opens ----
  // The first time a learner opens a quest, it is added to every day of their plan (contest math 20 minutes, the others
  // 15). Which quests were added is noted under a name of its own, so each quest is added only once and the learner's
  // own later change to the plan is never undone. A day that has no list at all (no plan yet) gets the quests opened so
  // far, so the shared rewards module never falls back to its own list of quests, some of which this edition lacks.
  try {
    var ls = W.localStorage, PLAN = 'familyApps.today.v1', ADDED = 'prepquest.planAdded.v1';
    var has = function (o, k) { return Object.prototype.hasOwnProperty.call(o, k); };
    var MINUTES = { math: 15, grammar: 15, music: 15, security: 15, code: 15, language: 10 };
    var DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
    var readObj = function (k) { try { var v = JSON.parse(ls.getItem(k)); return v && typeof v === 'object' && !Array.isArray(v) ? v : null; } catch (e) { return null; } };
    if ((lid || guest) && ls && has(MINUTES, APP)) {
      var noteObj = readObj(ADDED);
      var added = noteObj && noteObj.apps && typeof noteObj.apps === 'object' && !Array.isArray(noteObj.apps) ? noteObj.apps : {};
      var plan = readObj(PLAN);
      var days = plan && plan.days && typeof plan.days === 'object' && !Array.isArray(plan.days) ? plan.days : {};
      var fresh = !has(added, APP), gaps = DAYS.some(function (d) { return !Array.isArray(days[d]); });
      if (fresh || gaps) {
        var opened = Object.keys(added).filter(function (a) { return has(MINUTES, a); });
        if (opened.indexOf(APP) < 0) opened.push(APP);
        DAYS.forEach(function (d) {
          if (!Array.isArray(days[d])) days[d] = opened.map(function (a) { return { app: a, minutes: MINUTES[a] }; });
          else if (fresh && !days[d].some(function (x) { return x && x.app === APP; })) days[d].push({ app: APP, minutes: MINUTES[APP] });
        });
        var at = new Date().toISOString();
        ls.setItem(PLAN, JSON.stringify({ v: 1, days: days, updatedAt: at }));
        if (fresh) { added[APP] = at; ls.setItem(ADDED, JSON.stringify({ v: 1, apps: added })); }
      }
    }
  } catch (e) {}
  W.PREPQUEST = { app: APP, edition: EDITION, account: ACCOUNT, guest: guest, learner: lid ? { id: lid, name: (s && s.name) || '', pending: pending } : null };
})();

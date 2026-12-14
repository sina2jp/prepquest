/* 00-core.js */
/* Grammar & Spelling Quest — core: namespace, helpers, storage, progress, router, toast, modal, skin words. */
(function () {
  'use strict';
  var G = window;
  var GQ = (G.GQ = G.GQ || {});
  GQ.version = '202612061025';
  GQ.app = 'grammar';
  GQ.speed = 1; // tests raise this to run timers faster

  // ---------- small helpers ----------
  GQ.$ = function (sel, root) { return (root || document).querySelector(sel); };
  GQ.$$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };
  GQ.clamp = function (v, a, b) { return Math.max(a, Math.min(b, v)); };
  GQ.rand = function (n) { return Math.floor(Math.random() * n); };
  GQ.pick = function (a) { return a[Math.floor(Math.random() * a.length)]; };
  GQ.shuffle = function (a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; };
  GQ.sample = function (a, n) { return GQ.shuffle(a).slice(0, n); };
  GQ.uniq = function (a) { var s = {}, o = []; a.forEach(function (x) { var k = typeof x === 'string' ? x : JSON.stringify(x); if (!s[k]) { s[k] = 1; o.push(x); } }); return o; };
  GQ.sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms / (GQ.speed || 1)); }); };
  GQ.pad2 = function (n) { return (n < 10 ? '0' : '') + n; };
  GQ.today = function (d) { d = d || new Date(); return d.getFullYear() + '-' + GQ.pad2(d.getMonth() + 1) + '-' + GQ.pad2(d.getDate()); };
  GQ.parseDay = function (s) { var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(s || '')); return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null; };
  GQ.addDays = function (day, n) { var d = GQ.parseDay(day) || new Date(); return GQ.today(new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)); };
  GQ.daysBetween = function (a, b) { var x = GQ.parseDay(a), y = GQ.parseDay(b); if (!x || !y) return 0; return Math.round((y - x) / 864e5); };
  /** the local day (YYYY-MM-DD) of a saved ISO timestamp, for date labels */
  GQ.localDay = function (iso) { var d = new Date(iso); return isNaN(d.getTime()) ? String(iso || '').slice(0, 10) : GQ.today(d); };
  GQ.weekStart = function (d) { d = d || new Date(); return GQ.today(new Date(d.getFullYear(), d.getMonth(), d.getDate() - d.getDay())); };
  GQ.plural = function (n, w, pl) { return n + ' ' + (n === 1 ? w : (pl || w + 's')); };
  GQ.esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  GQ.cap = function (s) { s = String(s || ''); return s.charAt(0).toUpperCase() + s.slice(1); };

  // ---------- skins: Oldrealm (default) and Starlit Grove (no game names) ----------
  GQ.isGrove = function () { return !!(GQ.P && GQ.P.settings.look === 'grove'); };
  GQ.WORDS = {
    goldbeetle: ['Gold Goldbeetle', 'Golden Beetle'], goldbeetles: ['Gold Goldbeetles', 'Golden Beetles'],
    market: ['Oldrealm Market', 'Grove Market'], fairy: ['fairy', 'firefly'], glimmer: ['Glimmer', 'Glim'], hero: ['Ranger', 'Wren'],
    gemcoins: ['gemcoins', 'gems'], temple: ['temple', 'vault'], temples: ['temples', 'vaults'], boss: ['boss', 'shade'],
    grapplevine: ['Grapplevine Speller', 'Grapple Speller'], forge: ['Stonekin Word Forge', 'Rockling Word Forge'], gauntlet: ['Grammar Gauntlet', 'Grammar Gauntlet'],
    field: ['Oldrealm Field', 'the Wide World'], world: ['Oldrealm', 'Everwild'], scroll: ['Scroll', 'Scroll'],
  };
  GQ.word = function (k) { var w = GQ.WORDS[k]; if (!w) return k; return GQ.isGrove() ? w[1] : w[0]; };
  // content tokens -> names per skin (see CONTENT.md); every token is a capitalized proper word in both skins
  GQ.TOKENS = {
    hero: ['Ranger', 'Wren'], fairy: ['Glimmer', 'Glim'], princess: ['Princess Auralis', 'Princess Lumi'], fernlyn: ['Fernlyn', 'Fern'],
    boulderon: ['Boulderon', 'Boulder'], marinelle: ['Princess Marinelle', 'Princess Coral'], cloverly: ['Cloverly', 'Clover'], vespera: ['Vespera', 'Sage Willow'],
    owl: ['Hootwise Greywing', 'Old Owl'], forest: ['Mosswood Forest', 'Starlit Grove'], village: ['Hillhaven Village', 'Lantern Village'],
    castle: ['Oldrealm Castle', 'Everwild Castle'], lake: ['Lake Lunaris', 'Lake Lumen'], ranch: ['Sunnymead Ranch', 'Clover Ranch'],
    land: ['Oldrealm', 'Everwild'], stonekin: ['Stonekin', 'Rockling'], stonekins: ['Stonekins', 'Rocklings'], riverkin: ['Riverkin', 'Merling'], riverkins: ['Riverkins', 'Merlings'],
  };
  GQ.tok = function (s) {
    if (s == null) return '';
    var g = GQ.isGrove() ? 1 : 0;
    return String(s).replace(/\{([a-z]+)\}/g, function (m, k) { var t = GQ.TOKENS[k]; return t ? t[g] : m; });
  };

  /** h('div.cls', {attrs/on*}, children) — tiny DOM builder. */
  GQ.h = function (tag, attrs, kids) {
    var m = /^([a-z0-9]+)?((?:[.#][\w-]+)*)$/i.exec(tag) || [];
    var el = document.createElement(m[1] || 'div');
    (m[2] || '').replace(/([.#])([\w-]+)/g, function (_, t, v) { if (t === '.') el.classList.add(v); else el.id = v; });
    if (attrs && (typeof attrs !== 'object' || attrs.nodeType || Array.isArray(attrs))) { kids = attrs; attrs = null; }
    if (attrs) Object.keys(attrs).forEach(function (k) {
      var v = attrs[k];
      if (v == null || v === false) return;
      if (k === 'class') String(v).split(/\s+/).forEach(function (c) { if (c) el.classList.add(c); });
      else if (k === 'style' && typeof v === 'object') Object.keys(v).forEach(function (s) { if (s.indexOf('--') === 0) el.style.setProperty(s, v[s]); else el.style[s] = v[s]; });
      else if (k === 'text') el.textContent = v;
      else if (k === 'html') el.innerHTML = v;
      else if (k.indexOf('on') === 0 && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
      else if (v === true) el.setAttribute(k, '');
      else el.setAttribute(k, v);
    });
    GQ.append(el, kids);
    return el;
  };
  GQ.append = function (el, kids) {
    if (kids == null || kids === false) return el;
    if (!Array.isArray(kids)) kids = [kids];
    kids.forEach(function (k) {
      if (k == null || k === false) return;
      if (Array.isArray(k)) return GQ.append(el, k);
      el.appendChild(k.nodeType ? k : document.createTextNode(String(k)));
    });
    return el;
  };
  GQ.svg = function (markup, cls) { var d = document.createElement('span'); d.className = 'svgwrap' + (cls ? ' ' + cls : ''); d.innerHTML = markup; return d; };
  /** text with only <i>…</i> allowed (titles of works); everything else is escaped */
  GQ.rich = function (s, tag) {
    var el = document.createElement(tag || 'span');
    var parts = String(GQ.tok(s)).split(/(<i>.*?<\/i>)/g);
    parts.forEach(function (p) { if (!p) return; var m = /^<i>(.*)<\/i>$/.exec(p); if (m) { var i = document.createElement('i'); i.textContent = m[1]; el.appendChild(i); } else el.appendChild(document.createTextNode(p)); });
    return el;
  };
  GQ.plain = function (s) { return GQ.tok(s).replace(/<\/?i>/g, ''); };

  // ---------- events ----------
  var bus = {};
  GQ.on = function (ev, fn) { (bus[ev] = bus[ev] || []).push(fn); return function () { bus[ev] = (bus[ev] || []).filter(function (f) { return f !== fn; }); }; };
  GQ.emit = function (ev, data) { (bus[ev] || []).slice().forEach(function (f) { try { f(data); } catch (e) { GQ.logError(e); } }); };
  GQ.errors = [];
  GQ.logError = function (e) { try { GQ.errors.push(String(e && (e.stack || e.message) || e)); if (GQ.errors.length > 50) GQ.errors.shift(); console.error(e); } catch (x) {} };

  // ---------- storage (falls back to memory in sandboxed previews) ----------
  var mem = {};
  var ls = null;
  try { ls = G.localStorage; var k = '__gq_probe'; ls.setItem(k, '1'); ls.removeItem(k); } catch (e) { ls = null; }
  GQ.storageOK = !!ls;
  // ---------- players: the kid (default) and "Grown-up" ----------
  // Every app-owned key goes through GQ.store; the grown-up player gets its own copy "<key>@gp". Family keys
  // (familyApps.*, questkit.*) belong to the shared modules and are never namespaced here.
  // The player comes from the shared wallet (FamilyWallet.player, 1.4.1+): 'kid' | 'grownup' | 'view' (his run, view-only,
  // on a grown-up device). App keys in NS_KEYS go through FW.player.storage(): "<key>@gp" for the grown-up, his copy
  // read-only in 'view'. Without the module (tests, old builds) the same rules run locally.
  GQ.NS_KEYS = { 'grammarQuest.v1': 1, 'grammarQuest.archive.v1': 1 };
  var base = {
    getItem: function (k) { try { return ls ? ls.getItem(k) : (k in mem ? mem[k] : null); } catch (e) { return null; } },
    setItem: function (k, v) { try { if (ls) ls.setItem(k, v); else mem[k] = v; } catch (e) { mem[k] = v; } },
    removeItem: function (k) { try { if (ls) ls.removeItem(k); else delete mem[k]; } catch (e) {} },
  };
  var localMode = 'kid', ps = null;
  function FWP() { var f = G.FamilyWallet; return f && f.player && typeof f.player.storage === 'function' ? f.player : null; }
  GQ.playerMode = function () { var p = FWP(); try { return p ? p.mode() : localMode; } catch (e) { return localMode; } };
  GQ.isGrownup = function () { return GQ.playerMode() === 'grownup'; };
  GQ.viewOnly = function () { return GQ.playerMode() === 'view'; };
  Object.defineProperty(GQ, 'player', { get: function () { return GQ.isGrownup() ? 'gp' : 'kid'; } });
  function nsStore() { var p = FWP(); if (p) { if (!ps) ps = p.storage(Object.keys(GQ.NS_KEYS), base); return ps; } return null; }
  function backend(key) {
    if (!GQ.NS_KEYS[key]) return { s: base, k: key };
    var s = nsStore(); if (s) return { s: s, k: key };
    return { s: base, k: localMode === 'grownup' ? key + '@gp' : key, ro: localMode === 'view' };
  }
  GQ.store = {
    get: function (key, dflt) { var b = backend(key); try { var v = b.s.getItem(b.k); return v == null ? dflt : JSON.parse(v); } catch (e) { return dflt; } },
    set: function (key, val) { var b = backend(key); if (b.ro) return; b.s.setItem(b.k, JSON.stringify(val)); },
    remove: function (key) { var b = backend(key); if (b.ro) return; b.s.removeItem(b.k); },
    raw: function (key) { var b = backend(key); return b.s.getItem(b.k); },
  };
  GQ._setLocalMode = function (m) { localMode = m; };
  /** the kid's nickname, read from his own key (for "Back to …" while the grown-up plays) */
  GQ.kidName = function () { try { var v = base.getItem('grammarQuest.v1'); var p = v ? JSON.parse(v) : null; return (p && p.nickname) || null; } catch (e) { return null; } };

  // ---------- progress (grammarQuest.v1) ----------
  var KEY = 'grammarQuest.v1';
  GQ.KEYS = { progress: KEY, pin: 'grammarQuest.pin.v1', school: 'grammarQuest.schoolList.v1', archive: 'grammarQuest.archive.v1', test: 'grammarQuest.test' };
  function fresh() {
    return {
      v: 1, created: new Date().toISOString(), nickname: null,
      settings: { look: 'oldrealm', font: 'standard', readAloud: true, music: true, sfx: true, clips: true, keyboard: 'auto', grade: 4, motion: true },
      placement: { done: false, grade: 4, at: null, score: null },
      spell: { week: null, lists: {}, words: {}, bee: { best: 0, rounds: 0 }, dict: { done: {} } },
      skills: {},
      games: { grapplevine: { best: 0, plays: 0 }, gauntlet: { best: 0, plays: 0 }, forge: { best: 0, plays: 0 }, bosses: {} },
      session: { day: null, steps: {}, days: {} },
      writes: [],
      secrets: { found: {} },
      stats: { words: 0, wordsRight: 0, items: 0, itemsRight: 0, lessons: 0, bosses: 0, writes: 0, perfectLists: 0, streakBest: 0 },
      paid: {}, oncePending: {},
      seen: {},
    };
  }
  GQ.fresh = fresh;
  GQ.load = function () {
    var p = GQ.store.get(KEY, null);
    var f = fresh();
    if (!p || typeof p !== 'object') return f;
    Object.keys(f).forEach(function (k) {
      if (f[k] === null) { if (p[k] === undefined) p[k] = null; }
      else if (p[k] == null || typeof p[k] !== typeof f[k] || Array.isArray(p[k]) !== Array.isArray(f[k])) p[k] = f[k];
      else if (f[k] && typeof f[k] === 'object' && !Array.isArray(f[k])) Object.keys(f[k]).forEach(function (j) { if (p[k][j] == null) p[k][j] = f[k][j]; });
    });
    return p;
  };
  GQ.P = null; // the progress object
  /** in 'view' mode (his run on a grown-up device) nothing is saved */
  GQ.save = function () { if (GQ.P && !GQ.staleProgress && !GQ.viewOnly()) GQ.store.set(KEY, GQ.P); GQ.emit('saved'); };
  /** after a player switch: start the other run from its own keys (the dist reloads; the preview re-inits in place) */
  GQ.afterPlayerSwitch = function () {
    if (!GQ.PREVIEW) { try { G.location.reload(); return; } catch (e) {} }
    GQ.P = GQ.load(); GQ.gpDefaults(); GQ.applyLook && GQ.applyLook(); GQ.home();
  };
  GQ.gpDefaults = function () { if (GQ.isGrownup() && GQ.P && !GQ.P.nickname) { GQ.P.nickname = 'Grown-up'; GQ.P.settings.unlockAll = true; GQ.P.settings.readAloud = false; } };
  /** switch players without the module (tests and builds without FamilyWallet): same rules, local only */
  GQ.setPlayer = function (p) {
    var want = p === 'gp' || p === 'grownup' ? 'grownup' : 'kid', f = FWP();
    if (f) return f.set(want).then(function (r) { if (r && r.ok) GQ.afterPlayerSwitch(); return r; });
    GQ.save(); localMode = want; GQ.afterPlayerSwitch(); return Promise.resolve({ ok: true, player: want });
  };
  GQ.resetProgress = function () { GQ.P = fresh(); GQ.save(); };
  GQ.progressKey = KEY;

  // ---------- router ----------
  GQ.screens = {};
  var stack = [];
  var current = null;
  GQ.current = function () { return current; };
  GQ.stackDepth = function () { return stack.length; };
  GQ.go = function (name, params, opts) {
    opts = opts || {};
    if (!GQ.screens[name]) { GQ.logError(new Error('no screen ' + name)); name = 'home'; }
    if (current && !opts.back && !opts.replace && !current.noStack) stack.push({ name: current.name, params: current.params });
    if (stack.length > 40) stack.shift();
    render(name, params || {});
  };
  GQ.back = function () {
    if (current && current.onBack && current.onBack() === false) return;
    var prev = stack.pop();
    if (!prev) prev = { name: 'home', params: {} };
    render(prev.name, prev.params, true);
  };
  GQ.home = function () { stack = []; render('home', {}, true); };
  GQ.refresh = function () { if (current) render(current.name, current.params, true); };
  function render(name, params, isBack) {
    if (current && current.cleanup) { try { current.cleanup(); } catch (e) { GQ.logError(e); } }
    GQ.emit('leave', current);
    var root = GQ.$('#screen');
    root.innerHTML = '';
    var spec;
    try { spec = GQ.screens[name](params) || {}; }
    catch (e) { GQ.logError(e); spec = { el: GQ.h('div.card', [GQ.h('p.say', 'Oops. Let us go home.'), GQ.h('div.actions', [GQ.h('button.btn.primary', { onclick: GQ.home }, 'Home')])]), title: 'Oops' }; }
    spec.name = name; spec.params = params;
    current = spec;
    root.setAttribute('data-screen', name);
    root.setAttribute('data-kid', spec.parent ? '0' : '1');
    root.className = 'screen' + (spec.cls ? ' ' + spec.cls : '');
    if (spec.el) root.appendChild(spec.el);
    GQ.topbar(spec);
    GQ.setScene(spec.bg || 'mosswood');
    if (spec.music !== undefined && GQ.audio) GQ.audio.bgm(spec.music);
    try { root.scrollTop = 0; G.scrollTo(0, 0); } catch (e) {}
    if (spec.mounted) setTimeout(function () { try { spec.mounted(); } catch (e) { GQ.logError(e); } }, 0);
    try { if (!spec.parent && !spec.noHash && G.history && G.history.replaceState && !GQ.PREVIEW) G.history.replaceState(null, '', '#' + name); } catch (e) {}
    GQ.emit('screen', spec);
  }

  // ---------- scene background ----------
  GQ.setScene = function (placeId) {
    var bgEl = GQ.$('#scene');
    if (!bgEl || !GQ.art) return;
    var url = GQ.art.place(placeId);
    if (bgEl.getAttribute('data-place') === placeId + '|' + url) return;
    bgEl.setAttribute('data-place', placeId + '|' + url);
    bgEl.style.backgroundImage = url ? 'url("' + url + '")' : '';
  };

  // ---------- toast ----------
  GQ.toast = function (text, ms) {
    GQ.$$('.toast').forEach(function (t) { t.remove(); });
    var t = GQ.h('div.toast', { role: 'status' }, text);
    document.body.appendChild(t);
    setTimeout(function () { t.classList.add('show'); }, 10);
    setTimeout(function () { t.classList.remove('show'); setTimeout(function () { t.remove(); }, 300); }, ms || 2400);
  };

  // ---------- modal (PIN pad and confirmations) ----------
  GQ.modal = function (content, opts) {
    opts = opts || {};
    var wrap = GQ.h('div.modal', { role: 'dialog', 'aria-modal': 'true' });
    var box = GQ.h('div.modal-box' + (opts.wide ? '.wide' : ''), content);
    wrap.appendChild(box);
    document.body.appendChild(wrap);
    var api = { el: box, close: function () { wrap.remove(); document.removeEventListener('keydown', onKey, true); if (opts.onClose) opts.onClose(); } };
    function onKey(e) { if (e.key === 'Escape' && opts.dismiss !== false) { e.stopPropagation(); api.close(); } }
    document.addEventListener('keydown', onKey, true);
    if (opts.dismiss !== false) wrap.addEventListener('click', function (e) { if (e.target === wrap) api.close(); });
    return api;
  };
})();

/* 01-media.js */
/* Grammar & Spelling Quest — art (kit images in script packs), music, sound effects, speech and read-aloud. */
(function () {
  'use strict';
  var GQ = window.GQ, h = GQ.h;

  // ---------- art ----------
  var A = (GQ.art = {});
  function M() { return window.GQ_ART || {}; }
  A.url = function (key) { return M()[key] || null; };
  A.isGrove = function () { return GQ.isGrove(); };
  A.tall = function () { try { return window.innerWidth / Math.max(1, window.innerHeight) < 0.8; } catch (e) { return false; } };
  var PLACES = {
    home: 'mosswood', spelling: 'hillhaven', grammar: 'temple_of_dawn', games: 'sunnymead_ranch', forge: 'stonekin_city', gauntlet: 'sunnymead_ranch',
    grapplevine: 'lake_lunaris', bee: 'riverkins_domain', dict: 'hillhaven', parent: 'hillhaven', more: 'hillhaven', session: 'mosswood', write: 'mist_woods',
    review: 'mist_woods', boss: 'thorn_hall', treasure: 'temple_of_dawn', map: 'map',
  };
  var GROVE_PLACE = { home: 'bg_hub', mosswood: 'bg_hub', forge: 'bg_caves', stonekin_city: 'bg_caves', boss: 'bg_caves', thorn_hall: 'bg_caves', ember_hall: 'bg_caves', tide_hall: 'bg_caves', moon_hall: 'bg_caves', sun_hall: 'bg_caves', nightbeast_castle: 'bg_caves', emberjaw_cavern: 'bg_caves', elderwood_tree_inside: 'bg_caves', bigfin_bigfin: 'bg_caves' };
  A.placeId = function (id) { return PLACES[id] || id || 'mosswood'; };
  A.place = function (id) {
    var p = A.placeId(id), tall = A.tall();
    if (A.isGrove()) { var g = GROVE_PLACE[id] || GROVE_PLACE[p] || 'bg_meadow'; return A.url('fallback/' + g + (tall ? '_tall' : '') + '.svg') || A.url('fallback/' + g + '.svg'); }
    return (tall ? (A.url('img/places/' + p + '_9x16_800.webp') || A.url('img/places/' + p + '_9x16_400.webp')) : null) || A.url('img/places/' + p + '_16x9_1600.webp') || A.url('img/places/' + p + '_16x9_800.webp') ||
      A.url('img/places/mosswood_16x9_1600.webp') || A.url('img/places/mosswood_16x9_800.webp');
  };
  var CHAR = {
    glimmer: 'glimmer_idle', glimmer_alert: 'glimmer_alert', link: 'ranger_bust_happy', ranger_cheer: 'ranger_bust_cheering', link_think: 'ranger_bust_thinking',
    fernlyn: 'fernlyn_bust_happy', fernlyn2: 'fernlyn_bust_curious', vespera: 'vespera_bust', auralis: 'auralis_bust', boulderon: 'boulderon_bust', marinelle: 'marinelle_bust',
    cloverly: 'cloverly_bust', owl: 'hootwise_greywing', elderwood: 'elderwood_tree_face',
  };
  var GROVE_CHAR = { glimmer: 'firefly', glimmer_alert: 'firefly_alert', link: 'hero', ranger_cheer: 'hero_cheer', link_think: 'hero_thinking' };
  A.portrait = function (id) {
    if (A.isGrove()) { var g = GROVE_CHAR[id] || 'old_oak'; return A.url('fallback/' + g + '.svg'); }
    var c = CHAR[id] || id;
    return A.url('img/chars/' + c + '_256.webp') || A.url('img/chars/' + c + '_512.webp') || A.url('fallback/old_oak.svg');
  };
  A.full = function (pose) {
    pose = pose || 'happy';
    if (A.isGrove()) return A.url('fallback/' + (pose === 'cheering' ? 'hero_cheer' : pose === 'thinking' ? 'hero_thinking' : 'hero') + '.svg');
    return A.url('img/chars/ranger_full_' + pose + '_512.webp') || A.url('img/chars/ranger_full_' + pose + '_256.webp') || A.portrait('link');
  };
  var GROVE_ITEM = { gemcoin_green: 'gem_green', gemcoin_blue: 'gem_blue', gemcoin_red: 'gem_red', gemcoin_purple: 'gem_purple', gemcoin_gold: 'gem_gold' };
  A.item = function (id) {
    if (A.isGrove()) { if (GROVE_ITEM[id]) return A.url('fallback/' + GROVE_ITEM[id] + '.svg'); if (/^(medallion|stone|reedpipe)/.test(id)) return A.url('fallback/gem_gold.svg'); }
    return A.url('img/items/' + id + '_128.webp') || A.url('img/items/' + id + '_256.webp');
  };
  var GROVE_BOSS = ['shade_green', 'shade_red', 'shade_blue', 'shade_violet', 'shade_gold'];
  A.boss = function (id, pose, idx) {
    if (A.isGrove()) return A.url('fallback/' + GROVE_BOSS[(idx || 0) % GROVE_BOSS.length] + (pose === 'defeated' ? '_defeated' : '') + '.svg');
    return A.url('img/chars/boss_' + id + '_' + (pose || 'battle') + '_512.webp') || A.url('img/chars/boss_' + id + '_' + (pose || 'battle') + '_256.webp');
  };
  A.icon = function (word) { var f = (window.GQ_ICONMAP || {})[word]; return f ? A.url('icons/' + f) : null; };
  /** forms of a word to look up: puppies → puppy, running → run, happier → happy */
  A.forms = function (w) {
    w = String(w || '').toLowerCase().replace(/[^a-z']/g, ''); var out = [w];
    if (/ies$/.test(w)) out.push(w.slice(0, -3) + 'y'); if (/es$/.test(w)) out.push(w.slice(0, -2)); if (/s$/.test(w)) out.push(w.slice(0, -1));
    if (/ing$/.test(w)) { var b = w.slice(0, -3); out.push(b, b + 'e'); if (/(.)\1$/.test(b)) out.push(b.slice(0, -1)); }
    if (/ed$/.test(w)) { var c = w.slice(0, -2); out.push(c, c + 'e', w.slice(0, -1)); if (/(.)\1$/.test(c)) out.push(c.slice(0, -1)); if (/i$/.test(c)) out.push(c.slice(0, -1) + 'y'); }
    if (/(er|est)$/.test(w)) { var d = w.replace(/(er|est)$/, ''); out.push(d, d + 'e'); if (/i$/.test(d)) out.push(d.slice(0, -1) + 'y'); if (/(.)\1$/.test(d)) out.push(d.slice(0, -1)); }
    return out;
  };
  A.iconFor = function (w) { var fs = A.forms(w); for (var i = 0; i < fs.length; i++) { var u = A.icon(fs[i]); if (u) return u; } return null; };
  var SKIP = { a: 1, an: 1, the: 1, and: 1, or: 1, but: 1, so: 1, to: 1, of: 1, in: 1, on: 1, at: 1, is: 1, was: 1, are: 1, were: 1, it: 1, he: 1, she: 1, we: 1, they: 1, i: 1, you: 1, my: 1, his: 1, her: 1, our: 1, their: 1, name: 1, same: 1, time: 1, back: 1, on: 1, near: 1, many: 1, few: 1, new: 1, old: 1, long: 1, big: 1, small: 1, half: 1, ready: 1, please: 1 };
  /** up to n pictures for the concrete words in a sentence */
  A.iconsIn = function (text, n) {
    var seen = {}, out = [];
    String(text || '').split(/[^A-Za-z']+/).forEach(function (w) { var k = w.toLowerCase(); if (out.length >= (n || 2) || !k || SKIP[k] || seen[k] || k.length < 3) return; seen[k] = 1; var u = A.iconFor(k); if (u && out.indexOf(u) < 0) out.push(u); });
    return out;
  };
  /** <img> that never shows a broken picture */
  A.img = function (src, cls, alt) { if (!src) return null; var im = h('img' + (cls ? '.' + cls.split(' ').join('.') : ''), { src: src, alt: alt || '', draggable: 'false' }); im.addEventListener('error', function () { im.remove(); }); return im; };

  // ---------- music + sfx (shared kit: Questmusic) ----------
  var AU = (GQ.audio = {});
  function HM() { return window.Questmusic || null; }
  AU.bgm = function (track) {
    var m = HM(); if (!m) return;
    try {
      if (!GQ.P || !GQ.P.settings.music || !track) { if (m.current && m.current()) m.stop(0.6); return; }
      if (m.current && m.current() === track) return;
      m.play(track, { fade: 0.8 });
    } catch (e) { GQ.logError(e); }
  };
  AU.sfx = function (name) { var m = HM(); if (!m || (GQ.P && !GQ.P.settings.sfx)) return; try { m.sfx(name); } catch (e) {} };
  AU.unlock = function () { var m = HM(); try { if (m && m.unlock) m.unlock(); } catch (e) {} };

  // ---------- speech: pre-recorded clips (audio script packs), Web Speech fallback ----------
  var SP = (GQ.speech = {});
  SP.clipKey = function (kind, word) { return kind + ':' + String(word || '').toLowerCase(); };
  function packOf(id) { var ix = window.GQ_CLIPS || {}; return ix[id]; }
  function clipData(id) { var n = packOf(id); if (n == null) return null; var P = (window.GQ_AUDIO || {})[n]; return P && P[id] ? 'data:audio/mpeg;base64,' + P[id] : null; }
  SP.hasClip = function (id) { return packOf(id) != null; };
  var loading = {};
  SP.loadPack = function (n) {
    if ((window.GQ_AUDIO || {})[n]) return Promise.resolve(true);
    if (GQ.PREVIEW) return Promise.resolve(false); // the artifact viewer cannot add scripts at run time
    if (loading[n]) return loading[n];
    loading[n] = new Promise(function (res) {
      var s = document.createElement('script'); s.src = 'audio-' + n + '.js'; s.async = true;
      s.onload = function () { res(!!(window.GQ_AUDIO || {})[n]); }; s.onerror = function () { loading[n] = null; res(false); };
      document.head.appendChild(s);
    });
    return loading[n];
  };
  SP.prefetch = function (ids) { var packs = {}; (ids || []).forEach(function (id) { var n = packOf(id); if (n != null) packs[n] = 1; }); Object.keys(packs).forEach(function (n) { SP.loadPack(+n); }); };
  var curAudio = null, curUtter = null;
  SP.stop = function () {
    try { if (curAudio) { curAudio.pause(); curAudio = null; } } catch (e) {}
    try { if (window.speechSynthesis) window.speechSynthesis.cancel(); } catch (e) {}
    curUtter = null; GQ.$$('.rwd-on').forEach(function (x) { x.classList.remove('rwd-on'); });
  };
  function playData(src, rate) {
    return new Promise(function (res) {
      try {
        var a = new Audio(src); curAudio = a; a.playbackRate = rate || 1;
        var done = false, fin = function (ok) { if (!done) { done = true; res(ok); } };
        a.onended = function () { fin(true); }; a.onerror = function () { fin(false); };
        var p = a.play(); if (p && p.catch) p.catch(function () { fin(false); });
        setTimeout(function () { fin(true); }, 15000);
      } catch (e) { res(false); }
    });
  }
  var voice = null;
  function pickVoice() {
    if (voice) return voice;
    try {
      var vs = window.speechSynthesis ? window.speechSynthesis.getVoices() : [];
      var pref = ['Samantha', 'Google US English', 'Microsoft Aria', 'Microsoft Jenny', 'Ava', 'Allison', 'Karen', 'Moira'];
      for (var i = 0; i < pref.length && !voice; i++) voice = vs.filter(function (v) { return v.name.indexOf(pref[i]) >= 0 && /^en/i.test(v.lang); })[0] || null;
      if (!voice) voice = vs.filter(function (v) { return /^en-US/i.test(v.lang); })[0] || vs.filter(function (v) { return /^en/i.test(v.lang); })[0] || null;
    } catch (e) {}
    return voice;
  }
  try { if (window.speechSynthesis) window.speechSynthesis.onvoiceschanged = function () { voice = null; pickVoice(); }; } catch (e) {}
  SP.canSpeak = function () { return !!window.speechSynthesis || !!window.GQ_CLIPS; };
  /** speak text; opts: {clip: id, rate, words: [spans] to highlight, onWord} -> Promise<bool> */
  SP.say = function (text, opts) {
    opts = opts || {};
    SP.stop();
    SP.lastSaid = { text: text, clip: opts.clip || null, at: Date.now() };
    GQ.emit('speak', SP.lastSaid);
    var useClip = opts.clip && (!GQ.P || GQ.P.settings.clips !== false) && SP.hasClip(opts.clip);
    if (useClip) {
      var n = packOf(opts.clip);
      return SP.loadPack(n).then(function () {
        var d = clipData(opts.clip);
        if (!d) return speakWeb(text, opts);
        if (opts.words) timedHighlight(opts.words, 2.6);
        return playData(d, opts.clipRate || 1).then(function (ok) { clearHl(opts.words); return ok || speakWeb(text, opts); });
      });
    }
    return speakWeb(text, opts);
  };
  function clearHl(words) { (words || []).forEach(function (w) { w.classList.remove('rwd-on'); }); }
  var hlTimer = null;
  function timedHighlight(words, wps) {
    clearInterval(hlTimer); var i = 0;
    if (!words || !words.length) return;
    words[0].classList.add('rwd-on');
    hlTimer = setInterval(function () { if (words[i]) words[i].classList.remove('rwd-on'); i++; if (i >= words.length) { clearInterval(hlTimer); return; } words[i].classList.add('rwd-on'); }, 1000 / wps);
  }
  function speakWeb(text, opts) {
    return new Promise(function (res) {
      var ss = window.speechSynthesis;
      if (!ss || typeof SpeechSynthesisUtterance === 'undefined') { if (opts.words) { timedHighlight(opts.words, 2.4); setTimeout(function () { clearHl(opts.words); res(false); }, opts.words.length * 420); } else res(false); return; }
      try {
        var u = new SpeechSynthesisUtterance(String(text).replace(/_{2,}/g, ' blank '));
        var v = pickVoice(); if (v) u.voice = v;
        u.lang = (v && v.lang) || 'en-US'; u.rate = opts.rate || 0.9; u.pitch = 1;
        var words = opts.words || null, starts = null, gotBoundary = false;
        if (words) { var pos = 0, t = String(text); starts = words.map(function (w) { var i = t.indexOf(w.textContent, pos); if (i < 0) i = pos; pos = i + w.textContent.length; return i; }); }
        u.onboundary = function (e) {
          if (!words || e.name === 'sentence') return; gotBoundary = true; clearInterval(hlTimer);
          var k = 0; for (var i = 0; i < starts.length; i++) if (starts[i] <= e.charIndex) k = i;
          clearHl(words); if (words[k]) words[k].classList.add('rwd-on');
        };
        var done = false, fin = function (ok) { if (done) return; done = true; clearInterval(hlTimer); clearHl(words); res(ok); };
        u.onend = function () { fin(true); }; u.onerror = function () { fin(false); };
        curUtter = u; ss.speak(u);
        if (words) setTimeout(function () { if (!gotBoundary && !done) timedHighlight(words, 2.5 * (u.rate || 1)); }, 700);
        setTimeout(function () { fin(true); }, 4000 + String(text).length * 120);
      } catch (e) { res(false); }
    });
  }
  /** a spelling word: the clip if there is one */
  SP.word = function (w, opts) { return SP.say(w, Object.assign({ clip: SP.clipKey('w', w), rate: 0.8 }, opts || {})); };
  SP.sentence = function (w, sentence, opts) { return SP.say(GQ.plain(sentence), Object.assign({ clip: SP.clipKey('s', w), rate: 0.9 }, opts || {})); };
  /** "rain. The rain tapped on our tent all night. rain." (spelling-test order) */
  SP.dictate = function (entry) {
    return SP.word(entry.w).then(function () { return GQ.sleep(250); }).then(function () { return SP.sentence(entry.w, entry.s); }).then(function () { return GQ.sleep(250); }).then(function () { return SP.word(entry.w); });
  };

  // ---------- read-aloud with word highlighting ----------
  /** wrap the words of el's text nodes in spans (once) and return them */
  SP.wrapWords = function (el) {
    if (el._rw) return el._rw;
    var spans = [];
    (function walk(node) {
      Array.prototype.slice.call(node.childNodes).forEach(function (c) {
        if (c.nodeType === 3) {
          var parts = c.textContent.split(/(\s+)/), frag = document.createDocumentFragment();
          parts.forEach(function (p) { if (!p) return; if (/^\s+$/.test(p)) frag.appendChild(document.createTextNode(p)); else { var s = h('span.rwd', p); spans.push(s); frag.appendChild(s); } });
          node.replaceChild(frag, c);
        } else if (c.nodeType === 1 && !/^(BUTTON|INPUT|TEXTAREA|SCRIPT|STYLE|SVG)$/i.test(c.tagName) && !c.classList.contains('no-read')) walk(c);
      });
    })(el);
    el._rw = spans; return spans;
  };
  SP.readEl = function (el, opts) {
    if (!el) return Promise.resolve(false);
    var spans = SP.wrapWords(el), text = spans.map(function (s) { return s.textContent; }).join(' ');
    return SP.say(text, Object.assign({ words: spans }, opts || {}));
  };
  /** a small 🔊 button that reads el (or text) aloud with highlighting */
  SP.button = function (getEl, label) {
    return h('button.btn.read', { type: 'button', 'aria-label': label || 'Read aloud', title: (label || 'Read aloud') + ' (R)', 'data-read': '1', onclick: function (e) { e.stopPropagation(); AU.unlock(); var el = typeof getEl === 'function' ? getEl() : getEl; if (typeof el === 'string') SP.say(el); else SP.readEl(el); } }, '🔊');
  };
})();

/* 02-data.js */
/* Grammar & Spelling Quest — content access (spelling lists, grammar skills), school list, dictionary-skill items. */
(function () {
  'use strict';
  var GQ = window.GQ;
  var D = (GQ.data = {});
  function RAW() { return window.GQ_DATA || { lists: [], skills: [] }; }
  var idx = null;
  function build() {
    var R = RAW(); idx = { list: {}, skill: {}, item: {}, entry: {}, words: [] };
    (R.lists || []).forEach(function (l, li) { l._i = li; idx.list[l.id] = l; (l.words || []).forEach(function (e) { e.list = l.id; e.grade = l.grade; if (!idx.entry[e.w]) idx.entry[e.w] = e; idx.words.push(e); }); });
    (R.skills || []).forEach(function (s, si) { s._i = si; idx.skill[s.id] = s; (s.items || []).forEach(function (it) { it.skill = s.id; idx.item[it.id] = it; }); ((s.lesson || {}).wedo || []).forEach(function (it, k) { it.skill = s.id; it.wedo = true; if (!it.id) it.id = s.id + '-w' + k; idx.item[it.id] = it; }); });
  }
  function I() { if (!idx) build(); return idx; }
  D.reset = function () { idx = null; };
  D.lists = function () { return RAW().lists || []; };
  D.list = function (id) { if (/^school-/.test(String(id))) return D.schoolList(id); return I().list[id] || null; };
  D.listsForGrade = function (g) { return D.lists().filter(function (l) { return l.grade === g; }); };
  D.entry = function (w) { return I().entry[String(w || '').toLowerCase()] || null; };
  D.allEntries = function () { return I().words; };
  D.skills = function () { return RAW().skills || []; };
  D.skill = function (id) { return I().skill[id] || null; };
  D.skillsForGrade = function (g) { return D.skills().filter(function (s) { return s.grade === g; }); };
  D.item = function (id) { return I().item[id] || null; };
  D.counts = function () { return { lists: D.lists().length, words: I().words.length, skills: D.skills().length, items: D.skills().reduce(function (a, s) { return a + (s.items || []).length; }, 0) }; };
  D.GRADES = [3, 4, 5];
  /** kid title in plain words (no codes); the code is shown small for grown-ups */
  D.plainTitle = function (l) { return l ? (l.plain || String(l.title || '').replace(/\s*\([^)]*\)\s*/g, ' ').trim()) : ''; };
  D.listCode = function (l) { if (!l) return ''; if (l.code != null) return l.code; var m = /\(([^)]*)\)/.exec(l.title || ''); return m && /^[A-Z, ]+$/.test(m[1]) ? m[1] : ''; };
  /** the word with its pattern letters marked: [before, mark, after] or null */
  D.hlParts = function (e, sortKey) {
    var w = e.w, s = e.hl;
    if (!s && sortKey && /^[a-z]{1,5}$/.test(sortKey) && w.toLowerCase().indexOf(sortKey) >= 0) s = sortKey;
    if (!s) return null; var at = w.toLowerCase().indexOf(String(s).toLowerCase()); if (at < 0) return null;
    return [w.slice(0, at), w.slice(at, at + s.length), w.slice(at + s.length)];
  };
  D.gradeName = function (g) { return g === 3 ? 'Grade 3 · Foundations' : g === 5 ? 'Grade 5 · Stretch' : 'Grade 4 · Core'; };

  // ---------- this week's school list (pasted by a grown-up; kept inside progress so it syncs with him) ----------
  /** parse pasted text: one word per line or comma/space separated; "word - sentence" keeps the sentence */
  D.parseSchoolList = function (text) {
    var out = [], seen = {};
    String(text || '').split(/\n|,|;|\t/).forEach(function (line) {
      line = line.replace(/^\s*\d+[.)]\s*/, '').trim(); if (!line) return;
      var m = /^([A-Za-z][A-Za-z'’\-]*(?:\s[A-Za-z][A-Za-z'’\-]*)?)\s*(?:[-–—:]\s*(.+))?$/.exec(line);
      var words = m ? [m[1]] : line.split(/\s+/);
      words.forEach(function (w) {
        w = w.replace(/’/g, "'").replace(/[^A-Za-z'\- ]/g, '').trim().toLowerCase(); if (!w || w.length > 24 || seen[w]) return; seen[w] = 1;
        out.push({ w: w, s: m && m[2] ? m[2].trim() : null });
      });
    });
    return out.slice(0, 40);
  };
  D.schoolList = function (id) {
    var c = GQ.P && GQ.P.spell.school; if (!c || (id && c.id !== id)) return null;
    return { id: c.id, grade: GQ.P.settings.grade || 4, title: c.title || 'School list', pattern: 'school', rule: 'This week\u2019s words from school.', school: true,
      sorts: [{ key: 'all', label: 'School words' }],
      words: c.words.map(function (x) { var e = D.entry(x.w); return e ? Object.assign({}, e, { list: c.id, sort: 'all', s: x.s || e.s }) : { w: x.w, sort: 'all', d: '', s: x.s || '', list: c.id, school: true }; }) };
  };

  // ---------- dictionary skills (made from the word bank; answers computed, never typed in) ----------
  function cmp(a, b) { return a.localeCompare(b, 'en', { sensitivity: 'base' }); }
  D.dictItems = function (kind, n, grade) {
    var pool = I().words.filter(function (e) { return !grade || e.grade <= grade + 1; }).filter(function (e) { return /^[a-z]+$/.test(e.w); });
    var out = [], tries = 0;
    while (out.length < n && tries++ < n * 20) {
      var it = null;
      if (kind === 'abc') {
        var ws = GQ.uniq(GQ.sample(pool, 6).map(function (e) { return e.w; })).slice(0, 4);
        if (ws.length < 4) continue;
        // make it harder: two words share the first letter sometimes
        it = { id: 'dict-abc-' + ws.join('-'), t: 'build', q: 'Put these words in ABC order.', tiles: ws.slice().sort(cmp), x: 'Look at the first letter. If it is the same, look at the next letter.', h: ['Compare the first letters.', 'Same first letter? Look at the second letter.'], dict: true };
      } else if (kind === 'guide') {
        var sorted = pool.map(function (e) { return e.w; }).sort(cmp);
        var i = GQ.rand(sorted.length - 12) + 1, a = sorted[i], b = sorted[i + 8];
        var inside = sorted.slice(i + 1, i + 8).filter(function (w) { return cmp(w, a) > 0 && cmp(w, b) < 0; });
        var outside = sorted.filter(function (w) { return cmp(w, a) < 0 || cmp(w, b) > 0; });
        if (!inside.length || outside.length < 2 || a === b) continue;
        var right = GQ.pick(inside), wrong = GQ.sample(outside.filter(function (w) { return w[0] !== a[0] || Math.random() < 0.5; }), 2);
        var c = GQ.shuffle([right].concat(wrong));
        it = { id: 'dict-guide-' + a + '-' + b + '-' + right, t: 'mc', q: 'Guide words on this page: ' + a + ' — ' + b + '. Which word is on the page?', c: c, a: c.indexOf(right), x: right + ' comes after ' + a + ' and before ' + b + ' in ABC order.', h: ['A word on the page comes between the two guide words.', 'Check the first two letters of each word.'], dict: true };
      } else if (kind === 'syl') {
        var e = GQ.pick(pool.filter(function (x) { return x.syl && x.syl.split('·').length <= 4; }));
        if (!e) continue;
        var k = e.syl.split('·').length, ch = GQ.uniq([k, k === 1 ? 2 : k - 1, k + 1]).sort();
        it = { id: 'dict-syl-' + e.w, t: 'mc', q: 'How many syllables does ' + e.w + ' have?', c: ch.map(String), a: ch.indexOf(k), x: 'A dictionary splits it: ' + e.syl + '.', h: ['Clap the word slowly.', 'Each clap is one syllable.'], dict: true, say: e.w };
      } else if (kind === 'pos') {
        var e2 = GQ.pick(pool.filter(function (x) { return /^(noun|verb|adjective|adverb)$/.test(x.pos); }));
        if (!e2) continue;
        var opts = ['noun', 'verb', 'adjective', 'adverb'];
        it = { id: 'dict-pos-' + e2.w, t: 'mc', q: 'In this sentence, what part of speech is "' + e2.w + '"? ' + GQ.plain(e2.s), c: opts, a: opts.indexOf(e2.pos), x: 'Here ' + e2.w + ' is a ' + e2.pos + ': ' + e2.d + '.', h: ['Is it a person, place or thing? An action? A describing word?', 'A dictionary entry shows n., v., adj. or adv.'], dict: true };
      } else if (kind === 'meaning') {
        var e3 = GQ.pick(pool.filter(function (x) { return x.d && x.s; }));
        if (!e3) continue;
        var others = GQ.sample(pool.filter(function (x) { return x.w !== e3.w && x.d && x.pos === e3.pos; }), 2).map(function (x) { return x.d; });
        if (others.length < 2) continue;
        var c3 = GQ.shuffle([e3.d].concat(others));
        it = { id: 'dict-mean-' + e3.w, t: 'mc', q: 'Which meaning of "' + e3.w + '" fits? ' + GQ.plain(e3.s), c: c3, a: c3.indexOf(e3.d), x: e3.w + ' means ' + e3.d + '.', h: ['Read the sentence again with each meaning.', 'Which meaning makes sense in the sentence?'], dict: true };
      }
      if (it && !out.some(function (o) { return o.id === it.id; })) out.push(it);
    }
    return out;
  };
  D.DICT_KINDS = [
    { id: 'abc', label: 'ABC order', icon: '🔤' }, { id: 'guide', label: 'Guide words', icon: '📖' }, { id: 'syl', label: 'Syllables', icon: '👏' },
    { id: 'pos', label: 'Parts of speech', icon: '🏷' }, { id: 'meaning', label: 'Which meaning fits?', icon: '💡' },
  ];
})();

/* 03-learn.js */
/* Grammar & Spelling Quest — the learning model (same as Math Arena):
   pre-check (test out) → teach (I do / we do / you do) → exit check (5 items, 4 right with no hints, incl. one transfer
   and one explain-why) → on a miss, re-teach with a different representation → memory checks after 1, 3 and 7 days
   (interleaved) → Mastered → optional grown-up PIN → Confirmed. Graduated units pay nothing when replayed; retakes use
   fresh items; a grown-up can unlock review (24 h). Spelling lists: pretest → study → posttest (80% = graduated) →
   memory checks → Mastered → paper check with PIN → Confirmed. Missed words go to spaced review (Leitner boxes). */
(function () {
  'use strict';
  var GQ = window.GQ, D = GQ.data;
  var L = (GQ.learn = {});
  var MEM = [1, 3, 7];
  L.MEM = MEM;
  L.STATUS_WORD = { new: 'New', learning: 'Learning', graduated: 'Graduated 🎓', mastered: 'Mastered ⭐', confirmed: 'Confirmed ✔' };

  // ---------- grammar skills ----------
  L.rec = function (id) {
    var S = GQ.P.skills; if (!S[id]) S[id] = { st: 'new', stage: null, used: {}, checks: [], mem: {}, fails: 0 };
    var r = S[id]; if (!r.used) r.used = {}; if (!r.mem) r.mem = {}; if (!r.checks) r.checks = []; return r;
  };
  L.peek = function (id) { return GQ.P.skills[id] || null; };
  L.status = function (id) { var r = L.peek(id); return r ? r.st : 'new'; };
  L.isGraduated = function (id) { var s = L.status(id); return s === 'graduated' || s === 'mastered' || s === 'confirmed'; };
  L.reviewOpen = function (id) { var r = L.peek(id); return !!(r && r.review && r.review > Date.now()); };
  /** the next memory check for a graduated unit */
  L.memDue = function (r, today) {
    if (!r || !r.grad || r.st === 'mastered' || r.st === 'confirmed') return null;
    today = today || GQ.today();
    for (var i = 0; i < MEM.length; i++) {
      var k = MEM[i]; if (r.mem[k]) continue;
      var day = GQ.addDays(r.grad, k), last = r.memFail && r.memFail[k];
      if (last && last >= day) day = GQ.addDays(last, 1); // a missed memory check comes back the next day
      return { k: k, day: day, ready: day <= today };
    }
    return null;
  };
  L.skillMemDue = function (id) { return L.memDue(L.peek(id)); };
  /** what to do next with a skill */
  L.next = function (id) {
    var r = L.peek(id);
    if (!r || r.st === 'new') return { step: 'pre' };
    if (r.st === 'learning') return { step: r.stage === 'reteach' ? 'reteach' : r.stage === 'check' ? 'check' : 'teach' };
    var md = L.memDue(r);
    if (md) return md.ready ? { step: 'mem', k: md.k } : { step: 'wait', k: md.k, day: md.day };
    return { step: 'done' };
  };
  L.STEP_WORD = { pre: 'Quick check', teach: 'Learn', check: 'Check', reteach: 'Learn another way', mem: 'Memory check', wait: 'Graduated', done: 'Done' };

  function typeOk(it, opts) { return !opts.types || opts.types.indexOf(it.t) >= 0; }
  /** fresh items for a check: unused first; need = {transfer:1, why:1}; never the we-do items */
  L.pickItems = function (id, n, opts) {
    opts = opts || {};
    var s = D.skill(id); if (!s) return [];
    var r = L.rec(id), items = (s.items || []).filter(function (it) { return typeOk(it, opts) && (!opts.exclude || !opts.exclude[it.id]); });
    var fresh = items.filter(function (it) { return !r.used[it.id]; }), old = items.filter(function (it) { return r.used[it.id]; });
    if (fresh.length < n) { fresh = fresh.concat(GQ.shuffle(old)); }
    var pool = GQ.shuffle(fresh.slice(0, Math.max(n * 3, fresh.length))), out = [];
    var need = opts.need || {};
    if (need.why) { var w = pool.filter(function (it) { return it.t === 'why'; })[0]; if (w) out.push(w); }
    if (need.transfer) { var t = pool.filter(function (it) { return it.transfer && out.indexOf(it) < 0; })[0]; if (t) out.push(t); }
    // easy first for pre-checks and practice, harder for checks
    var rest = pool.filter(function (it) { return out.indexOf(it) < 0; });
    if (opts.level) rest.sort(function (a, b) { return Math.abs((a.lvl || 2) - opts.level) - Math.abs((b.lvl || 2) - opts.level); });
    while (out.length < n && rest.length) out.push(rest.shift());
    return GQ.shuffle(out);
  };
  L.markUsed = function (id, items) { var r = L.rec(id); items.forEach(function (it) { r.used[it.id] = GQ.today(); }); };
  function score(results) { var right = results.filter(function (x) { return x.right && !x.hints; }).length; return { right: right, total: results.length, hints: results.filter(function (x) { return x.hints; }).length }; }
  L.score = score;
  function graduate(id, r, how) {
    r.st = 'graduated'; r.stage = null; r.grad = GQ.today(); r.how = how; r.mem = {}; r.memFail = {};
    GQ.P.stats.lessons++;
    var paid = GQ.wallet ? GQ.wallet.once('skill:' + id + ':pass', 2, 'Graduated: ' + (D.skill(id) || {}).title) : 0;
    GQ.emit('graduated', { kind: 'skill', id: id, how: how });
    return paid;
  }
  L.finishPre = function (id, results) {
    var r = L.rec(id), sc = score(results); r.pre = { at: new Date().toISOString(), right: sc.right, total: sc.total };
    var out = { pass: sc.right >= Math.ceil(sc.total * 0.8) && sc.total >= 4, score: sc };
    if (out.pass) { r.testedOut = true; out.paid = graduate(id, r, 'test-out'); } else { r.st = 'learning'; r.stage = 'teach'; }
    GQ.save(); return out;
  };
  L.finishTeach = function (id) { var r = L.rec(id); if (r.st === 'new') r.st = 'learning'; if (r.st === 'learning') r.stage = 'check'; GQ.save(); };
  L.finishCheck = function (id, results, kind) {
    var r = L.rec(id), sc = score(results);
    var pass = sc.right >= Math.ceil(sc.total * 0.8);
    r.checks.push({ at: new Date().toISOString(), kind: kind || 'exit', right: sc.right, total: sc.total, hints: sc.hints, pass: pass });
    if (r.checks.length > 12) r.checks.splice(0, r.checks.length - 12);
    var out = { pass: pass, score: sc, paid: 0 };
    if (r.st === 'learning' || r.st === 'new') {
      if (pass) out.paid = graduate(id, r, 'check');
      else { r.fails = (r.fails || 0) + 1; r.stage = 'reteach'; }
    }
    GQ.save(); return out;
  };
  L.finishReteach = function (id) { var r = L.rec(id); r.stage = 'check'; GQ.save(); };
  L.finishMem = function (id, k, results) {
    var r = L.rec(id), sc = score(results), pass = sc.right >= Math.max(2, Math.round(sc.total * 2 / 3));
    var out = { pass: pass, score: sc, paid: 0, mastered: false };
    r.checks.push({ at: new Date().toISOString(), kind: 'mem' + k, right: sc.right, total: sc.total, hints: sc.hints, pass: pass });
    if (pass) {
      r.mem[k] = GQ.today();
      out.paid = GQ.wallet ? GQ.wallet.once('skill:' + id + ':mem' + k, 1, 'Memory check') : 0;
      if (MEM.every(function (m) { return r.mem[m]; })) { r.st = 'mastered'; r.masteredAt = GQ.today(); out.mastered = true; GQ.emit('mastered', { kind: 'skill', id: id }); }
    } else { r.memFail = r.memFail || {}; r.memFail[k] = GQ.today(); }
    GQ.save(); return out;
  };
  L.confirm = function (id) { var r = L.rec(id); if (r.st === 'mastered' || r.st === 'graduated') { r.st = 'confirmed'; r.confirmedAt = GQ.today(); GQ.save(); return true; } return false; };
  L.unlockReview = function (id, hours) { var r = L.rec(id); r.review = Date.now() + (hours || 24) * 3600e3; GQ.save(); };

  /** the order he meets skills: his grade first (placement), then the grade below, then the stretch grade */
  L.gradeOrder = function () { var g = (GQ.P && GQ.P.settings.grade) || 4; return g === 3 ? [3, 4, 5] : g === 5 ? [5, 4, 3] : [4, 3, 5]; };
  L.nextSkill = function () {
    var gs = L.gradeOrder();
    for (var i = 0; i < gs.length; i++) {
      var sk = D.skillsForGrade(gs[i]);
      var cur = sk.filter(function (s) { return L.status(s.id) === 'learning'; })[0]; if (cur) return cur;
      var nw = sk.filter(function (s) { return L.status(s.id) === 'new'; })[0]; if (nw) return nw;
    }
    return null;
  };
  /** all memory checks that are due today (skills and spelling lists), oldest first */
  L.dueMemChecks = function () {
    var out = [];
    Object.keys(GQ.P.skills).forEach(function (id) { var md = L.memDue(GQ.P.skills[id]); if (md && md.ready && D.skill(id)) out.push({ kind: 'skill', id: id, k: md.k, day: md.day }); });
    Object.keys(GQ.P.spell.lists).forEach(function (id) { var md = L.memDue(GQ.P.spell.lists[id]); if (md && md.ready && D.list(id)) out.push({ kind: 'list', id: id, k: md.k, day: md.day }); });
    return out.sort(function (a, b) { return a.day < b.day ? -1 : a.day > b.day ? 1 : 0; });
  };
  L.counts = function () {
    var c = { new: 0, learning: 0, graduated: 0, mastered: 0, confirmed: 0 };
    D.skills().forEach(function (s) { c[L.status(s.id)]++; });
    return c;
  };

  // ---------- spelling lists ----------
  var SL = (GQ.lists = {});
  SL.rec = function (id) { var M = GQ.P.spell.lists; if (!M[id]) M[id] = { st: 'new', stage: 'new', mem: {}, studied: {} }; var r = M[id]; if (!r.mem) r.mem = {}; if (!r.studied) r.studied = {}; return r; };
  SL.peek = function (id) { return GQ.P.spell.lists[id] || null; };
  SL.status = function (id) { var r = SL.peek(id); return r ? r.st : 'new'; };
  SL.isGraduated = function (id) { var s = SL.status(id); return s === 'graduated' || s === 'mastered' || s === 'confirmed'; };
  /** the list order at one grade */
  SL.forGrade = function (g) { return D.listsForGrade(g); };
  /** this week's list: the school list when a grown-up pasted one this week, else the chosen list, else the next one */
  SL.current = function () {
    var sp = GQ.P.spell;
    if (sp.school && sp.school.week === GQ.weekStart() && sp.school.words && sp.school.words.length) return D.schoolList(sp.school.id);
    if (sp.week && sp.week.listId && D.list(sp.week.listId) && !(SL.isGraduated(sp.week.listId) && sp.week.start !== GQ.weekStart())) return D.list(sp.week.listId);
    var nx = SL.nextList(); if (nx) SL.setWeek(nx.id, true);
    return nx;
  };
  SL.nextList = function () {
    var gs = L.gradeOrder();
    for (var i = 0; i < gs.length; i++) { var ls = SL.forGrade(gs[i]); var cur = ls.filter(function (l) { return !SL.isGraduated(l.id); })[0]; if (cur) return cur; }
    return D.lists()[0] || null;
  };
  SL.setWeek = function (id, quiet) { GQ.P.spell.week = { listId: id, start: GQ.weekStart() }; if (!quiet) GQ.save(); };
  /** next step on a list */
  SL.next = function (id) {
    var r = SL.peek(id);
    if (!r || r.stage === 'new') return { step: 'pretest' };
    if (r.st === 'learning' || r.stage === 'study') {
      var need = SL.STUDY.filter(function (s) { return !r.studied[s.id]; })[0];
      if (r.stage === 'study' && need) return { step: 'study', activity: need.id };
      return { step: 'posttest' };
    }
    var md = L.memDue(r);
    if (md) return md.ready ? { step: 'mem', k: md.k } : { step: 'wait', day: md.day };
    if (r.st === 'mastered' || r.st === 'graduated') return { step: 'paper' };
    return { step: 'done' };
  };
  SL.STUDY = [
    { id: 'sort', label: 'Pattern sort', icon: '🗂' }, { id: 'lcwc', label: 'Look, say, cover, write, check', icon: '👀' },
    { id: 'build', label: 'Build the word', icon: '🧩' }, { id: 'game', label: 'Grapplevine Speller', icon: '🎯' },
  ];
  SL.STEP_WORD = { pretest: 'Pretest', study: 'Study', posttest: 'Posttest', mem: 'Memory check', wait: 'Graduated', paper: 'Paper check', done: 'Done' };
  SL.finishPre = function (id, results) {
    var r = SL.rec(id), right = results.filter(function (x) { return x.right; }).length;
    r.pre = { at: new Date().toISOString(), right: right, total: results.length, missed: results.filter(function (x) { return !x.right; }).map(function (x) { return x.w; }) };
    results.forEach(function (x) { SL.recordWord(x.w, x.right, id, 'pre'); });
    var out = { right: right, total: results.length, testOut: results.length >= 10 && right >= Math.ceil(results.length * 0.9) };
    if (out.testOut) { out.paid = graduateList(id, r, 'test-out'); }
    else { r.st = 'learning'; r.stage = 'study'; }
    GQ.save(); return out;
  };
  function graduateList(id, r, how) {
    r.st = 'graduated'; r.stage = 'done'; r.grad = GQ.today(); r.how = how; r.mem = {}; r.memFail = {};
    var l = D.list(id); GQ.P.stats.lessons++;
    GQ.emit('graduated', { kind: 'list', id: id, how: how });
    return GQ.wallet ? GQ.wallet.once('list:' + id + ':pass', 2, 'Spelling list: ' + (l ? GQ.data.plainTitle(l) : id)) : 0;
  }
  SL.studied = function (id, act) { var r = SL.rec(id); r.studied[act] = GQ.today(); if (r.stage === 'new') { r.stage = 'study'; r.st = 'learning'; } GQ.save(); };
  SL.finishPost = function (id, results) {
    var r = SL.rec(id), right = results.filter(function (x) { return x.right && !x.hints; }).length;
    r.post = { at: new Date().toISOString(), right: right, total: results.length, missed: results.filter(function (x) { return !x.right || x.hints; }).map(function (x) { return x.w; }) };
    results.forEach(function (x) { SL.recordWord(x.w, x.right && !x.hints, id, 'post'); });
    var out = { right: right, total: results.length, pass: right >= Math.ceil(results.length * 0.8), paid: 0 };
    if (out.pass && (r.st === 'learning' || r.st === 'new')) { out.paid = graduateList(id, r, 'posttest'); if (right === results.length) { GQ.P.stats.perfectLists++; } }
    else if (!out.pass) { r.stage = 'study'; r.st = r.st === 'new' ? 'learning' : r.st; r.studied = {}; }
    GQ.save(); return out;
  };
  SL.finishMem = function (id, k, results) {
    var r = SL.rec(id), right = results.filter(function (x) { return x.right && !x.hints; }).length, pass = right >= Math.ceil(results.length * 0.8);
    results.forEach(function (x) { SL.recordWord(x.w, x.right && !x.hints, id, 'mem'); });
    var out = { pass: pass, right: right, total: results.length, paid: 0, mastered: false };
    if (pass) {
      r.mem[k] = GQ.today(); out.paid = GQ.wallet ? GQ.wallet.once('list:' + id + ':mem' + k, 1, 'Memory check') : 0;
      if (MEM.every(function (m) { return r.mem[m]; })) { r.st = 'mastered'; r.masteredAt = GQ.today(); out.mastered = true; GQ.emit('mastered', { kind: 'list', id: id }); }
    } else { r.memFail = r.memFail || {}; r.memFail[k] = GQ.today(); }
    GQ.save(); return out;
  };
  SL.confirmPaper = function (id, right, total) { var r = SL.rec(id); r.paper = { at: GQ.today(), right: right, total: total }; if (total && right >= Math.ceil(total * 0.8)) { r.st = 'confirmed'; r.confirmedAt = GQ.today(); } GQ.save(); return r.st === 'confirmed'; };
  SL.unlockReview = function (id) { var r = SL.rec(id); r.review = Date.now() + 24 * 3600e3; GQ.save(); };
  SL.reviewOpen = function (id) { var r = SL.peek(id); return !!(r && r.review && r.review > Date.now()); };

  // ---------- words: spaced review (Leitner boxes 0..5) ----------
  var BOX_DAYS = [0, 1, 3, 7, 14, 30];
  SL.BOX_DAYS = BOX_DAYS;
  SL.word = function (w) { var W = GQ.P.spell.words; return W[w] || null; };
  SL.recordWord = function (w, right, listId, kind) {
    // compact record (the progress key must stay small for Family Sync): b box, d due, r right, x wrong, t last, l list, m missed day
    var W = GQ.P.spell.words, r = W[w] || (W[w] = { b: 1, r: 0, x: 0 });
    r.t = GQ.today(); if (listId) r.l = listId;
    if (right) { r.r++; r.b = Math.min(5, (r.b || 0) + (kind === 'pre' ? 2 : 1)); }
    else { r.x++; r.b = 0; r.m = GQ.today(); }
    r.d = GQ.addDays(GQ.today(), BOX_DAYS[r.b] || 1);
    if (r.b === 0) r.d = GQ.addDays(GQ.today(), 1);
    GQ.P.stats.words++; if (right) GQ.P.stats.wordsRight++;
  };
  /** words due for review today (missed words first) */
  SL.dueWords = function (n) {
    var W = GQ.P.spell.words, t = GQ.today();
    var due = Object.keys(W).filter(function (w) { return W[w].d && W[w].d <= t && (W[w].x > 0 || W[w].b < 5); });
    due.sort(function (a, b) { return (W[a].b - W[b].b) || (W[a].d < W[b].d ? -1 : 1); });
    return due.slice(0, n || 8);
  };
  /** the missed-words list: missed at least once and not yet solid (box < 3) */
  SL.missed = function () {
    var W = GQ.P.spell.words;
    return Object.keys(W).filter(function (w) { return W[w].x > 0 && W[w].b < 3; }).sort(function (a, b) { return String(W[b].m || '').localeCompare(String(W[a].m || '')); });
  };
  SL.entryFor = function (w) {
    var e = D.entry(w); if (e) return e;
    var sc = GQ.P.spell.school; if (sc) { var x = (sc.words || []).filter(function (y) { return y.w === w; })[0]; if (x) return { w: w, s: x.s || '', d: '', school: true }; }
    return { w: w, s: '', d: '' };
  };
})();

/* 04-wallet.js */
/* Grammar & Spelling Quest — rewards through the shared Family Wallet (family-wallet.js, byte-identical) and the
   18 Gold Goldbeetles. No farming: everything pays once (earnOnce / gemcoinsOnce); the demo mode never pays.
   Swappable: everything goes through this file, so a newer module version (1.4 knows the "grammar" app) drops in. */
(function () {
  'use strict';
  var GQ = window.GQ, h = GQ.h;
  var W = (GQ.wallet = {});
  var APP = 'grammar';
  W.APP = APP;
  W.INFO = { name: 'Grammar & Spelling Quest', shard: 'Scroll', color: '#8a5cc7', path: '../grammar-quest/', piece: 'triangle' };
  function FW() { return window.FamilyWallet || null; }
  W.FW = FW;
  W.skin = function () { return GQ.isGrove() ? 'grove' : 'oldrealm'; };
  W.log = []; // every hook call (tests read this)
  function rec(kind, data) { W.log.push({ kind: kind, data: data, at: Date.now() }); if (W.log.length > 300) W.log.shift(); GQ.emit('wallet', { kind: kind, data: data }); }
  /** wallet 1.3 does not know this app yet: add it to the registry on this page (a 1.4+ module already knows it) */
  W.ensureApp = function () {
    var f = FW(); if (!f) return false;
    try { if (f.APPS && f.APPS.indexOf(APP) >= 0) return true; if (typeof f.registerApp === 'function') return f.registerApp(APP, W.INFO) || (f.APPS && f.APPS.indexOf(APP) >= 0); } catch (e) { GQ.logError(e); }
    return false;
  };
  W.demo = false; // games in "Watch demo" set this while they run: nothing pays

  // ---------- earning (all once-only) ----------
  /** pays a one-time reward; returns shards paid now (0 when repeated, capped, banked or in demo) */
  W.once = function (onceId, shards, label) {
    rec('once', { id: onceId, n: shards, label: label, demo: W.demo, gp: GQ.isGrownup() });
    if (W.demo || GQ.isGrownup()) { W.last = { paid: 0, banked: 0, reason: GQ.isGrownup() ? 'grownup' : 'demo' }; return 0; }
    var P = GQ.P; if (P && P.paid && P.paid[onceId]) { W.last = { paid: 0, banked: 0, reason: 'repeat' }; return 0; }
    var f = FW(), r = { paid: 0, banked: 0, reason: null };
    if (f && W.ensureApp() && typeof f.earnOnce === 'function') { try { r = f.earnOnce(APP, onceId, shards, label) || r; } catch (e) { GQ.logError(e); } }
    if (P && P.paid && r.reason !== 'guessing') { P.paid[onceId] = GQ.today(); GQ.save(); }
    // a pass during the module's rapid-guessing pause pays later, on a calm screen (never lost, never doubled)
    if (P && r.reason === 'guessing') { P.oncePending = P.oncePending || {}; P.oncePending[onceId] = { n: shards, label: label || '', at: Date.now() }; GQ.save(); }
    W.last = r;
    return r.paid || 0;
  };
  W.retryPending = function () {
    var P = GQ.P, f = FW(); if (!P || !P.oncePending || !f || W.demo || GQ.isGrownup()) return 0;
    var c = GQ.current(); if (c && c.learning) return 0;
    var paid = 0;
    Object.keys(P.oncePending).forEach(function (id) {
      var x = P.oncePending[id], r = null;
      try { r = f.earnOnce(APP, id, x.n, x.label); } catch (e) { GQ.logError(e); return; }
      if (!r || r.reason === 'guessing') return;
      paid += r.paid || 0; P.paid[id] = GQ.today(); delete P.oncePending[id];
    });
    if (paid) { GQ.toast('+' + paid + ' Scroll ' + (paid === 1 ? 'shard' : 'shards') + ' from earlier'); }
    GQ.save(); return paid;
  };
  GQ.on('screen', function () { setTimeout(W.retryPending, 600); });
  W.hasPaid = function (onceId) { return !!(GQ.P && GQ.P.paid && GQ.P.paid[onceId]); };
  /** first correct answer on an item (gemcoins once per item per 30 days, by the module) */
  W.gemcoin = function (itemId, n) {
    if (W.demo || GQ.isGrownup()) return 0;
    var f = FW(); if (!f || !W.ensureApp() || typeof f.gemcoinsOnce !== 'function') return 0;
    try { return f.gemcoinsOnce(APP, 'g:' + itemId, n || 1, 'New correct answers') || 0; } catch (e) { GQ.logError(e); return 0; }
  };
  /** wrong answers feed the module's rapid-guessing check */
  W.wrong = function (lessonId) { if (W.demo || GQ.isGrownup()) return; var f = FW(); if (f && W.ensureApp() && f.answer) try { f.answer(APP, false, 'grammar:' + (lessonId || 'x')); } catch (e) {} };
  W.rewardLine = function (paid) {
    var r = W.last || {};
    if (GQ.isGrownup()) return 'Nice!';
    if (paid) return '+' + paid + ' ' + (paid === 1 ? 'Scroll shard' : 'Scroll shards');
    if (r.banked) return '+' + r.banked + ' saved for tomorrow';
    if (r.reason === 'guessing') return 'Slow down and read carefully next time.';
    return 'Practice round: no new tokens';
  };

  // ---------- activity tracker (learning minutes → tokens, counted by the module for all family apps) ----------
  var tracker = null;
  W.isLearning = function () { var c = GQ.current(); return !!(c && c.learning && !W.demo && !GQ.isGrownup()); };
  W.isRepeat = function () { var c = GQ.current(); return !!(c && c.repeat); };
  W.start = function () {
    var f = FW(); if (!f || tracker) return;
    W.ensureApp();
    try { if (f.migrateApp) f.migrateApp(APP, { gemcoins: 0, tokens: 0, owned: [] }); } catch (e) { GQ.logError(e); }
    try { tracker = f.startTracker(APP, { isLearning: W.isLearning, isRepeat: W.isRepeat }); } catch (e) { GQ.logError(e); }
    try { if (f.releaseBanked) f.releaseBanked(APP); } catch (e) { GQ.logError(e); }
    GQ.on('speak', function () { if (W.isLearning()) W.poke('speech'); });
    window.addEventListener('pagehide', function () { try { if (tracker && tracker.stop) tracker.stop(); } catch (e) {} });
  };
  W.poke = function (why) { if (tracker && tracker.poke) tracker.poke(); W.lastPoke = { why: why, at: Date.now() }; };
  W.minutesToday = function () { var f = FW(); try { var t = f && f.timeToday ? f.timeToday() : null; return t ? (t.apps && t.apps[APP]) || 0 : 0; } catch (e) { return 0; } };
  /** the module's PIN-gated player switch (↩ Back to … is one tap) */
  W.mountPlayerSwitch = function (el) {
    var f = FW(); if (!f || typeof f.mountPlayerSwitch !== 'function') return null;
    try { return f.mountPlayerSwitch(el, { kidLabel: (GQ.isGrownup() ? GQ.kidName() : GQ.P && GQ.P.nickname) || 'the kid', onSwitch: function () { GQ.afterPlayerSwitch(); } }); } catch (e) { GQ.logError(e); return null; }
  };
  /** while the grown-up plays, tell its stats sheet how far it got */
  W.reportGrownup = function () {
    var f = FW(); if (!f || !f.player || !GQ.isGrownup()) return;
    try { var c = GQ.learn.counts(), lists = Object.keys(GQ.P.spell.lists).filter(function (k) { return GQ.lists.isGraduated(k); }).length; f.player.reportMastery(APP, { mastered: c.mastered + c.confirmed, learning: c.learning + c.graduated, of: GQ.data.skills().length + GQ.data.lists().length, lessons: c.graduated + c.mastered + c.confirmed + lists }); } catch (e) { GQ.logError(e); }
  };
  GQ.on('graduated', function () { W.reportGrownup(); });
  GQ.on('mastered', function () { W.reportGrownup(); });
  W.tokenRule = function () {
    var f = FW(), t = {}; try { if (f && f.timeToday) t = f.timeToday() || {}; } catch (e) {}
    var s = 'Every ' + (t.perMinutes || 10) + ' minutes = 1 🪙 (up to ' + (t.dailyMax || 6) + ' a day).';
    if (t.missedRule) s += ' Under ' + (t.missedGoal || 20) + ' minutes in a day: −' + (t.missedTake || 2) + ' 🪙.';
    return s;
  };

  // ---------- UI mounts (from the shared module) ----------
  W.imageFor = function (kitId) { if (GQ.isGrove()) return null; return GQ.art ? (GQ.art.url('img/items/' + kitId + '_128.webp') || GQ.art.url('img/chars/' + kitId + '_256.webp')) : null; };
  W.pinCheck = function () { return GQ.parent ? GQ.parent.askPin() : Promise.resolve(false); };
  var counter = null, chip = null;
  W.mountCounter = function (el) {
    var f = FW();
    if (!f) { el.appendChild(h('span.tb-fallback', '📜')); return; }
    W.ensureApp();
    if (counter && counter.skin !== W.skin()) { try { counter.api.destroy(); } catch (e) {} counter = null; }
    if (!counter) {
      var holder = h('span.tb-counter');
      try { counter = { skin: W.skin(), holder: holder, api: f.mountCounter(holder, { app: APP, skin: W.skin(), onOpen: function () { GQ.audio.sfx('select'); GQ.go('treasure'); } }) }; } catch (e) { GQ.logError(e); return; }
    }
    el.appendChild(counter.holder);
    try { counter.api.update(); } catch (e) {}
  };
  W.updateCounter = function () { if (counter && counter.api) try { counter.api.update(); } catch (e) {} if (chip && chip.api && chip.api.update) try { chip.api.update(); } catch (e) {} };
  /** ⏱ Today chip (wallet 1.3): today's learning minutes and tokens for all family apps */
  W.mountTodayChip = function (el) {
    var f = FW();
    if (f && typeof f.mountTodayChip === 'function') {
      W.ensureApp();
      if (chip && chip.skin !== W.skin()) { try { if (chip.api && chip.api.destroy) chip.api.destroy(); } catch (e) {} chip = null; }
      if (!chip) { var holder = h('span.tb-chip', { 'data-testid': 'today-chip' }); try { chip = { holder: holder, skin: W.skin(), api: f.mountTodayChip(holder, { app: APP, skin: W.skin() }) }; } catch (e) { GQ.logError(e); chip = null; } }
      if (chip) { el.appendChild(chip.holder); return chip.api; }
    }
    el.appendChild(h('button.tb-todaychip', { 'data-testid': 'today-chip', 'aria-label': 'Today', onclick: function () { GQ.go('today'); } }, ['⏱ ', W.minutesToday() + ' min']));
  };
  W.mountWallet = function (el) {
    if (GQ.isGrownup()) { el.appendChild(h('p.say', 'Treasure belongs to the kid\u2019s run. Grown-up play never earns or spends.')); return; }
    var f = FW(); if (!f) { el.appendChild(h('p.say', 'Treasure needs the rewards file.')); return; }
    W.ensureApp();
    return f.mountWallet(el, { app: APP, skin: W.skin(), imageFor: W.imageFor, pinCheck: W.pinCheck, renderSecrets: W.renderSecrets, onOpenMarket: function () { GQ.go('market'); } });
  };
  W.mountMarket = function (el) { if (GQ.isGrownup()) { el.appendChild(h('p.say', 'The Market belongs to the kid\u2019s run.')); return; } var f = FW(); if (!f) return; W.ensureApp(); return f.mountMarket(el, { app: APP, skin: W.skin(), imageFor: W.imageFor }); };
  W.mountParent = function (el) { var f = FW(); if (!f) return; W.ensureApp(); return f.mountParent(el, { app: APP, skin: W.skin() }); };
  W.mountTimeToday = function (el) { var f = FW(); if (!f || typeof f.mountTimeToday !== 'function') return null; W.ensureApp(); try { return f.mountTimeToday(el, { app: APP, skin: W.skin() }); } catch (e) { GQ.logError(e); return null; } };
  W.applyEquipped = function () {
    var f = FW(); if (!f || W._unsub || !f.applyEquipped) return;
    try {
      W._unsub = f.applyEquipped({
        setBackground: function (item) { W.equippedBg = item ? (item.image || null) : null; },
        setBuddy: function (item) { W.buddy = item ? item.image : null; GQ.emit('buddy', W.buddy); },
        setGlimmerColor: function (item) { document.documentElement.style.setProperty('--glimmer-hue', item && item.hue != null ? item.hue : 205); },
        setMusic: function (item) { W.homeTrack = item ? item.track : null; },
        setTitle: function (item) { W.title = item ? f.itemName(item, W.skin()) : null; GQ.emit('title', W.title); },
      });
    } catch (e) { GQ.logError(e); }
  };

  // ---------- Gold Goldbeetles (18: 6 hidden finds + 12 effort achievements) ----------
  W.SECRETS = [
    { id: 'tap_fairy', kind: 'find', name: 'Fairy tickle', hint: 'Someone on Home likes taps.' },
    { id: 'key_help', kind: 'find', name: 'Secret door', hint: 'A question key on Home opens a door.' },
    { id: 'hidden_sign', kind: 'find', name: 'Crooked sign', hint: 'A little sign hides near your spelling list.' },
    { id: 'palindrome', kind: 'find', name: 'Mirror word', hint: 'Write a word that reads the same backward.' },
    { id: 'giant_word', kind: 'find', name: 'Giant word', hint: 'Forge a word with 12 or more letters.' },
    { id: 'word_detective', kind: 'find', name: 'Word detective', hint: 'Ask where five words come from.' },
    { id: 'first_list', kind: 'effort', name: 'First list', hint: 'Pass a weekly spelling posttest.' },
    { id: 'perfect_list', kind: 'effort', name: 'Perfect speller', hint: 'Spell every word right on a posttest.' },
    { id: 'first_skill', kind: 'effort', name: 'First scroll', hint: 'Graduate a grammar skill.' },
    { id: 'five_skills', kind: 'effort', name: 'Five scrolls', hint: 'Graduate five grammar skills.' },
    { id: 'mastered_1', kind: 'effort', name: 'Memory master', hint: 'Pass all three memory checks.' },
    { id: 'boss_1', kind: 'effort', name: 'Boss beaten', hint: 'Win a temple boss battle.' },
    { id: 'bosses_3', kind: 'effort', name: 'Three temples', hint: 'Win three boss battles.' },
    { id: 'sharp_shooter', kind: 'effort', name: 'Sharp shooter', hint: 'Get 3 stars in the spelling arcade.' },
    { id: 'field_runner', kind: 'effort', name: 'Field runner', hint: 'Finish a Gauntlet run with every heart.' },
    { id: 'master_smith', kind: 'effort', name: 'Master smith', hint: 'Forge ten words.' },
    { id: 'three_days', kind: 'effort', name: 'Three days', hint: 'Finish the daily quest 3 days in a row.' },
    { id: 'storyteller', kind: 'effort', name: 'Storyteller', hint: 'Save five quick writes.' },
  ];
  W.found = function (id) { return !!(GQ.P && GQ.P.secrets.found[id]); };
  W.foundCount = function () { return GQ.P ? Object.keys(GQ.P.secrets.found).length : 0; };
  var queue = [];
  W.secret = function (id) {
    if (!GQ.P || W.found(id) || W.demo || GQ.isGrownup()) return false;
    var s = W.SECRETS.filter(function (x) { return x.id === id; })[0]; if (!s) return false;
    GQ.P.secrets.found[id] = new Date().toISOString(); GQ.save();
    rec('secret', { id: id });
    var f = FW(); if (f && W.ensureApp()) try { f.secret(APP, GQ.word('goldbeetle') + ': ' + s.name); } catch (e) { GQ.logError(e); }
    queue.push(s); W.flushSecrets();
    return true;
  };
  /** finds are announced with a corner toast on a calm screen, never in the middle of a check */
  W.flushSecrets = function () {
    var c = GQ.current(); if (!queue.length || (c && c.learning && !c.calmToast)) return;
    var s = queue.shift(); GQ.audio.sfx('secret');
    GQ.toast('🕷️ ' + GQ.word('goldbeetle') + ' found: ' + s.name + ' (' + W.foundCount() + '/18)', 3200);
    if (queue.length) setTimeout(W.flushSecrets, 3400);
  };
  GQ.on('screen', function () { setTimeout(W.flushSecrets, 400); });
  W.renderSecrets = function (el) {
    el.innerHTML = '';
    el.appendChild(h('p.secrets-count', W.foundCount() + ' of 18 ' + GQ.word('goldbeetles')));
    var grid = h('div.secrets-grid');
    W.SECRETS.forEach(function (s) {
      var got = W.found(s.id);
      grid.appendChild(h('div.secret' + (got ? '.got' : ''), [h('span.secret-icon', got ? '🕷️' : '❔'), h('b', got ? s.name : (s.kind === 'find' ? 'Hidden' : s.name)), h('small', got ? 'Found!' : s.hint)]));
    });
    el.appendChild(grid);
  };
  // achievements from the learning events
  GQ.on('graduated', function (e) {
    if (e.kind === 'skill') { W.secret('first_skill'); var n = Object.keys(GQ.P.skills).filter(function (k) { return GQ.learn.isGraduated(k); }).length; if (n >= 5) W.secret('five_skills'); }
    if (e.kind === 'list' && e.how === 'posttest') W.secret('first_list');
  });
  GQ.on('mastered', function () { W.secret('mastered_1'); });
})();

/* 05-sync.js */
/* Grammar & Spelling Quest — Family Sync (family-sync.js, shared and byte-identical), wired like Music Quest.
   Not connected: FamilySync does nothing (no network, no writes), and neither does anything here. */
(function () {
  'use strict';
  var GQ = window.GQ, h = GQ.h;
  var S = (GQ.sync = {});
  var PROGRESS = GQ.KEYS.progress;
  function FS() { return window.FamilySync || null; }
  S.FS = FS;
  function safe(fn, d) { try { return fn(); } catch (e) { return d; } }
  S.connected = function () { var f = FS(); return !!(f && safe(function () { return f.isConnected(); }, false)); };
  S.role = function () { var f = FS(); return f && S.connected() ? safe(function () { return f.role(); }, null) : null; };
  S.isKid = function () { return S.role() === 'kid'; };
  S.isGrownup = function () { return S.role() === 'grownup'; };
  S.pinIsSet = function () { var f = FS(); return !!(f && safe(function () { return f.pinIsSet(); }, false)); };
  S.checkPin = function (p) { var f = FS(); return f ? f.checkPin(p) : Promise.resolve(false); };
  S.look = function () { var f = FS(); return f ? safe(function () { return f.look(); }, null) : null; };
  S.HUB_LINE = 'One look in this edition.';
  /** first-connect merge: which copy has more of his progress */
  S.score = function (parsed) {
    var p = parsed && parsed[PROGRESS]; if (!p || typeof p !== 'object') return 0;
    var skills = p.skills || {}, lists = (p.spell && p.spell.lists) || {}, words = (p.spell && p.spell.words) || {};
    var sk = 0; Object.keys(skills).forEach(function (k) { var st = (skills[k] || {}).st; sk += st === 'confirmed' ? 4 : st === 'mastered' ? 3 : st === 'graduated' ? 2 : st === 'learning' ? 0.5 : 0; });
    var ls = 0; Object.keys(lists).forEach(function (k) { var st = (lists[k] || {}).st; ls += st === 'confirmed' ? 4 : st === 'mastered' ? 3 : st === 'graduated' ? 2 : st === 'learning' ? 0.5 : 0; });
    return Math.round(sk * 10 + ls * 10 + Object.keys(words).length + ((p.stats || {}).items || 0) / 10);
  };
  S.calm = function () { var c = GQ.current(); return !c || !c.learning; };

  /** before the first render: the family look (reads localStorage only, never the network) */
  S.preBoot = function () { var sk = S.look(); if (sk && GQ.P && GQ.P.settings.look !== sk) { GQ.P.settings.look = sk; GQ.save(); } };
  /** after the first render: start syncing (a no-op when not connected) */
  S.start = function () {
    var f = FS(); if (!f) return;
    try {
      f.register('grammar', { settings: [], progress: [PROGRESS], localOnly: [GQ.KEYS.pin, GQ.KEYS.archive, GQ.KEYS.test, PROGRESS + '@gp', GQ.KEYS.archive + '@gp'], score: S.score });
      f.start({ app: 'grammar', version: GQ.version });
    } catch (e) { GQ.logError(e); }
    window.addEventListener('familysync:update', function (e) { S.onUpdate((e && e.detail) || {}); });
    window.addEventListener('storage', function (e) { if (e && e.key === PROGRESS && GQ.player === 'kid' && S.connected() && e.newValue !== JSON.stringify(GQ.P)) S.stale(); });
    GQ.on('screen', function () { if (S.role() !== bannerRole) S.mountBanner(); S.onCalm(); S.summary(); });
    S.mountBanner();
    S.summary();
  };
  S.pending = { reload: false, refresh: false, look: false };
  S.stale = function () { GQ.staleProgress = true; if (S.calm()) S.reload(); else S.pending.reload = true; };
  S.reload = function () { try { window.location.reload(); } catch (e) {} };
  S.onUpdate = function (d) {
    var keys = d.keys || [];
    S.lastUpdate = d;
    // a connect may have downloaded his cloud progress: never save the copy in memory over it; reload when calm
    if ((d.source === 'connect' || d.source === 'guard' || keys.indexOf(PROGRESS) >= 0) && GQ.player === 'kid') S.stale();
    if (keys.indexOf('familyApps.look.v1') >= 0) { var sk = S.look(); if (sk && GQ.P.settings.look !== sk) { GQ.P.settings.look = sk; S.pending.look = true; } }
    if (keys.indexOf('familyApps.pin.v1') >= 0 || keys.indexOf('familyApps.rewards.v1') >= 0 || keys.indexOf('familyApps.sync.v1') >= 0) S.pending.refresh = true;
    if (keys.indexOf('familyApps.sync.v1') >= 0) S.mountBanner();
    if (GQ.wallet && GQ.wallet.updateCounter) GQ.wallet.updateCounter();
    S.onCalm();
  };
  /** apply waiting updates only on a calm screen: never interrupt a lesson, check or game */
  S.onCalm = function () {
    if (!S.calm()) return;
    if (S.pending.reload) { S.pending.reload = false; S.reload(); return; }
    if (S.pending.look) { S.pending.look = false; GQ.applyLook(); S.pending.refresh = true; }
    if (S.pending.refresh) { S.pending.refresh = false; setTimeout(function () { if (S.calm()) GQ.refresh(); else S.pending.refresh = true; }, 0); }
  };

  // ---------- status dot, practice banner, connect panel ----------
  var banner = null, bannerRole = null;
  S.mountBanner = function () {
    var f = FS(), host = document.getElementById('syncBanner'); if (!f || !host) return;
    bannerRole = S.role();
    if (banner) { try { banner.destroy(); } catch (e) {} banner = null; }
    banner = safe(function () { return f.mountPracticeBanner(host); }, null);
  };
  S.mountStatus = function (host) {
    var f = FS(); if (!f || !host) return { destroy: function () {} };
    var wrap = h('span.syncstatus'), dotHost = h('span.syncdot');
    var paused = h('span.syncpaused', { hidden: true, title: 'Progress is saved on this device.' }, '☁ sync paused');
    wrap.appendChild(dotHost); wrap.appendChild(paused); host.appendChild(wrap);
    var dot = safe(function () { return f.mountStatus(dotHost); }, { update: function () {}, destroy: function () {} });
    function update() {
      var st = safe(function () { return f.status(); }, {});
      var big = !!(st.connected && st.tooBig && st.tooBig.indexOf(PROGRESS) >= 0);
      paused.hidden = !big; dotHost.hidden = big;
      wrap.setAttribute('data-state', big ? 'paused' : (st.state || 'off'));
    }
    update();
    var off = safe(function () { return f.onStatus(update); }, function () {});
    var iv = setInterval(update, 5000);
    return { update: update, destroy: function () { clearInterval(iv); try { off(); } catch (e) {} try { dot.destroy(); } catch (e) {} wrap.remove(); } };
  };
  S.mountConnect = function (host) {
    var f = FS(); if (!f || !host) return { destroy: function () {} };
    return safe(function () { return f.mountConnect(host, { onConnected: function () { setTimeout(S.reload, 900); } }); }, { destroy: function () {} });
  };

  // ---------- weekly summary for the grown-up's dashboard ----------
  S.buildSummary = function (P, now) {
    now = now || new Date();
    var ws = GQ.weekStart(now), L = GQ.learn, SL = GQ.lists;
    // INTEGRATION-1.4: week { lessons, mastered, accuracy }, total { mastered, learning, lessons, of } (all numbers)
    var week = { lessons: 0, mastered: 0, accuracy: 0 }, n = 0, r = 0;
    function walk(map) { Object.keys(map || {}).forEach(function (k) { var x = map[k]; if (x.grad && x.grad >= ws) week.lessons++; if (x.masteredAt && x.masteredAt >= ws) week.mastered++; }); }
    walk(P.skills); walk(P.spell.lists);
    Object.keys(P.session.days || {}).forEach(function (d) { if (d >= ws) { n += P.session.days[d].n || 0; r += P.session.days[d].r || 0; } });
    week.accuracy = n ? Math.round(100 * r / n) : 0;
    var total = { mastered: 0, learning: 0, lessons: 0, of: GQ.data.skills().length + GQ.data.lists().length };
    function tot(map) { Object.keys(map || {}).forEach(function (k) { var st = map[k].st; if (st === 'mastered' || st === 'confirmed') total.mastered++; else if (st === 'learning' || st === 'graduated') total.learning++; if (map[k].grad) total.lessons++; }); }
    tot(P.skills); tot(P.spell.lists);
    return { week: week, total: total, lastActive: Date.now(), weekOf: ws };
  };
  S.summary = function () {
    var f = FS(); if (!f || !S.isKid() || !GQ.P || GQ.player !== 'kid') return false;
    try { var s = S.buildSummary(GQ.P); return f.writeSummary('grammar', { week: s.week, total: s.total, lastActive: s.lastActive }); } catch (e) { GQ.logError(e); return false; }
  };

  // ---------- keep grammarQuest.v1 small (the family server caps a key at 300 KB) ----------
  S.SIZE = { target: 200000, keepWrites: 30 };
  GQ.compact = function (P) {
    P = P || GQ.P; if (!P) return P;
    if (Array.isArray(P.writes) && P.writes.length > S.SIZE.keepWrites) {
      var move = P.writes.slice(0, P.writes.length - S.SIZE.keepWrites);
      var arch = GQ.store.get(GQ.KEYS.archive, []); if (!Array.isArray(arch)) arch = [];
      GQ.store.set(GQ.KEYS.archive, arch.concat(move).slice(-300));
      P.writes = P.writes.slice(-S.SIZE.keepWrites);
    }
    // used-item marks older than 120 days are forgotten (fresh items come round again)
    var old = GQ.addDays(GQ.today(), -120);
    Object.keys(P.skills || {}).forEach(function (k) { var u = P.skills[k].used || {}; Object.keys(u).forEach(function (i) { if (u[i] < old) delete u[i]; }); if (P.skills[k].checks && P.skills[k].checks.length > 12) P.skills[k].checks = P.skills[k].checks.slice(-12); });
    // solid words (box 5, not missed in 60 days) keep only box/due
    var old2 = GQ.addDays(GQ.today(), -60);
    Object.keys(P.spell.words || {}).forEach(function (w) { var r = P.spell.words[w]; if (r.b >= 5 && (!r.m || r.m < old2)) { delete r.l; delete r.t; } });
    var days = Object.keys(P.session.days || {}).sort(); if (days.length > 120) days.slice(0, days.length - 120).forEach(function (d) { delete P.session.days[d]; });
    var pd = Object.keys(P.paid || {}); if (pd.length > 3000) pd.sort(function (a, b) { return P.paid[a] < P.paid[b] ? -1 : 1; }).slice(0, pd.length - 3000).forEach(function (k) { delete P.paid[k]; });
    return P;
  };
  GQ.progressSize = function (P) { return JSON.stringify(P || GQ.P).length; };
})();

/* 06-ui.js */
/* Grammar & Spelling Quest — shared UI: the family top bar, uniform lists, guide bubbles, the on-screen keyboard and
   the item runner (multiple choice, explain-why, fix the sign, build a sentence, type, dictation, spell a word) with
   the help ladder (hint → narrower hint → the answer with its reason after 2 tries; never a dead end). */
(function () {
  'use strict';
  var GQ = window.GQ, h = GQ.h;
  var UI = (GQ.ui = {});

  // ---------- the top bar (the same in every family app) ----------
  var GEAR = '<svg viewBox="0 0 24 24" width="28" height="28" aria-hidden="true"><path fill="#3e2716" d="M19.4 13a7.6 7.6 0 0 0 0-2l2.1-1.6-2-3.5-2.5 1a7.4 7.4 0 0 0-1.7-1l-.4-2.6h-4l-.4 2.6a7.4 7.4 0 0 0-1.7 1l-2.5-1-2 3.5L4.6 11a7.6 7.6 0 0 0 0 2l-2.1 1.6 2 3.5 2.5-1a7.4 7.4 0 0 0 1.7 1l.4 2.6h4l.4-2.6a7.4 7.4 0 0 0 1.7-1l2.5 1 2-3.5zM12 15.5A3.5 3.5 0 1 1 12 8.5a3.5 3.5 0 0 1 0 7z"/></svg>';
  var BACK = '<svg viewBox="0 0 24 24" width="28" height="28" aria-hidden="true"><path fill="none" stroke="#3e2716" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" d="M19 12H5M11 5l-7 7 7 7"/></svg>';
  GQ.topbar = function (spec) {
    var tb = GQ.$('#topbar'); tb.innerHTML = '';
    var isHome = spec.name === 'home' || spec.name === 'welcome';
    var back = h('button.tb-back', { 'aria-label': 'Back', title: 'Back (Esc)', onclick: function () { GQ.audio.sfx('back'); GQ.speech.stop(); GQ.back(); } }, GQ.svg(BACK, 'tbsvg'));
    if (isHome) back.style.visibility = 'hidden';
    var title = h('div.tb-title', (GQ.isGrownup() ? '👤 Grown-up · ' : '') + (spec.title || 'Grammar & Spelling Quest'));
    var today = h('div.tb-today'), wallet = h('div.tb-wallet', { 'data-wallet': '1' });
    var gear = h('button.tb-gear', { 'aria-label': 'Grown-ups', title: 'Grown-ups', onclick: function () { GQ.audio.sfx('tap'); GQ.parent.askPin({ hold: true }).then(function (ok) { if (ok) GQ.go('parent'); }); } }, GQ.svg(GEAR, 'gearsvg'));
    if (spec.parent) gear.style.visibility = 'hidden';
    var sw = GQ.isGrownup() ? h('div.tb-switch', { 'data-act': 'player-kid' }) : null;
    GQ.append(tb, [back, title, today, sw, wallet, gear]);
    if (GQ.wallet) { GQ.wallet.mountTodayChip(today); if (!GQ.isGrownup()) GQ.wallet.mountCounter(wallet); else if (!GQ.wallet.mountPlayerSwitch(sw)) sw.appendChild(h('button.tb-player', { onclick: function () { GQ.setPlayer('kid'); } }, '↩ Back')); }
    document.documentElement.setAttribute('data-player', GQ.playerMode());
  };

  // ---------- one uniform list in labelled groups (counts as one control) ----------
  UI.glist = function (groups, o) {
    o = o || {};
    return h('div.glist' + (o.cls ? '.' + o.cls : ''), { 'data-ulist': '1' }, groups.filter(function (g) { return g && g.rows && g.rows.length; }).map(function (g) {
      return h('section.ggroup', [g.title ? h('h2.gtitle', g.title) : null, h('div.grows', g.rows.map(function (r) {
        var kids = [h('span.gicon', r.icon || '▶'), h('span.gtext', [h('span.glabel', r.label), r.sub ? h('span.gsub', r.sub) : null]), r.badge != null && r.badge !== '' ? h('span.gbadge', r.badge) : null];
        if (!r.onClick) return h('div.grow.static' + (r.cls ? '.' + r.cls : ''), { 'data-key': r.key || '' }, kids);
        return h('button.grow' + (r.cls ? '.' + r.cls : ''), { 'data-key': r.key || '', onclick: function () { GQ.audio.sfx('select'); r.onClick(); } }, kids);
      }))]);
    }));
  };
  UI.go = function (name, params) { return function () { GQ.go(name, params || {}); }; };

  /** a guide speech bubble: portrait + name + text + 🔊 */
  UI.bubble = function (who, text, o) {
    o = o || {};
    var names = { glimmer: GQ.word('glimmer'), owl: GQ.tok('{owl}'), fernlyn: GQ.tok('{fernlyn}'), vespera: GQ.tok('{vespera}'), auralis: GQ.tok('{princess}'), boulderon: GQ.tok('{boulderon}'), marinelle: GQ.tok('{marinelle}'), cloverly: GQ.tok('{cloverly}'), link: GQ.word('hero') };
    var say = h('p.say', [typeof text === 'string' ? GQ.rich(text) : text]);
    var b = h('div.bubble' + (o.big ? '.big' : ''), [GQ.art.img(GQ.art.portrait(who), 'bubble-face'), h('div.bubble-body', [h('div.bubble-name', names[who] || ''), say]), GQ.speech.button(function () { return say; })]);
    if (o.autoRead && GQ.P.settings.readAloud) setTimeout(function () { if (document.body.contains(say)) GQ.speech.readEl(say); }, 350);
    return b;
  };
  /** short lines, one sentence each (≤12 words per line rule) */
  UI.lines = function (arr, cls) { return h('div.lines' + (cls ? '.' + cls : ''), (arr || []).map(function (t) { return h('p.line', [GQ.rich(t)]); })); };
  UI.dots = function (n, i, results) { return h('div.dots', Array.from({ length: n }, function (_, k) { var r = results && results[k]; return h('span.dot' + (k < i ? (r && !r.right ? '.miss' : '.done') : k === i ? '.now' : '')); })); };
  UI.stars = function (n) { return h('div.stars', [1, 2, 3].map(function (k) { return h('span.star' + (k <= n ? '.on' : ''), '★'); })); };

  // ---------- keyboard shortcuts (Mac): 1–4 choose · Enter check/next · H hint · R read · Space hear again · Esc back ----------
  var keyHandlers = [];
  UI.onKey = function (fn) { keyHandlers.push(fn); return function () { keyHandlers = keyHandlers.filter(function (f) { return f !== fn; }); }; };
  document.addEventListener('keydown', function (e) {
    if (GQ.$('.modal')) return;
    var tag = (e.target && e.target.tagName) || '';
    var typing = /^(INPUT|TEXTAREA|SELECT)$/.test(tag);
    for (var i = keyHandlers.length - 1; i >= 0; i--) { if (keyHandlers[i](e, typing) === true) { e.preventDefault(); return; } }
    if (typing) return;
    if (e.key === 'Escape') { var c = GQ.current(); if (c && c.name !== 'home') { e.preventDefault(); GQ.speech.stop(); GQ.back(); } }
    else if ((e.key === 'r' || e.key === 'R') && !e.metaKey && !e.ctrlKey) { var rb = GQ.$('#screen [data-read]'); if (rb) { e.preventDefault(); rb.click(); } }
  });
  GQ.on('leave', function () { keyHandlers = []; GQ.speech.stop(); });

  // ---------- on-screen keyboard ----------
  UI.keyboard = function (onKey, o) {
    o = o || {};
    var rows = ['qwertyuiop', 'asdfghjkl\'', 'zxcvbnm'];
    var kb = h('div.osk', { 'aria-label': 'On-screen keyboard' }, rows.map(function (r, ri) {
      var keys = r.split('').map(function (ch) { return h('button.osk-key', { type: 'button', 'data-k': ch, onclick: function () { GQ.audio.sfx('tap'); onKey(ch); } }, ch); });
      if (ri === 2) { keys.unshift(h('button.osk-key.wide', { type: 'button', 'data-k': 'del', 'aria-label': 'Delete', onclick: function () { onKey('Backspace'); } }, '⌫')); keys.push(h('button.osk-key.wide.ok', { type: 'button', 'data-k': 'enter', 'aria-label': 'Check', onclick: function () { onKey('Enter'); } }, '✔')); }
      return h('div.osk-row', keys);
    }));
    if (o.space) kb.appendChild(h('div.osk-row', [h('button.osk-key.space', { type: 'button', onclick: function () { onKey(' '); } }, 'space')]));
    return kb;
  };
  UI.wantsOsk = function () { var k = GQ.P.settings.keyboard; if (k === 'screen') return true; if (k === 'keys') return false; try { return window.matchMedia('(pointer: coarse)').matches; } catch (e) { return false; } };

  // ---------- normalizing typed answers ----------
  UI.normQuotes = function (s) { return String(s || '').replace(/[\u2018\u2019\u02bc]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/\s+/g, ' ').trim(); };
  UI.sameWord = function (a, b) { return UI.normQuotes(a).toLowerCase() === UI.normQuotes(b).toLowerCase(); };
  var CASE_SKILLS = { 'g3-titles': 1, 'g4-caps': 1, 'g3-dialogue': 1, 'g4-quotes': 1, 'g3-address': 1, 'g5-titles': 1, 'g5-series': 1, 'g5-intro': 1, 'g5-yesno': 1, 'g4-commaconj': 1, 'g4-punct': 1 };
  UI.typedOk = function (it, val) {
    var v = UI.normQuotes(val), strict = it.t === 'dict' || CASE_SKILLS[it.skill];
    var answers = it.t === 'dict' ? [it.ans] : (it.ans || []);
    return answers.some(function (a) {
      a = UI.normQuotes(GQ.plain(a)); var v2 = v.replace(/\s+([,.!?])/g, '$1');
      if (strict) return v === a || v2 === a || (!/[.!?"]$/.test(a) && v2.replace(/\.$/, '') === a); // a title needs no final period
      return v.toLowerCase() === a.toLowerCase() || v.toLowerCase().replace(/[.!?]$/, '') === a.toLowerCase().replace(/[.!?]$/, '');
    });
  };

  // ---------- the item runner ----------
  /**
   * UI.run(host, items, opts) -> Promise<results[]>
   * opts: { mode: 'learn'|'check'|'pre'|'mem'|'review'|'game', title, onItem(result, item), lessonId, maxTries (2),
   *         hintsAllowed (true), guide ('glimmer'), wantExplain (true) }
   * result: { id, right (first try, no hints), hints, tries, revealed, item }
   */
  UI.run = function (host, items, opts) {
    opts = opts || {};
    return new Promise(function (resolve) {
      var results = [], i = 0;
      function next() {
        if (i >= items.length) { resolve(results); return; }
        var it = items[i];
        renderItem(host, it, opts, i, items.length, results, function (res) {
          res.id = it.id; res.item = it; results.push(res);
          res.demo = !!GQ.wallet.demo;
          if (!res.demo) {
            GQ.P.stats.items++; if (res.right) GQ.P.stats.itemsRight++;
            var dd = GQ.P.session.days[GQ.today()] || (GQ.P.session.days[GQ.today()] = {}); dd.n = (dd.n || 0) + 1; if (res.right) dd.r = (dd.r || 0) + 1;
            if (res.right && opts.mode !== 'pre' && it.id && !/^dict-/.test(it.id)) GQ.wallet.gemcoin(it.id);
            if (!res.right) GQ.wallet.wrong(opts.lessonId);
          }
          if (opts.onItem) opts.onItem(res, it);
          GQ.save();
          i++; next();
        });
      }
      next();
    });
  };

  function renderItem(host, it, opts, idx, total, results, done) {
    host.innerHTML = '';
    var res = { right: false, hints: 0, tries: 0, revealed: false };
    var maxTries = opts.maxTries || 2;
    var card = h('div.card.item', { 'data-item': it.id || '', 'data-type': it.t });
    var head = h('div.item-head', [opts.title ? h('span.chip', opts.title) : null, UI.dots(total, idx, results)]);
    var qWrap = h('div.qwrap');
    var stage = h('div.stage');
    var feedback = h('div.feedback', { role: 'status', 'aria-live': 'polite' });
    var hintBtn = null, checkBtn = null;
    var actions = h('div.actions');
    card.appendChild(head); card.appendChild(qWrap); card.appendChild(stage); card.appendChild(feedback); card.appendChild(actions);
    host.appendChild(card);
    var hintsList = [];
    var answered = false;
    function giveHint() {
      if (answered || opts.hintsAllowed === false) return;
      if (res.hints >= hintsList.length) { if (hintsList.length) say('nudge', GQ.tok(hintsList[hintsList.length - 1])); return; }
      say('hint', '💡 ' + GQ.tok(hintsList[res.hints])); res.hints++; GQ.audio.sfx('page');
      if (res.hints >= hintsList.length && hintBtn) hintBtn.disabled = true;
      if (api.onHint) api.onHint(res.hints);
    }
    function say(kind, text) { feedback.className = 'feedback ' + kind; feedback.innerHTML = ''; feedback.appendChild(GQ.rich(text, 'p')); }
    function finishItem(ok) {
      answered = true;
      res.right = ok && res.tries === 1 && res.hints === 0;
      if (hintBtn) hintBtn.disabled = true;
      actions.innerHTML = '';
      var nextBtn = h('button.btn.primary.big', { 'data-act': 'next', onclick: function () { off(); done(res); } }, idx + 1 >= total ? 'Finish ▶' : 'Next ▶');
      actions.appendChild(nextBtn);
      setTimeout(function () { try { nextBtn.focus({ preventScroll: true }); } catch (e) {} }, 30);
    }
    var api = {
      it: it, res: res, say: say, opts: opts,
      /** the item reports an attempt: ok, and what to show */
      attempt: function (ok, shown) {
        if (answered) return;
        res.tries++;
        if (ok) {
          GQ.audio.sfx('correct');
          say('yay', (res.tries === 1 && !res.hints ? GQ.pick(['Yes! ', 'You got it! ', 'Great job! ', 'Right! ']) : 'Yes, that\u2019s it. ') + (it.x ? GQ.tok(it.x) : ''));
          if (api.onRight) api.onRight();
          finishItem(true); return;
        }
        GQ.audio.sfx('wrong');
        if (res.tries >= maxTries) {
          res.revealed = true;
          say('nudge', 'Here\u2019s the answer: ' + (api.answerText ? api.answerText() : '') + (it.x ? ' — ' + GQ.tok(it.x) : ''));
          if (api.reveal) api.reveal();
          finishItem(false); return;
        }
        say('nudge', GQ.pick(['Not yet. Try again!', 'So close. Look again.', 'Almost! Give it another try.']) + (hintsList[0] && !res.hints ? ' Tap 💡 for a hint.' : ''));
        if (shown) shown();
      },
    };
    // question text
    var q = it.q || (it.t === 'fix' ? 'Fix the sign: tap the mistake.' : it.t === 'dict' ? 'Listen, then type the sentence.' : '');
    var qEl = h('p.q', [GQ.rich(q)]);
    qWrap.appendChild(h('div.qrow', [GQ.speech.button(function () { return it.t === 'fix' ? h('p', GQ.plain(q + ' ' + it.text)) : qEl; }), qEl]));
    // the item body
    var TY = UI.TYPES[it.t] || UI.TYPES.mc;
    TY(stage, it, api);
    if (!opts.noPics) {
      var picSrc = it.entry ? GQ.art.iconFor(it.entry.w) : GQ.art.iconsIn(GQ.plain(GQ.tok(it.q || it.text || it.say || (it.tiles || []).join(' '))), 1)[0];
      if (picSrc) { var qp = GQ.art.img(picSrc, 'qpic', ''); if (qp) qWrap.insertBefore(qp, qWrap.firstChild); }
    }
    hintsList = (it.h || []).slice(0, 2);
    // actions: hint + (check, for types that need it)
    if (hintsList.length && opts.hintsAllowed !== false) { hintBtn = h('button.btn.help', { 'data-act': 'hint', title: 'Hint (H)', onclick: giveHint }, '💡 Hint'); actions.appendChild(hintBtn); }
    if (api.check) { checkBtn = h('button.btn.primary.big', { 'data-act': 'check', title: 'Check (Enter)', onclick: function () { api.check(); } }, 'Check ✔'); actions.appendChild(checkBtn); }
    var off = UI.onKey(function (e, typing) {
      if (answered) { if (e.key === 'Enter' || (!typing && e.key === ' ')) { var nb = GQ.$('[data-act=next]', card); if (nb) { nb.click(); return true; } } return false; }
      if (e.key === 'Enter' && api.check) { api.check(); return true; }
      if (typing) return false;
      if ((e.key === 'h' || e.key === 'H') && !e.metaKey) { giveHint(); return true; }
      if (/^[1-9]$/.test(e.key) && api.choose) { (api.chooseNth || api.choose)(+e.key - 1); return true; }
      if (e.key === ' ' && api.replay) { api.replay(); return true; }
      return false;
    });
    if (opts.autoRead && GQ.P.settings.readAloud && it.t !== 'spell' && it.t !== 'dict') setTimeout(function () { if (document.body.contains(qEl)) GQ.speech.readEl(qEl); }, 300);
    api.answered = function () { return answered; };
    api.next = function () { var nb = GQ.$('[data-act=next]', card); if (nb) nb.click(); };
    UI.currentItem = api;
    if (api.start) api.start();
    if (opts.onRender) opts.onRender(api);
  }

  UI.TYPES = {};
  // multiple choice + explain-why
  UI.TYPES.mc = UI.TYPES.why = function (stage, it, api) {
    // LRN-1: show the choices in a random order (the key is stored first in most items); logic keeps the original index k
    var ord = GQ.shuffle((it.c || []).map(function (_, k) { return k; }));
    var btns = (it.c || []).map(function (c, k) {
      return h('button.choice' + (String(c).length > 40 ? '.long' : ''), { 'data-k': k, onclick: function () { api.choose(k); } }, [h('span.ckey.cap', { 'aria-hidden': 'true' }, String(ord.indexOf(k) + 1)), GQ.rich(c)]);
    });
    stage.appendChild(h('div.choices' + (it.t === 'why' || (it.c || []).some(function (c) { return String(c).length > 28; }) ? '.col' : ''), ord.map(function (k) { return btns[k]; })));
    api.chooseNth = function (n) { if (ord[n] != null) api.choose(ord[n]); };
    api.choose = function (k) {
      if (!btns[k] || btns[k].disabled) return;
      var ok = k === it.a;
      if (ok) btns[k].classList.add('right'); else { btns[k].classList.add('wrong'); btns[k].disabled = true; }
      api.attempt(ok);
    };
    api.answerText = function () { return GQ.plain(it.c[it.a]); };
    api.reveal = function () { btns[it.a].classList.add('reveal'); };
    api.solve = function () { api.choose(it.a); };
  };
  // fix the sign: tap the wrong word, then choose the fix
  UI.TYPES.fix = function (stage, it, api) {
    var toks = GQ.tok(it.text).split(' '), badTok = GQ.tok(it.bad), badIdx = toks.indexOf(badTok);
    var sign = h('div.sign', { 'aria-label': 'Sign' }), picked = -1, choiceRow = h('div.choices');
    var words = toks.map(function (t, k) { return h('button.signword', { 'data-k': k, onclick: function () { tap(k); } }, t); });
    words.forEach(function (w, k) { sign.appendChild(w); if (k < words.length - 1) sign.appendChild(document.createTextNode(' ')); });
    stage.appendChild(h('div.signpost', [sign]));
    stage.appendChild(choiceRow);
    var step = h('p.small.step', 'Step 1: tap the mistake on the sign.');
    stage.insertBefore(step, stage.firstChild);
    function tap(k) {
      if (picked >= 0) return;
      if (k === badIdx) {
        picked = k; words[k].classList.add('found'); GQ.audio.sfx('select');
        step.textContent = 'Step 2: choose the fix.';
        api.say('hint', 'Good eye! Now choose the fix.');
        var cs = GQ.shuffle(it.c.map(function (c) { return GQ.tok(c); }));
        cs.forEach(function (c, ci) { choiceRow.appendChild(h('button.choice', { 'data-k': ci, onclick: function (ev) { pickFix(c, ev.currentTarget); } }, [h('span.ckey', String(ci + 1)), c])); });
        api.choose = function (n) { var b = choiceRow.children[n]; if (b) b.click(); };
      } else {
        words[k].classList.add('nope'); setTimeout(function () { words[k].classList.remove('nope'); }, 600);
        api.attempt(false, function () {});
        if (api.res.revealed) showFixed();
      }
    }
    function pickFix(c, btn) {
      var ok = c === GQ.tok(it.good);
      if (ok) { btn.classList.add('right'); showFixed(); } else { btn.classList.add('wrong'); btn.disabled = true; }
      api.attempt(ok);
      if (!ok && api.res.revealed) showFixed();
    }
    function showFixed() { if (badIdx >= 0) { words[badIdx].textContent = GQ.tok(it.good); words[badIdx].classList.add('fixed'); } }
    api.answerText = function () { return '"' + badTok + '" → "' + GQ.tok(it.good) + '"'; };
    api.reveal = showFixed;
    api.choose = function (n) { var w = words[n]; if (w) tap(n); };
    api.solve = function () { if (picked < 0) tap(badIdx); setTimeout(function () { var b = Array.prototype.filter.call(choiceRow.children, function (x) { return x.textContent.slice(1) === GQ.tok(it.good); })[0]; if (b) b.click(); }, 700 / GQ.speed); };
  };
  // build a sentence from tiles
  UI.TYPES.build = function (stage, it, api) {
    var tiles = (it.tiles || []).map(function (t) { return GQ.tok(t); });
    var order = GQ.shuffle(tiles.map(function (_, k) { return k; }));
    if (order.every(function (v, k) { return v === k; }) && tiles.length > 1) order.reverse();
    var answer = h('div.buildrow.answer', { 'aria-label': 'Your sentence' }), tray = h('div.buildrow.tray');
    var placed = [];
    var tileEls = order.map(function (k) { var b = h('button.btile', { 'data-k': k, onclick: function () { place(k, b); } }, tiles[k]); return b; });
    tileEls.forEach(function (b) { tray.appendChild(b); });
    stage.appendChild(answer); stage.appendChild(tray);
    function place(k, b) { if (b.parentNode === tray) { answer.appendChild(b); placed.push(k); } else { tray.appendChild(b); placed.splice(placed.indexOf(k), 1); } GQ.audio.sfx('tap'); }
    api.choose = function (n) { var b = tray.children[n]; if (b) b.click(); };
    function isRight() {
      if (placed.length !== tiles.length) return false;
      var cand = placed.map(function (k) { return tiles[k]; }).join(' ');
      if (cand === tiles.join(' ')) return true;
      return (it.alt || []).some(function (alt) { return alt.map(function (k) { return tiles[k]; }).join(' ') === cand; });
    }
    api.check = function () {
      if (placed.length < tiles.length) { api.say('hint', 'Use every tile, then check.'); return; }
      var ok = isRight();
      api.attempt(ok, function () { answer.classList.add('shake'); setTimeout(function () { answer.classList.remove('shake'); }, 500); });
      if (ok || api.res.revealed) { answer.classList.add(ok ? 'good' : 'shown'); if (!ok) { answer.innerHTML = ''; tiles.forEach(function (t) { answer.appendChild(h('span.btile.done', t)); }); tray.innerHTML = ''; } }
    };
    api.answerText = function () { return tiles.join(' '); };
    api.solve = function () { placed.slice().forEach(function (k) { var b = GQ.$('[data-k="' + k + '"]', answer); if (b) b.click(); }); tiles.forEach(function (_, k) { var b = GQ.$('[data-k="' + k + '"]', tray); if (b) b.click(); }); setTimeout(api.check, 500 / GQ.speed); };
  };
  // type a short answer (or a dictated sentence)
  UI.TYPES.type = UI.TYPES.dict = function (stage, it, api) {
    var inp = h('input.typein' + (it.t === 'dict' ? '.long' : ''), { type: 'text', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', 'aria-label': 'Your answer' });
    if (it.t === 'dict') {
      var play = h('button.btn.big', { onclick: function () { api.replay(); } }, '🔊 Hear it');
      stage.appendChild(h('div.actions', [play]));
      api.replay = function () { GQ.speech.say(GQ.plain(it.say), { rate: 0.85 }); };
      api.start = function () { setTimeout(api.replay, 400); };
      stage.appendChild(h('p.small', 'Type it with capitals and punctuation.'));
    }
    stage.appendChild(inp);
    if (UI.wantsOsk() && it.t !== 'dict') stage.appendChild(UI.keyboard(function (k) { if (k === 'Backspace') inp.value = inp.value.slice(0, -1); else if (k === 'Enter') api.check(); else inp.value += k; }, { space: true }));
    setTimeout(function () { try { inp.focus({ preventScroll: true }); } catch (e) {} }, 60);
    api.check = function () {
      if (!inp.value.trim()) { api.say('hint', 'Type your answer first.'); return; }
      var ok = UI.typedOk(it, inp.value);
      api.attempt(ok, function () { inp.select(); });
      if (ok) inp.classList.add('good'); else if (api.res.revealed) { inp.value = GQ.plain(it.t === 'dict' ? it.ans : it.ans[0]); inp.classList.add('shown'); }
    };
    api.answerText = function () { return GQ.plain(it.t === 'dict' ? it.ans : it.ans[0]); };
    api.solve = function () { inp.value = GQ.plain(it.t === 'dict' ? it.ans : it.ans[0]); setTimeout(api.check, 400 / GQ.speed); };
  };
  // spell a dictated word (spelling tests, review, bee)
  UI.TYPES.spell = function (stage, it, api) {
    var e = it.entry;
    var inp = h('input.typein.spellin', { type: 'text', autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false', 'aria-label': 'Spell the word', inputmode: 'text' });
    var hear = h('button.btn.big', { 'data-act': 'hear', title: 'Hear again (Space)', onclick: function () { api.replay(); } }, '🔊 Hear again');
    stage.appendChild(h('div.actions', [hear]));
    stage.appendChild(inp);
    if (UI.wantsOsk()) stage.appendChild(UI.keyboard(function (k) { if (k === 'Backspace') inp.value = inp.value.slice(0, -1); else if (k === 'Enter') api.check(); else inp.value += k; }));
    api.replay = function () { GQ.speech.dictate(e); };
    api.start = function () { setTimeout(function () { api.replay(); try { inp.focus({ preventScroll: true }); } catch (x) {} }, 350); };
    // hints: the pattern, then the first letters + number of letters
    it.h = it.h || [e.tip || ((GQ.data.list(e.list) || {}).rule || 'Say it slowly and listen for each sound.'), 'It starts with "' + e.w.slice(0, Math.min(2, e.w.length - 1)) + '" and has ' + e.w.length + ' letters.'];
    api.check = function () {
      var v = inp.value.trim(); if (!v) { api.say('hint', 'Type the word first.'); return; }
      var ok = UI.sameWord(v, e.w);
      api.typed = v;
      api.attempt(ok, function () { inp.classList.add('shake'); setTimeout(function () { inp.classList.remove('shake'); }, 500); inp.select(); });
      if (ok) inp.classList.add('good');
      else if (api.res.revealed) { inp.value = e.w; inp.classList.add('shown'); }
    };
    api.answerText = function () { return e.w + (e.syl && e.syl.indexOf('·') > 0 ? ' (' + e.syl + ')' : ''); };
    api.onRight = function () { if (e.d) api.say('yay', 'Yes! ' + e.w + ' — ' + e.d + '.'); };
    api.solve = function () { inp.value = ''; var i = 0; var t = setInterval(function () { if (!document.body.contains(inp)) { clearInterval(t); return; } inp.value += e.w[i++] || ''; if (i >= e.w.length) { clearInterval(t); setTimeout(api.check, 300 / GQ.speed); } }, 160 / GQ.speed); };
  };
})();

/* 07-grammar.js */
/* Grammar & Spelling Quest — Grammar: skill map, picture-first lessons (I do / we do / you do), pre-check (test out),
   exit check (4 of 5 with no hints, incl. one transfer + one explain-why), re-teach another way, memory checks,
   and practice: Fix the sign, Build sentences, Dictation, Quick write. */
(function () {
  'use strict';
  var GQ = window.GQ, h = GQ.h, UI = GQ.ui, D = GQ.data, L = GQ.learn;
  var GR = (GQ.grammar = {});
  var BADGE = { new: '', learning: '•', graduated: '🎓', mastered: '⭐', confirmed: '✔' };
  GR.badge = function (id) { var md = L.skillMemDue(id); if (md && md.ready) return '🧠'; return BADGE[L.status(id)] || ''; };
  GR.MENTOR = { 3: 'fernlyn', 4: 'vespera', 5: 'auralis' };

  /** open the next step of a skill */
  GR.open = function (id, step) {
    var nx = step ? { step: step } : L.next(id);
    if (nx.step === 'pre') GQ.go('gpre', { id: id });
    else if (nx.step === 'teach') GQ.go('glesson', { id: id });
    else if (nx.step === 'check') GQ.go('gcheck', { id: id });
    else if (nx.step === 'reteach') GQ.go('greteach', { id: id });
    else if (nx.step === 'mem') GQ.go('gmem', { id: id, k: nx.k });
    else GQ.go('skill', { id: id });
  };
  GR.nextLabel = function () { var s = L.nextSkill(); if (!s) return null; var nx = L.next(s.id); return { skill: s, step: nx.step, label: s.title + ' · ' + L.STEP_WORD[nx.step] }; };

  // ---------- the Grammar door ----------
  GQ.screens.grammar = function () {
    var nx = GR.nextLabel(), due = L.dueMemChecks().filter(function (d) { return d.kind === 'skill'; });
    function row(s) {
      var st = L.status(s.id), n = L.next(s.id);
      return { key: s.id, icon: GR.badge(s.id) || '📜', label: s.title, sub: s.std + ' · ' + (st === 'new' ? 'New' : L.STEP_WORD[n.step]), badge: null, cls: nx && nx.skill === s ? 'now' : '', onClick: function () { GQ.go('skill', { id: s.id }); } };
    }
    var groups = [];
    if (due.length) groups.push({ title: '🧠 Memory checks today', rows: due.map(function (d) { var s = D.skill(d.id); return { key: 'mem-' + d.id, icon: '🧠', label: s.title, sub: 'Memory check · day ' + d.k, onClick: function () { GQ.go('gmem', { id: d.id, k: d.k }); } }; }) });
    groups.push({ title: '✍️ Practice', rows: [
      { key: 'fixsign', icon: '🪧', label: 'Fix the sign', sub: 'Find and fix the mistake', onClick: UI.go('practice', { kind: 'fix' }) },
      { key: 'buildsent', icon: '🧱', label: 'Build sentences', sub: 'Put the word tiles in order', onClick: UI.go('practice', { kind: 'build' }) },
      { key: 'dictation', icon: '🎧', label: 'Dictation', sub: 'Listen and write the sentence', onClick: UI.go('practice', { kind: 'dict' }) },
      { key: 'quickwrite', icon: '✏️', label: 'Quick write', sub: 'Write your own sentence', onClick: UI.go('write') },
    ] });
    L.gradeOrder().forEach(function (g) { groups.push({ title: D.gradeName(g), rows: D.skillsForGrade(g).map(row) }); });
    var el = h('div.card.listcard', [
      h('div.actions', [nx ? h('button.btn.primary.big', { 'data-act': 'go', onclick: function () { GR.open(nx.skill.id); } }, '▶ ' + nx.label) : h('span.chip', 'Every skill learned! 🎓')]),
      UI.glist(groups),
    ]);
    return { el: el, title: 'Grammar', bg: 'grammar', music: 'field', learning: false, list: true };
  };

  // ---------- one skill: status + one clear next step ----------
  GQ.screens.skill = function (p) {
    var s = D.skill(p.id); if (!s) return GQ.screens.grammar();
    var r = L.peek(s.id) || {}, st = L.status(s.id), nx = L.next(s.id), md = L.skillMemDue(s.id);
    var lines = [];
    if (st === 'new') lines.push('Start with a quick check. Know it already? Test out!');
    else if (st === 'learning') lines.push(nx.step === 'reteach' ? 'Let\u2019s learn it another way, then check again.' : 'Keep going: ' + L.STEP_WORD[nx.step] + '.');
    else if (md) lines.push(md.ready ? 'Memory check ready! (day ' + md.k + ')' : 'Graduated! Memory check on ' + GQ.parseDay(md.day).toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' }) + '.');
    else if (st === 'mastered') lines.push('Mastered ⭐ A grown-up can confirm it with the PIN.');
    else if (st === 'confirmed') lines.push('Confirmed by a grown-up ✔');
    var main = null;
    if (nx.step !== 'wait' && nx.step !== 'done') main = h('button.btn.primary.big', { 'data-act': 'go', onclick: function () { GR.open(s.id); } }, '▶ ' + L.STEP_WORD[nx.step]);
    var review = null;
    if (L.isGraduated(s.id)) {
      review = L.reviewOpen(s.id) ? h('button.btn', { 'data-act': 'review', onclick: function () { GQ.go('glesson', { id: s.id, review: 1 }); } }, '📖 Review the lesson (no rewards)')
        : h('button.btn', { 'data-act': 'unlock', onclick: function () { GQ.parent.askPin().then(function (ok) { if (ok) { L.unlockReview(s.id); GQ.refresh(); } }); } }, '🔒 Review (grown-up PIN)');
    }
    var el = h('div.card.center.skillcard', [
      h('span.chip', s.std + ' · ' + D.gradeName(s.grade)),
      h('h1.title', s.title),
      h('p.badge-line', L.STATUS_WORD[st] || 'New'),
      UI.bubble(GR.MENTOR[s.grade] || 'glimmer', s.lesson.big),
      UI.lines(lines),
      h('div.actions', [main, review]),
    ]);
    return { el: el, title: 'Grammar', bg: 'grammar', music: 'field', learning: false };
  };

  // ---------- result cards ----------
  GR.resultCard = function (o) {
    // o: {title, right, total, pass, lines[], paid, onNext, nextLabel, again}
    var stars = o.pass ? (o.right === o.total ? 3 : 2) : (o.right >= Math.ceil(o.total / 2) ? 1 : 0);
    var el = h('div.card.center.result', { 'data-pass': o.pass ? '1' : '0' }, [
      h('h1.title', o.title),
      o.total ? h('p.score', o.right + ' of ' + o.total + ' right with no hints') : null,
      o.total ? UI.stars(stars) : null,
      UI.lines(o.lines || []),
      o.paidLine ? h('div.reward', [h('span.rw', o.paidLine)]) : null,
      h('div.actions', [h('button.btn.primary.big', { 'data-act': 'next', onclick: o.onNext }, o.nextLabel || 'Continue ▶')]),
    ]);
    GQ.audio.sfx(o.pass ? 'levelup' : 'page');
    return el;
  };
  function wrap(host, title) { return h('div.flow', { 'data-flow': title || '' }, host); }
  GR.after = function (fallback) { var ret = GQ.session && GQ.session.returnTo(); return function () { if (ret) ret(); else if (fallback) fallback(); else GQ.back(); }; };

  // ---------- pre-check (test out) ----------
  GQ.screens.gpre = function (p) {
    var s = D.skill(p.id), host = h('div.flowhost');
    var items = L.pickItems(s.id, 5, { need: { why: 1, transfer: 1 }, level: 2 });
    var intro = h('div.card.center', [h('span.chip', 'Quick check'), h('h1.title', s.title), UI.bubble(GR.MENTOR[s.grade], 'Five quick questions. Get 4 right with no hints and you test out!', { autoRead: true }), h('div.actions', [h('button.btn.primary.big', { 'data-act': 'start', onclick: start }, '▶ Start')])]);
    host.appendChild(intro);
    function start() {
      L.markUsed(s.id, items);
      UI.run(host, items, { mode: 'pre', title: 'Quick check · ' + s.title, lessonId: s.id, hintsAllowed: true, maxTries: 2 }).then(function (res) {
        var out = L.finishPre(s.id, res);
        host.innerHTML = '';
        host.appendChild(GR.resultCard(out.pass ? { title: '🎓 You tested out!', right: out.score.right, total: out.score.total, pass: true, lines: ['You already know this skill.', 'A memory check comes back tomorrow.'], paidLine: GQ.wallet.rewardLine(out.paid), onNext: GR.after(function () { GQ.go('grammar', {}, { replace: true }); }) }
          : { title: 'Let\u2019s learn it!', right: out.score.right, total: out.score.total, pass: false, lines: ['Good start. The lesson will make it clear.'], onNext: function () { GQ.go('glesson', { id: s.id }, { replace: true }); }, nextLabel: '▶ Learn' }));
      });
    }
    return { el: wrap(host, 'pre'), title: 'Quick check', bg: 'grammar', music: null, learning: true };
  };

  // ---------- the lesson: picture-first story, I do, we do, you do ----------
  function storyEl(st) {
    var text = GQ.tok(st.text || ''), marks = (st.marks || []).map(function (m) { return { t: GQ.tok(m.t), tag: m.tag }; });
    var p = h('p.story');
    var spans = [], rest = text, colors = ['m1', 'm2', 'm3', 'm4'];
    // mark substrings in order of appearance
    var found = marks.map(function (m, k) { return { m: m, k: k, at: text.indexOf(m.t) }; }).filter(function (x) { return x.at >= 0; }).sort(function (a, b) { return a.at - b.at; });
    var pos = 0;
    found.forEach(function (f) { if (f.at < pos) return; if (f.at > pos) p.appendChild(document.createTextNode(text.slice(pos, f.at))); p.appendChild(h('mark.' + colors[f.k % 4], { title: f.m.tag }, f.m.t)); pos = f.at + f.m.t.length; });
    if (pos < text.length) p.appendChild(document.createTextNode(text.slice(pos)));
    var legend = h('div.slegend', found.map(function (f) { return h('span.slg.' + colors[f.k % 4], [h('b', f.m.t), ' = ' + f.m.tag]); }));
    var pics = GQ.art.iconsIn(text, 2);
    return h('div.storybox', [pics.length ? h('div.storypics', pics.map(function (u) { return GQ.art.img(u, 'storypic'); })) : null, p, legend]);
  }
  GQ.screens.glesson = function (p) {
    var s = D.skill(p.id), L0 = s.lesson || {}, host = h('div.flowhost'), review = !!p.review;
    var mentor = GR.MENTOR[s.grade] || 'glimmer';
    var stepI = 0;
    function show(step) {
      host.innerHTML = '';
      if (step === 'story') {
        var lines = (L0.ido || []).slice(0, 3), shown = 1, linesEl = UI.lines([]);
        var scene = h('div.scene-pic', [GQ.art.img(GQ.art.full('thinking'), 'scene-hero'), GQ.art.img(GQ.art.portrait('glimmer'), 'scene-fairy')]);
        var nextBtn = h('button.btn.primary.big', { 'data-act': 'next', onclick: function () { if (shown < lines.length) { shown++; renderLines(); } else show('rules'); } }, 'Next ▶');
        function renderLines() { linesEl.innerHTML = ''; lines.slice(0, shown).forEach(function (t) { linesEl.appendChild(h('p.line', [GQ.rich(t)])); }); if (GQ.P.settings.readAloud) GQ.speech.say(GQ.plain(lines[shown - 1])); }
        host.appendChild(h('div.card.lesson', [h('span.chip', 'I do · ' + s.title), h('h1.title', GQ.tok(L0.big || s.title)), h('div.lessonrow', [scene, storyEl(L0.story || {})]), linesEl, h('div.actions', [nextBtn])]));
        renderLines();
        return;
      }
      if (step === 'rules') {
        host.appendChild(h('div.card.lesson.center', [h('span.chip', 'Remember'), h('h1.title', s.title), UI.bubble(mentor, (L0.rules || [])[0] || L0.big, { autoRead: true }), UI.lines((L0.rules || []).slice(1, 3)), h('div.actions', [h('button.btn.primary.big', { 'data-act': 'next', onclick: function () { show('wedo'); } }, '▶ Try it with me')])]));
        return;
      }
      if (step === 'wedo') {
        var we = (L0.wedo || []).slice(0, 2);
        if (!we.length) { show('youdo'); return; }
        UI.run(host, we, { mode: 'learn', title: 'We do · together', lessonId: s.id, autoRead: true }).then(function () { show('youdo'); });
        return;
      }
      if (step === 'youdo') {
        var simple = GQ.simple && GQ.simple();
        var fixes = simple ? L.pickItems(s.id, 3, { level: 1, types: ['fix'] }).filter(function (it) { return it.t === 'fix'; }) : [];
        var items = fixes.length >= 2 ? fixes : L.pickItems(s.id, 3, { level: 1, exclude: {} });
        L.markUsed(s.id, items);
        UI.run(host, items, { mode: 'learn', title: fixes.length >= 2 ? '🪧 Fix the sign · on your own' : 'You do · on your own', lessonId: s.id }).then(function () {
          if (review) { host.innerHTML = ''; host.appendChild(GR.resultCard({ title: 'Review done', pass: true, lines: ['Nice refresh! Review rounds earn no rewards.'], onNext: function () { GQ.back(); } })); return; }
          L.finishTeach(s.id);
          host.innerHTML = '';
          // daily path: a lesson that followed today's quick check ends here; the 5-question check comes tomorrow
          var rp = L.peek(s.id);
          if (simple && GQ.session && GQ.session.active && rp && rp.pre && GQ.localDay(rp.pre.at) === GQ.today()) {
            host.appendChild(GR.resultCard({ title: 'Lesson done!', pass: true, lines: ['Great learning, ' + (GQ.P.nickname || GQ.word('hero')) + '!', 'Tomorrow: the 5-question check.'], onNext: GR.after(function () { GQ.home(); }) }));
            return;
          }
          host.appendChild(h('div.card.center', [h('h1.title', 'Ready for the check?'), UI.bubble(mentor, 'Five questions. Four right with no hints means you graduate!', { autoRead: true }), h('div.actions', [h('button.btn.primary.big', { 'data-act': 'next', onclick: function () { GQ.go('gcheck', { id: s.id }, { replace: true }); } }, '▶ Start the check')])]));
        });
      }
    }
    show('story');
    return { el: wrap(host, 'lesson'), title: s.title, bg: 'grammar', music: null, learning: true, repeat: review };
  };

  // ---------- exit check (and retakes with fresh items) ----------
  GQ.screens.gcheck = function (p) {
    var s = D.skill(p.id), host = h('div.flowhost');
    var items = L.pickItems(s.id, 5, { need: { why: 1, transfer: 1 }, level: 2 });
    L.markUsed(s.id, items);
    UI.run(host, items, { mode: 'check', title: 'Check · ' + s.title, lessonId: s.id }).then(function (res) {
      var out = L.finishCheck(s.id, res, 'exit');
      host.innerHTML = '';
      if (out.pass) host.appendChild(GR.resultCard({ title: '🎓 Graduated!', right: out.score.right, total: out.score.total, pass: true, lines: [s.title + ': you know it!', 'Memory checks come after 1, 3 and 7 days.'], paidLine: GQ.wallet.rewardLine(out.paid), onNext: GR.after(function () { GQ.go('grammar', {}, { replace: true }); }) }));
      else host.appendChild(GR.resultCard({ title: 'Almost there!', right: out.score.right, total: out.score.total, pass: false, lines: ['You need 4 right with no hints.', 'Let\u2019s learn it another way first.'], onNext: function () { GQ.go('greteach', { id: s.id }, { replace: true }); }, nextLabel: '▶ Learn another way' }));
    });
    return { el: wrap(host, 'check'), title: 'Check', bg: 'grammar', music: null, learning: true };
  };

  // ---------- re-teach with a different representation: sort / match the examples ----------
  GQ.screens.greteach = function (p) {
    var s = D.skill(p.id), rt = (s.lesson || {}).reteach || {}, host = h('div.flowhost');
    var pairs = (rt.pairs || []).slice(0, 6), groups = GQ.uniq(pairs.map(function (x) { return GQ.tok(x[1]); }));
    var k = 0, misses = 0;
    function showSort() {
      host.innerHTML = '';
      if (!pairs.length || groups.length < 2) { practice(); return; }
      if (k >= pairs.length) { practice(); return; }
      var pr = pairs[k], fb = h('div.feedback');
      var card = h('div.card.center.reteach', [
        h('span.chip', 'Another way · ' + (k + 1) + ' of ' + pairs.length), h('h1.title', GQ.tok(rt.title || s.title)),
        k === 0 ? UI.lines(rt.lines || []) : null,
        h('p.sortword', GQ.tok(pr[0])),
        h('div.choices', groups.map(function (g, gi) { return h('button.choice', { 'data-k': gi, onclick: function (ev) { pick(g, ev.currentTarget); } }, [h('span.ckey', String(gi + 1)), g]); })),
        fb,
      ]);
      host.appendChild(card);
      UI.onKey(function (e, typing) { if (!typing && /^[1-9]$/.test(e.key)) { var b = GQ.$$('.reteach .choice')[+e.key - 1]; if (b) { b.click(); return true; } } return false; });
      function pick(g, btn) {
        if (g === GQ.tok(pr[1])) { btn.classList.add('right'); GQ.audio.sfx('correct'); fb.className = 'feedback yay'; fb.textContent = 'Yes! ' + GQ.tok(pr[0]) + ' → ' + g; setTimeout(function () { k++; showSort(); }, 900 / GQ.speed); }
        else { btn.classList.add('wrong'); btn.disabled = true; misses++; GQ.audio.sfx('wrong'); fb.className = 'feedback nudge'; fb.textContent = 'Not quite. Think about the rule above.'; }
      }
    }
    function practice() {
      var items = L.pickItems(s.id, 2, { level: 1 });
      L.markUsed(s.id, items);
      UI.run(host, items, { mode: 'learn', title: 'Practice · ' + s.title, lessonId: s.id }).then(function () {
        L.finishReteach(s.id);
        host.innerHTML = '';
        if (GQ.simple && GQ.simple() && GQ.session && GQ.session.active) {
          host.appendChild(GR.resultCard({ title: 'Nice work!', pass: true, lines: ['You learned it another way.', 'Tomorrow: a fresh 5-question check.'], onNext: GR.after(function () { GQ.home(); }) }));
          return;
        }
        host.appendChild(h('div.card.center', [h('h1.title', 'Ready to try the check again?'), UI.bubble(GR.MENTOR[s.grade], 'New questions this time. You can do it!', { autoRead: true }), h('div.actions', [h('button.btn.primary.big', { 'data-act': 'next', onclick: function () { GQ.go('gcheck', { id: s.id }, { replace: true }); } }, '▶ Start the check')])]));
      });
    }
    showSort();
    return { el: wrap(host, 'reteach'), title: 'Another way', bg: 'grammar', music: null, learning: true };
  };

  // ---------- memory check (3 fresh items) ----------
  GQ.screens.gmem = function (p) {
    var s = D.skill(p.id), host = h('div.flowhost'), k = +p.k || (L.skillMemDue(p.id) || {}).k || 1;
    var items = L.pickItems(s.id, 3, { level: 2 });
    L.markUsed(s.id, items);
    UI.run(host, items, { mode: 'mem', title: 'Memory check · ' + s.title, lessonId: s.id }).then(function (res) {
      var out = L.finishMem(s.id, k, res);
      host.innerHTML = '';
      host.appendChild(GR.resultCard({ title: out.mastered ? '⭐ Mastered!' : out.pass ? '🧠 You remembered!' : 'Let\u2019s refresh it', right: out.score.right, total: out.score.total, pass: out.pass,
        lines: out.mastered ? ['All three memory checks passed!', 'A grown-up can confirm it with the PIN.'] : out.pass ? ['Next memory check comes later.'] : ['It comes back tomorrow. Here is the rule:', GQ.tok(((s.lesson || {}).rules || [])[0] || s.lesson.big)],
        paidLine: out.pass ? GQ.wallet.rewardLine(out.paid) : null, onNext: GR.after() }));
    });
    return { el: wrap(host, 'mem'), title: 'Memory check', bg: 'grammar', music: null, learning: true };
  };

  // ---------- practice streams: Fix the sign, Build sentences, Dictation ----------
  GR.practiceItems = function (kind, n) {
    var g = GQ.P.settings.grade || 4, pool = [];
    D.skills().forEach(function (s) { if (s.grade > g + 1) return; (s.items || []).forEach(function (it) { if (it.t === kind) pool.push(it); }); });
    // learned skills first, then the rest
    pool.sort(function (a, b) { return (L.status(b.skill) !== 'new') - (L.status(a.skill) !== 'new'); });
    return GQ.sample(pool.slice(0, Math.max(n * 4, 40)), n);
  };
  GQ.screens.practice = function (p) {
    var kind = p.kind || 'fix', host = h('div.flowhost');
    var names = { fix: 'Fix the sign', build: 'Build sentences', dict: 'Dictation' };
    var items = GR.practiceItems(kind, 6);
    if (!items.length) host.appendChild(h('div.card.center', [h('p.say', 'Nothing here yet.')]));
    else UI.run(host, items, { mode: 'learn', title: names[kind], lessonId: 'practice-' + kind }).then(function (res) {
      var right = res.filter(function (r) { return r.right; }).length;
      var paid = right >= 5 ? GQ.wallet.once('practice:' + kind + ':' + GQ.today(), 1, names[kind]) : 0;
      host.innerHTML = '';
      host.appendChild(GR.resultCard({ title: names[kind] + ' done!', right: right, total: res.length, pass: right >= 5, lines: [right >= 5 ? 'Sharp eyes!' : 'Every try makes you stronger.'], paidLine: paid ? GQ.wallet.rewardLine(paid) : null, onNext: GR.after() }));
    });
    return { el: wrap(host, 'practice'), title: names[kind], bg: kind === 'fix' ? 'spelling' : 'grammar', music: null, learning: true };
  };

  // ---------- quick write ----------
  GR.PROMPTS = [
    { skill: 'g4-commaconj', text: 'Write a sentence about the forest with a comma before "but".', test: /,\s*but\b/i, tip: 'Use a comma before but.' },
    { skill: 'g3-dialogue', text: 'Write something a friend says. Use quotation marks.', test: /["“][^"”]+[,.!?]["”]|["“][^"”]+["”]/, tip: 'Put the spoken words inside quotation marks.' },
    { skill: 'g4-relative', text: 'Write a sentence about a person, using "who".', test: /\bwho\b/i, tip: 'Who adds a detail about a person.' },
    { skill: 'g4-progressive', text: 'Write what you were doing yesterday. Use "was" + an -ing verb.', test: /\b(was|were)\s+\w+ing\b/i, tip: 'Try: I was reading…' },
    { skill: 'g4-prep', text: 'Write where your favorite thing is. Use a prepositional phrase.', test: /\b(under|on|in|behind|beside|near|above|below|inside|next to|between|on top of)\b/i, tip: 'Use a word like under, behind or beside.' },
    { skill: 'g3-compare', text: 'Compare two animals. Use a word ending in -er.', test: /\b\w+er\b/i, tip: 'Try: A cheetah is faster than a dog.' },
    { skill: 'g5-intro', text: 'Start a sentence with "After school," and finish it.', test: /^\s*after school,/i, tip: 'Keep the comma after "After school".' },
    { skill: 'g5-yesno', text: 'Answer a question with "Yes," or "No," and a comma.', test: /^\s*(yes|no),/i, tip: 'Put a comma after yes or no.' },
    { skill: 'g3-conj', text: 'Write a sentence with "because".', test: /\bbecause\b/i, tip: 'Tell why with because.' },
    { skill: 'g4-modal', text: 'Write a rule for a game. Use "must" or "should".', test: /\b(must|should)\b/i, tip: 'Must and should tell what to do.' },
  ];
  GR.checkWrite = function (text, prompt) {
    var t = String(text || '').trim(), notes = [], ok = 0;
    if (t.length >= 8) ok++; else notes.push('Write a whole sentence (more than a few words).');
    if (/^[A-Z"“]/.test(t)) ok++; else notes.push('Start with a capital letter.');
    if (/[.!?]["”]?$/.test(t)) ok++; else notes.push('End with a period, question mark or exclamation mark.');
    if (/(^|\s)i(\s|')/.test(t)) notes.push('Write "I" as a capital letter.'); else ok++;
    if (!prompt || prompt.test.test(t)) ok++; else notes.push(prompt.tip);
    return { score: ok, total: 5, notes: notes };
  };
  GQ.screens.write = function (p) {
    var prompt = p && p.i != null ? GR.PROMPTS[p.i % GR.PROMPTS.length] : GR.PROMPTS[(GQ.daysBetween('2026-01-01', GQ.today()) + GQ.P.writes.length) % GR.PROMPTS.length];
    var ta = h('textarea.writein', { rows: 3, 'aria-label': 'Your sentence', placeholder: 'Write here…', spellcheck: 'false' });
    var fb = h('div.feedback');
    var saveBtn = h('button.btn.primary.big', { 'data-act': 'check', onclick: check }, 'Check ✔');
    var promptEl = h('p.say.prompt', [GQ.rich(prompt.text)]);
    var el = h('div.card.center.writecard', [h('span.chip', '✏️ Quick write'), h('div.qrow', [GQ.speech.button(function () { return promptEl; }), promptEl]), ta, fb, h('div.actions', [saveBtn])]);
    var tries = 0;
    function check() {
      var r = GR.checkWrite(ta.value, prompt); tries++;
      fb.innerHTML = '';
      if (!r.notes.length || tries >= 2) {
        var text = ta.value.trim();
        if (text) {
          GQ.P.writes.push({ at: new Date().toISOString(), prompt: prompt.text, text: text.slice(0, 400), score: r.score });
          GQ.P.stats.writes++;
          if (/\b(\w{3,})\b/.test(text) && text.split(/[^A-Za-z]+/).some(function (w) { w = w.toLowerCase(); return w.length >= 4 && w === w.split('').reverse().join(''); })) GQ.wallet.secret('palindrome');
          if (GQ.P.writes.length >= 5) GQ.wallet.secret('storyteller');
          GQ.save();
        }
        fb.className = 'feedback yay';
        fb.appendChild(GQ.rich(r.notes.length ? 'Saved! Next time: ' + r.notes[0] : 'Wonderful sentence! ✨ Saved for a grown-up to read.', 'p'));
        saveBtn.textContent = 'Done ▶'; saveBtn.onclick = GR.after(function () { GQ.back(); });
        GQ.audio.sfx('correct');
        if (GQ.session) GQ.session.mark('write');
      } else { fb.className = 'feedback nudge'; fb.appendChild(GQ.rich('Almost! ' + r.notes[0], 'p')); GQ.audio.sfx('wrong'); }
    }
    return { el: el, title: 'Quick write', bg: 'write', music: null, learning: true, mounted: function () { try { ta.focus(); } catch (e) {} } };
  };
})();

/* 08-spelling.js */
/* Grammar & Spelling Quest — Spelling as word study: this week's pattern list (pretest → study → posttest),
   pattern sort, look-say-cover-write-check, build the word, spaced review of missed words, memory checks,
   Spelling Bee (definition / sentence / origin), dictionary skills, and the grown-up paper check. */
(function () {
  'use strict';
  var GQ = window.GQ, h = GQ.h, UI = GQ.ui, D = GQ.data, L = GQ.learn, SL = GQ.lists;
  var SP = (GQ.spelling = {});
  function wordItems(entries, kind) { return entries.map(function (e) { return { id: 'w-' + kind + '-' + e.w, t: 'spell', entry: e, q: kind === 'pre' || kind === 'post' ? 'Listen and spell the word.' : 'Spell the word you hear.' }; }); }
  SP.wordItems = wordItems;
  SP.open = function (list) {
    list = list || SL.current(); if (!list) { GQ.go('spelling'); return; }
    var nx = SL.next(list.id);
    if (nx.step === 'pretest') GQ.go('stest', { id: list.id, kind: 'pre' });
    else if (nx.step === 'study') GQ.go('study', { id: list.id, act: nx.activity });
    else if (nx.step === 'posttest') GQ.go('stest', { id: list.id, kind: 'post' });
    else if (nx.step === 'mem') GQ.go('smem', { id: list.id, k: nx.k });
    else GQ.go('spelling');
  };
  SP.nextLabel = function () { var l = SL.current(); if (!l) return null; var nx = SL.next(l.id); var w = nx.step === 'study' ? (SL.STUDY.filter(function (s) { return s.id === nx.activity; })[0] || {}).label : SL.STEP_WORD[nx.step]; return { list: l, step: nx.step, label: D.plainTitle(l) + ' · ' + w }; };
  function prefetch(list) { try { GQ.speech.prefetch(list.words.map(function (e) { return GQ.speech.clipKey('w', e.w); }).concat(list.words.map(function (e) { return GQ.speech.clipKey('s', e.w); }))); } catch (e) {} }

  /** a word with its pattern letters lit up */
  SP.markWord = function (e, sortKey) { var p = D.hlParts(e, sortKey); return p ? h('span.hw', [p[0], h('mark.hlp', p[1]), p[2]]) : h('span.hw', e.w); };
  /** the rule as a tiny picture: one column per pattern with example words; full rule behind "More" */
  SP.ruleCard = function (list, n) {
    n = n || 3;
    var cols = (list.sorts || []).slice(0, 4).map(function (s) {
      var ex = list.words.filter(function (e) { return e.sort === s.key; }).sort(function (a, b) { return (GQ.art.iconFor(b.w) ? 1 : 0) - (GQ.art.iconFor(a.w) ? 1 : 0) || a.w.length - b.w.length; }).slice(0, n);
      return h('div.rcol', [h('b.rhead', s.label), h('div.rexs', ex.map(function (e) { var pic = GQ.art.iconFor(e.w); return h('span.rex', [pic ? GQ.art.img(pic, 'rexpic') : h('span.rexpic.ph'), SP.markWord(e, s.key)]); }))]);
    });
    var full = h('div.rulefull', { hidden: true }, [h('p', [GQ.rich(list.rule)]), D.listCode(list) ? h('p.codeline', 'For grown-ups: ' + D.listCode(list)) : null]);
    var more = h('button.btn.small.rulemore', { 'aria-expanded': 'false', onclick: function () { var open = full.hidden; full.hidden = !open; more.setAttribute('aria-expanded', String(open)); more.textContent = open ? 'Less' : 'More'; } }, 'More');
    var kid = list.kid || ((list.rule || '').split(/(?<=[.!?])\s+/)[0] || '');
    return h('div.rulecard', [h('div.ruletable', cols), h('div.rulekidrow', [h('p.rulekid', [GQ.rich(kid)]), more]), full]);
  };

  // ---------- the Spelling door ----------
  GQ.screens.spelling = function () {
    var list = SL.current(); if (!list) return { el: h('div.card', [h('p.say', 'No spelling lists yet.')]), title: 'Spelling' };
    prefetch(list);
    var r = SL.peek(list.id) || {}, nx = SL.next(list.id), due = SL.dueWords(50).length, missed = SL.missed().length;
    var steps = [
      { k: 'pretest', label: 'Pretest', done: !!r.pre }, { k: 'study', label: 'Study', done: r.stage === 'done' || (r.studied && Object.keys(r.studied).length >= 2) || SL.isGraduated(list.id) },
      { k: 'posttest', label: 'Posttest', done: SL.isGraduated(list.id) }, { k: 'mem', label: 'Memory', done: r.st === 'mastered' || r.st === 'confirmed' }, { k: 'paper', label: 'Paper ✔', done: r.st === 'confirmed' },
    ];
    var stepper = h('div.stepper', steps.map(function (s) { return h('span.stp' + (s.done ? '.done' : s.k === nx.step ? '.now' : ''), s.label); }));
    var label = nx.step === 'study' ? 'Study: ' + (SL.STUDY.filter(function (s) { return s.id === nx.activity; })[0] || {}).label : SL.STEP_WORD[nx.step];
    var main = (nx.step === 'wait' || nx.step === 'done' || nx.step === 'paper') ? null : h('button.btn.primary.big', { 'data-act': 'go', onclick: function () { SP.open(list); } }, '▶ ' + label);
    var sign = h('button.hiddensign', { 'aria-label': 'A crooked little sign', title: 'A crooked little sign', onclick: function () { GQ.wallet.secret('hidden_sign'); sign.classList.add('found'); } }, '🪧');
    var groups = [
      { title: '🧩 Word study (' + list.words.length + ' words)', rows: SL.STUDY.map(function (s) { return { key: 'study-' + s.id, icon: s.icon, label: s.id === 'game' ? GQ.word('grapplevine') : s.label, sub: r.studied && r.studied[s.id] ? 'Done ✔' : '', onClick: function () { GQ.go('study', { id: list.id, act: s.id }); } }; }) },
      { title: '🔁 Practice', rows: [
        { key: 'review', icon: '🔁', label: 'Review missed words', sub: due ? due + ' due today' : (missed ? missed + ' words to keep practicing' : 'Nothing due'), onClick: UI.go('sreview') },
        { key: 'bee', icon: '🐝', label: 'Spelling Bee', sub: 'Ask for meaning, sentence, origin', onClick: UI.go('bee') },
        { key: 'dict', icon: '📖', label: 'Dictionary skills', sub: 'ABC order, guide words, syllables', onClick: UI.go('dictionary') },
        { key: 'lists', icon: '🗂', label: 'All spelling lists', sub: 'Pick a different list', onClick: UI.go('lists') },
        SL.isGraduated(list.id) ? { key: 'paper', icon: '📝', label: 'Paper check', sub: r.paper ? 'Done: ' + r.paper.right + ' of ' + r.paper.total : 'A grown-up reads the words', onClick: function () { GQ.go('paper', { id: list.id }); } } : null,
      ].filter(Boolean) },
    ];
    var el = h('div.card.listcard.spellcard', [
      h('div.weekhead', [h('div', [h('span.chip', list.school ? '🏫 From school' : D.gradeName(list.grade)), h('h1.title', D.plainTitle(list)), D.listCode(list) ? h('span.codechip', D.listCode(list)) : null]), sign]),
      list.school ? h('p.rulekid', 'Your school list for this week.') : SP.ruleCard(list, 3),
      stepper,
      h('div.actions', [main || h('span.chip', SL.isGraduated(list.id) ? '🎓 Graduated · ' + (nx.step === 'wait' ? 'memory check ' + GQ.parseDay(nx.day).toLocaleDateString('en-US', { weekday: 'short' }) : 'great work!') : 'Done')]),
      UI.glist(groups),
    ]);
    return { el: el, title: 'Spelling', bg: 'spelling', music: 'village', learning: false, list: true };
  };

  // ---------- all lists ----------
  GQ.screens.lists = function () {
    var cur = SL.current();
    var groups = L.gradeOrder().map(function (g) {
      return { title: D.gradeName(g), rows: SL.forGrade(g).map(function (l) {
        var st = SL.status(l.id);
        return { key: l.id, icon: { new: '📄', learning: '✏️', graduated: '🎓', mastered: '⭐', confirmed: '✔' }[st], label: D.plainTitle(l), sub: (cur && cur.id === l.id ? 'This week · ' : '') + l.words.slice(0, 4).map(function (e) { return e.w; }).join(', ') + '…', onClick: function () { SL.setWeek(l.id); GQ.go('spelling', {}, { replace: true }); } };
      }) };
    });
    var el = h('div.card.listcard', [h('h1.title', '🗂 Spelling lists'), h('p.small', 'Tap a list to make it this week\u2019s list.'), UI.glist(groups)]);
    return { el: el, title: 'Spelling lists', bg: 'spelling', music: null, learning: false, list: true };
  };

  // ---------- pretest / posttest (20 words, one try, the right spelling shows at once) ----------
  GQ.screens.stest = function (p) {
    var list = D.list(p.id), kind = p.kind === 'post' ? 'post' : 'pre', host = h('div.flowhost');
    prefetch(list);
    var words = GQ.shuffle(list.words.slice()), items = wordItems(words, kind);
    host.appendChild(h('div.card.center', [h('span.chip', (kind === 'pre' ? 'Pretest' : 'Posttest') + ' · ' + list.words.length + ' words'), h('h1.title', D.plainTitle(list)),
      UI.bubble('fernlyn', kind === 'pre' ? 'Spell each word you hear. It\u2019s OK to miss some: that shows what to study!' : 'Show what you learned! 80% right graduates the list.', { autoRead: true }),
      h('div.actions', [h('button.btn.primary.big', { 'data-act': 'start', onclick: start }, '▶ Start')])]));
    function start() {
      UI.run(host, items, { mode: kind, title: (kind === 'pre' ? 'Pretest' : 'Posttest'), lessonId: list.id, hintsAllowed: false, maxTries: 1 }).then(function (res) {
        var rs = res.map(function (r) { return { w: r.item.entry.w, right: r.right, hints: r.hints }; });
        host.innerHTML = '';
        if (kind === 'pre') {
          var out = SL.finishPre(list.id, rs), missed = rs.filter(function (x) { return !x.right; }).map(function (x) { return x.w; });
          host.appendChild(GQ.grammar.resultCard({ title: out.testOut ? '🎓 You tested out!' : 'Pretest done!', right: out.right, total: out.total, pass: out.testOut,
            lines: out.testOut ? ['You already know this list. Wow!'] : [missed.length ? 'Words to study: ' + missed.slice(0, 8).join(', ') + (missed.length > 8 ? '…' : '') : 'Great start!', 'Next: word study activities.'],
            paidLine: out.testOut ? GQ.wallet.rewardLine(out.paid) : null, onNext: GQ.grammar.after(function () { GQ.go('spelling', {}, { replace: true }); }) }));
        } else {
          var o2 = SL.finishPost(list.id, rs);
          if (o2.pass && o2.right === o2.total) GQ.wallet.secret('perfect_list');
          host.appendChild(GQ.grammar.resultCard({ title: o2.pass ? '🎓 List graduated!' : 'Almost there!', right: o2.right, total: o2.total, pass: o2.pass,
            lines: o2.pass ? ['Missed words go to your review.', 'Memory checks come after 1, 3 and 7 days.'] : ['You need ' + Math.ceil(o2.total * 0.8) + ' right.', 'Study the missed words, then try a fresh posttest.'],
            paidLine: o2.pass ? GQ.wallet.rewardLine(o2.paid) : null, onNext: GQ.grammar.after(function () { GQ.go('spelling', {}, { replace: true }); }) }));
        }
      });
    }
    return { el: h('div.flow', host), title: kind === 'pre' ? 'Pretest' : 'Posttest', bg: 'spelling', music: null, learning: true };
  };

  // ---------- memory check for a list: 5 words ----------
  GQ.screens.smem = function (p) {
    var list = D.list(p.id), host = h('div.flowhost'), k = +p.k || (L.memDue(SL.peek(p.id)) || {}).k || 1;
    var items = wordItems(GQ.sample(list.words, 5), 'mem');
    UI.run(host, items, { mode: 'mem', title: 'Memory check · ' + D.plainTitle(list), lessonId: list.id, maxTries: 2 }).then(function (res) {
      var out = SL.finishMem(list.id, k, res.map(function (r) { return { w: r.item.entry.w, right: r.right, hints: r.hints }; }));
      host.innerHTML = '';
      host.appendChild(GQ.grammar.resultCard({ title: out.mastered ? '⭐ List mastered!' : out.pass ? '🧠 You remembered!' : 'Let\u2019s refresh it', right: out.right, total: out.total, pass: out.pass, lines: out.mastered ? ['A grown-up can give the paper check.'] : out.pass ? ['Next memory check comes later.'] : ['It comes back tomorrow.'], paidLine: out.pass ? GQ.wallet.rewardLine(out.paid) : null, onNext: GQ.grammar.after() }));
    });
    return { el: h('div.flow', host), title: 'Memory check', bg: 'spelling', music: null, learning: true };
  };

  // ---------- spaced review of missed / due words ----------
  GQ.screens.sreview = function () {
    var host = h('div.flowhost');
    var due = SL.dueWords(8); if (due.length < 4) due = GQ.uniq(due.concat(SL.missed())).slice(0, 8);
    var entries = due.map(SL.entryFor).filter(function (e) { return e && e.w; });
    if (!entries.length) { var l = SL.current(); entries = l ? GQ.sample(l.words, 6) : []; }
    var items = wordItems(entries, 'rev');
    UI.run(host, items, { mode: 'review', title: 'Review', lessonId: 'review', maxTries: 2 }).then(function (res) {
      res.forEach(function (r) { SL.recordWord(r.item.entry.w, r.right, null, 'review'); });
      GQ.save();
      var right = res.filter(function (r) { return r.right; }).length;
      var paid = res.length >= 5 ? GQ.wallet.once('review:' + GQ.today(), 1, 'Word review') : 0;
      host.innerHTML = '';
      host.appendChild(GQ.grammar.resultCard({ title: 'Review done!', right: right, total: res.length, pass: right >= Math.ceil(res.length * 0.8), lines: ['Words you miss come back sooner.', 'Words you know come back later.'], paidLine: paid ? GQ.wallet.rewardLine(paid) : null, onNext: GQ.grammar.after() }));
      if (GQ.session) GQ.session.mark('warm');
    });
    return { el: h('div.flow', host), title: 'Review', bg: 'review', music: null, learning: true };
  };

  // ---------- word study activities ----------
  GQ.screens.study = function (p) {
    var list = D.list(p.id) || SL.current(), act = p.act || 'sort', host = h('div.flowhost');
    prefetch(list);
    var r = SL.peek(list.id) || {}, missed = (r.pre && r.pre.missed) || [];
    var focus = list.words.filter(function (e) { return missed.indexOf(e.w) >= 0; });
    var practiceSet = GQ.uniq(focus.concat(GQ.shuffle(list.words))).slice(0, 8);
    // the daily path practices only the words he missed
    if (p.words && p.words.length) practiceSet = list.words.filter(function (e) { return p.words.indexOf(e.w) >= 0; }).slice(0, 8);
    function done() { SL.studied(list.id, act); host.innerHTML = ''; host.appendChild(GQ.grammar.resultCard({ title: 'Nice work!', pass: true, lines: [(SL.STUDY.filter(function (s) { return s.id === act; })[0] || {}).label + ' done ✔'], onNext: GQ.grammar.after(function () { GQ.go('spelling', {}, { replace: true }); }) })); if (GQ.session) GQ.session.mark('lesson'); }
    if (act === 'sort') SP.sortActivity(host, list, done);
    else if (act === 'lcwc') SP.lcwc(host, practiceSet, done);
    else if (act === 'build') SP.buildWords(host, practiceSet, done);
    else if (act === 'game') { GQ.go('game', { id: 'grapplevine', list: list.id, study: 1 }, { replace: true }); return { el: h('div'), title: 'Study', learning: true }; }
    return { el: h('div.flow', host), title: 'Word study', bg: 'spelling', music: null, learning: true };
  };
  /** pattern sort: each word card goes to its pattern column */
  SP.sortActivity = function (host, list, done) {
    var words = GQ.shuffle(list.words.slice()).slice(0, 12), k = 0, sorts = list.sorts || [];
    var cols = {}, colEls = sorts.map(function (s) { var box = h('div.sortcol', { 'data-key': s.key }, [h('b', s.label)]); cols[s.key] = box; return box; });
    var card = h('div.card.center.sortcard');
    var wordEl = h('div.sortword'), fb = h('div.feedback');
    var btns = h('div.choices', sorts.map(function (s, si) { return h('button.choice', { 'data-k': si, onclick: function (ev) { pick(s.key, ev.currentTarget); } }, [h('span.ckey', String(si + 1)), s.label]); }));
    card.appendChild(h('span.chip', 'Pattern sort · ' + D.plainTitle(list)));
    card.appendChild(SP.ruleCard(list, 2));
    card.appendChild(wordEl); card.appendChild(btns); card.appendChild(fb); card.appendChild(h('div.sortcols', colEls));
    host.appendChild(card);
    var tries = 0;
    UI.onKey(function (e, typing) { if (!typing && /^[1-9]$/.test(e.key)) { var b = btns.children[+e.key - 1]; if (b) { b.click(); return true; } } if (!typing && e.key === ' ') { GQ.speech.word(words[k].w); return true; } return false; });
    function show() {
      if (k >= words.length) { setTimeout(done, 600 / GQ.speed); return; }
      var e = words[k]; tries = 0; wordEl.innerHTML = '';
      var pic = GQ.art.iconFor(e.w);
      wordEl.appendChild(h('div.wordcard', [pic ? GQ.art.img(pic, 'wordpic') : null, h('span.bigword', e.w), h('button.btn.read', { 'aria-label': 'Hear it', onclick: function () { GQ.speech.word(e.w); } }, '🔊')]));
      Array.prototype.forEach.call(btns.children, function (b) { b.disabled = false; b.classList.remove('wrong', 'right'); });
      GQ.speech.word(e.w);
    }
    function pick(key, btn) {
      var e = words[k];
      if (key === e.sort) { GQ.audio.sfx('correct'); fb.className = 'feedback yay'; fb.innerHTML = ''; fb.appendChild(h('p', ['✔ ', SP.markWord(e, key), ' → ' + (sorts.filter(function (s) { return s.key === key; })[0] || {}).label])); cols[key].appendChild(h('span.sortchip', [SP.markWord(e, key)])); k++; setTimeout(show, 700 / GQ.speed); }
      else { tries++; btn.classList.add('wrong'); btn.disabled = true; GQ.audio.sfx('wrong'); fb.className = 'feedback nudge'; fb.textContent = tries >= 2 ? 'It goes in: ' + (sorts.filter(function (s) { return s.key === e.sort; })[0] || {}).label : 'Look at the letters that make the sound.'; if (tries >= 2) { cols[e.sort].appendChild(h('span.sortchip.helped', e.w)); k++; setTimeout(show, 1400 / GQ.speed); } }
    }
    show();
  };
  /** look, say, cover, write, check */
  SP.lcwc = function (host, entries, done) {
    var k = 0;
    function one() {
      host.innerHTML = '';
      if (k >= entries.length) { done(); return; }
      var e = entries[k], phase = 'look', inp, fb = h('div.feedback');
      var card = h('div.card.center.lcwc', { 'data-phase': 'look' });
      var stage = h('div.stage');
      var btn = h('button.btn.primary.big', { 'data-act': 'next', onclick: step }, '👀 I looked · Cover it');
      card.appendChild(h('span.chip', 'Look · Say · Cover · Write · Check — ' + (k + 1) + ' of ' + entries.length));
      card.appendChild(stage); card.appendChild(fb); card.appendChild(h('div.actions', [btn]));
      host.appendChild(card);
      var pic = GQ.art.iconFor(e.w);
      stage.appendChild(h('div.wordcard.big', [pic ? GQ.art.img(pic, 'wordpic') : null, h('span.bigword', e.syl || e.w), h('button.btn.read', { 'aria-label': 'Hear it', onclick: function () { GQ.speech.word(e.w); } }, '🔊')]));
      if (e.tip) stage.appendChild(h('p.tip', '💡 ' + e.tip));
      if (e.d) stage.appendChild(h('p.small', e.d));
      GQ.speech.word(e.w);
      function step() {
        if (phase === 'look') {
          phase = 'write'; card.setAttribute('data-phase', 'write'); stage.innerHTML = '';
          stage.appendChild(h('p.say', 'It\u2019s covered! Now write it.'));
          inp = h('input.typein.spellin', { type: 'text', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', 'aria-label': 'Write the word' });
          stage.appendChild(inp);
          if (UI.wantsOsk()) stage.appendChild(UI.keyboard(function (c) { if (c === 'Backspace') inp.value = inp.value.slice(0, -1); else if (c === 'Enter') step(); else inp.value += c; }));
          setTimeout(function () { try { inp.focus(); } catch (x) {} }, 50);
          btn.textContent = 'Check ✔';
        } else if (phase === 'write') {
          var ok = UI.sameWord(inp.value, e.w);
          SL.recordWord(e.w, ok, null, 'study');
          phase = 'check'; card.setAttribute('data-phase', 'check');
          stage.innerHTML = '';
          stage.appendChild(h('div.compare', [h('div', [h('small', 'You wrote'), h('span.bigword' + (ok ? '.good' : '.shown'), inp.value || '—')]), h('div', [h('small', 'The word'), h('span.bigword', e.w)])]));
          fb.className = 'feedback ' + (ok ? 'yay' : 'nudge'); fb.textContent = ok ? 'Perfect match! ✔' : 'Compare the letters. You\u2019ll see it again soon.';
          GQ.audio.sfx(ok ? 'correct' : 'wrong');
          btn.textContent = k + 1 >= entries.length ? 'Finish ▶' : 'Next word ▶';
        } else { k++; one(); }
      }
      UI.onKey(function (ev) { if (ev.key === 'Enter') { step(); return true; } return false; });
    }
    one();
  };
  /** build the word from letter tiles (with two decoys) */
  SP.buildWords = function (host, entries, done) {
    var items = entries.map(function (e) {
      var letters = e.w.replace(/'/g, '').split(''), decoys = GQ.sample('aeioulrstnm'.split('').filter(function (c) { return letters.indexOf(c) < 0; }), 2);
      return { id: 'build-' + e.w, t: 'letters', entry: e, letters: letters, decoys: decoys, q: 'Build the word you hear.' };
    });
    UI.run(host, items, { mode: 'learn', title: 'Build the word', lessonId: 'build', maxTries: 2 }).then(function (res) { res.forEach(function (r) { SL.recordWord(r.item.entry.w, r.right, null, 'study'); }); done(); });
  };
  UI.TYPES.letters = function (stage, it, api) {
    var e = it.entry, want = it.letters.join('');
    var tiles = GQ.shuffle(it.letters.concat(it.decoys)), placed = [];
    var ans = h('div.buildrow.answer.letters'), tray = h('div.buildrow.tray.letters');
    var els = tiles.map(function (c, k) { var b = h('button.btile.letter', { 'data-k': k, onclick: function () { if (b.parentNode === tray) { ans.appendChild(b); placed.push(k); } else { tray.appendChild(b); placed.splice(placed.indexOf(k), 1); } GQ.audio.sfx('tap'); } }, c); return b; });
    els.forEach(function (b) { tray.appendChild(b); });
    stage.appendChild(h('div.actions', [h('button.btn.big', { onclick: function () { api.replay(); } }, '🔊 Hear again')]));
    stage.appendChild(ans); stage.appendChild(tray);
    api.replay = function () { GQ.speech.word(e.w); };
    api.start = function () { setTimeout(api.replay, 300); };
    it.h = [e.tip || 'Say it slowly. Which sound comes first?', 'It starts with "' + want[0] + '".'];
    api.choose = function (n) { var b = tray.children[n]; if (b) b.click(); };
    api.check = function () {
      var cand = placed.map(function (k) { return tiles[k]; }).join('');
      if (!cand) { api.say('hint', 'Tap the letters in order.'); return; }
      var ok = cand === want;
      api.attempt(ok, function () { ans.classList.add('shake'); setTimeout(function () { ans.classList.remove('shake'); }, 500); });
      if (ok) ans.classList.add('good'); else if (api.res.revealed) { ans.innerHTML = ''; want.split('').forEach(function (c) { ans.appendChild(h('span.btile.letter.done', c)); }); tray.innerHTML = ''; }
    };
    api.answerText = function () { return e.w; };
    api.solve = function () { placed.slice().forEach(function (k) { var b = GQ.$('[data-k="' + k + '"]', ans); if (b) b.click(); }); var used = {}; want.split('').forEach(function (c) { var b = Array.prototype.filter.call(tray.children, function (x) { return x.textContent === c && !used[x.getAttribute('data-k')]; })[0]; if (b) { used[b.getAttribute('data-k')] = 1; b.click(); } }); setTimeout(api.check, 500 / GQ.speed); };
  };

  // ---------- Spelling Bee: ask for the definition, a sentence, the origin; one miss is a warning, two end the round ----------
  GQ.screens.bee = function () {
    var g = GQ.P.settings.grade || 4;
    var pool = D.allEntries().filter(function (e) { return e.grade >= g - 1 && e.grade <= g + 1 && e.d && e.s; });
    var round = 0, misses = 0, streak = 0, asked = 0, used = {};
    var host = h('div.flowhost');
    function nextWord() {
      var lvl = Math.min(5, g - 2 + Math.floor(round / 4));
      var cands = pool.filter(function (e) { return !used[e.w] && Math.abs(e.grade - (g - 1 + Math.floor(round / 5))) <= 1; });
      return GQ.pick(cands.length ? cands : pool);
    }
    function one() {
      host.innerHTML = '';
      var e = nextWord(); used[e.w] = 1; round++;
      var info = h('div.beeinfo');
      var inp = h('input.typein.spellin', { type: 'text', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', 'aria-label': 'Spell the word' });
      var fb = h('div.feedback');
      function ask(kind) {
        GQ.audio.sfx('page');
        if (kind === 'def') { info.textContent = 'Definition: ' + e.d + '.'; GQ.speech.say('The definition is: ' + e.d + '.'); }
        if (kind === 'sent') { info.textContent = 'Sentence: ' + GQ.plain(e.s); GQ.speech.sentence(e.w, e.s); }
        if (kind === 'orig') { info.textContent = 'Origin: ' + (e.o || 'English'); GQ.speech.say('It comes from ' + (e.o || 'English') + '.'); asked++; if (asked >= 5) GQ.wallet.secret('word_detective'); }
        if (kind === 'again') GQ.speech.word(e.w);
      }
      var card = h('div.card.center.beecard', [
        h('div.beehead', [h('span.chip', '🐝 Spelling Bee · word ' + round), h('span.chip', '🔥 ' + streak + (misses ? ' · ⚠ 1 miss' : ''))]),
        UI.bubble('owl', 'Your word is… listen!'),
        h('div.actions.beeask.asktray', { role: 'group', 'aria-label': 'Ask for help' }, [h('button.btn', { onclick: function () { ask('again'); } }, '🔊 Again'), h('button.btn', { onclick: function () { ask('def'); } }, '📖 Meaning'), h('button.btn', { onclick: function () { ask('sent'); } }, '💬 Sentence'), h('button.btn', { onclick: function () { ask('orig'); } }, '🌍 Origin')]),
        info, inp, fb,
        h('div.actions', [h('button.btn.primary.big', { 'data-act': 'check', onclick: check }, 'Spell it ✔')]),
      ]);
      host.appendChild(card);
      if (UI.wantsOsk()) card.insertBefore(UI.keyboard(function (c) { if (c === 'Backspace') inp.value = inp.value.slice(0, -1); else if (c === 'Enter') check(); else inp.value += c; }), fb);
      setTimeout(function () { GQ.speech.word(e.w); try { inp.focus(); } catch (x) {} }, 300);
      var off = UI.onKey(function (ev) { if (ev.key === 'Enter') { check(); return true; } return false; });
      function check() {
        if (!inp.value.trim()) return;
        off();
        var ok = UI.sameWord(inp.value, e.w);
        GQ.lists.recordWord(e.w, ok, null, 'bee');
        if (ok) { streak++; GQ.audio.sfx('correct'); fb.className = 'feedback yay'; fb.textContent = 'Correct! ' + e.w.toUpperCase().split('').join('-'); GQ.wallet.gemcoin('bee-' + e.w); }
        else { misses++; GQ.audio.sfx('wrong'); fb.className = 'feedback nudge'; fb.textContent = 'It\u2019s spelled ' + e.w.toUpperCase().split('').join('-') + '.'; }
        GQ.save();
        setTimeout(function () { if (misses >= 2) finish(); else one(); }, 1700 / GQ.speed);
      }
    }
    function finish() {
      var best = GQ.P.spell.bee.best || 0, isBest = streak > best;
      if (isBest) GQ.P.spell.bee.best = streak; GQ.P.spell.bee.rounds++; GQ.save();
      var paid = streak >= 5 ? GQ.wallet.once('bee:best' + Math.min(30, Math.floor(streak / 5) * 5), 1, 'Spelling Bee') : 0;
      host.innerHTML = '';
      host.appendChild(GQ.grammar.resultCard({ title: '🐝 Bee over!', pass: streak >= 5, lines: [GQ.plural(streak, 'word') + ' in a row.', isBest ? 'A new best! 🏆' : 'Your best: ' + best + '.'], paidLine: paid ? GQ.wallet.rewardLine(paid) : null, nextLabel: 'Play again ▶', onNext: function () { GQ.go('bee', {}, { replace: true }); } }));
    }
    host.appendChild(h('div.card.center', [h('h1.title', '🐝 Spelling Bee'), UI.bubble('owl', 'Ask for the meaning, a sentence or the origin. Two misses end the round.', { autoRead: true }), h('div.actions', [h('button.btn.primary.big', { 'data-act': 'start', onclick: one }, '▶ Start')])]));
    return { el: h('div.flow', host), title: 'Spelling Bee', bg: 'bee', music: null, learning: true };
  };

  // ---------- dictionary skills ----------
  GQ.screens.dictionary = function (p) {
    if (p && p.kind) {
      var host = h('div.flowhost'), kind = D.DICT_KINDS.filter(function (k) { return k.id === p.kind; })[0];
      var items = D.dictItems(p.kind, 6, GQ.P.settings.grade || 4);
      UI.run(host, items, { mode: 'learn', title: kind.label, lessonId: 'dict-' + p.kind }).then(function (res) {
        var right = res.filter(function (r) { return r.right; }).length;
        GQ.P.spell.dict.done[p.kind] = Math.max(GQ.P.spell.dict.done[p.kind] || 0, right); GQ.save();
        var paid = right >= 5 ? GQ.wallet.once('dict:' + p.kind + ':' + GQ.today(), 1, 'Dictionary skills') : 0;
        host.innerHTML = '';
        host.appendChild(GQ.grammar.resultCard({ title: kind.label + ' done!', right: right, total: res.length, pass: right >= 5, lines: ['Dictionaries are in ABC order.'], paidLine: paid ? GQ.wallet.rewardLine(paid) : null, onNext: GQ.grammar.after() }));
      });
      return { el: h('div.flow', host), title: 'Dictionary', bg: 'dict', music: null, learning: true };
    }
    var el = h('div.card.listcard', [h('h1.title', '📖 Dictionary skills'), UI.bubble('owl', 'A dictionary tells spelling, syllables, part of speech and meaning.'), UI.glist([{ title: '', rows: D.DICT_KINDS.map(function (k) { return { key: 'dict-' + k.id, icon: k.icon, label: k.label, badge: GQ.P.spell.dict.done[k.id] ? GQ.P.spell.dict.done[k.id] + '/6' : null, onClick: UI.go('dictionary', { kind: k.id }) }; }) }])]);
    return { el: el, title: 'Dictionary', bg: 'dict', music: null, learning: false, list: true };
  };

  // ---------- paper check (a grown-up confirms with the PIN) ----------
  GQ.screens.paper = function (p) {
    var list = D.list(p.id) || SL.current();
    var right = h('input.typein.num', { type: 'number', min: 0, max: list.words.length, value: '', 'aria-label': 'Words right' });
    var el = h('div.card.center', [h('span.chip', '📝 Paper check'), h('h1.title', D.plainTitle(list)),
      UI.lines(['A grown-up reads each word aloud.', 'You write the words on paper.', 'The grown-up counts the right ones.']),
      h('p.small', 'Grown-up: print the test in the Grown-ups corner.'),
      h('label.small', ['Words right (of ' + list.words.length + '): ', right]),
      h('div.actions', [h('button.btn.primary.big', { 'data-act': 'confirm', onclick: function () { var n = +right.value; if (!(n >= 0)) return; GQ.parent.askPin().then(function (ok) { if (!ok) return; var conf = SL.confirmPaper(list.id, n, list.words.length); GQ.toast(conf ? '✔ Confirmed by a grown-up!' : 'Saved. Keep practicing!'); GQ.go('spelling', {}, { replace: true }); }); } }, '✔ Grown-up confirms (PIN)')])]);
    return { el: el, title: 'Paper check', bg: 'spelling', music: null, learning: false };
  };
})();

/* 09-games.js */
/* Grammar & Spelling Quest — Games: the host for Grapplevine Speller, Grammar Gauntlet and Stonekin Word Forge
   (games/*.js, same host contract), and the temple-boss battles (mixed review). Every game has a visible
   ▶ Play / 👀 Watch demo toggle that keeps progress; the demo never earns anything. Difficulty follows mastery. */
(function () {
  'use strict';
  var GQ = window.GQ, h = GQ.h, UI = GQ.ui, D = GQ.data, L = GQ.learn, SL = GQ.lists;
  var GM = (GQ.games = GQ.games || {});
  var HOST = (GQ.gamehost = {});
  HOST.LIST = [
    { id: 'grapplevine', icon: '🎯', sub: 'Hear a word, catch its letters', bg: 'grapplevine' },
    { id: 'gauntlet', icon: '🏃', sub: 'Run through the right gate', bg: 'gauntlet' },
    { id: 'forge', icon: '🔨', sub: 'Prefix + root + suffix = a word', bg: 'forge' },
  ];
  HOST.title = function (id) { var g = GM[id]; if (g && g.title) try { return g.title(GQ.isGrove() ? 'grove' : 'oldrealm'); } catch (e) {} return GQ.word(id); };

  // ---------- feeds built from what he is learning ----------
  HOST.feed = function (id, p) {
    p = p || {};
    if (id === 'grapplevine') {
      var list = (p.list && D.list(p.list)) || SL.current();
      var due = SL.dueWords(4).map(SL.entryFor).filter(function (e) { return e && e.w && /^[a-z']+$/.test(e.w); });
      var words = GQ.uniq(due.concat(GQ.shuffle((list ? list.words : []).filter(function (e) { return /^[a-z']+$/.test(e.w); })))).slice(0, 8);
      return { key: list ? list.id : 'mix', items: words.map(function (e) { return { w: e.w, s: GQ.plain(e.s || ''), d: e.d || '', sort: e.sort || '' }; }) };
    }
    if (id === 'gauntlet') {
      var g = GQ.P.settings.grade || 4, learned = [], other = [];
      D.skills().forEach(function (s) { if (s.grade > g + 1) return; (s.items || []).forEach(function (it) { if (it.gate && it.c && it.c.length === 2) (L.status(s.id) !== 'new' ? learned : other).push(it); }); });
      var pool = learned.length >= 8 ? learned : learned.concat(other);
      return { key: 'mix', items: GQ.sample(pool, 10).map(function (it) { return { id: it.id, q: GQ.plain(it.q), c: it.c.map(GQ.plain), a: it.a, x: GQ.plain(it.x || '') }; }) };
    }
    if (id === 'forge') {
      var g2 = GQ.P.settings.grade || 4;
      var ws = D.allEntries().filter(function (e) { return e.parts && e.parts.length >= 2 && e.d && e.grade <= g2 + 1 && /^(prefixes|suffixes|greek-roots|latin-roots|comparatives|y-to-i|drop-e|doubling)$/.test((D.list(e.list) || {}).pattern || ''); });
      return { key: 'mix', items: GQ.sample(ws, 8).map(function (e) { return { w: e.w, parts: e.parts.slice(), change: e.change || null, d: e.d }; }) };
    }
    return { key: 'none', items: [] };
  };
  /** difficulty 1..5 from mastery */
  HOST.level = function (id, p) {
    var c = L.counts(), gradDone = c.graduated + c.mastered + c.confirmed, g = GQ.P.games[id] || {};
    var base = id === 'grapplevine' ? (function () { var list = (p && p.list && D.list(p.list)) || SL.current(); if (!list) return 2; var solid = list.words.filter(function (e) { var r = SL.word(e.w); return r && r.b >= 2; }).length; return 1 + Math.floor(4 * solid / Math.max(1, list.words.length)); })()
      : id === 'gauntlet' ? 1 + Math.min(4, Math.floor(gradDone / 4)) : 1 + Math.min(4, Math.floor(((g.forged || 0)) / 10));
    if ((g.best || 0) >= 3) base++;
    return GQ.clamp(base, 1, 5);
  };
  HOST.art = function (id) {
    var A = GQ.art;
    return { hero: A.full('happy'), heroCheer: A.full('cheering'), heroThink: A.full('thinking'), fairy: A.portrait('glimmer'), bg: A.place(id === 'forge' ? 'forge' : id === 'gauntlet' ? 'gauntlet' : 'grapplevine'),
      bgTall: A.place(id === 'forge' ? 'forge' : id === 'gauntlet' ? 'gauntlet' : 'grapplevine'), gemcoin: A.item('gemcoin_green'), heart: A.item('heart_small') || A.item('heart_gem'),
      extra: { chest: A.item('chest_closed'), key: A.item('key_small'), scroll: A.item('lesson_scroll'), boulderon: A.portrait('boulderon'), owl: A.portrait('owl') } };
  };

  /** the ▶ Play / 👀 Watch demo toggle (same in every game) */
  HOST.toggle = function (mode, onChange) {
    var play = h('button.seg', { 'data-mode': 'play', 'aria-pressed': mode === 'play' ? 'true' : 'false', onclick: function () { set('play'); } }, '▶ Play');
    var demo = h('button.seg', { 'data-mode': 'demo', 'aria-pressed': mode === 'demo' ? 'true' : 'false', onclick: function () { set('demo'); } }, '👀 Watch demo');
    var el = h('div.modetoggle', { role: 'group', 'aria-label': 'Play or watch the demo' }, [play, demo]);
    function set(m) { if (m === mode) return; mode = m; play.setAttribute('aria-pressed', m === 'play' ? 'true' : 'false'); demo.setAttribute('aria-pressed', m === 'demo' ? 'true' : 'false'); GQ.audio.sfx('select'); onChange(m); }
    el.set = set; el.mode = function () { return mode; };
    return el;
  };

  // ---------- the game screen ----------
  GQ.screens.game = function (p) {
    var id = p.id || 'grapplevine', mod = GM[id] && GM[id].mount ? GM[id] : null;
    var feed = HOST.feed(id, p), level = HOST.level(id, p), mode = 'play', api = null;
    var stage = h('div.gamestage', { 'data-game': id });
    var tog = HOST.toggle(mode, function (m) { mode = m; GQ.wallet.demo = m === 'demo'; if (api) try { api.setMode(m); } catch (e) { GQ.logError(e); } });
    var el = h('div.gamewrap', [h('div.gamebar', [h('span.chip', HOST.title(id) + ' · level ' + level), tog]), stage]);
    var results = [];
    function onEvent(ev) {
      if (!ev || ev.demo) return; // the demo never earns or records anything
      if (ev.type === 'word') { results.push(ev); SL.recordWord(ev.w, !!ev.correct, null, 'game'); if (ev.correct) GQ.wallet.gemcoin('hook-' + ev.w); GQ.save(); }
      if (ev.type === 'gate') { results.push(ev); if (ev.correct) GQ.wallet.gemcoin(ev.id); else GQ.wallet.wrong('gauntlet'); }
      if (ev.type === 'forge') { results.push(ev); var gs = GQ.P.games.forge; gs.forged = (gs.forged || 0) + (ev.correct ? 1 : 0); if (gs.forged >= 10) GQ.wallet.secret('master_smith'); if (ev.correct && String(ev.w).length >= 12) GQ.wallet.secret('giant_word'); if (ev.correct) GQ.wallet.gemcoin('forge-' + ev.w); GQ.save(); }
      if (ev.type === 'finish') finish(ev);
      GQ.wallet.poke('game');
    }
    function finish(ev) {
      var g = GQ.P.games[id] || (GQ.P.games[id] = { best: 0, plays: 0 }), stars = ev.stars || 0;
      g.plays++; var improved = stars > (g.best || 0); if (improved) g.best = stars;
      var paid = 0;
      if (stars >= 2) paid = GQ.wallet.once('game:' + id + ':' + feed.key + ':s' + stars, 1, HOST.title(id));
      if (id === 'grapplevine' && stars >= 3) GQ.wallet.secret('sharp_shooter');
      if (id === 'gauntlet' && ev.hearts != null && ev.hearts >= 3 && ev.total >= 5) GQ.wallet.secret('field_runner');
      if (id === 'gauntlet' && ev.hearts == null && stars >= 3) GQ.wallet.secret('field_runner');
      if (p.study && p.list) SL.studied(p.list, 'game');
      GQ.save();
      if (GQ.session) GQ.session.mark('game');
      setTimeout(function () {
        if (!document.body.contains(stage)) return;
        GQ.modal([h('h2.title', HOST.title(id)), UI.stars(stars), h('p.say', (ev.score || 0) + ' of ' + (ev.total || feed.items.length) + ' right'), paid ? h('div.reward', [h('span.rw', GQ.wallet.rewardLine(paid))]) : h('p.small', improved ? 'A new best!' : 'Play again for practice.'),
          h('div.actions', [h('button.btn', { onclick: function () { m.close(); GQ.go('game', p, { replace: true }); } }, '↻ Again'), h('button.btn.primary', { onclick: function () { m.close(); var ret = GQ.session && GQ.session.returnTo(); if (ret) ret(); else GQ.back(); } }, 'Done ▶')])]);
        var m = { close: function () { var md = GQ.$('.modal'); if (md) md.remove(); } };
      }, 900);
    }
    function mount() {
      if (!mod) { stage.appendChild(h('div.card.center', [h('p.say', 'This game is getting ready.'), h('p.small', 'Try another game for now.')])); return; }
      if (!feed.items.length) { stage.appendChild(h('div.card.center', [h('p.say', 'Learn a few words or skills first!')])); return; }
      try {
        api = mod.mount(stage, { mode: mode, level: level, items: feed.items, skin: GQ.isGrove() ? 'grove' : 'oldrealm', art: HOST.art(id), sfx: GQ.audio.sfx,
          speak: function (text, o) { o = o || {}; var w = feed.items.filter(function (x) { return x.w === text; })[0]; return w ? GQ.speech.word(text) : (feed.items.some(function (x) { return x.s === text; }) ? GQ.speech.sentence(feed.items.filter(function (x) { return x.s === text; })[0].w, text) : GQ.speech.say(text)); },
          onEvent: onEvent, reducedMotion: !GQ.P.settings.motion || (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches), speed: GQ.speed || 1 });
        HOST.api = api;
      } catch (e) { GQ.logError(e); stage.appendChild(h('div.card.center', [h('p.say', 'Oops, the game could not start.')])); }
    }
    return { el: el, title: HOST.title(id), bg: (HOST.LIST.filter(function (x) { return x.id === id; })[0] || {}).bg || 'games', music: id === 'forge' ? 'fire' : id === 'gauntlet' ? 'field' : 'water', learning: true, cls: 'gamescreen',
      mounted: mount, cleanup: function () { GQ.wallet.demo = false; try { if (api) api.destroy(); } catch (e) {} api = null; HOST.api = null; } };
  };

  // ---------- the Games door ----------
  GQ.screens.games = function () {
    var beaten = HOST.bossesBeaten();
    var suggest = HOST.suggest();
    var rows = HOST.LIST.map(function (g) { var st = GQ.P.games[g.id] || {}; return { key: 'game-' + g.id, icon: g.icon, label: HOST.title(g.id), sub: g.sub, badge: st.best ? '★'.repeat(st.best) : null, onClick: UI.go('game', { id: g.id }) }; });
    rows.push({ key: 'bosses', icon: '🏯', label: 'Temple bosses', sub: 'Mixed review battles · ' + beaten + ' of ' + HOST.BOSSES.length + ' won', onClick: UI.go('bosses') });
    var el = h('div.card.listcard', [h('div.actions', [h('button.btn.primary.big', { 'data-act': 'go', onclick: function () { GQ.go('game', { id: suggest }); } }, '▶ Play ' + HOST.title(suggest))]), UI.glist([{ title: '🎮 Games', rows: rows }])]);
    return { el: el, title: 'Games', bg: 'games', music: 'ranch', learning: false, list: true };
  };
  HOST.suggest = function () { var order = ['grapplevine', 'gauntlet', 'forge']; var d = GQ.daysBetween('2026-01-01', GQ.today()); return order[d % 3]; };

  // ---------- temple bosses: mixed review battles ----------
  HOST.BOSSES = [
    { id: 'thornqueen', temple: 'elderwood_tree_inside', name: ['Queen Thornqueen', 'Bramble Shade'] }, { id: 'king_emberjaw', temple: 'emberjaw_cavern', name: ['King Emberjaw', 'Ember Shade'] },
    { id: 'stingbloom', temple: 'bigfin_bigfin', name: ['Stingbloom', 'Tide Shade'] }, { id: 'phantom_nightbeast', temple: 'thorn_hall', name: ['Phantom Nightbeast', 'Thorn Shade'] },
    { id: 'cinderwyrm', temple: 'ember_hall', name: ['Cinderwyrm', 'Cinder Shade'] }, { id: 'tidewraith', temple: 'tide_hall', name: ['Tidewraith', 'Mist Shade'] },
    { id: 'drumshade_drumshade', temple: 'moon_hall', name: ['Drumshade Drumshade', 'Night Shade'] }, { id: 'twinhex', temple: 'sun_hall', name: ['Twinhex', 'Sun Shade'] },
    { id: 'dark_ranger', temple: 'temple_of_dawn', name: ['Dark Ranger', 'Dusk Shade'] }, { id: 'nightlord', temple: 'nightbeast_castle', name: ['Nightlord', 'Storm King'] },
  ];
  HOST.bossName = function (b) { return b.name[GQ.isGrove() ? 1 : 0]; };
  HOST.bossesBeaten = function () { var B = GQ.P.games.bosses || {}; return HOST.BOSSES.filter(function (b) { return B[b.id] && B[b.id].beaten; }).length; };
  HOST.graduations = function () { var n = 0; Object.keys(GQ.P.skills).forEach(function (k) { if (L.isGraduated(k)) n++; }); Object.keys(GQ.P.spell.lists).forEach(function (k) { if (SL.isGraduated(k)) n++; }); return n; };
  HOST.bossUnlocked = function (i) { return GQ.P.settings.unlockAll || HOST.graduations() >= i * 2 + 1 || i === 0 && HOST.graduations() >= 1; };
  GQ.screens.bosses = function () {
    var n = HOST.graduations();
    var rows = HOST.BOSSES.map(function (b, i) {
      var st = (GQ.P.games.bosses || {})[b.id] || {}, open = HOST.bossUnlocked(i);
      return { key: 'boss-' + b.id, icon: st.beaten ? '🏆' : open ? '⚔️' : '🔒', label: HOST.bossName(b), sub: st.beaten ? 'Won · play again for practice' : open ? 'Mixed review battle' : 'Opens after ' + (i * 2 + 1) + ' graduations (you have ' + n + ')', onClick: open ? UI.go('boss', { i: i }) : null };
    });
    var el = h('div.card.listcard', [h('h1.title', '🏯 Temple bosses'), UI.bubble('owl', 'Each boss mixes spelling and grammar you have learned.'), UI.glist([{ title: '', rows: rows }])]);
    return { el: el, title: 'Temple bosses', bg: 'boss', music: null, learning: false, list: true };
  };
  HOST.bossItems = function (n) {
    var out = [], g = GQ.P.settings.grade || 4;
    var skills = D.skills().filter(function (s) { return L.status(s.id) !== 'new'; });
    if (skills.length < 2) skills = D.skillsForGrade(g).slice(0, 4);
    skills.forEach(function (s) { (s.items || []).filter(function (it) { return it.t === 'mc' || it.t === 'fix' || it.t === 'why' || it.t === 'type'; }).forEach(function (it) { out.push(it); }); });
    var gram = GQ.sample(out, Math.ceil(n * 0.6));
    var words = []; Object.keys(GQ.P.spell.lists).forEach(function (id) { var l = D.list(id); if (l) words = words.concat(l.words); });
    if (words.length < 4) { var cur = SL.current(); if (cur) words = words.concat(cur.words); }
    var spell = GQ.sample(GQ.uniq(SL.missed().map(SL.entryFor).concat(GQ.shuffle(words))).filter(function (e) { return e && e.w; }), n - gram.length).map(function (e) { return { id: 'boss-w-' + e.w, t: 'spell', entry: e, q: 'Spell the word to strike!' }; });
    return GQ.shuffle(gram.concat(spell));
  };
  GQ.screens.boss = function (p) {
    var i = +p.i || 0, b = HOST.BOSSES[i], maxHp = 6 + Math.floor(i / 2), hp = maxHp, hearts = 4, mode = 'play';
    var items = HOST.bossItems(maxHp + 6), k = 0, over = false;
    var bossImg = GQ.art.img(GQ.art.boss(b.id, 'battle', i), 'bossart');
    var hpBar = h('div.hpbar', [h('div.hpfill', { style: { width: '100%' } })]), heartsEl = h('div.hearts');
    var host = h('div.flowhost.bosshost');
    var demoTimer = null;
    var tog = HOST.toggle(mode, function (m) { mode = m; GQ.wallet.demo = m === 'demo'; armDemo(); });
    function drawHearts() { heartsEl.innerHTML = ''; for (var j = 0; j < 4; j++) heartsEl.appendChild(h('span.heart' + (j < hearts ? '.on' : ''), '♥')); }
    drawHearts();
    var arena = h('div.arena', [h('div.bossside', [bossImg, h('div.bossname', HOST.bossName(b)), hpBar]), h('div.heroside', [GQ.art.img(GQ.art.full('happy'), 'heroart'), heartsEl])]);
    var el = h('div.gamewrap.bosswrap', [h('div.gamebar', [h('span.chip', '🏯 ' + HOST.bossName(b)), tog]), arena, host]);
    function armDemo() {
      clearInterval(demoTimer);
      if (mode !== 'demo') return;
      demoTimer = setInterval(function () {
        var a = UI.currentItem; if (!a || !document.body.contains(host) || over) return;
        if (a.answered()) { a.next(); return; }
        if (!a._demoAt) a._demoAt = Date.now();
        if (Date.now() - a._demoAt > 1600 / GQ.speed && !a._solving) { a._solving = true; a.solve && a.solve(); }
      }, 250);
    }
    function strike() {
      if (k >= items.length) items = items.concat(HOST.bossItems(6));
      var it = items[k++];
      UI.run(host, [it], { mode: 'game', title: 'Strike!', lessonId: 'boss-' + b.id, maxTries: 1, onRender: function () { armDemo(); } }).then(function (res) {
        var r = res[0];
        if (r.right) { hp--; GQ.audio.sfx('item'); arena.classList.add('hit'); setTimeout(function () { arena.classList.remove('hit'); }, 400); }
        else { hearts--; GQ.audio.sfx('heart'); arena.classList.add('ouch'); setTimeout(function () { arena.classList.remove('ouch'); }, 400); }
        hpBar.firstChild.style.width = Math.max(0, 100 * hp / maxHp) + '%'; drawHearts();
        if (hp <= 0) return win(); if (hearts <= 0) return lose();
        strike();
      });
    }
    function win() {
      over = true; clearInterval(demoTimer);
      var demo = mode === 'demo';
      bossImg.src = GQ.art.boss(b.id, 'defeated', i) || bossImg.src; GQ.audio.sfx('levelup');
      var paid = 0;
      if (!demo) {
        var B = GQ.P.games.bosses, st = B[b.id] || (B[b.id] = {}); var first = !st.beaten; st.beaten = true; st.at = GQ.today(); st.plays = (st.plays || 0) + 1;
        GQ.P.stats.bosses++; paid = GQ.wallet.once('boss:' + b.id, 3, 'Boss: ' + HOST.bossName(b));
        if (HOST.bossesBeaten() >= 1) GQ.wallet.secret('boss_1'); if (HOST.bossesBeaten() >= 3) GQ.wallet.secret('bosses_3');
        GQ.save(); if (GQ.session) GQ.session.mark('game');
      }
      host.innerHTML = '';
      host.appendChild(GQ.grammar.resultCard({ title: '🏆 ' + HOST.bossName(b) + ' is beaten!', pass: true, lines: demo ? ['That was the demo. Press ▶ Play to battle yourself!'] : ['Your spelling and grammar won the day!'], paidLine: paid ? GQ.wallet.rewardLine(paid) : null, onNext: GQ.grammar.after(function () { GQ.go('bosses', {}, { replace: true }); }) }));
    }
    function lose() {
      over = true; clearInterval(demoTimer);
      host.innerHTML = '';
      host.appendChild(GQ.grammar.resultCard({ title: 'Great try!', pass: false, lines: [HOST.bossName(b) + ' ran back into the ' + GQ.word('temple') + '.', 'Practice a little, then battle again.'], nextLabel: '↻ Battle again', onNext: function () { GQ.go('boss', p, { replace: true }); } }));
    }
    return { el: el, title: HOST.bossName(b), bg: b.temple, music: 'boss', learning: true, cls: 'gamescreen', mounted: strike, cleanup: function () { clearInterval(demoTimer); GQ.wallet.demo = false; } };
  };
})();

/* 10-home.js */
/* Grammar & Spelling Quest — Home (Continue + 3 doors + More), the daily quest (warm-up review, one lesson, a game,
   a quick write: 15–20 minutes), welcome + placement check, More, Today, look & reading settings, Treasure, About. */
(function () {
  'use strict';
  var GQ = window.GQ, h = GQ.h, UI = GQ.ui, D = GQ.data, L = GQ.learn, SL = GQ.lists;

  // ---------- the daily quest ----------
  var SE = (GQ.session = {});
  SE.STEPS = [
    { id: 'warm', icon: '🔁', label: 'Warm-up review', sub: 'Missed words and memory checks · 3 min' },
    { id: 'lesson', icon: '📜', label: 'One lesson', sub: 'Spelling or grammar · 7 min' },
    { id: 'game', icon: '🎮', label: 'A game', sub: 'Play with what you learn · 4 min' },
    { id: 'write', icon: '✏️', label: 'A quick write', sub: 'One great sentence · 2 min' },
  ];
  SE.day = function () { var s = GQ.P.session; if (s.day !== GQ.today()) { s.day = GQ.today(); s.steps = {}; } return s; };
  SE.done = function (id) { return !!SE.day().steps[id]; };
  SE.next = function () { return SE.STEPS.filter(function (s) { return !SE.done(s.id); })[0] || null; };
  SE.allDone = function () { return !SE.next(); };
  SE.active = false;
  SE.mark = function (id) {
    if (GQ.wallet.demo) return;
    var s = SE.day(); if (s.steps[id]) return; s.steps[id] = new Date().toISOString();
    if (SE.allDone()) {
      s.days[GQ.today()] = { done: true };
      SE.paid = GQ.wallet.once('session:' + GQ.today(), 1, 'Daily quest');
      var streak = 0; for (var i = 0; i < 30; i++) { if ((s.days[GQ.addDays(GQ.today(), -i)] || {}).done) streak++; else break; }
      if (streak >= 3) GQ.wallet.secret('three_days');
      GQ.P.stats.streakBest = Math.max(GQ.P.stats.streakBest || 0, streak);
    }
    GQ.save();
  };
  /** after a step that was started from the daily quest, come back to it */
  SE.returnTo = function () { if (!SE.active) return null; return function () { GQ.go('session', {}, { replace: true }); }; };
  /** which lesson today: this week's spelling until the pretest is done, then spelling and grammar take turns */
  SE.lessonPick = function () {
    var l = SL.current(), sp = l ? SL.next(l.id) : null, gr = GQ.grammar.nextLabel();
    var spellReady = sp && /^(pretest|study|posttest|mem)$/.test(sp.step);
    if (sp && sp.step === 'pretest') return 'spell';
    if (!gr) return spellReady ? 'spell' : 'none';
    if (!spellReady) return 'grammar';
    return GQ.daysBetween('2026-01-01', GQ.today()) % 2 ? 'grammar' : 'spell';
  };
  SE.start = function (id) {
    SE.active = true;
    if (id === 'warm') GQ.go('warmup');
    else if (id === 'lesson') { var pk = SE.lessonPick(); if (pk === 'spell') GQ.spelling.open(); else if (pk === 'grammar') { var g = GQ.grammar.nextLabel(); GQ.grammar.open(g.skill.id); } else { SE.mark('lesson'); GQ.go('session', {}, { replace: true }); } }
    else if (id === 'game') { var due = HOSTbossReady(); if (due != null) GQ.go('boss', { i: due }); else GQ.go('game', { id: GQ.gamehost.suggest() }); }
    else if (id === 'write') GQ.go('write');
  };
  function HOSTbossReady() { var H = GQ.gamehost; for (var i = 0; i < H.BOSSES.length; i++) { var st = (GQ.P.games.bosses || {})[H.BOSSES[i].id]; if (H.bossUnlocked(i) && !(st && st.beaten)) return GQ.daysBetween('2026-01-01', GQ.today()) % 3 === 0 ? i : null; } return null; }
  /** Home's Continue: the next step of today's quest, then the next lesson step */
  SE.continueInfo = function () {
    var n = SE.next();
    if (n) return { label: 'Today\u2019s quest · ' + n.label, sub: SE.STEPS.indexOf(n) + 1 + ' of 4 · about 15–20 minutes', icon: n.icon, go: function () { GQ.go('session'); } };
    var g = GQ.grammar.nextLabel(), s = GQ.spelling.nextLabel();
    var pick = s && s.step !== 'wait' && s.step !== 'done' && s.step !== 'paper' ? { label: s.label, icon: '🔤', go: function () { SE.active = false; GQ.spelling.open(); } } : g ? { label: g.label, icon: '📜', go: function () { SE.active = false; GQ.grammar.open(g.skill.id); } } : { label: 'Play a game', icon: '🎮', go: function () { GQ.go('games'); } };
    pick.sub = '✔ Today\u2019s quest done · keep going?';
    return pick;
  };
  GQ.screens.session = function () {
    var n = SE.next();
    var rows = SE.STEPS.map(function (s) { var d = SE.done(s.id); return { key: 'step-' + s.id, icon: d ? '✅' : s.icon, label: s.label, sub: d ? 'Done!' : s.sub, cls: n === s ? 'now' : '', onClick: function () { SE.start(s.id); } }; });
    var el = h('div.card.listcard.session', [
      h('h1.title', '🗺 Today\u2019s quest'),
      n ? null : h('div.banner.gold', ['🎉 Quest complete! ', SE.paid ? GQ.wallet.rewardLine(SE.paid) : 'See you tomorrow.']),
      h('div.actions', [n ? h('button.btn.primary.big', { 'data-act': 'go', onclick: function () { SE.start(n.id); } }, '▶ ' + n.label) : h('button.btn.primary.big', { 'data-act': 'home', onclick: function () { SE.active = false; GQ.home(); } }, '🏠 Home')]),
      UI.glist([{ title: '', rows: rows }]),
    ]);
    return { el: el, title: 'Today\u2019s quest', bg: 'session', music: 'forest', learning: false, list: true, mounted: function () { if (!n) SE.active = false; } };
  };
  /** warm-up: due words + due memory checks, interleaved in one short round */
  GQ.screens.warmup = function () {
    var host = h('div.flowhost'), items = [], src = [];
    var due = L.dueMemChecks().slice(0, 2);
    due.forEach(function (d) {
      if (d.kind === 'skill') L.pickItems(d.id, 3, { level: 2 }).forEach(function (it) { items.push(it); src.push(d); });
      else { var l = D.list(d.id); GQ.sample(l.words, 3).forEach(function (e) { items.push({ id: 'w-mem-' + e.w, t: 'spell', entry: e, q: 'Memory check: spell the word.' }); src.push(d); }); }
    });
    var words = SL.dueWords(4).map(SL.entryFor).filter(function (e) { return e && e.w; });
    words.forEach(function (e) { items.push({ id: 'w-rev-' + e.w, t: 'spell', entry: e, q: 'Review: spell the word.' }); src.push({ kind: 'word', w: e.w }); });
    if (items.length < 4) {
      var l2 = SL.current(); if (l2) GQ.sample(l2.words, 4 - items.length).forEach(function (e) { items.push({ id: 'w-warm-' + e.w, t: 'spell', entry: e, q: 'Warm-up: spell the word.' }); src.push({ kind: 'warm', w: e.w }); });
    }
    var order = GQ.shuffle(items.map(function (_, i) { return i; }));
    var its = order.map(function (i) { return items[i]; }), srcs = order.map(function (i) { return src[i]; });
    UI.run(host, its, { mode: 'review', title: 'Warm-up', lessonId: 'warmup', maxTries: 2 }).then(function (res) {
      var by = {};
      res.forEach(function (r, i) {
        var s = srcs[i];
        if (s.kind === 'skill' || s.kind === 'list') { var key = s.kind + ':' + s.id; (by[key] = by[key] || { s: s, res: [] }).res.push(s.kind === 'list' ? { w: r.item.entry.w, right: r.right, hints: r.hints } : r); }
        else SL.recordWord(s.w, r.right, null, 'review');
      });
      var lines = [];
      Object.keys(by).forEach(function (k) {
        var g = by[k], out = g.s.kind === 'skill' ? L.finishMem(g.s.id, g.s.k, g.res) : SL.finishMem(g.s.id, g.s.k, g.res);
        var t = g.s.kind === 'skill' ? D.skill(g.s.id).title : D.list(g.s.id).title;
        lines.push((out.mastered ? '⭐ Mastered: ' : out.pass ? '🧠 Remembered: ' : '🔁 Comes back tomorrow: ') + t);
      });
      GQ.save(); SE.mark('warm');
      var right = res.filter(function (r) { return r.right; }).length;
      host.innerHTML = '';
      host.appendChild(GQ.grammar.resultCard({ title: 'Warm-up done!', right: right, total: res.length, pass: right >= Math.ceil(res.length * 0.7), lines: lines.length ? lines : ['Your brain is warmed up!'], onNext: SE.returnTo() || function () { GQ.home(); } }));
    });
    return { el: h('div.flow', host), title: 'Warm-up', bg: 'review', music: null, learning: true };
  };

  // ---------- Home ----------
  GQ.screens.home = function () {
    if (!GQ.P.nickname) return GQ.screens.welcome();
    var t = SE.continueInfo();
    var fairy = GQ.art.img(GQ.art.portrait('glimmer'), 'home-glimmer', GQ.word('glimmer'));
    var taps = 0;
    if (fairy) fairy.addEventListener('click', function () { taps++; fairy.classList.add('wiggle'); GQ.audio.sfx('tap'); setTimeout(function () { fairy.classList.remove('wiggle'); }, 400); if (taps >= 3) GQ.wallet.secret('tap_fairy'); });
    var el = h('div.home.home2', [
      h('div.home-hello', [fairy, h('div', [h('h1.display.small', 'Grammar & Spelling Quest'), h('p.say', GQ.isGrownup() ? 'Grown-up player: your own separate run. No rewards here.' : 'Hi, ' + GQ.P.nickname + '! Ready for an adventure?')])]),
      h('button.tile.primary.continue', { 'data-key': 'continue', onclick: function () { GQ.audio.sfx('select'); GQ.audio.unlock(); t.go(); } }, [h('span.ticon', '▶'), h('span.tlabel', 'Continue'), h('span.tsub', t.icon + ' ' + t.label), t.sub ? h('span.tsub2', t.sub) : null]),
      h('div.doors', [
        h('button.tile.door', { 'data-key': 'spelling', onclick: function () { GQ.audio.sfx('select'); SE.active = false; GQ.go('spelling'); } }, [h('span.ticon', '🔤'), h('span.tlabel', 'Spelling'), h('span.tsub', 'This week\u2019s words')]),
        h('button.tile.door', { 'data-key': 'grammar', onclick: function () { GQ.audio.sfx('select'); SE.active = false; GQ.go('grammar'); } }, [h('span.ticon', '📜'), h('span.tlabel', 'Grammar'), h('span.tsub', 'Lessons and signs')]),
        h('button.tile.door', { 'data-key': 'games', onclick: function () { GQ.audio.sfx('select'); SE.active = false; GQ.go('games'); } }, [h('span.ticon', '🎮'), h('span.tlabel', 'Games'), h('span.tsub', 'Arcade, runner, forge')]),
      ]),
      h('button.btn.more', { 'data-key': 'more', onclick: function () { GQ.audio.sfx('select'); GQ.go('more'); } }, '⋯ More'),
    ]);
    var off = UI.onKey(function (e, typing) { if (!typing && e.key === '?') { GQ.wallet.secret('key_help'); GQ.screens.shortcuts(); return true; } return false; });
    return { el: el, title: 'Grammar & Spelling Quest', bg: 'home', music: GQ.wallet.homeTrack || 'forest', learning: false };
  };
  GQ.screens.shortcuts = function () {
    var rows = [['Enter', 'Check · Next'], ['1 – 4', 'Choose an answer'], ['H', 'Hint'], ['R', 'Read aloud'], ['Space', 'Hear the word again'], ['Esc', 'Back'], ['?', 'This list (on Home)']];
    var m = GQ.modal([h('h2.title', '⌨️ Keyboard shortcuts'), h('table.keys', rows.map(function (r) { return h('tr', [h('td', [h('kbd', r[0])]), h('td', r[1])]); })), h('div.actions', [h('button.btn.primary', { onclick: function () { m.close(); } }, 'OK')])]);
    return null;
  };

  // ---------- welcome + placement ----------
  GQ.screens.welcome = function () {
    var inp = h('input.typein', { type: 'text', maxlength: 16, autocomplete: 'off', placeholder: 'Your name or nickname', 'aria-label': 'Your name or nickname' });
    function go() { var v = inp.value.trim().slice(0, 16); GQ.P.nickname = v || 'Hero'; GQ.save(); GQ.go('placementAsk', {}, { replace: true }); }
    var el = h('div.card.center.welcome', [h('h1.display', 'Grammar & Spelling Quest'), UI.bubble('glimmer', 'Psst, over here! Words have magic. Let\u2019s learn to use it!', { autoRead: true }), h('p.say', 'What should we call you?'), inp, h('div.actions', [h('button.btn.primary.big', { 'data-act': 'start', onclick: go }, '▶ Start the adventure')])]);
    UI.onKey(function (e) { if (e.key === 'Enter') { go(); return true; } return false; });
    return { el: el, title: 'Welcome', bg: 'home', music: 'forest', learning: false, noHash: true, mounted: function () { try { inp.focus(); } catch (e) {} } };
  };
  GQ.screens.placementAsk = function () {
    var el = h('div.card.center', [h('h1.title', 'Where should we start?'), UI.bubble('owl', 'A quick check finds the best level for you. About 5 minutes.', { autoRead: true }),
      h('div.actions.col', [h('button.btn.primary.big', { 'data-act': 'placement', onclick: function () { GQ.go('placement', {}, { replace: true }); } }, '🦉 Quick placement check'), h('button.btn', { 'data-act': 'skip', onclick: function () { GQ.P.placement.done = true; GQ.P.placement.grade = 4; GQ.save(); GQ.home(); } }, 'Start at 4th grade')])]);
    return { el: el, title: 'Placement', bg: 'home', music: 'forest', learning: false };
  };
  GQ.screens.placement = function () {
    var host = h('div.flowhost'), items = [], tag = [];
    [3, 4, 5].forEach(function (g) {
      var sk = GQ.shuffle(D.skillsForGrade(g)).slice(0, 4);
      sk.forEach(function (s) { var it = GQ.sample((s.items || []).filter(function (x) { return x.t === 'mc' && (x.lvl || 2) <= 2; }), 1)[0]; if (it) { items.push(it); tag.push(g); } });
      var ws = GQ.sample(D.allEntries().filter(function (e) { return e.grade === g; }), 2);
      ws.forEach(function (e) { items.push({ id: 'w-place-' + e.w, t: 'spell', entry: e, q: 'Spell the word.' }); tag.push(g); });
    });
    UI.run(host, items, { mode: 'pre', title: 'Placement check', lessonId: 'placement', hintsAllowed: false, maxTries: 1 }).then(function (res) {
      var by = { 3: [0, 0], 4: [0, 0], 5: [0, 0] };
      res.forEach(function (r, i) { by[tag[i]][1]++; if (r.right) by[tag[i]][0]++; });
      var pc = function (g) { return by[g][1] ? by[g][0] / by[g][1] : 0; };
      var grade = pc(3) < 0.6 ? 3 : pc(4) < 0.5 ? 3 : (pc(4) >= 0.8 && pc(5) >= 0.7 ? 5 : 4);
      GQ.P.placement = { done: true, grade: grade, at: new Date().toISOString(), score: { g3: by[3], g4: by[4], g5: by[5] } };
      GQ.P.settings.grade = grade; GQ.save();
      host.innerHTML = '';
      host.appendChild(GQ.grammar.resultCard({ title: 'Your starting level: ' + D.gradeName(grade), pass: true, lines: [grade === 3 ? 'We\u2019ll build strong foundations first.' : grade === 5 ? 'Wow! You get the stretch level.' : 'The core level fits you.', GQ.simple && GQ.simple() ? 'Your daily path is ready!' : 'You can move between levels any time.'], onNext: function () { GQ.home(); } }));
    });
    return { el: h('div.flow', host), title: 'Placement check', bg: 'home', music: null, learning: true };
  };

  // ---------- More: everything else in one uniform list ----------
  GQ.screens.more = function () {
    var groups = [
      { title: 'Learn more', rows: [
        { key: 'bee', icon: '🐝', label: 'Spelling Bee', sub: 'Meaning, sentence, origin', onClick: UI.go('bee') },
        { key: 'sreview', icon: '🔁', label: 'Review missed words', sub: SL.missed().length + ' words to practice', onClick: UI.go('sreview') },
        { key: 'dictionary', icon: '📖', label: 'Dictionary skills', onClick: UI.go('dictionary') },
        { key: 'fix', icon: '🪧', label: 'Fix the sign', onClick: UI.go('practice', { kind: 'fix' }) },
        { key: 'write', icon: '✏️', label: 'Quick write', onClick: UI.go('write') },
        { key: 'bosses', icon: '🏯', label: 'Temple bosses', onClick: UI.go('bosses') },
        { key: 'level', icon: '🧭', label: 'My level', sub: D.gradeName(GQ.P.settings.grade || 4), onClick: UI.go('level') },
      ] },
      { title: 'Me', rows: [
        { key: 'mywriting', icon: '📓', label: 'My writing', sub: GQ.plural(GQ.P.writes.length, 'sentence'), onClick: UI.go('mywriting') },
        GQ.isGrownup() ? null : { key: 'today', icon: '⏱', label: 'My time today', sub: GQ.wallet.tokenRule(), onClick: UI.go('today') },
        GQ.isGrownup() ? null : { key: 'treasure', icon: '💎', label: 'Treasure room', sub: 'Tokens, items, ' + GQ.word('goldbeetles'), onClick: UI.go('treasure') },
        GQ.isGrownup() ? null : { key: 'market', icon: '🛒', label: GQ.word('market'), onClick: UI.go('market') },
      ].filter(Boolean) },
      { title: 'Players', rows: [GQ.isGrownup()
        ? { key: 'player-kid', icon: '🧒', label: 'Back to ' + (GQ.kidName() || 'the kid'), sub: 'One tap · grown-up progress is saved on this device only', onClick: function () { GQ.setPlayer('kid'); } }
        : { key: 'player-gp', icon: '👤', label: 'Grown-up player', sub: 'A separate run · needs the PIN', onClick: function () { GQ.parent.switchToGrownup(); } },
        GQ.isGrownup() ? { key: 'gpstats', icon: '📊', label: 'My grown-up stats', onClick: UI.go('gpstats') } : null].filter(Boolean) },
      { title: 'Look and reading', rows: [
        { key: 'settings', icon: '✨', label: 'Look, font and sound', sub: (GQ.isGrove() ? 'Starlit Grove' : 'Oldrealm') + ' · ' + ({ standard: 'Standard font', legible: 'Easy-read font', dyslexic: 'OpenDyslexic font' }[GQ.P.settings.font] || 'Standard font'), onClick: UI.go('settings') },
        { key: 'shortcuts', icon: '⌨️', label: 'Keyboard shortcuts', onClick: function () { GQ.screens.shortcuts(); } },
        { key: 'about', icon: 'ℹ️', label: 'About and credits', onClick: UI.go('about') },
      ] },
    ];
    var el = h('div.card.more', [h('h1.title', '⋯ More'), UI.glist(groups)]);
    return { el: el, title: 'More', bg: 'more', music: null, learning: false, list: true };
  };
  GQ.screens.level = function () {
    var g = GQ.P.settings.grade || 4;
    var el = h('div.card.center', [h('h1.title', '🧭 My level'), UI.bubble('owl', 'Pick the level to practice. You can switch any time.'),
      UI.glist([{ title: '', rows: [3, 4, 5].map(function (x) { return { key: 'grade-' + x, icon: x === g ? '✅' : '◻️', label: D.gradeName(x), sub: D.skillsForGrade(x).length + ' grammar skills · ' + D.listsForGrade(x).length + ' spelling lists', onClick: function () { GQ.P.settings.grade = x; GQ.save(); GQ.toast('Level: ' + D.gradeName(x)); GQ.back(); } }; }) }]),
      h('div.actions', [h('button.btn', { 'data-act': 'placement', onclick: UI.go('placement') }, '🦉 Placement check')])]);
    return { el: el, title: 'My level', bg: 'more', music: null, learning: false, list: true };
  };
  GQ.screens.mywriting = function () {
    var rows = GQ.P.writes.slice().reverse().map(function (w) { return { icon: '✏️', label: w.text, sub: GQ.parseDay(GQ.localDay(w.at)).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) + ' · ' + w.prompt }; });
    var el = h('div.card.listcard', [h('h1.title', '📓 My writing'), rows.length ? UI.glist([{ title: '', rows: rows }]) : h('p.say', 'Your quick writes will appear here.'), h('div.actions', [h('button.btn.primary.big', { 'data-act': 'write', onclick: UI.go('write') }, '✏️ Write one now')])]);
    return { el: el, title: 'My writing', bg: 'write', music: null, learning: false, list: true };
  };
  GQ.screens.today = function () {
    var panel = h('div.timepanel'), ok = GQ.wallet.mountTimeToday(panel);
    var el = h('div.card.center.today', [h('h1.title', '⏱ Today'), ok ? panel : h('p.say', GQ.plural(GQ.wallet.minutesToday(), 'minute') + ' today. ' + GQ.wallet.tokenRule()),
      UI.glist([{ title: '', rows: SE.STEPS.map(function (s) { return { icon: SE.done(s.id) ? '✅' : s.icon, label: s.label, sub: SE.done(s.id) ? 'Done' : '' }; }) }]),
      h('div.actions', [h('button.btn.primary.big', { onclick: function () { GQ.go('session'); } }, '▶ Today\u2019s quest')])]);
    return { el: el, title: 'Today', bg: 'session', music: null, learning: false };
  };
  GQ.screens.gpstats = function () {
    var s = GQ.P.stats, c = L.counts(), lists = Object.keys(GQ.P.spell.lists).filter(function (k) { return SL.isGraduated(k); }).length;
    var el = h('div.card.center', [h('h1.title', '📊 Grown-up stats'), UI.glist([{ title: '', rows: [
      { icon: '📜', label: 'Grammar skills graduated', badge: String(c.graduated + c.mastered + c.confirmed) },
      { icon: '🔤', label: 'Spelling lists passed', badge: String(lists) },
      { icon: '✔', label: 'Items right the first time', badge: s.items ? Math.round(100 * s.itemsRight / s.items) + '%' : '—' },
      { icon: '✏️', label: 'Words spelled', badge: String(s.words) },
      { icon: '🏆', label: 'Bosses beaten', badge: String(s.bosses) },
    ] }]), h('p.small', 'Grown-up play is separate: it never changes your child’s run, rewards or time.')]);
    return { el: el, title: 'Grown-up stats', bg: 'more', music: null, learning: false, list: true };
  };
  GQ.screens.treasure = function () { var host = h('div.wallethost'); var el = h('div.card.wide', [host]); return { el: el, title: 'Treasure', bg: 'treasure', music: null, learning: false, mounted: function () { GQ.wallet.mountWallet(host); } }; };
  GQ.screens.market = function () { var host = h('div.wallethost'); var el = h('div.card.wide', [host]); return { el: el, title: GQ.word('market'), bg: 'treasure', music: null, learning: false, mounted: function () { GQ.wallet.mountMarket(host); } }; };

  // ---------- look, reading font and sound ----------
  GQ.applyLook = function () {
    var s = GQ.P.settings, root = document.documentElement;
    root.setAttribute('data-font', s.font || 'standard');
    root.setAttribute('data-look', s.look === 'grove' ? 'grove' : 'oldrealm');
    try { if (window.Questkit && window.Questkit.use) { var cur = window.Questkit.current; var want = s.look === 'grove' ? 'grove' : 'oldrealm'; if (cur !== want) window.Questkit.use(want); } } catch (e) {}
  };
  GQ.screens.settings = function () {
    var s = GQ.P.settings;
    function set(k, v) { s[k] = v; GQ.save(); GQ.applyLook(); if (k === 'music') GQ.audio.bgm(v ? 'forest' : null); GQ.refresh(); }
    var groups = [
      { title: 'Reading font', rows: [['standard', 'Standard', 'Nunito'], ['legible', 'Easy-read', 'Atkinson Hyperlegible: clear letter shapes'], ['dyslexic', 'OpenDyslexic', 'Heavy bottoms help letters stay put']].map(function (f) { return { key: 'font-' + f[0], icon: s.font === f[0] ? '✅' : '◻️', label: f[1], sub: f[2], cls: 'font-sample-' + f[0], onClick: function () { set('font', f[0]); } }; }) },
      { title: 'Reading help', rows: [
        { key: 'readAloud', icon: s.readAloud ? '✅' : '◻️', label: 'Read lessons aloud', sub: 'Words light up as they are read', onClick: function () { set('readAloud', !s.readAloud); } },
        { key: 'keyboard', icon: '⌨️', label: 'Keyboard: ' + ({ auto: 'Automatic', screen: 'On-screen', keys: 'My keyboard' }[s.keyboard] || 'Automatic'), sub: 'Tap to switch', onClick: function () { set('keyboard', s.keyboard === 'auto' ? 'screen' : s.keyboard === 'screen' ? 'keys' : 'auto'); } },
        { key: 'clips', icon: s.clips !== false ? '✅' : '◻️', label: 'Recorded voice for words', sub: 'Off = the device voice', onClick: function () { set('clips', s.clips === false); } },
      ] },
      { title: 'Look and sound', rows: [
        { key: 'look', icon: '✨', label: 'Look: ' + (s.look === 'grove' ? 'Starlit Grove' : 'Oldrealm'), sub: GQ.sync.look() ? GQ.sync.HUB_LINE : 'Tap to switch', onClick: GQ.sync.look() ? null : function () { set('look', s.look === 'grove' ? 'oldrealm' : 'grove'); } },
        { key: 'music', icon: s.music ? '🎵' : '🔇', label: 'Music ' + (s.music ? 'on' : 'off'), onClick: function () { set('music', !s.music); } },
        { key: 'sfx', icon: s.sfx ? '🔔' : '🔕', label: 'Sounds ' + (s.sfx ? 'on' : 'off'), onClick: function () { set('sfx', !s.sfx); } },
        { key: 'motion', icon: s.motion ? '🌀' : '⏸', label: 'Motion ' + (s.motion ? 'on' : 'calm'), onClick: function () { set('motion', !s.motion); } },
      ] },
    ];
    var el = h('div.card.more', [h('h1.title', '✨ Look and reading'), UI.glist(groups)]);
    return { el: el, title: 'Look and reading', bg: 'more', music: null, learning: false, list: true };
  };
  GQ.screens.about = function () {
    var c = D.counts();
    var el = h('div.card.about', [h('h1.title', 'ℹ️ About'), UI.lines([
      'Grammar & Spelling Quest · version ' + GQ.version,
      c.words + ' spelling words in ' + c.lists + ' weekly lists.',
      c.items + ' grammar items in ' + c.skills + ' skills (Grades 3–5).',
      'Starlit Grove is an original look made for these quests.',
      'Fonts: Cinzel, Nunito, Atkinson Hyperlegible, OpenDyslexic (SIL OFL).',
      'Recorded voice: made with the open Kokoro speech model (Apache 2.0).',
      'Progress stays on this device. Nothing is uploaded.',
    ])]);
    return { el: el, title: 'About', bg: 'more', music: null, learning: false };
  };
})();

/* 11-parent.js */
/* Grammar & Spelling Quest — Grown-ups corner (behind the family PIN): this week's school list, mastery table,
   missed words, print a paper test, confirm mastery, unlock review, rewards, Family Sync, settings. */
(function () {
  'use strict';
  var GQ = window.GQ, h = GQ.h, UI = GQ.ui, D = GQ.data, L = GQ.learn, SL = GQ.lists;
  var PA = (GQ.parent = {});

  // ---------- PIN (family PIN when Family Sync set one; else this app's own, stored salted + hashed) ----------
  function fnv(s) { var x = 2166136261 >>> 0; for (var i = 0; i < s.length; i++) { x ^= s.charCodeAt(i); x = Math.imul(x, 16777619) >>> 0; } return x.toString(16); }
  function hashPin(pin, salt) { var v = salt + ':' + pin; for (var i = 0; i < 5000; i++) v = fnv(v + i + salt); return v; }
  PA.localPinSet = function () { var p = GQ.store.get(GQ.KEYS.pin, null); return !!(p && p.h); };
  PA.setLocalPin = function (pin) { var salt = Math.random().toString(36).slice(2, 10); GQ.store.set(GQ.KEYS.pin, { v: 1, salt: salt, h: hashPin(pin, salt) }); };
  PA.checkLocal = function (pin) { var p = GQ.store.get(GQ.KEYS.pin, null); return !!(p && p.h && hashPin(pin, p.salt) === p.h); };
  PA.pinOk = function (pin) { if (GQ.sync.pinIsSet()) return GQ.sync.checkPin(pin); return Promise.resolve(PA.checkLocal(pin)); };
  PA.unlockedUntil = 0;
  // One PIN entry from the corner to the grown-up player: the PIN typed to open the corner is held in memory only
  // (never stored) for 2 minutes, used once by the corner's switch, then cleared. Every other path asks again.
  var held = null, heldTimer = 0;
  function clearHeld() { held = null; if (heldTimer) { clearTimeout(heldTimer); heldTimer = 0; } }
  function holdPin(pin) { clearHeld(); held = { pin: String(pin), until: Date.now() + 2 * 60e3 }; heldTimer = setTimeout(clearHeld, 2 * 60e3); }
  PA.hasFreshPin = function () { if (held && Date.now() >= held.until) clearHeld(); return !!held; };
  /** the corner's "Grown-up player": no second PIN within 2 minutes of opening the corner; else the module's PIN sheet */
  PA.cornerToGrownup = function () {
    var f = window.FamilyWallet;
    if (!PA.hasFreshPin() || !f || !f.player || typeof f.player.set !== 'function') { clearHeld(); PA.switchToGrownup(); return Promise.resolve(null); }
    var pin = held.pin; clearHeld();
    return f.player.set('grownup', { pin: pin, checkPin: PA.checkLocal }).then(function (r) {
      if (r && r.ok) GQ.afterPlayerSwitch(); else PA.switchToGrownup();
      return r;
    }, function () { PA.switchToGrownup(); return null; });
  };
  /** ask for the PIN (or let a grown-up choose one the first time) -> Promise<bool>; o.hold keeps it for the corner's switch */
  PA.askPin = function (o) {
    o = o || {};
    if (Date.now() < PA.unlockedUntil && !o.fresh) return Promise.resolve(true);
    var family = GQ.sync.pinIsSet(), setting = !family && !PA.localPinSet();
    return new Promise(function (resolve) {
      var val = '', first = null;
      var dots = h('div.pindots'), msg = h('p.small', setting ? 'Grown-ups: choose a 4-digit PIN.' : family ? 'Grown-ups only: enter the PIN.' : 'Grown-ups only: enter the PIN.');
      function draw() { dots.innerHTML = ''; for (var i = 0; i < 4; i++) dots.appendChild(h('span.pd' + (i < val.length ? '.on' : ''))); }
      function key(d) {
        if (d === 'del') { val = val.slice(0, -1); draw(); return; }
        if (val.length >= 4) return; val += d; draw();
        if (val.length === 4) submit(); // at once, so fast typing never loses a digit
      }
      function submit() {
        if (setting) {
          if (first == null) { first = val; val = ''; draw(); msg.textContent = 'Type the same PIN again.'; return; }
          if (first === val) { PA.setLocalPin(val); if (o.hold) holdPin(val); done(true); } else { first = null; val = ''; draw(); msg.textContent = 'Those didn\u2019t match. Choose a 4-digit PIN.'; }
          return;
        }
        var v = val;
        PA.pinOk(v).then(function (ok) { if (ok) { if (o.hold) holdPin(v); done(true); } else { val = ''; draw(); msg.textContent = 'Not that one. Try again.'; GQ.audio.sfx('wrong'); } });
      }
      var pad = h('div.pinpad', ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'del', '0'].map(function (d) { return h('button.pk', { type: 'button', 'data-k': d, onclick: function () { key(d); } }, d === 'del' ? '⌫' : d); }));
      var m = GQ.modal([h('h2.title', '🔒 Grown-ups'), msg, dots, pad, h('div.actions', [h('button.btn', { onclick: function () { done(false); } }, 'Cancel')])], { onClose: function () { if (!settled) { settled = true; resolve(false); } } });
      var settled = false;
      function onKey(e) { if (/^[0-9]$/.test(e.key)) { key(e.key); e.preventDefault(); } else if (e.key === 'Backspace') { key('del'); e.preventDefault(); } }
      document.addEventListener('keydown', onKey, true);
      function done(ok) { document.removeEventListener('keydown', onKey, true); if (settled) return; settled = true; if (ok) PA.unlockedUntil = Date.now() + 5 * 60e3; m.close(); resolve(ok); }
      draw();
    });
  };

  /** grown-up player: switching in needs the PIN (on a kid device); switching back is one tap */
  PA.switchToGrownup = function () {
    var f = window.FamilyWallet;
    // no family PIN and no app PIN yet: a grown-up chooses one first
    if (!GQ.sync.pinIsSet() && !PA.localPinSet()) { PA.askPin({ fresh: true }).then(function (ok) { if (ok) PA.switchToGrownup(); }); return; }
    if (f && typeof f.mountPlayerSwitch === 'function') { var holder = h('div'); var api = f.mountPlayerSwitch(holder, { kidLabel: GQ.P.nickname || 'the kid', onSwitch: function () { GQ.afterPlayerSwitch(); } }); if (api && api.openPin) { api.openPin(); return; } }
    PA.askPin({ fresh: true }).then(function (ok) { if (ok) GQ.setPlayer('gp'); });
  };
  // ---------- the corner ----------
  PA.TABS = [
    { id: 'week', label: 'This week' }, { id: 'mastery', label: 'Mastery' }, { id: 'words', label: 'Missed words' },
    { id: 'print', label: 'Paper test' }, { id: 'rewards', label: 'Rewards' }, { id: 'sync', label: 'This device' }, { id: 'settings', label: 'Settings' },
  ];
  GQ.screens.parent = function (p) {
    var tab = (p && p.tab) || 'week';
    var tabs = h('div.tabs', { role: 'tablist' }, PA.TABS.map(function (t) { return h('button.tab' + (t.id === tab ? '.on' : ''), { role: 'tab', 'data-tab': t.id, onclick: function () { GQ.go('parent', { tab: t.id }, { replace: true }); } }, t.label); }));
    var body = h('div.parentbody');
    var statusHost = h('span.syncstatus-host');
    var playerHost = h('span.playerhost', { 'data-act': 'player-switch' });
    var el = h('div.card.wide.parent', [h('div.parenthead', [h('h1.title', '⚙ Grown-ups corner'), statusHost, playerHost]), GQ.isGrownup() ? h('div.banner', 'Grown-up player: your own run. Grown-up progress is saved on this device only. Your child’s data shows when you switch back.') : null, tabs, body]);
    var cleanup = [];
    (PA.render[tab] || PA.render.week)(body, cleanup);
    return { el: el, title: 'Grown-ups', bg: 'parent', music: null, learning: false, parent: true, noHash: true,
      mounted: function () {
        var st = GQ.sync.mountStatus(statusHost); cleanup.push(function () { st.destroy(); });
        // his player: the corner's own switch (uses the PIN just typed); the grown-up: the module's one-tap Back
        var ps = GQ.isGrownup() || GQ.viewOnly() ? GQ.wallet.mountPlayerSwitch(playerHost) : null;
        if (ps && ps.destroy) cleanup.push(function () { ps.destroy(); });
        else if (!ps) playerHost.appendChild(h('button.btn.small', { 'data-act': 'player-gp-corner', onclick: function () { if (GQ.isGrownup()) GQ.setPlayer('kid'); else PA.cornerToGrownup(); } }, GQ.isGrownup() ? '↩ Back' : '👤 Grown-up player'));
      },
      cleanup: function () { cleanup.forEach(function (f) { try { f(); } catch (e) {} }); } };
  };
  PA.render = {};
  PA.render.week = function (body) {
    var cur = SL.current(), sc = GQ.P.spell.school;
    var ta = h('textarea.schoollist', { rows: 8, placeholder: 'Paste the school spelling list here: one word per line, or separated by commas.\nOptional: word - a sentence for it', 'aria-label': 'School spelling list' });
    if (sc && sc.week === GQ.weekStart()) ta.value = sc.words.map(function (x) { return x.w + (x.s ? ' - ' + x.s : ''); }).join('\n');
    var preview = h('div.preview-words'), title = h('input.typein.small', { type: 'text', placeholder: 'List name (optional)', value: sc && sc.title || '' });
    function show() { var ws = D.parseSchoolList(ta.value); preview.innerHTML = ''; preview.appendChild(h('p.small', ws.length ? ws.length + ' words: ' + ws.map(function (x) { return x.w + (D.entry(x.w) ? '' : '*'); }).join(', ') : 'No words yet.')); if (ws.some(function (x) { return !D.entry(x.w); })) preview.appendChild(h('p.small', '* not in the app\u2019s word bank: spoken by the device voice, no definition.')); }
    ta.addEventListener('input', show); show();
    body.appendChild(h('section.psec', [
      h('h2.subtitle', 'This week\u2019s list'),
      h('p', cur ? (cur.school ? '🏫 School list: ' : 'App list: ') + cur.title + ' (' + cur.words.length + ' words)' : 'No list yet.'),
      h('h3', 'Paste the school spelling list'), title, ta, preview,
      h('div.actions', [
        h('button.btn.primary', { 'data-act': 'use-school', onclick: function () {
          var ws = D.parseSchoolList(ta.value); if (ws.length < 3) { GQ.toast('Add at least 3 words.'); return; }
          var id = 'school-' + GQ.weekStart();
          GQ.P.spell.school = { id: id, week: GQ.weekStart(), title: title.value.trim().slice(0, 40) || 'School list · week of ' + GQ.parseDay(GQ.weekStart()).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }), words: ws, created: new Date().toISOString() };
          delete GQ.P.spell.lists[id]; GQ.save(); GQ.toast('✔ This week\u2019s list is the school list.'); GQ.refresh();
        } }, '✔ Make it this week\u2019s list'),
        sc ? h('button.btn', { 'data-act': 'clear-school', onclick: function () { GQ.P.spell.school = null; GQ.save(); GQ.refresh(); } }, 'Use the app\u2019s lists') : null,
      ]),
      h('p.small', 'The school list is saved with the progress on this device.'),
    ]));
  };
  PA.render.mastery = function (body) {
    var stCell = function (st) { return h('td.st.' + st, L.STATUS_WORD[st] || st); };
    function memCell(r) { if (!r || !r.grad) return h('td', '—'); return h('td', L.MEM.map(function (k) { return r.mem && r.mem[k] ? '✔' : '·'; }).join(' ')); }
    L.gradeOrder().forEach(function (g) {
      var rows = D.skillsForGrade(g).map(function (s) {
        var r = L.peek(s.id), st = L.status(s.id), last = r && r.checks && r.checks.length ? r.checks[r.checks.length - 1] : null;
        var act = null;
        if (st === 'mastered' || st === 'graduated') act = h('button.btn.small', { 'data-act': 'confirm-' + s.id, onclick: function () { L.confirm(s.id); GQ.refresh(); } }, 'Confirm ✔');
        var unlock = L.isGraduated(s.id) ? h('button.btn.small', { 'data-act': 'unlock-' + s.id, onclick: function () { L.unlockReview(s.id); GQ.toast('Review open for 24 hours (no rewards).'); } }, 'Unlock review') : null;
        return h('tr', [h('td', [h('b', s.title), h('br'), h('small', s.std)]), stCell(st), h('td', r && r.pre ? r.pre.right + '/' + r.pre.total : '—'), h('td', last ? last.right + '/' + last.total + (last.pass ? ' ✔' : '') : '—'), memCell(r), h('td', [act, unlock])]);
      });
      body.appendChild(h('section.psec', [h('h2.subtitle', 'Grammar · ' + D.gradeName(g)), h('div.tablewrap', [h('table.mastery', [h('thead', h('tr', ['Skill', 'Status', 'Pre-check', 'Last check', 'Memory 1·3·7', ''].map(function (c) { return h('th', c); }))), h('tbody', rows)])])]));
    });
    var listRows = [];
    var shown = Object.keys(GQ.P.spell.lists).map(function (id) { return D.list(id); }).filter(Boolean);
    var cur = SL.current(); if (cur && shown.indexOf(cur) < 0) shown.unshift(cur);
    shown.forEach(function (l) {
      var r = SL.peek(l.id) || {}, st = SL.status(l.id);
      listRows.push(h('tr', [h('td', [h('b', D.plainTitle(l)), D.listCode(l) ? h('span.codechip', D.listCode(l)) : null]), stCell(st), h('td', r.pre ? r.pre.right + '/' + r.pre.total : '—'), h('td', r.post ? r.post.right + '/' + r.post.total : '—'), memCell(r),
        h('td', [SL.isGraduated(l.id) ? h('button.btn.small', { onclick: function () { SL.unlockReview(l.id); GQ.toast('Review open for 24 hours.'); } }, 'Unlock review') : null, r.paper ? h('small', 'Paper ' + r.paper.right + '/' + r.paper.total) : null])]));
    });
    body.appendChild(h('section.psec', [h('h2.subtitle', 'Spelling lists'), listRows.length ? h('div.tablewrap', [h('table.mastery', [h('thead', h('tr', ['List', 'Status', 'Pretest', 'Posttest', 'Memory 1·3·7', ''].map(function (c) { return h('th', c); }))), h('tbody', listRows)])]) : h('p', 'No lists started yet.')]));
    var c = L.counts();
    body.appendChild(h('p.small', 'Skills: ' + c.confirmed + ' confirmed · ' + c.mastered + ' mastered · ' + c.graduated + ' graduated · ' + c.learning + ' learning · ' + c.new + ' new.'));
  };
  PA.render.words = function (body) {
    var miss = SL.missed(), W = GQ.P.spell.words;
    body.appendChild(h('section.psec', [h('h2.subtitle', 'Missed words (' + miss.length + ')'),
      miss.length ? h('div.tablewrap', [h('table.mastery', [h('thead', h('tr', ['Word', 'Right', 'Missed', 'Last missed', 'Next review'].map(function (c) { return h('th', c); }))), h('tbody', miss.map(function (w) { var r = W[w]; return h('tr', [h('td', [h('b', w)]), h('td', String(r.r || 0)), h('td', String(r.x || 0)), h('td', r.m || '—'), h('td', r.d || '—')]); }))])]) : h('p', 'No missed words right now. 🎉'),
      h('p.small', 'Missed words come back in the warm-up the next day, then after 1, 3, 7, 14 and 30 days as your child gets them right.')]));
    var writes = GQ.P.writes.slice().reverse().slice(0, 15);
    body.appendChild(h('section.psec', [h('h2.subtitle', 'Quick writes'), writes.length ? h('ul.writes', writes.map(function (w) { return h('li', [h('b', w.text), h('br'), h('small', GQ.localDay(w.at) + ' · ' + w.prompt)]); })) : h('p', 'None yet.')]));
  };
  PA.render.print = function (body) {
    var cur = SL.current();
    var pick = h('select.typein.small', { 'aria-label': 'Which list' }, [cur ? h('option', { value: cur.id }, 'This week: ' + D.plainTitle(cur)) : null, h('option', { value: '__missed' }, 'Missed words (' + SL.missed().length + ')')].concat(D.lists().map(function (l) { return h('option', { value: l.id }, D.plainTitle(l)); })));
    body.appendChild(h('section.psec', [h('h2.subtitle', 'Print a paper test'), h('p', 'Prints two pages: the answer sheet and your word list with sentences.'), pick,
      h('div.actions', [h('button.btn.primary', { 'data-act': 'print', onclick: function () { GQ.go('printtest', { id: pick.value }); } }, '🖨 Make the paper test')]),
      cur ? h('p.small', ['After the test, record the score on the paper check screen (', h('a', { href: '#', onclick: function (e) { e.preventDefault(); GQ.go('paper', { id: cur.id }); } }, 'open'), ').']) : null]));
  };
  GQ.screens.printtest = function (p) {
    var words;
    if (p.id === '__missed') words = SL.missed().map(SL.entryFor); else { var l = D.list(p.id) || SL.current(); words = l ? l.words.slice() : []; }
    var title = p.id === '__missed' ? 'Missed words' : (D.list(p.id) || {}).title || 'Spelling test';
    var sheet = h('div.printsheet', [h('h1', title + ' — spelling test'), h('p', 'Name: ________________________   Date: ____________'), h('ol.answerlines', words.map(function () { return h('li', '______________________________'); }))]);
    var key = h('div.printsheet.key', [h('h1', title + ' — words to read aloud'), h('ol', words.map(function (e) { return h('li', [h('b', e.w), e.s ? ' — ' + GQ.plain(e.s) : '']); }))]);
    var el = h('div.card.wide.printwrap', [h('div.actions.noprint', [h('button.btn.primary', { onclick: function () { try { window.print(); } catch (e) {} } }, '🖨 Print'), h('button.btn', { onclick: function () { GQ.back(); } }, 'Back')]), sheet, key]);
    return { el: el, title: 'Paper test', bg: 'parent', music: null, learning: false, parent: true, noHash: true };
  };
  PA.render.rewards = function (body, cleanup) {
    if (GQ.sync.isKid()) { body.appendChild(h('p', GQ.sync.HUB_LINE)); return; }
    var host = h('div.wallethost'); body.appendChild(host);
    var api = GQ.wallet.mountParent(host); if (api && api.destroy) cleanup.push(function () { api.destroy(); });
    if (!GQ.wallet.FW()) host.appendChild(h('p', 'The rewards file is missing.'));
  };
  PA.render.sync = function (body, cleanup) {
    body.appendChild(h('section.psec', [h('h2.subtitle', 'This device'), h('p', 'No account and no cloud.')]));
    var host = h('div.connecthost'); body.appendChild(host);
    var api = GQ.sync.mountConnect(host); cleanup.push(function () { try { api.destroy(); } catch (e) {} });
    if (!GQ.sync.FS()) host.appendChild(h('p', 'This edition keeps everything on this device.'));
  };
  PA.render.settings = function (body) {
    var s = GQ.P.settings;
    body.appendChild(h('section.psec', [h('h2.subtitle', 'Level'), h('div.actions', [3, 4, 5].map(function (g) { return h('button.btn' + (s.grade === g ? '.primary' : ''), { 'data-act': 'grade-' + g, onclick: function () { s.grade = g; GQ.save(); GQ.refresh(); } }, D.gradeName(g)); }))]));
    body.appendChild(h('section.psec', [h('h2.subtitle', 'PIN'), GQ.sync.pinIsSet() ? h('p', 'The PIN is already set.') : h('div.actions', [h('button.btn', { 'data-act': 'change-pin', onclick: function () { GQ.store.remove(GQ.KEYS.pin); PA.askPin({ fresh: true }).then(function () { GQ.refresh(); }); } }, 'Change PIN')])]));
    body.appendChild(h('section.psec', [h('h2.subtitle', 'Temple bosses'), h('label', [h('input', { type: 'checkbox', checked: !!s.unlockAll, onchange: function (e) { s.unlockAll = e.target.checked; GQ.save(); } }), ' Open every boss now (normally they open as skills and lists are graduated)'])]));
    body.appendChild(h('section.psec', [h('h2.subtitle', 'Reset'), h('p.small', 'Starts Grammar & Spelling Quest progress over on this device. Other quests are not touched.'), h('div.actions', [h('button.btn', { 'data-act': 'reset', onclick: function () { if (window.confirm('Reset all Grammar & Spelling Quest progress on this device?')) { GQ.resetProgress(); GQ.home(); } } }, 'Reset progress')])]));
  };
})();

/* 12-icons.js */
/* Grammar & Spelling Quest — SVG icons (from Music Quest). Every emoji the app shows in its own screens is swapped for a small inline SVG icon
   (currentColor), so titles, buttons, chips and feedback look the same in every browser, with or without an emoji font. */
(function () {
  'use strict';
  var MQ = window.GQ;
  var S = 'fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"', F = 'fill="currentColor"';
  var I = {
    play: '<path ' + F + ' d="M7 4.5v15l12-7.5z"/>',
    prev: '<path ' + F + ' d="M17 4.5v15L5 12z"/>',
    stop: '<rect ' + F + ' x="5.5" y="5.5" width="13" height="13" rx="2"/>',
    speaker: '<path ' + F + ' d="M3.5 9.5h4l5-4v13l-5-4h-4z"/><path ' + S + ' d="M16 9a4 4 0 0 1 0 6M18.5 6.5a7.5 7.5 0 0 1 0 11"/>',
    gear: '<circle ' + S + ' cx="12" cy="12" r="3.2"/><path ' + S + ' d="M12 2.8v3M12 18.2v3M2.8 12h3M18.2 12h3M5.5 5.5l2.1 2.1M16.4 16.4l2.1 2.1M5.5 18.5l2.1-2.1M16.4 7.6l2.1-2.1"/><circle ' + S + ' cx="12" cy="12" r="6.6"/>',
    book: '<path ' + S + ' d="M12 6.5C10 5 6.5 4.5 3 5v13.5c3.5-.5 7 0 9 1.5 2-1.5 5.5-2 9-1.5V5c-3.5-.5-7 0-9 1.5zM12 6.5V20"/>',
    score: '<path ' + S + ' d="M3 7h18M3 11h18M3 15h18"/><circle ' + F + ' cx="9" cy="17" r="2.6"/><path ' + S + ' d="M11.4 17V5.5l5 1.6"/>',
    piano: '<rect ' + S + ' x="2.5" y="5" width="19" height="14" rx="2"/><path ' + S + ' d="M7.5 19v-5M12 19v-5M16.5 19v-5"/><path ' + F + ' d="M6 5h3v8H6zM10.5 5h3v8h-3zM15 5h3v8h-3z"/>',
    recorder: '<path ' + S + ' d="M5 19.5L17.5 7M15.5 4.5l4 4"/><circle ' + F + ' cx="9.5" cy="14.5" r="1.1"/><circle ' + F + ' cx="12" cy="12" r="1.1"/><circle ' + F + ' cx="14.5" cy="9.5" r="1.1"/>',
    metronome: '<path ' + S + ' d="M8 3.5h8l3.5 17h-15zM12 16l4.5-9"/><path ' + S + ' d="M6.5 14h11"/>',
    clap: '<circle ' + S + ' cx="12" cy="13" r="4.5"/><path ' + S + ' d="M12 2.5v3M5 5.5l2 2M19 5.5l-2 2M3 12.5h2.5M18.5 12.5H21"/>',
    rec: '<circle ' + F + ' cx="12" cy="12" r="7" style="color:#d6336c"/>',
    check: '<path ' + S + ' stroke-width="3" d="M4.5 12.5l5 5 10-11"/>',
    cap: '<path ' + F + ' d="M12 4L1.5 9 12 14l10.5-5z"/><path ' + S + ' d="M6 11.2v4.3c3.5 2.8 8.5 2.8 12 0v-4.3M21 9.5v5"/>',
    party: '<path ' + F + ' d="M4 20l4.5-12 7.5 7.5z"/><path ' + S + ' d="M13 4.5c.5 1.5-.5 2.5-1 3M17 7c1.5-.3 2.5.6 2.8 1.8M15.5 3v1.5M20.5 11.5H19M18.5 3.8l-1 1"/>',
    tree: '<path ' + F + ' d="M12 2.5L6.5 9.5h3L5.5 15h4.5l-3 4.5h10L14 15h4.5l-4-5.5h3z"/><rect ' + F + ' x="10.8" y="19.5" width="2.4" height="2.5"/>',
    bulb: '<path ' + S + ' d="M9 17.5h6M9.5 20.5h5M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.3 1 2.1v1.5h5V16c0-.8.4-1.6 1-2.1A6 6 0 0 0 12 3z"/>',
    lock: '<rect ' + S + ' x="5" y="10.5" width="14" height="10" rx="2"/><path ' + S + ' d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/>',
    home: '<path ' + S + ' d="M3.5 11L12 4l8.5 7M6 9.5V20h12V9.5M10 20v-5.5h4V20"/>',
    loop: '<path ' + S + ' d="M17 4.5l2.5 2.5L17 9.5M19.5 7H8a4 4 0 0 0-4 4M7 19.5L4.5 17 7 14.5M4.5 17H16a4 4 0 0 0 4-4"/>',
    retry: '<path ' + S + ' d="M19.5 12a7.5 7.5 0 1 1-2.3-5.4M19.5 4v4.5H15"/>',
    timer: '<circle ' + S + ' cx="12" cy="13.5" r="7.5"/><path ' + S + ' d="M12 13.5V9.5M9.5 2.5h5M12 2.5V6"/>',
    target: '<circle ' + S + ' cx="12" cy="12" r="9"/><circle ' + S + ' cx="12" cy="12" r="5"/><circle ' + F + ' cx="12" cy="12" r="1.8"/>',
    eye: '<path ' + S + ' d="M2 12s3.5-6.5 10-6.5S22 12 22 12s-3.5 6.5-10 6.5S2 12 2 12z"/><circle ' + F + ' cx="12" cy="12" r="3"/>',
    hush: '<path ' + S + ' stroke-width="2.4" d="M9.5 3.5l4.5 5-3.5 4 4 5c-2.5-1-4.5 0-4 2.5"/>',
    star: '<path ' + F + ' d="M12 2.2l2.9 6.3 6.9.7-5.2 4.6 1.5 6.8L12 17.1 5.9 20.6l1.5-6.8L2.2 9.2l6.9-.7z"/>',
    sad: '<circle ' + S + ' cx="12" cy="12" r="9"/><circle ' + F + ' cx="9" cy="10" r="1.2"/><circle ' + F + ' cx="15" cy="10" r="1.2"/><path ' + S + ' d="M8.5 16.5c2-1.5 5-1.5 7 0"/>',
    ok: '<circle ' + S + ' cx="12" cy="12" r="9"/><circle ' + F + ' cx="9" cy="10" r="1.2"/><circle ' + F + ' cx="15" cy="10" r="1.2"/><path ' + S + ' d="M8.5 14.5c2 1.8 5 1.8 7 0"/>',
    happy: '<circle ' + S + ' cx="12" cy="12" r="9"/><circle ' + F + ' cx="9" cy="9.5" r="1.2"/><circle ' + F + ' cx="15" cy="9.5" r="1.2"/><path ' + F + ' d="M7.5 13h9a4.5 4.5 0 0 1-9 0z"/>',
    mic: '<rect ' + S + ' x="9" y="3" width="6" height="11" rx="3"/><path ' + S + ' d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3"/>',
    keyboard: '<rect ' + S + ' x="2.5" y="6" width="19" height="12" rx="2"/><path ' + S + ' d="M6 10h.01M9.5 10h.01M13 10h.01M16.5 10h.01M7.5 14h9"/>',
    belt: '<path ' + S + ' d="M2.5 10h19v4h-19z"/><path ' + F + ' d="M10 8.5h4v7h-4z"/><path ' + S + ' d="M10.5 15.5L8 21M13.5 15.5L16 21"/>',
    compass: '<circle ' + S + ' cx="12" cy="12" r="9"/><path ' + F + ' d="M15.5 8.5L13 13l-4.5 2.5L11 11z"/>',
    why: '<circle ' + S + ' cx="12" cy="12" r="9"/><path ' + S + ' d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .9-1 1.7v.5"/><circle ' + F + ' cx="12" cy="16.8" r="1.1"/>',
    handR: '<path ' + S + ' d="M8 20.5c-2.5-1.5-4-4-4-7V9.5a1.5 1.5 0 0 1 3 0V12M7 11V5a1.5 1.5 0 0 1 3 0v5.5M10 10V3.8a1.5 1.5 0 0 1 3 0V10.5M13 10.5V5a1.5 1.5 0 0 1 3 0v8c0 3.5-1.5 6-4 7.5"/>',
    handL: '<g transform="matrix(-1 0 0 1 24 0)"><path ' + S + ' d="M8 20.5c-2.5-1.5-4-4-4-7V9.5a1.5 1.5 0 0 1 3 0V12M7 11V5a1.5 1.5 0 0 1 3 0v5.5M10 10V3.8a1.5 1.5 0 0 1 3 0V10.5M13 10.5V5a1.5 1.5 0 0 1 3 0v8c0 3.5-1.5 6-4 7.5"/></g>',
    up: '<path ' + S + ' stroke-width="2.6" d="M12 20V5M6 10.5L12 4.5l6 6"/>',
    down: '<path ' + S + ' stroke-width="2.6" d="M12 4v15M6 13.5l6 6 6-6"/>',
    upright: '<path ' + S + ' stroke-width="2.6" d="M6 18L18 6M9 6h9v9"/>',
    downright: '<path ' + S + ' stroke-width="2.6" d="M6 6l12 12M18 9v9H9"/>',
    note: '<circle ' + F + ' cx="8" cy="17" r="3"/><path ' + S + ' stroke-width="2.4" d="M10.8 17V4.5c2 1.5 5 2 6.5 4.5"/>',
    notes: '<circle ' + F + ' cx="6.5" cy="17.5" r="2.6"/><circle ' + F + ' cx="16.5" cy="15.5" r="2.6"/><path ' + S + ' stroke-width="2.2" d="M9 17.5V6l10-2v11.5M9 9.5l10-2"/>',
    map: '<path ' + S + ' d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2zM9 4v14M15 6v14"/>',
    spider: '<circle ' + F + ' cx="12" cy="13" r="3.6"/><circle ' + F + ' cx="12" cy="8" r="2.2"/><path ' + S + ' d="M8.6 11.5L4 9M8.5 13.5H3.5M8.8 15.5l-4 3.5M15.4 11.5L20 9M15.5 13.5h5M15.2 15.5l4 3.5"/>',
    bell: '<path ' + S + ' d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15zM10 20.5a2 2 0 0 0 4 0"/>',
    abc: '<path ' + S + ' d="M3 18l4-11 4 11M4.5 14h5M14 18V8h3.2a2.4 2.4 0 0 1 0 4.8H14M14 12.8h3.6a2.6 2.6 0 0 1 0 5.2H14"/>',
    sparkle: '<path ' + F + ' d="M12 2l2.2 7.8L22 12l-7.8 2.2L12 22l-2.2-7.8L2 12l7.8-2.2z"/>',
    pine: '<path ' + F + ' d="M12 2.5l-6 9h3.5L5 18h14l-4.5-6.5H18z"/><rect ' + F + ' x="10.8" y="18" width="2.4" height="3.5"/>',
    owl: '<circle ' + S + ' cx="8.5" cy="10.5" r="3"/><circle ' + S + ' cx="15.5" cy="10.5" r="3"/><path ' + S + ' d="M5 6.5l2 1M19 6.5l-2 1M12 13l-1 2h2zM6 15c1 4 3 6 6 6s5-2 6-6"/>',
    gem: '<path ' + F + ' d="M12 2.5l5.5 5v9L12 21.5l-5.5-5v-9z"/>',
    pencil: '<path ' + S + ' d="M4 20l1.2-4.6L16 4.6a2 2 0 0 1 2.8 0l.6.6a2 2 0 0 1 0 2.8L8.6 18.8zM14 6.6l3.4 3.4"/>',
    guitar: '<path ' + S + ' d="M14 10l6-6M18 2.5l3.5 3.5M9.5 9.5c-2-1-4.5-.3-5.6 1.5-1.3 2.2-.6 3.6.6 4.5-1 .9-1.8 2.8-.4 4.3s3.4.6 4.3-.4c.9 1.2 2.3 1.9 4.5.6 1.8-1.1 2.5-3.6 1.5-5.6"/><circle ' + F + ' cx="10" cy="14" r="1.6"/>',
    cart: '<path ' + S + ' d="M3 4h2.5l2.2 10.5h10.6L20.5 7H7"/><circle ' + F + ' cx="9.5" cy="19" r="1.6"/><circle ' + F + ' cx="17" cy="19" r="1.6"/>',
    back: '<path ' + S + ' stroke-width="2.6" d="M19 12H5M11 5l-7 7 7 7"/>',
    coin: '<circle ' + S + ' cx="12" cy="12" r="8.5"/><circle ' + S + ' cx="12" cy="12" r="5"/>',
    dots: '<circle ' + F + ' cx="5" cy="12" r="2.2"/><circle ' + F + ' cx="12" cy="12" r="2.2"/><circle ' + F + ' cx="19" cy="12" r="2.2"/>',
    usb: '<path ' + S + ' d="M12 3v15M12 3l-2 3h4zM12 13l-4-2.5V8M12 15.5l4-2.5v-2.5"/><circle ' + F + ' cx="12" cy="19.5" r="2"/><rect ' + F + ' x="6.8" y="6.5" width="2.4" height="2"/><circle ' + F + ' cx="16" cy="9.5" r="1.3"/>',

    scroll: '<path ' + S + ' d="M6 4h11a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V4zM6 4a2 2 0 0 0-2 2v2h2M10 9h6M10 13h6"/>',
    game: '<rect ' + S + ' x="2.5" y="7" width="19" height="11" rx="5.5"/><path ' + S + ' d="M7.5 10.5v4M5.5 12.5h4"/><circle ' + F + ' cx="15.5" cy="11.5" r="1.2"/><circle ' + F + ' cx="18" cy="13.5" r="1.2"/>',
    sign: '<rect ' + S + ' x="3.5" y="4.5" width="17" height="9" rx="1.5"/><path ' + S + ' d="M12 13.5V21M8 21h8M7 9h10"/>',
    bricks: '<rect ' + S + ' x="3" y="5" width="18" height="14" rx="1.5"/><path ' + S + ' d="M3 9.7h18M3 14.3h18M9 5v4.7M15 9.7v4.6M9 14.3V19"/>',
    headphones: '<path ' + S + ' d="M4 15v-3a8 8 0 0 1 16 0v3"/><rect ' + S + ' x="3" y="14" width="4.5" height="6.5" rx="1.5"/><rect ' + S + ' x="16.5" y="14" width="4.5" height="6.5" rx="1.5"/>',
    folder: '<path ' + S + ' d="M3 7.5a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2V18a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
    puzzle: '<path ' + S + ' d="M5 9h3.5a2 2 0 1 1 4 0H16v3.5a2 2 0 1 1 0 4V20H5v-3.5a2 2 0 1 0 0-4z"/>',
    bee: '<ellipse ' + S + ' cx="12" cy="14" rx="5" ry="6"/><path ' + S + ' d="M7.2 12.5h9.6M7.4 16h9.2M10 8.5c-2-3-5-3-6-1.5S6 11 9 10M14 8.5c2-3 5-3 6-1.5s-2 4-5 3"/>',
    temple: '<path ' + S + ' d="M3 9.5L12 4l9 5.5M5 9.5h14M6.5 9.5V18M10 9.5V18M14 9.5V18M17.5 9.5V18M3.5 20.5h17M4.5 18h15"/>',
    swords: '<path ' + S + ' d="M4 4l10 10M4 4h3.5M4 4v3.5M20 4L10 14M20 4h-3.5M20 4v3.5M8.5 15.5l-3 3M15.5 15.5l3 3M7 13l4 4M17 13l-4 4"/>',
    trophy: '<path ' + S + ' d="M7.5 4h9v5a4.5 4.5 0 0 1-9 0zM7.5 6H4.5a3 3 0 0 0 3 4M16.5 6h3a3 3 0 0 1-3 4M12 13.5V17M9.5 17h5v3.5h-5z"/>',
    hammer: '<path ' + S + ' d="M14 4l6 6-2.5 2.5-6-6zM12.5 7.5L4 16l4 4 8.5-8.5"/>',
    runner: '<circle ' + F + ' cx="14.5" cy="4.5" r="2"/><path ' + S + ' d="M10 21l2.5-6 3 2.5V21M12.5 15l1-5.5 3.5 3h3M13.5 9.5L9 8l-3 3"/>',
    school: '<path ' + S + ' d="M3 10l9-5.5L21 10M5 9v10.5h14V9M9.5 19.5v-5h5v5M12 4.5V2"/>',
    page: '<path ' + S + ' d="M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6"/>',
    notebook: '<rect ' + S + ' x="5" y="3" width="14" height="18" rx="2"/><path ' + S + ' d="M9 3v18M12 8h4M12 12h4"/>',
    info: '<circle ' + S + ' cx="12" cy="12" r="9"/><path ' + S + ' d="M12 11v6M12 7.5v.5"/>',
    box: '<rect ' + S + ' x="5" y="5" width="14" height="14" rx="2.5"/>',
    checkbox: '<rect ' + S + ' x="4" y="4" width="16" height="16" rx="3"/><path ' + S + ' stroke-width="3" d="M8 12.5l3 3 5.5-6.5"/>',
    globe: '<circle ' + S + ' cx="12" cy="12" r="9"/><path ' + S + ' d="M3 12h18M12 3c3 3.5 3 14.5 0 18M12 3c-3 3.5-3 14.5 0 18"/>',
    speech: '<path ' + S + ' d="M4 5h16v11H9l-5 4z"/>',
    fire: '<path ' + S + ' d="M12 3c1 4 5 5.5 5 10a5 5 0 0 1-10 0c0-2.5 1.5-4 2.5-5 .3 1.5 1 2.5 2 3 0-3 .5-5.5.5-8z"/>',
    warn: '<path ' + S + ' d="M12 4L2.5 20h19zM12 10v4.5M12 17.5v.5"/>',
    question: '<circle ' + S + ' cx="12" cy="12" r="9"/><path ' + S + ' d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .9-1 1.7M12 16.8v.4"/>',
    printer: '<path ' + S + ' d="M7 9V3.5h10V9M7 17H4.5V9.5h15V17H17M7 14h10v6.5H7z"/>',
    swirl: '<path ' + S + ' d="M12 12a2 2 0 1 1 2 2 4 4 0 1 1-4-4 6 6 0 1 1-6 6"/>',
    mute: '<path ' + F + ' d="M3.5 9.5h4l5-4v13l-5-4h-4z"/><path ' + S + ' d="M16 9.5l5 5M21 9.5l-5 5"/>',
    belloff: '<path ' + S + ' d="M6 16v-5a6 6 0 0 1 10.5-4M18 11v5l1.5 2H6M10 20.5h4M4 4l16 16"/>',
    person: '<circle ' + S + ' cx="12" cy="8" r="4"/><path ' + S + ' d="M4.5 20.5a7.5 7.5 0 0 1 15 0"/>',
    memo: '<path ' + S + ' d="M5 3.5h10l4 4v13H5zM8 11h8M8 15h5"/>',
    tag: '<path ' + S + ' d="M3.5 12V4h8l9 9-8 8z"/><circle ' + F + ' cx="8" cy="8.5" r="1.4"/>',
    chart: '<path ' + S + ' d="M4 20.5h16M7 17v-5M12 17V7M17 17v-8"/>',
    close: '<path ' + S + ' stroke-width="2.6" d="M6 6l12 12M18 6L6 18"/>',
    child: '<circle ' + S + ' cx="12" cy="7" r="3.2"/><path ' + S + ' d="M6.5 21v-4.5a5.5 5.5 0 0 1 11 0V21M9 14.5l-3-2M15 14.5l3-2"/>',
    undo: '<path ' + S + ' d="M9 7L4.5 11.5 9 16M5 11.5h9.5a5 5 0 0 1 0 10H12"/>',
  };
  MQ.ICONS = I;
  /** an inline SVG icon element (inherits the text color and size) */
  MQ.ico = function (name, cls) {
    var s = document.createElement('span'); s.className = 'ico' + (cls ? ' ' + cls : ''); s.setAttribute('aria-hidden', 'true');
    s.innerHTML = '<svg viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">' + (I[name] || I.note) + '</svg>';
    return s;
  };
  var MAP = {
    '▶': 'play', '◀': 'prev', '■': 'stop', '🔊': 'speaker', '⚙': 'gear', '📖': 'book', '🎼': 'score', '🎹': 'piano', '🪈': 'recorder',
    '🥁': 'metronome', '👏': 'clap', '⏺': 'rec', '✔': 'check', '✓': 'check', '🎓': 'cap', '🎉': 'party', '🎄': 'tree', '🧠': 'bulb', '💡': 'bulb',
    '🔒': 'lock', '🏠': 'home', '🔁': 'loop', '↻': 'retry', '⏱': 'timer', '🎯': 'target', '👀': 'eye', '🤫': 'hush', '⭐': 'star', '★': 'star',
    '😕': 'sad', '🙂': 'ok', '😃': 'happy', '🎤': 'mic', '⌨': 'keyboard', '🥋': 'belt', '🧭': 'compass', '🤔': 'why', '🫱': 'handR', '🫲': 'handL',
    '⬆': 'up', '⬇': 'down', '↗': 'upright', '↘': 'downright', '🎵': 'note', '🎶': 'notes', '♪': 'note', '🗺': 'map', '🕷': 'spider', '🔔': 'bell',
    '🔤': 'abc', '✨': 'sparkle', '🌲': 'pine', '🦉': 'owl', '💎': 'gem', '🔌': 'usb', '⏸': 'stop', '✏': 'pencil', '🎸': 'guitar', '🛒': 'cart', '⋯': 'dots', '←': 'back', '♩': 'note', '🪙': 'coin',
    '📜': 'scroll', '🎮': 'game', '🪧': 'sign', '🧱': 'bricks', '🎧': 'headphones', '🗂': 'folder', '🧩': 'puzzle', '🐝': 'bee', '🏯': 'temple', '⚔': 'swords', '🏆': 'trophy', '🔨': 'hammer', '🏃': 'runner', '🏫': 'school', '📄': 'page', '📓': 'notebook',
    '📊': 'chart', '✍': 'pencil', '✕': 'close', '🧒': 'child', '↩': 'undo', 'ℹ': 'info', '◻': 'box', '✅': 'checkbox', '🌍': 'globe', '💬': 'speech', '🔥': 'fire', '⚠': 'warn', '❔': 'question', '🖨': 'printer', '🌀': 'swirl', '🔇': 'mute', '🔕': 'belloff', '👤': 'person', '📝': 'memo', '🏷': 'tag',
  };
  MQ.ICON_MAP = MAP;
  var keys = Object.keys(MAP).sort(function (a, b) { return b.length - a.length; });
  var RX = new RegExp('(' + keys.map(function (k) { return k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }).join('|') + ')\\uFE0F?', 'g');
  var TEST = new RegExp(RX.source);
  var ACC = /[\u266F\u266D\u266E]/;
  function accs(root) { // ♯ ♭ ♮ in words get the music font and a lift, so "F♯" reads well everywhere (text stays text)
    var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null), list = [], n;
    while ((n = walker.nextNode())) { var p = n.parentNode; if (!p || !ACC.test(n.nodeValue) || (p.classList && p.classList.contains('acc')) || (p.closest && (p.closest('svg') || p.closest('.fw-root') || p.closest('textarea')))) continue; list.push(n); }
    list.forEach(function (t) {
      var frag = document.createDocumentFragment(), parts = t.nodeValue.split(/([\u266F\u266D\u266E])/);
      parts.forEach(function (x) { if (!x) return; if (ACC.test(x)) { var s = document.createElement('span'); s.className = 'acc'; s.textContent = x; frag.appendChild(s); } else frag.appendChild(document.createTextNode(x)); });
      t.parentNode.replaceChild(frag, t);
    });
  }
  function convert(root) {
    if (!root) return;
    accs(root);
    var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null), list = [], n;
    while ((n = walker.nextNode())) {
      var p = n.parentNode;
      if (!p || !TEST.test(n.nodeValue)) continue;
      if (p.closest && (p.closest('svg') || p.closest('.fw-root') || p.closest('.tb-wallet') || p.closest('textarea') || p.closest('[data-noico]') || p.closest('.gamestage') || p.closest('.osk'))) continue;
      list.push(n);
    }
    list.forEach(function (t) {
      var frag = document.createDocumentFragment(), s = t.nodeValue, last = 0, m;
      RX.lastIndex = 0;
      while ((m = RX.exec(s))) {
        if (m.index > last) frag.appendChild(document.createTextNode(s.slice(last, m.index)));
        frag.appendChild(MQ.ico(MAP[m[1]]));
        last = m.index + m[0].length;
      }
      if (last < s.length) frag.appendChild(document.createTextNode(s.slice(last)));
      t.parentNode.replaceChild(frag, t);
    });
  }
  MQ.iconize = convert;
  var pending = false;
  function schedule() { if (pending) return; pending = true; (window.requestAnimationFrame || setTimeout)(function () { pending = false; convert(document.getElementById('screen')); Array.prototype.forEach.call(document.querySelectorAll('.modal, .findtoast, .toast, #topbar .tb-title, #topbar .tb-tokens'), convert); }); }
  MQ.iconsStart = function () {
    schedule();
    try { new MutationObserver(schedule).observe(document.body, { childList: true, subtree: true, characterData: true }); } catch (e) {}
  };
})();

/* 13-simple.js */
/* Grammar & Spelling Quest — the simple daily path (family simplification round).
   Home has three big buttons: Today (the daily path), Review (memory checks that are due + missed words) and Play
   (Grapplevine Speller, the one game). Tokens from learning time are the only reward.
   Everything here sits behind GQ.FEATURES.simple (on by default). The older screens stay in source but are hidden from
   his screens by the router guard below; set GQ.FEATURES.simple = false to bring them back. Nothing he earned or
   learned is deleted, and saved shard and gemcoin balances are never touched (the wallet converts them to tokens). */
(function () {
  'use strict';
  var GQ = window.GQ, h = GQ.h, UI = GQ.ui, D = GQ.data, L = GQ.learn, SL = GQ.lists, W = GQ.wallet, GR = GQ.grammar;
  var F = (GQ.FEATURES = GQ.FEATURES || {});
  if (F.simple === undefined) F.simple = true;
  // earning flags: shards, gemcoins and Secret Treasures stop (his saved balances stay as they are)
  if (F.shards === undefined) F.shards = !F.simple;
  if (F.gemcoins === undefined) F.gemcoins = !F.simple;
  if (F.secrets === undefined) F.secrets = !F.simple;
  GQ.simple = function () { return !!F.simple; };
  if (!F.simple) return;

  // ---------- 1. what his screens can open ----------
  // dropped from his screens (code kept): the old doors and menus, Spelling Bee, dictionary skills, quick writes, the
  // other games, temple bosses, treasure/market, the level chooser, settings and about (both now in the grown-ups corner)
  GQ.DROPPED = { spelling: 1, grammar: 1, games: 1, more: 1, lists: 1, bee: 1, dictionary: 1, write: 1, mywriting: 1, level: 1, mytime: 1, treasure: 1,
    market: 1, bosses: 1, boss: 1, settings: 1, about: 1, skill: 1, practice: 1, session: 1, warmup: 1 };
  GQ.CORNER_ONLY = { paper: 1, printtest: 1, gpstats: 1 };
  GQ.GAMES_ON = { grapplevine: 1 };
  GQ.DEEP = { home: 1, today: 1, review: 1, play: 1 };
  function cornerOpen() { return GQ.isGrownup() || !!(GQ.parent && Date.now() < GQ.parent.unlockedUntil); }
  var go0 = GQ.go;
  GQ.go = function (name, params, opts) {
    params = params || {};
    if (GQ.DROPPED[name]) { GQ.blocked = (GQ.blocked || 0) + 1; name = name === 'session' ? 'today' : 'home'; params = {}; }
    else if (name === 'game' && params.id && !GQ.GAMES_ON[params.id]) { GQ.blocked = (GQ.blocked || 0) + 1; name = 'play'; params = {}; }
    else if (GQ.CORNER_ONLY[name] && !cornerOpen()) { GQ.blocked = (GQ.blocked || 0) + 1; name = 'home'; params = {}; }
    return go0.call(GQ, name, params, opts);
  };

  // ---------- 2. tokens are the only reward ----------
  var once0 = W.once, gemcoin0 = W.gemcoin, secret0 = W.secret;
  W.once = function (onceId, shards, label) { if (F.shards) return once0(onceId, shards, label); W.last = { paid: 0, banked: 0, reason: 'tokens-only' }; return 0; };
  W.gemcoin = function (itemId, n) { return F.gemcoins ? gemcoin0(itemId, n) : 0; };
  W.secret = function (id) { return F.secrets ? secret0(id) : false; };
  W.retryPending = function () { return 0; }; // shards waiting from before stay recorded; nothing new is paid
  W.rewardLine = function () { return null; };
  W.applyEquipped = function () {}; // no cosmetics on his screens
  /** learning time counts; Play counts only after today's path is done; the demo and the grown-up never count */
  W.isLearning = function () { var c = GQ.current(); if (!c || W.demo || GQ.isGrownup()) return false; if (c.play) return PT.doneToday(); return !!c.learning; };
  /** the top bar's token count (the wallet's own tokens-only counter replaces it when the module offers one) */
  W.tokens = function () { var f = W.FW(); try { return f && f.tokens ? f.tokens() : null; } catch (e) { return null; } };
  var counterApi = null;
  W.mountCounter = function (el) {
    var f = W.FW();
    if (f && f.TOKENS_ONLY && typeof f.mountCounter === 'function') { // wallet 1.5: "🎁 🪙 N", opens his rewards
      if (counterApi && counterApi.skin !== W.skin()) { try { counterApi.api.destroy(); } catch (e) {} counterApi = null; }
      if (!counterApi) { var holder = h('span.tb-counter', { 'data-testid': 'tokens' }); try { counterApi = { skin: W.skin(), holder: holder, api: f.mountCounter(holder, { app: W.APP, skin: W.skin(), onOpen: function () { GQ.audio.sfx('select'); GQ.go('tokens'); } }) }; } catch (e) { GQ.logError(e); counterApi = null; } }
      if (counterApi) { el.appendChild(counterApi.holder); try { counterApi.api.update(); } catch (e) {} return; }
    }
    var t = W.tokens(), n = t ? t.balance : 0;
    el.appendChild(h('span.tb-tokens', { 'data-testid': 'tokens', role: 'img', 'aria-label': n + (n === 1 ? ' token' : ' tokens'), title: 'Tokens' }, [h('span.tk-ico', '🪙'), h('b', String(n))]));
  };
  /** his tokens and the grown-up's reward list (wallet 1.5's tokens-only wallet; older wallets: not shown) */
  GQ.screens.tokens = function () {
    var f = W.FW(), host = h('div.wallethost');
    if (!f || !f.TOKENS_ONLY || GQ.isGrownup()) { GQ.blocked = (GQ.blocked || 0) + 1; return GQ.screens.home(); }
    var el = h('div.card.wide.tokenscard', [host]);
    return { el: el, title: 'My tokens', bg: 'treasure', music: null, learning: false, mounted: function () { try { f.mountWallet(host, { app: W.APP, skin: W.skin(), pinCheck: W.pinCheck }); } catch (e) { GQ.logError(e); } } };
  };
  GQ.DEEP.tokens = 1;
  // a grown-up's reset keeps a copy of his progress first (one archive slot), so nothing is ever lost by accident
  var reset0 = GQ.resetProgress;
  GQ.resetProgress = function () { try { if (!GQ.viewOnly()) GQ.store.set(GQ.KEYS.archive, { v: 1, at: new Date().toISOString(), progress: GQ.P }); } catch (e) { GQ.logError(e); } reset0(); };

  // ---------- 3. the daily path ----------
  var PT = (GQ.path = {});
  PT.MINUTES = 15;
  PT.state = function () {
    var P = GQ.P, s = P.path || (P.path = { v: 1, days: {} });
    if (s.day !== GQ.today()) { s.day = GQ.today(); s.steps = {}; s.plan = null; }
    s.days = s.days || {}; s.steps = s.steps || {};
    return s;
  };
  PT.doneToday = function () { var s = GQ.P && GQ.P.path; return !!(s && s.day === GQ.today() && s.steps && s.steps.done); };
  /** today's spelling step, by weekday: Monday pretest, Tuesday–Thursday practice of the missed words, Friday posttest
   *  (catch-up on any day: the pretest first; a posttest once he practiced at least one day; never two tests in a day) */
  PT.spellKind = function (list) {
    if (!list) return { kind: 'none', why: 'nolist' };
    if (SL.isGraduated(list.id)) return { kind: 'none', why: 'graduated' };
    var r = SL.peek(list.id) || {}, today = GQ.today(), dow = new Date().getDay();
    if (!r.pre) return { kind: 'pretest' };
    var lastTest = GQ.localDay(r.pre.at);
    if (r.post && r.post.at && GQ.localDay(r.post.at) > lastTest) lastTest = GQ.localDay(r.post.at);
    if (lastTest >= today) return { kind: 'practice' };
    var practiced = (r.practiceDays || []).filter(function (d) { return d > lastTest && d < today; }).length;
    if (practiced >= 1 && (dow === 5 || dow === 6 || dow === 0)) return { kind: 'posttest' };
    if (practiced >= 3) return { kind: 'posttest' };
    return { kind: 'practice' };
  };
  /** the words to practice: the ones he missed on his last test of this list */
  PT.practiceWords = function (list) {
    var r = SL.peek(list.id) || {}, missed = (r.post && r.pre && r.post.at > r.pre.at ? r.post.missed : r.pre && r.pre.missed) || [];
    var ws = list.words.filter(function (e) { return missed.indexOf(e.w) >= 0; });
    if (!ws.length) ws = list.words.slice().sort(function (a, b) { return ((SL.word(a.w) || {}).b || 0) - ((SL.word(b.w) || {}).b || 0); }).slice(0, 5);
    return ws.slice(0, 8);
  };
  PT.plan = function () {
    var s = PT.state();
    if (!s.plan) {
      var list = SL.current(), sk = PT.spellKind(list), skill = L.nextSkill();
      s.plan = { list: list ? list.id : null, spell: sk.kind, why: sk.why || null, skill: skill ? skill.id : null, act: GQ.daysBetween('2026-01-04', GQ.today()) % 2 ? 'build' : 'lcwc' };
      GQ.save();
    }
    return s.plan;
  };
  PT.SPELL_LABEL = { pretest: 'Spelling pretest', practice: 'Practice your missed words', posttest: 'Spelling posttest', none: 'Spelling' };
  PT.steps = function () {
    var pl = PT.plan(), skill = pl.skill && D.skill(pl.skill), gstep = skill ? L.next(skill.id).step : null;
    var gl = !skill ? 'Grammar' : gstep === 'pre' ? 'Grammar: quick check' : gstep === 'check' ? 'Grammar: the 5-question check' : gstep === 'reteach' ? 'Grammar: another way' : 'Grammar mini-lesson';
    return [
      { id: 'warm', icon: '🔁', label: 'Warm-up', sub: 'Your missed words' },
      { id: 'spell', icon: '🔤', label: PT.SPELL_LABEL[pl.spell] || 'Spelling', sub: pl.spell === 'none' ? 'This week\u2019s list is done' : D.plainTitle(D.list(pl.list) || SL.current()) },
      { id: 'grammar', icon: '🪧', label: gl, sub: skill ? skill.title : 'All grammar done!' },
    ];
  };
  PT.next = function () { var s = PT.state(); return PT.steps().filter(function (x) { return !s.steps[x.id]; })[0] || null; };
  PT.complete = function (id) {
    var s = PT.state(); if (s.steps[id]) return;
    s.steps[id] = new Date().toISOString();
    if (id === 'spell' && s.plan && s.plan.spell === 'practice' && s.plan.list && D.list(s.plan.list)) {
      var r = SL.rec(s.plan.list); r.practiceDays = r.practiceDays || []; if (r.practiceDays.indexOf(GQ.today()) < 0) r.practiceDays.push(GQ.today());
      if (r.practiceDays.length > 30) r.practiceDays = r.practiceDays.slice(-30);
    }
    if (!PT.next()) { s.steps.done = new Date().toISOString(); s.days[GQ.today()] = { done: true }; var k = Object.keys(s.days).sort(); if (k.length > 90) delete s.days[k[0]]; }
    GQ.save();
  };
  /** start a step of the path; its screens come back here when they finish */
  PT.start = function (id) {
    var pl = PT.plan(); SE.active = id;
    if (id === 'warm') { GQ.go('warm'); return; }
    if (id === 'spell') {
      var list = D.list(pl.list) || SL.current();
      if (!list || pl.spell === 'none') { PT.complete('spell'); SE.active = false; GQ.toast('✔ Spelling: this week\u2019s list is done!'); GQ.refresh(); return; }
      if (pl.spell === 'pretest') GQ.go('stest', { id: list.id, kind: 'pre' });
      else if (pl.spell === 'posttest') GQ.go('stest', { id: list.id, kind: 'post' });
      else GQ.go('study', { id: list.id, act: pl.act, words: PT.practiceWords(list).map(function (e) { return e.w; }), title: 'Practice your missed words' });
      return;
    }
    if (id === 'grammar') {
      var skill = pl.skill && D.skill(pl.skill);
      if (!skill || L.isGraduated(skill.id)) { var nx = L.nextSkill(); skill = nx; pl.skill = nx ? nx.id : null; GQ.save(); }
      if (!skill) { PT.complete('grammar'); SE.active = false; GQ.refresh(); return; }
      GR.open(skill.id);
    }
  };

  // GQ.session: the hooks older screens call (mark / returnTo / active) now feed the path
  var SE = (GQ.session = { active: false });
  SE.mark = function () {}; // steps complete when their screen hands back to the path
  SE.done = function (id) { return !!PT.state().steps[id]; };
  SE.allDone = PT.doneToday;
  SE.returnTo = function () { if (!SE.active) return null; var step = SE.active; return function () { SE.active = false; PT.complete(step); GQ.go('today', {}, { replace: true }); }; };
  SE.continueInfo = function () { return null; };

  // short story beats that open Today (names follow the look; at most 12 words a line)
  PT.BEATS = [
    ['fernlyn', 'The wind blew the signs around {village}!', 'Let\u2019s fix some words today.'],
    ['vespera', 'A messenger needs a sharp speller.', 'Are you ready, {hero}?'],
    ['boulderon', 'Strong words make strong heroes!', 'Let\u2019s train your words today.'],
    ['glimmer', 'Psst, over here! New words are hiding in {forest}.', 'Let\u2019s find them together.'],
    ['auralis', 'The castle library needs your help.', 'Every word you learn is a key.'],
    ['owl', 'Hoo! A wise hero practices a little every day.', 'Today is your day.'],
    ['cloverly', 'The signs at {ranch} are all mixed up!', 'Can you help me fix them?'],
    ['marinelle', 'Words are floating down to {lake}!', 'Catch them with me.'],
  ];
  PT.beat = function () { return PT.BEATS[GQ.daysBetween('2026-01-04', GQ.today()) % PT.BEATS.length]; };

  // ---------- 4. screens ----------
  var homeTile = function (key, icon, label, sub, onClick, cls) {
    return h('button.tile.bigtile' + (cls ? '.' + cls : ''), { 'data-key': key, onclick: function () { GQ.audio.sfx('select'); GQ.audio.unlock(); onClick(); } }, [h('span.ticon', icon), h('span.tlabel', label), sub ? h('span.tsub', sub) : null]);
  };
  PT.reviewCount = function () {
    var mem = L.dueMemChecks().length, words = GQ.uniq(SL.dueWords(50).concat(SL.missed())).length;
    return { mem: mem, words: words, total: mem + words };
  };
  GQ.screens.home = function () {
    if (!GQ.P.nickname) return GQ.screens.welcome();
    SE.active = false;
    var nx = PT.next(), done = PT.doneToday(), rc = PT.reviewCount(), stepsN = PT.steps().length;
    var todaySub = done ? '✔ Done for today!' : nx && PT.state().steps.beat ? 'Next: ' + nx.label : 'About ' + PT.MINUTES + ' minutes';
    var reviewSub = rc.total ? (rc.mem ? rc.mem + ' memory ' + (rc.mem === 1 ? 'check' : 'checks') + (rc.words ? ' · ' : '') : '') + (rc.words ? rc.words + ' ' + (rc.words === 1 ? 'word' : 'words') : '') : 'All caught up';
    var fairy = GQ.art.img(GQ.art.portrait('glimmer'), 'home-glimmer', GQ.word('glimmer'));
    var el = h('div.home.home3', [
      h('div.home-hello', [fairy, h('div', [h('h1.display.small', 'Grammar & Spelling Quest'), h('p.say', GQ.isGrownup() ? 'Grown-up player: your own run. No rewards here.' : 'Hi, ' + GQ.P.nickname + '! Ready for today?')])]),
      h('div.bigtiles', [
        homeTile('today', done ? '✅' : '🗺', 'Today', todaySub, function () { GQ.go('today'); }, 'primary'),
        homeTile('review', '🧠', 'Review', reviewSub, function () { GQ.go('review'); }),
        homeTile('play', '🎯', 'Play', GQ.gamehost.title('grapplevine') + (done || GQ.isGrownup() ? '' : ' · counts after Today'), function () { GQ.go('play'); }),
      ]),
      h('div.nextup-home'),
    ]);
    UI.onKey(function (e, typing) { if (!typing && e.key === '?') { GQ.screens.shortcuts(); return true; } return false; });
    void stepsN;
    var nu = null;
    return { el: el, title: 'Grammar & Spelling Quest', bg: 'home', music: 'forest', learning: false,
      mounted: function () { var f = W.FW(), host = el.querySelector('.nextup-home'); if (f && typeof f.mountNextUp === 'function' && !GQ.isGrownup() && host) { try { nu = f.mountNextUp(host, { app: W.APP, skin: W.skin() }); } catch (e) { GQ.logError(e); } } },
      cleanup: function () { if (nu && nu.destroy) try { nu.destroy(); } catch (e) {} } };
  };

  /** Today: story beat → warm-up → spelling step → grammar mini-lesson → done */
  GQ.screens.today = function () {
    SE.active = false;
    var s = PT.state(), steps = PT.steps(), nx = PT.next();
    if (PT.doneToday() || !nx) return PT.doneScreen();
    if (!s.steps.beat) {
      var b = PT.beat();
      var card = h('div.card.center.beat', [h('span.chip', 'Today · about ' + PT.MINUTES + ' minutes'), UI.bubble(b[0], GQ.tok(b[1]) + ' ' + GQ.tok(b[2]), { autoRead: true, big: true }),
        h('div.beatmap', steps.map(function (x, i) { return h('span.beatstep', [h('b', String(i + 1)), ' ' + x.label]); })),
        h('div.actions', [h('button.btn.primary.big', { 'data-act': 'go', onclick: function () { s.steps.beat = new Date().toISOString(); GQ.save(); PT.start(steps[0].id); } }, '▶ Let\u2019s go')])]);
      return { el: card, title: 'Today', bg: 'session', music: 'forest', learning: false };
    }
    var dots = h('div.pathdots', steps.map(function (x) { var d = !!s.steps[x.id], now = nx && nx.id === x.id; return h('div.pathstep' + (d ? '.done' : now ? '.now' : ''), [h('span.pathico', d ? '✅' : x.icon), h('span.pathlabel', x.label), h('span.pathsub', d ? 'Done!' : x.sub || '')]); }));
    var el = h('div.card.center.pathcard', [h('h1.title', 'Today'), dots,
      h('div.actions', [h('button.btn.primary.big', { 'data-act': 'go', onclick: function () { PT.start(nx.id); } }, '▶ ' + nx.label), h('button.btn', { 'data-act': 'home', onclick: function () { GQ.home(); } }, '🏠 Home')])]);
    return { el: el, title: 'Today', bg: 'session', music: 'forest', learning: false };
  };
  /** the celebration that closes Today: tokens earned today and the wallet's "Next up" link */
  PT.doneScreen = function () {
    var t = W.tokens(), today = (t && t.today) || {}, rc = PT.reviewCount(), next = h('div.nextup'), f = W.FW();
    var hero = GQ.art.img(GQ.art.full('cheering'), 'done-hero');
    var lines = [GQ.isGrownup() ? 'Nice work! Grown-up play earns no tokens.' : (today.tokens != null ? 'Tokens today: ' + today.tokens + ' · ' + (today.minutes || 0) + ' learning minutes.' : 'Great learning today!'),
      GQ.isGrownup() ? '' : 'Play time counts toward tokens now.'];
    if (rc.mem) lines.push('🧠 ' + rc.mem + ' memory ' + (rc.mem === 1 ? 'check is' : 'checks are') + ' waiting in Review.');
    var el = h('div.card.center.donecard', [h('div.confetti', { 'aria-hidden': 'true' }), hero, h('h1.title', '🎉 Done for today!'), UI.lines(lines.filter(Boolean)), next,
      h('div.actions', [h('button.btn.primary.big', { 'data-act': 'home', onclick: function () { GQ.home(); } }, '🏠 Home')])]);
    GQ.audio.sfx('levelup');
    var nu = null;
    return { el: el, title: 'Done for today', bg: 'session', music: 'forest', learning: false,
      mounted: function () { if (f && typeof f.mountNextUp === 'function' && !GQ.isGrownup()) { try { nu = f.mountNextUp(next, { app: W.APP, skin: W.skin() }); } catch (e) { GQ.logError(e); } } },
      cleanup: function () { if (nu && nu.destroy) try { nu.destroy(); } catch (e) {} } };
  };

  /** the warm-up: missed words first, then words due today (about 2 minutes) */
  GQ.screens.warm = function () {
    var host = h('div.flowhost');
    var ws = GQ.uniq(SL.missed().concat(SL.dueWords(10))).map(SL.entryFor).filter(function (e) { return e && e.w; }).slice(0, 5);
    var kind = 'Warm-up';
    if (!ws.length) { var l = SL.current(); ws = l ? GQ.sample(l.words, 3) : []; }
    var items = ws.map(function (e) { return { id: 'w-warm-' + e.w, t: 'spell', entry: e, q: 'Warm-up: spell the word.' }; });
    UI.run(host, items, { mode: 'review', title: kind, lessonId: 'warmup', maxTries: 2 }).then(function (res) {
      res.forEach(function (r) { SL.recordWord(r.item.entry.w, r.right, null, 'review'); });
      GQ.save();
      var right = res.filter(function (r) { return r.right; }).length;
      host.innerHTML = '';
      host.appendChild(GR.resultCard({ title: 'Warm-up done!', right: right, total: res.length, pass: right >= Math.ceil(res.length * 0.6), lines: [right === res.length ? 'Your brain is warmed up!' : 'Missed words come back soon.'], onNext: SE.returnTo() || function () { GQ.home(); } }));
    });
    return { el: h('div.flow', host), title: 'Warm-up', bg: 'review', music: null, learning: true };
  };

  /** Review: memory checks that are due (+1 / +3 / +7 days) and his missed words, in one short mixed round */
  GQ.screens.review = function () {
    SE.active = false;
    var host = h('div.flowhost'), rc = PT.reviewCount();
    function start() {
      var items = [], src = [];
      L.dueMemChecks().slice(0, 3).forEach(function (d) {
        if (d.kind === 'skill') L.pickItems(d.id, 3, { level: 2 }).forEach(function (it) { items.push(it); src.push(d); });
        else { var l = D.list(d.id); if (l) GQ.sample(l.words, 3).forEach(function (e) { items.push({ id: 'w-mem-' + e.w, t: 'spell', entry: e, q: 'Memory check: spell the word.' }); src.push(d); }); }
      });
      GQ.uniq(SL.dueWords(8).concat(SL.missed())).slice(0, Math.max(3, 12 - items.length)).map(SL.entryFor).filter(function (e) { return e && e.w; })
        .forEach(function (e) { items.push({ id: 'w-rev-' + e.w, t: 'spell', entry: e, q: 'Review: spell the word.' }); src.push({ kind: 'word', w: e.w }); });
      var order = GQ.shuffle(items.map(function (_, i) { return i; }));
      var its = order.map(function (i) { return items[i]; }), srcs = order.map(function (i) { return src[i]; });
      UI.run(host, its, { mode: 'review', title: 'Review', lessonId: 'review', maxTries: 2 }).then(function (res) {
        var by = {};
        res.forEach(function (r, i) {
          var s = srcs[i];
          if (s.kind === 'skill' || s.kind === 'list') { var key = s.kind + ':' + s.id; (by[key] = by[key] || { s: s, res: [] }).res.push(s.kind === 'list' ? { w: r.item.entry.w, right: r.right, hints: r.hints } : r); }
          else SL.recordWord(s.w, r.right, null, 'review');
        });
        var lines = [];
        Object.keys(by).forEach(function (k) {
          var g = by[k], out = g.s.kind === 'skill' ? L.finishMem(g.s.id, g.s.k, g.res) : SL.finishMem(g.s.id, g.s.k, g.res);
          var t = g.s.kind === 'skill' ? D.skill(g.s.id).title : D.plainTitle(D.list(g.s.id));
          lines.push((out.mastered ? '⭐ Mastered: ' : out.pass ? '🧠 Remembered: ' : '🔁 Comes back tomorrow: ') + t);
        });
        GQ.save();
        var right = res.filter(function (r) { return r.right; }).length;
        host.innerHTML = '';
        host.appendChild(GR.resultCard({ title: 'Review done!', right: right, total: res.length, pass: right >= Math.ceil(res.length * 0.7), lines: lines.length ? lines.slice(0, 3) : ['Words you miss come back sooner.'], onNext: function () { GQ.home(); }, nextLabel: '🏠 Home' }));
      });
    }
    var parts = [];
    if (rc.mem) parts.push(rc.mem + ' memory ' + (rc.mem === 1 ? 'check' : 'checks'));
    if (rc.words) parts.push(rc.words + ' ' + (rc.words === 1 ? 'word' : 'words') + ' to practice');
    host.appendChild(h('div.card.center.reviewcard', [h('h1.title', '🧠 Review'), UI.bubble('owl', rc.total ? 'Waiting for you: ' + parts.join(' and ') + '.' : 'All caught up! Nothing is due today.', { autoRead: true }),
      h('div.actions', [rc.total ? h('button.btn.primary.big', { 'data-act': 'start', onclick: start }, '▶ Start review') : h('button.btn.primary.big', { 'data-act': 'home', onclick: function () { GQ.home(); } }, '🏠 Home')])]));
    return { el: h('div.flow', host), title: 'Review', bg: 'review', music: null, learning: true };
  };

  // the games show a star for each right word, never a gemcoin
  var STAR = 'data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill="#ffd34d" stroke="#a26b00" stroke-width="1.2" d="M12 2.6l2.8 6 6.5.7-4.9 4.4 1.4 6.4L12 16.9 6.2 20.1l1.4-6.4L2.7 9.3l6.5-.7z"/></svg>');
  var art0 = GQ.gamehost.art;
  GQ.gamehost.art = function (id) { var a = art0(id); a.gemcoin = STAR; return a; };

  /** Play: Grapplevine Speller with his words; play time counts toward tokens once today's path is done */
  GQ.screens.play = function () {
    SE.active = false;
    var spec = GQ.screens.game({ id: 'grapplevine' });
    spec.play = true; spec.learning = true;
    if (!PT.doneToday() && !GQ.isGrownup()) { var bar = spec.el && spec.el.querySelector('.gamebar'); if (bar) bar.appendChild(h('span.playnote', 'Play time counts after Today')); }
    return spec;
  };

  // first run: one placement check routes the level (Grade 4 by default); no level choices on his screens
  GQ.screens.placementAsk = function () {
    var el = h('div.card.center', [h('h1.title', 'A quick check first'), UI.bubble('owl', 'A few questions help me plan your path. About 5 minutes.', { autoRead: true }),
      h('div.actions', [h('button.btn.primary.big', { 'data-act': 'placement', onclick: function () { GQ.go('placement', {}, { replace: true }); } }, '▶ Start'), h('button.btn', { 'data-act': 'skip', onclick: function () { GQ.P.placement.done = true; GQ.P.placement.grade = GQ.P.placement.grade || 4; GQ.save(); GQ.home(); } }, 'Later')])]);
    return { el: el, title: 'Placement', bg: 'home', music: 'forest', learning: false };
  };

  // ---------- 5. the grown-ups corner gets everything else ----------
  var PA = GQ.parent;
  PA.TABS = [
    { id: 'week', label: 'School list' }, { id: 'mastery', label: 'Mastery' }, { id: 'words', label: 'Missed words' }, { id: 'print', label: 'Paper test' },
    { id: 'rewards', label: 'Rewards' }, { id: 'settings', label: 'Settings' }, { id: 'backup', label: 'Backup' },
  ];
  var settings0 = PA.render.settings;
  PA.render.settings = function (body, cleanup) {
    var s = GQ.P.settings;
    function set(k, v) { s[k] = v; GQ.save(); GQ.applyLook(); if (k === 'music') GQ.audio.bgm(v ? 'forest' : null); GQ.refresh(); }
    function row(title, kids) { return h('section.psec', [h('h2.subtitle', title)].concat(kids)); }
    function tgl(key, label, on, fn) { return h('button.btn' + (on ? '.primary' : ''), { 'data-act': key, 'aria-pressed': on ? 'true' : 'false', onclick: fn }, label); }
    body.appendChild(row('Look', [h('div.actions', GQ.sync.look() ? [h('p', GQ.sync.HUB_LINE)] : [tgl('look-oldrealm', 'Oldrealm', s.look !== 'grove', function () { set('look', 'oldrealm'); }), tgl('look-grove', 'Starlit Grove', s.look === 'grove', function () { set('look', 'grove'); })])]));
    body.appendChild(row('Reading font', [h('div.actions', [['standard', 'Standard'], ['legible', 'Easy-read'], ['dyslexic', 'OpenDyslexic']].map(function (f) { return tgl('font-' + f[0], f[1], (s.font || 'standard') === f[0], function () { set('font', f[0]); }); }))]));
    body.appendChild(row('Reading and sound', [h('div.actions', [
      tgl('readAloud', 'Read lessons aloud', !!s.readAloud, function () { set('readAloud', !s.readAloud); }),
      tgl('clips', 'Recorded voice', s.clips !== false, function () { set('clips', s.clips === false); }),
      tgl('music', 'Music', !!s.music, function () { set('music', !s.music); }), tgl('sfx', 'Sounds', !!s.sfx, function () { set('sfx', !s.sfx); }),
      tgl('motion', 'Motion', !!s.motion, function () { set('motion', !s.motion); }),
      h('button.btn', { 'data-act': 'keyboard', onclick: function () { set('keyboard', s.keyboard === 'auto' ? 'screen' : s.keyboard === 'screen' ? 'keys' : 'auto'); } }, 'Keyboard: ' + ({ auto: 'automatic', screen: 'on-screen', keys: 'real keyboard' }[s.keyboard] || 'automatic')),
    ])]));
    body.appendChild(row('Level (set by the placement check)', [h('p.small', 'Grade 4 is the default path. Grade 3 foundations and the Grade 5 stretch come from the placement check.'),
      h('div.actions', [3, 4, 5].map(function (g) { return tgl('grade-' + g, D.gradeName(g), (s.grade || 4) === g, function () { s.grade = g; GQ.save(); if (GQ.P.path) GQ.P.path.plan = null; GQ.refresh(); }); }).concat([h('button.btn', { 'data-act': 'placement', onclick: function () { GQ.go('placement'); } }, 'Run the placement check')]))]));
    settings0(body, cleanup);
    // the boss-unlock option belongs to a dropped feature: hide it, keep the setting
    Array.prototype.forEach.call(body.querySelectorAll('section.psec'), function (sec) { var t = sec.querySelector('h2'); if (t && /Temple bosses|^Level$/.test(t.textContent)) sec.remove(); });
    var c = D.counts();
    body.appendChild(row('About', [UI.lines(['Grammar & Spelling Quest · version ' + GQ.version + ' · ' + c.words + ' words, ' + c.items + ' grammar items.', 'Fonts: Cinzel, Nunito, Atkinson Hyperlegible, OpenDyslexic (SIL OFL). Voice: Kokoro (Apache 2.0).'])]));
  };
  /** Backup: Family Sync plus a backup code a grown-up can save and restore (restoring keeps a copy of the old run) */
  PA.render.backup = function (body, cleanup) {
    var syncHost = h('div.syncbox');
    body.appendChild(h('section.psec', [h('h2.subtitle', 'This device'), syncHost]));
    try { var c = GQ.sync.mountConnect(syncHost); if (c && c.destroy) cleanup.push(function () { c.destroy(); }); } catch (e) { GQ.logError(e); }
    var out = h('textarea.backupcode', { rows: 4, readonly: true, 'aria-label': 'Backup code' });
    var inp = h('textarea.backupcode', { rows: 4, placeholder: 'Paste a backup code here', 'aria-label': 'Paste a backup code' });
    var msg = h('p.small', { role: 'status' });
    body.appendChild(h('section.psec', [h('h2.subtitle', 'Backup code'), h('p.small', 'A copy of the Grammar & Spelling Quest progress as text. Keep it somewhere safe.'),
      h('div.actions', [h('button.btn', { 'data-act': 'backup-make', onclick: function () { out.value = PA.backupCode(); try { out.select(); } catch (e) {} msg.textContent = 'Backup code ready: copy it.'; } }, 'Make a backup code')]), out,
      h('h2.subtitle', 'Restore'), inp, h('div.actions', [h('button.btn', { 'data-act': 'backup-restore', onclick: function () { var r = PA.restoreCode(inp.value); msg.textContent = r.ok ? 'Restored. The previous progress was kept as a copy.' : 'That code did not work: ' + r.why; if (r.ok) setTimeout(function () { GQ.home(); }, 600); } }, 'Restore from the code')]), msg]));
  };
  PA.backupCode = function () { return 'GQB1.' + btoa(unescape(encodeURIComponent(JSON.stringify({ v: 1, app: 'grammar', at: new Date().toISOString(), progress: GQ.P })))); };
  PA.restoreCode = function (code) {
    try {
      var m = /^GQB1\.([A-Za-z0-9+/=\s]+)$/.exec(String(code || '').trim()); if (!m) return { ok: false, why: 'not a backup code' };
      var o = JSON.parse(decodeURIComponent(escape(atob(m[1].replace(/\s+/g, ''))))); if (!o || o.app !== 'grammar' || !o.progress || typeof o.progress !== 'object') return { ok: false, why: 'not a Grammar & Spelling Quest backup' };
      if (GQ.viewOnly()) return { ok: false, why: 'view-only on this device' };
      GQ.store.set(GQ.KEYS.archive, { v: 1, at: new Date().toISOString(), progress: GQ.P });
      GQ.store.set(GQ.KEYS.progress, o.progress); GQ.P = GQ.load(); GQ.save();
      return { ok: true };
    } catch (e) { return { ok: false, why: 'it could not be read' }; }
  };
})();

/* 99-main.js */
/* Grammar & Spelling Quest — boot. */
(function () {
  'use strict';
  var GQ = window.GQ;
  GQ.PREVIEW = !!window.GQ_PREVIEW || !GQ.storageOK;
  var DEEP = { home: 1, spelling: 1, grammar: 1, games: 1, more: 1, bee: 1, dictionary: 1, sreview: 1, lists: 1, bosses: 1, session: 1, settings: 1, about: 1, today: 1, treasure: 1, market: 1, mywriting: 1, level: 1, write: 1, warmup: 1 };
  function start() {
    try {
      // the player (kid / grown-up / view-only) comes from the shared wallet; a grown-up device opens as the Grown-up
      try { if (window.FamilyWallet && window.FamilyWallet.configure) window.FamilyWallet.configure({ checkPin: function (pin) { return GQ.parent.checkLocal(pin); } }); } catch (e) { GQ.logError(e); }
      window.addEventListener('familyplayer:change', function () { GQ.afterPlayerSwitch(); });
      GQ.P = GQ.load();
      GQ.gpDefaults();
      GQ.sync.preBoot();
      GQ.applyLook();
      if (GQ.PREVIEW) { var pb = document.getElementById('previewBanner'); if (pb) pb.hidden = false; }
      // test hooks (tests only): ?test or localStorage grammarQuest.test = 1
      var testOn = /[?&]test\b/.test(location.search) || GQ.store.raw(GQ.KEYS.test) === '1';
      if (testOn) window.__GQ_TEST__ = { GQ: GQ, go: function (n, p) { GQ.go(n, p || {}); }, speed: function (s) { GQ.speed = s; } };
      var hash = (location.hash || '').replace(/^#/, '').split('?')[0];
      if (GQ.DEEP) DEEP = GQ.DEEP; // the simple daily path opens only its own screens from a link
      var first = GQ.P.nickname ? (DEEP[hash] ? hash : 'home') : 'welcome';
      GQ.go(first, {}, { replace: true });
      document.documentElement.classList.add('ready');
      try { if (GQ.iconsStart) GQ.iconsStart(); } catch (e) { GQ.logError(e); }
      try { GQ.wallet.start(); GQ.wallet.applyEquipped(); } catch (e) { GQ.logError(e); }
      try { GQ.sync.start(); } catch (e) { GQ.logError(e); }
      try { GQ.compact(); } catch (e) { GQ.logError(e); }
      window.addEventListener('pointerdown', function once() { GQ.audio.unlock(); window.removeEventListener('pointerdown', once); }, { once: true });
      window.addEventListener('keydown', function once2() { GQ.audio.unlock(); window.removeEventListener('keydown', once2); }, { once: true });
      window.addEventListener('resize', function () { var c = GQ.current(); if (c) GQ.setScene(c.bg || 'mosswood'); });
      window.addEventListener('hashchange', function () { var hh = (location.hash || '').replace(/^#/, ''); var c = GQ.current(); if (DEEP[hh] && (!c || c.name !== hh) && GQ.P.nickname) GQ.go(hh); });
      if (!GQ.PREVIEW && 'serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
        navigator.serviceWorker.register('sw.js').catch(function (e) { GQ.logError(e); });
      }
      GQ.booted = true;
      GQ.emit('booted');
    } catch (e) {
      GQ.logError(e);
      var s = document.getElementById('screen'); if (s) s.innerHTML = '<div class="card"><p class="say">Something went wrong starting the app. Please reload.</p></div>';
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
;/* PrepQuest GAME-1: the phone or browser Back button steps back inside the quest (it closes an open panel or taps the
   quest's own Back button) instead of leaving the quest. On the quest's home screen Back leaves as before.
   One extra history entry is kept, added only after a tap or key press (browsers skip entries added without one). */
(function () {
  'use strict';
  try {
    if (!window.history || !history.pushState || window.self !== window.top) return;
    var armed = false;
    var shown = function (b) { var r = b.getBoundingClientRect(); return r.width > 0 && r.height > 0 && !b.disabled; };
    var pick = function () {
      var i, list = document.querySelectorAll('[role="dialog"] button, [aria-modal="true"] button');
      for (i = 0; i < list.length; i++) {
        var n = (list[i].getAttribute('aria-label') || list[i].textContent || '').trim();
        if (/^(close|×|✕)$/i.test(n) && shown(list[i])) return list[i];
      }
      list = document.querySelectorAll('button[aria-label="Back"], button[aria-label="Back to Home"], button[aria-label="Back to home"]');
      for (i = 0; i < list.length; i++) if (shown(list[i])) return list[i];
      return null;
    };
    var arm = function () {
      if (armed) return;
      try { history.pushState({ pqBack: 1 }, '', location.href); armed = true; } catch (e) {}
    };
    window.addEventListener('pointerdown', arm, true);
    window.addEventListener('keydown', arm, true);
    window.addEventListener('popstate', function () {
      if (!armed) return;
      armed = false;
      var b = pick();
      if (b) b.click();          // stay in the quest; the next tap arms Back again
      else history.back();       // already on the quest's home: leave, as before
    });
  } catch (e) {}
})();

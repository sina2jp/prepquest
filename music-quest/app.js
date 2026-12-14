/* 00-core.js */
/* Music Quest — core: namespace, helpers, storage, progress, router, top bar. */
(function () {
  'use strict';
  var G = window;
  var MQ = (G.MQ = G.MQ || {});
  MQ.version = '202612061050';
  MQ.app = 'music';
  MQ.speed = 1; // tests raise this to run rhythm items faster

  // ---------- small helpers ----------
  MQ.$ = function (sel, root) { return (root || document).querySelector(sel); };
  MQ.$$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };
  MQ.clamp = function (v, a, b) { return Math.max(a, Math.min(b, v)); };
  MQ.rand = function (n) { return Math.floor(Math.random() * n); };
  MQ.pick = function (a) { return a[Math.floor(Math.random() * a.length)]; };
  MQ.shuffle = function (a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; };
  MQ.sample = function (a, n) { return MQ.shuffle(a).slice(0, n); };
  MQ.uid = function (p) { return (p || 'id') + '-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7); };
  MQ.sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  MQ.pad2 = function (n) { return (n < 10 ? '0' : '') + n; };
  MQ.today = function (d) { d = d || new Date(); return d.getFullYear() + '-' + MQ.pad2(d.getMonth() + 1) + '-' + MQ.pad2(d.getDate()); };
  MQ.parseDay = function (s) { var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(s || '')); return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null; };
  MQ.daysUntil = function (s) { var d = MQ.parseDay(s); if (!d) return null; var t = MQ.parseDay(MQ.today()); return Math.round((d - t) / 864e5); };
  /** join texts, keeping at most 2 sentences */
  MQ.two = function (a, b) { var s = ((a || '') + ' ' + (b || '')).trim().split(/(?<=[.!?])\s+/).filter(Boolean); return s.slice(0, 2).join(' '); };
  /** words that change with the look (Starlit Grove uses no game names) */
  MQ.WORDS = { goldbeetle: ['Gold Goldbeetle', 'Golden Beetle'], goldbeetles: ['Gold Goldbeetles', 'Golden Beetles'], market: ['Oldrealm Market', 'Grove Market'], glimmer: ['Glimmer', 'Glim'], fairy: ['fairy', 'firefly'] };
  MQ.word = function (k) { var w = MQ.WORDS[k]; if (!w) return k; return MQ.P && MQ.P.settings.look === 'grove' ? w[1] : w[0]; };
  MQ.esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };

  /** h('div.cls', {attrs/on*}, children) — tiny DOM builder. */
  MQ.h = function (tag, attrs, kids) {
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
    MQ.append(el, kids);
    return el;
  };
  MQ.append = function (el, kids) {
    if (kids == null || kids === false) return el;
    if (!Array.isArray(kids)) kids = [kids];
    kids.forEach(function (k) {
      if (k == null || k === false) return;
      if (Array.isArray(k)) return MQ.append(el, k);
      el.appendChild(k.nodeType ? k : document.createTextNode(String(k)));
    });
    return el;
  };
  MQ.svg = function (markup, cls) { var d = document.createElement('div'); d.className = 'svgwrap' + (cls ? ' ' + cls : ''); d.innerHTML = markup; return d; };

  // ---------- events ----------
  var bus = {};
  MQ.on = function (ev, fn) { (bus[ev] = bus[ev] || []).push(fn); return function () { bus[ev] = (bus[ev] || []).filter(function (f) { return f !== fn; }); }; };
  MQ.emit = function (ev, data) { (bus[ev] || []).slice().forEach(function (f) { try { f(data); } catch (e) { MQ.logError(e); } }); };
  MQ.errors = [];
  MQ.logError = function (e) { try { MQ.errors.push(String(e && (e.stack || e.message) || e)); if (MQ.errors.length > 50) MQ.errors.shift(); console.error(e); } catch (x) {} };

  // ---------- who's playing: the kid (default) or the Grown-up (family-wallet 1.4.1 FamilyWallet.player) ----------
  // The Grown-up gets an "@gp" copy of every key in OWN (IndexedDB likewise), saved on this device only. Everything
  // else is shared and stays exactly as it is: musicQuest.myLessons.v1 (lesson data from the Family Hub), every
  // familyApps.* key (family-wide, owned by the shared modules), questkit.* (look and sound of the shared kit). His keys
  // are never migrated or rewritten. In 'view' (his run on a grown-up device) his copy is read and never written.
  var OWN = { 'musicQuest.v1': 1, 'musicQuest.songArchive.v1': 1 };
  var mem = {};
  var ls = null;
  try { ls = G.localStorage; var k = '__mq_probe'; ls.setItem(k, '1'); ls.removeItem(k); } catch (e) { ls = null; }
  MQ.storageOK = !!ls;
  function rawGet(k) { try { return ls ? ls.getItem(k) : (k in mem ? mem[k] : null); } catch (e) { return k in mem ? mem[k] : null; } }
  function rawSet(k, s) { try { if (ls) ls.setItem(k, s); else mem[k] = s; } catch (e) { mem[k] = s; } }
  function rawDel(k) { try { if (ls) ls.removeItem(k); else delete mem[k]; } catch (e) {} delete mem[k]; }
  var BASE = { getItem: rawGet, setItem: rawSet, removeItem: rawDel };
  var playerStore = null;
  var WHO = (MQ.who = {
    OWN_KEYS: Object.keys(OWN), SHARED_KEYS: ['musicQuest.myLessons.v1'], OWN_DBS: ['musicQuest'],
    api: function () { var f = G.FamilyWallet; return f && f.player && typeof f.player.mode === 'function' ? f.player : null; },
    /** 'kid' | 'grownup' | 'view' (his run, read-only, on a grown-up device) */
    mode: function () { var p = WHO.api(); if (!p) return 'kid'; try { var m = p.mode(); return m === 'grownup' || m === 'view' ? m : 'kid'; } catch (e) { return 'kid'; } },
    isKid: function () { return WHO.mode() === 'kid'; },
    isGrownup: function () { return WHO.mode() === 'grownup'; },
    isView: function () { return WHO.mode() === 'view'; },
    /** rewards, his time, his reports: only while he plays */
    earns: function () { return WHO.mode() === 'kid' && WHO.loaded === 'kid'; },
    owns: function (key) { return !!OWN[key]; },
    /** the player whose state is in memory (set at load); a save never crosses players */
    loaded: null,
    key: function (key) { if (!OWN[key]) return key; var p = WHO.api(); try { if (p && typeof p.key === 'function') return p.key(key); } catch (e) {} return key; },
    db: function (name) { var p = WHO.api(); try { if (p && typeof p.db === 'function') return p.db(name); } catch (e) {} return name; },
    /** a Storage-like view: his keys for him, "@gp" copies for the grown-up, his copy read-only in view mode */
    storage: function () {
      var p = WHO.api();
      if (!p || typeof p.storage !== 'function') return BASE;
      if (!playerStore) playerStore = p.storage(WHO.OWN_KEYS, BASE);
      return playerStore;
    },
  });
  /** after 30 idle minutes his laptop goes back to him by itself: never save the grown-up's state into his keys (or the
   *  other way round). Returns true when the player changed since load (the caller drops the write and reloads). */
  WHO.changed = function () { return WHO.loaded != null && WHO.mode() !== WHO.loaded; };
  WHO.onChanged = null; // set by the boot: reload (or re-initialize in a preview) at a calm moment

  // ---------- storage (falls back to memory in sandboxed previews); every app key goes through MQ.who ----------
  MQ.store = {
    get: function (key, dflt) {
      try { var v = WHO.storage().getItem(key); return v == null ? dflt : JSON.parse(v); } catch (e) { return dflt; }
    },
    set: function (key, val) {
      if (OWN[key] && WHO.changed()) { if (WHO.onChanged) WHO.onChanged(); return false; }
      WHO.storage().setItem(key, JSON.stringify(val)); return true;
    },
    remove: function (key) { if (OWN[key] && WHO.changed()) return; WHO.storage().removeItem(key); },
    raw: function (key) { try { return WHO.storage().getItem(key); } catch (e) { return null; } },
    /** his own copy of a key, whoever plays: for family-wide fields kept inside his progress (the PIN, the look) */
    kidGet: function (key, dflt) { try { var v = rawGet(key); return v == null ? dflt : JSON.parse(v); } catch (e) { return dflt; } },
    kidSet: function (key, val) { rawSet(key, JSON.stringify(val)); },
  };

  // ---------- progress (musicQuest.v1) ----------
  var KEY = 'musicQuest.v1';
  function fresh() {
    return {
      v: 1, created: new Date().toISOString(), nickname: null,
      settings: { look: 'oldrealm', names: 'letters', music: true, sfx: true, recorderChart: 'baroque', hand: 'right', latencyMs: 0, mic: false, midi: true, pin: null },
      path: { lessons: {}, levels: {}, placement: null },
      srs: {}, notes: {},
      recorder: { belts: {}, lessons: {} },
      songs: [],
      practice: { days: {}, pieces: {}, signoffs: {}, secs: {}, months: {} },
      secrets: { found: {} },
      stats: { lessons: 0, bosses: 0, correct: 0, comebacks: 0, practiceDays: 0, tapsPerfect: 0, recordings: 0, notesPlayed: 0 },
      seen: {},
    };
  }
  /** the Grown-up's first start: a fresh run that copies only this device's settings from his (mic, MIDI, latency, look,
   *  and music/sounds on or off, which set the shared kit volume) */
  function freshGrownup() {
    var f = fresh(), his = MQ.store.kidGet(KEY, null), hs = his && his.settings && typeof his.settings === 'object' ? his.settings : {};
    ['mic', 'midi', 'latencyMs', 'look', 'music', 'sfx'].forEach(function (k) { if (hs[k] != null) f.settings[k] = hs[k]; });
    f.nickname = 'Grown-up'; f.gp = { start: null }; // no placement chosen yet
    return f;
  }
  MQ.load = function () {
    WHO.loaded = WHO.mode();
    var p = MQ.store.get(KEY, null);
    var f = WHO.loaded === 'grownup' ? freshGrownup() : fresh();
    if (!p || typeof p !== 'object') return f;
    Object.keys(f).forEach(function (k) {
      if (p[k] == null) p[k] = f[k];
      else if (f[k] && typeof f[k] === 'object' && !Array.isArray(f[k]) && p[k] && typeof p[k] === 'object') Object.keys(f[k]).forEach(function (j) { if (p[k][j] == null) p[k][j] = f[k][j]; });
    });
    if (WHO.loaded === 'grownup') { var his = MQ.store.kidGet(KEY, null); if (his && his.settings && his.settings.look) p.settings.look = his.settings.look; } // the look is family-wide
    return p;
  };
  MQ.P = null; // the progress object
  MQ.save = function () { if (MQ.P && !MQ.staleProgress) MQ.store.set(KEY, MQ.P); MQ.emit('saved'); };
  MQ.resetProgress = function () { MQ.P = WHO.loaded === 'grownup' ? freshGrownup() : fresh(); MQ.save(); };
  MQ.progressKey = KEY;

  // ---------- router ----------
  MQ.screens = {};
  var stack = [];
  var current = null;
  MQ.current = function () { return current; };
  MQ.go = function (name, params, opts) {
    opts = opts || {};
    if (!MQ.screens[name]) { MQ.logError(new Error('no screen ' + name)); name = 'home'; }
    if (current && !opts.back) {
      if (opts.replace) { /* keep stack as is */ } else stack.push({ name: current.name, params: current.params });
    }
    render(name, params || {});
  };
  MQ.back = function () {
    if (current && current.onBack && current.onBack() === false) return;
    var prev = stack.pop();
    if (!prev) prev = { name: 'home', params: {} };
    render(prev.name, prev.params, true);
  };
  MQ.home = function () { stack = []; render('home', {}, true); };
  MQ.refresh = function () { if (current) render(current.name, current.params, true); };
  function render(name, params, isBack) {
    if (current && current.cleanup) { try { current.cleanup(); } catch (e) { MQ.logError(e); } }
    MQ.emit('leave', current);
    var root = MQ.$('#screen');
    root.innerHTML = '';
    var spec;
    try { spec = MQ.screens[name](params) || {}; }
    catch (e) { MQ.logError(e); spec = { el: MQ.h('div.card', [MQ.h('p.say', 'Oops. Let us go home.')]), title: 'Oops' }; }
    spec.name = name; spec.params = params;
    current = spec;
    root.setAttribute('data-screen', name);
    root.setAttribute('data-kid', spec.parent ? '0' : '1');
    root.className = 'screen' + (spec.cls ? ' ' + spec.cls : '');
    if (spec.el) root.appendChild(spec.el);
    MQ.topbar(spec);
    MQ.setScene(spec.bg || 'mosswood');
    if (spec.music !== undefined) MQ.audio && MQ.audio.bgm(spec.music);
    try { root.scrollTop = 0; G.scrollTo(0, 0); } catch (e) {}
    if (spec.mounted) setTimeout(function () { try { spec.mounted(); } catch (e) { MQ.logError(e); } }, 0);
    MQ.emit('screen', spec);
  }

  // ---------- scene background ----------
  MQ.setScene = function (placeId) {
    var bgEl = MQ.$('#scene');
    if (!bgEl || !MQ.art) return;
    var url = MQ.art.place(placeId);
    if (bgEl.getAttribute('data-place') === placeId + '|' + url) return;
    bgEl.setAttribute('data-place', placeId + '|' + url);
    bgEl.style.backgroundImage = url ? 'url("' + url + '")' : '';
  };

  // ---------- top bar ----------
  MQ.topbar = function (spec) {
    var tb = MQ.$('#topbar');
    tb.innerHTML = '';
    var isHome = spec.name === 'home' || spec.name === 'welcome';
    var back = MQ.h('button.tb-back', { 'aria-label': 'Back', title: 'Back', onclick: function () { MQ.audio && MQ.audio.sfx('back'); MQ.back(); } }, '‹');
    if (isHome) back.style.visibility = 'hidden';
    var title = MQ.h('div.tb-title', spec.title || 'Music Quest');
    var wallet = MQ.h('div.tb-wallet', { 'data-wallet': '1' });
    var gear = MQ.h('button.tb-gear', { 'aria-label': 'Settings', title: 'Settings', onclick: function () { MQ.audio && MQ.audio.sfx('tap'); MQ.go('settings'); } }, MQ.svg('<svg viewBox="0 0 24 24" width="28" height="28" aria-hidden="true"><path fill="#3e2716" d="M19.4 13a7.6 7.6 0 0 0 0-2l2.1-1.6-2-3.5-2.5 1a7.4 7.4 0 0 0-1.7-1l-.4-2.6h-4l-.4 2.6a7.4 7.4 0 0 0-1.7 1l-2.5-1-2 3.5L4.6 11a7.6 7.6 0 0 0 0 2l-2.1 1.6 2 3.5 2.5-1a7.4 7.4 0 0 0 1.7 1l.4 2.6h4l.4-2.6a7.4 7.4 0 0 0 1.7-1l2.5 1 2-3.5zM12 15.5A3.5 3.5 0 1 1 12 8.5a3.5 3.5 0 0 1 0 7z"/></svg>', 'gearsvg'));
    if (spec.name === 'settings' || spec.parent) gear.style.visibility = 'hidden';
    MQ.append(tb, [back, title, wallet, gear]);
    if (MQ.wallet) MQ.wallet.mountCounter(wallet);
  };

  // ---------- toast ----------
  MQ.toast = function (text, ms) {
    var t = MQ.h('div.toast', { role: 'status' }, text);
    document.body.appendChild(t);
    setTimeout(function () { t.classList.add('show'); }, 10);
    setTimeout(function () { t.classList.remove('show'); setTimeout(function () { t.remove(); }, 300); }, ms || 2200);
  };

  // ---------- modal (used by PIN pad and confirmations) ----------
  MQ.modal = function (content, opts) {
    opts = opts || {};
    var wrap = MQ.h('div.modal', { role: 'dialog', 'aria-modal': 'true' });
    var box = MQ.h('div.modal-box' + (opts.wide ? '.wide' : ''), content);
    wrap.appendChild(box);
    document.body.appendChild(wrap);
    var api = { el: box, close: function () { wrap.remove(); if (opts.onClose) opts.onClose(); } };
    if (opts.dismiss !== false) wrap.addEventListener('click', function (e) { if (e.target === wrap) api.close(); });
    return api;
  };
})();

/* 01-audio.js */
/* Music Quest — audio: WebAudio instruments (soft piano, recorder, reedpipe, harp, voice, bell), drums, metronome. */
(function () {
  'use strict';
  var MQ = window.MQ;
  var AC = window.AudioContext || window.webkitAudioContext;
  var ctx = null, master = null, comp = null, noiseBuf = null, waves = {};
  var A = (MQ.audio = {});
  A.ready = false;
  A.mf = function (m) { return 440 * Math.pow(2, (m - 69) / 12); };

  function ensure() {
    if (ctx) return ctx;
    if (!AC) return null;
    try { ctx = new AC({ latencyHint: 'interactive' }); } catch (e) { try { ctx = new AC(); } catch (x) { return null; } }
    comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.knee.value = 10; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.2;
    master = ctx.createGain(); master.gain.value = 0.8;
    master.connect(comp); comp.connect(ctx.destination);
    var n = ctx.sampleRate * 1.5; noiseBuf = ctx.createBuffer(1, n, ctx.sampleRate);
    var d = noiseBuf.getChannelData(0); for (var i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    function wave(h) { var re = new Float32Array(h.length), im = new Float32Array(h); return ctx.createPeriodicWave(re, im, { disableNormalization: false }); }
    waves.piano = wave([0, 1, 0.45, 0.3, 0.17, 0.12, 0.07, 0.045, 0.03, 0.02]);
    waves.pianoLow = wave([0, 1, 0.7, 0.5, 0.35, 0.25, 0.16, 0.1, 0.07, 0.05, 0.03]);
    waves.recorder = wave([0, 1, 0.16, 0.07, 0.025, 0.01]);
    waves.reedpipe = wave([0, 1, 0.04, 0.1, 0.015]);
    waves.harp = wave([0, 1, 0.55, 0.32, 0.2, 0.1, 0.06, 0.03]);
    waves.bell = wave([0, 1, 0, 0.32, 0, 0.12, 0, 0.05]);
    A.ready = true;
    return ctx;
  }
  A.ctx = function () { return ensure(); };
  A.unlock = function () {
    var c = ensure(); if (!c) return Promise.resolve();
    var p = c.state === 'running' ? Promise.resolve() : c.resume();
    try { if (window.Questmusic) window.Questmusic.unlock(); } catch (e) {}
    return p;
  };
  A.now = function () { var c = ensure(); return c ? c.currentTime : 0; };
  A.latency = function () { var c = ensure(); if (!c) return 0; return (c.outputLatency || 0) + (c.baseLatency || 0); };
  A.volume = function (v) { ensure(); if (master) master.gain.value = v; };
  A.dest = function () { ensure(); return master; };

  function noise(t, dur, freq, q, gain, dest) {
    var s = ctx.createBufferSource(); s.buffer = noiseBuf;
    var f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q;
    var g = ctx.createGain(); g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0005, t + dur);
    s.connect(f); f.connect(g); g.connect(dest || master);
    s.start(t, Math.random() * 1.0); s.stop(t + dur + 0.02);
  }

  // ---------- instruments ----------
  // voice(inst, midi, t, vel) -> {g (gain node), stopAt(time), oscs}
  function voice(inst, m, t, vel) {
    var f = A.mf(m);
    var g = ctx.createGain(); g.gain.setValueAtTime(0, t);
    var out = g, oscs = [], release = 0.08;
    vel = vel == null ? 0.8 : vel;
    if (inst === 'piano') {
      var lp = ctx.createBiquadFilter(); lp.type = 'lowpass';
      var bright = Math.min(14000, f * (6 + 6 * vel) + 1200);
      lp.frequency.setValueAtTime(bright, t); lp.frequency.setTargetAtTime(Math.max(f * 2.2, 700), t + 0.01, 0.35);
      lp.Q.value = 0.4;
      [-3, 3.5].forEach(function (cents, i) {
        var o = ctx.createOscillator(); o.setPeriodicWave(m < 52 ? waves.pianoLow : waves.piano); o.frequency.value = f; o.detune.value = cents;
        var og = ctx.createGain(); og.gain.value = i ? 0.45 : 0.55; o.connect(og); og.connect(lp); oscs.push(o);
      });
      lp.connect(g);
      var peak = 0.32 * (0.35 + 0.65 * vel);
      g.gain.linearRampToValueAtTime(peak, t + 0.005);
      var tc = 0.55 * Math.pow(2, (64 - m) / 18);
      g.gain.setTargetAtTime(peak * 0.35, t + 0.006, 0.09);
      g.gain.setTargetAtTime(0, t + 0.12, Math.max(0.25, tc));
      noise(t, 0.03, Math.min(6000, f * 4), 1.2, 0.02 * vel, g);
      release = 0.12;
    } else if (inst === 'recorder' || inst === 'reedpipe') {
      var isRec = inst === 'recorder';
      var o2 = ctx.createOscillator(); o2.setPeriodicWave(isRec ? waves.recorder : waves.reedpipe); o2.frequency.value = f;
      var lfo = ctx.createOscillator(); lfo.frequency.value = isRec ? 5.2 : 5.6; var lg = ctx.createGain(); lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(isRec ? 4 : 9, t + 0.35);
      lfo.connect(lg); lg.connect(o2.detune); oscs.push(o2, lfo);
      o2.connect(g);
      var pk = (isRec ? 0.22 : 0.26) * (0.4 + 0.6 * vel);
      g.gain.linearRampToValueAtTime(pk * 1.15, t + (isRec ? 0.025 : 0.05));
      g.gain.linearRampToValueAtTime(pk, t + 0.12);
      if (isRec) noise(t, 0.05, Math.min(9000, f * 3), 2, 0.05 * vel, g); // "too" chiff
      var br = ctx.createGain(); br.gain.value = isRec ? 0.012 : 0.008; // breath
      var ns = ctx.createBufferSource(); ns.buffer = noiseBuf; ns.loop = true;
      var nf = ctx.createBiquadFilter(); nf.type = 'bandpass'; nf.frequency.value = f * 2; nf.Q.value = 3;
      ns.connect(nf); nf.connect(br); br.connect(g); oscs.push(ns);
      release = 0.06;
    } else if (inst === 'harp') {
      var hl = ctx.createBiquadFilter(); hl.type = 'lowpass'; hl.frequency.setValueAtTime(Math.min(12000, f * 10), t); hl.frequency.setTargetAtTime(f * 2, t, 0.25);
      var o3 = ctx.createOscillator(); o3.setPeriodicWave(waves.harp); o3.frequency.value = f; o3.connect(hl); hl.connect(g); oscs.push(o3);
      var hp = 0.3 * (0.4 + 0.6 * vel);
      g.gain.linearRampToValueAtTime(hp, t + 0.004); g.gain.setTargetAtTime(0, t + 0.01, 0.45 * Math.pow(2, (64 - m) / 24));
      release = 0.3;
    } else if (inst === 'voice') {
      var o4 = ctx.createOscillator(); o4.type = 'sawtooth'; o4.frequency.value = f;
      var vl = ctx.createOscillator(); vl.frequency.value = 5.4; var vg = ctx.createGain(); vg.gain.setValueAtTime(0, t); vg.gain.linearRampToValueAtTime(14, t + 0.3); vl.connect(vg); vg.connect(o4.detune);
      var f1 = ctx.createBiquadFilter(); f1.type = 'bandpass'; f1.frequency.value = 420; f1.Q.value = 5;
      var f2 = ctx.createBiquadFilter(); f2.type = 'bandpass'; f2.frequency.value = 1000; f2.Q.value = 6;
      var mix = ctx.createGain(); mix.gain.value = 1;
      o4.connect(f1); o4.connect(f2); f1.connect(mix); f2.connect(mix); mix.connect(g); oscs.push(o4, vl);
      var vp = 0.5 * (0.4 + 0.6 * vel);
      g.gain.linearRampToValueAtTime(vp, t + 0.06);
      release = 0.1;
    } else { // bell / marimba
      var o5 = ctx.createOscillator(); o5.setPeriodicWave(waves.bell); o5.frequency.value = f; o5.connect(g); oscs.push(o5);
      var bp = 0.28 * (0.4 + 0.6 * vel);
      g.gain.linearRampToValueAtTime(bp, t + 0.003); g.gain.setTargetAtTime(0, t + 0.005, 0.3);
      release = 0.2;
    }
    g.connect(master);
    oscs.forEach(function (o) { o.start(t); });
    return {
      g: g, oscs: oscs,
      stopAt: function (when) {
        when = Math.max(when, ctx.currentTime);
        try { g.gain.cancelScheduledValues(when); } catch (e) {}
        g.gain.setTargetAtTime(0, when, release / 3);
        oscs.forEach(function (o) { try { o.stop(when + release * 3 + 0.05); } catch (e) {} });
      },
    };
  }
  A.instFor = function (inst) { return inst || (MQ.P && MQ.P.settings.voice) || 'piano'; };
  /** Play one note now or at `when` for `dur` seconds. midi may be an array (chord). */
  A.note = function (m, opts) {
    opts = opts || {};
    var c = ensure(); if (!c) return null;
    if (Array.isArray(m)) { return m.map(function (x) { return A.note(x, opts); }); }
    var inst = A.instFor(opts.inst);
    var t = opts.when != null ? opts.when : c.currentTime + 0.01;
    var mm = inst === 'recorder' ? m + 12 : m; // a soprano recorder sounds an octave above written
    var v = voice(inst, mm, t, opts.vel);
    var dur = opts.dur == null ? 0.6 : opts.dur;
    if (inst === 'piano' || inst === 'harp' || inst === 'bell') v.stopAt(t + Math.max(dur, 0.05) + (opts.ring == null ? 0.25 : opts.ring));
    else v.stopAt(t + dur);
    return v;
  };
  /** Sustained note for keys held down. Returns {off()} */
  A.noteOn = function (m, vel, inst) {
    var c = ensure(); if (!c) return { off: function () {} };
    inst = A.instFor(inst);
    var mm = inst === 'recorder' ? m + 12 : m;
    var v = voice(inst, mm, c.currentTime + 0.005, vel == null ? 0.8 : vel);
    var long = inst === 'piano' || inst === 'harp' || inst === 'bell';
    var safety = setTimeout(function () { v.stopAt(c.currentTime); }, long ? 6000 : 4000);
    return { off: function () { clearTimeout(safety); v.stopAt(c.currentTime + (long ? 0.05 : 0)); } };
  };
  /** Percussion: tick | tock | wood | clap | drum | lowdrum */
  A.hit = function (type, when, vel) {
    var c = ensure(); if (!c) return;
    var t = when != null ? when : c.currentTime + 0.005;
    vel = vel == null ? 1 : vel;
    if (type === 'tick' || type === 'tock') {
      var o = c.createOscillator(); o.type = 'sine'; o.frequency.value = type === 'tick' ? 2000 : 1350;
      var g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.5 * vel, t + 0.002); g.gain.exponentialRampToValueAtTime(0.0005, t + 0.05);
      o.connect(g); g.connect(master); o.start(t); o.stop(t + 0.07);
    } else if (type === 'wood') {
      noise(t, 0.06, 1500, 9, 1.2 * vel);
      var o2 = c.createOscillator(); o2.frequency.value = 820; var g2 = c.createGain(); g2.gain.setValueAtTime(0.3 * vel, t); g2.gain.exponentialRampToValueAtTime(0.0005, t + 0.06);
      o2.connect(g2); g2.connect(master); o2.start(t); o2.stop(t + 0.08);
    } else if (type === 'clap') {
      [0, 0.012, 0.024].forEach(function (d) { noise(t + d, 0.05, 1800, 1.5, 0.5 * vel); });
    } else {
      var hi = type === 'drum';
      var o3 = c.createOscillator(); o3.type = 'sine';
      o3.frequency.setValueAtTime(hi ? 220 : 130, t); o3.frequency.exponentialRampToValueAtTime(hi ? 110 : 55, t + 0.18);
      var g3 = c.createGain(); g3.gain.setValueAtTime(0.0001, t); g3.gain.exponentialRampToValueAtTime(0.9 * vel, t + 0.004); g3.gain.exponentialRampToValueAtTime(0.0008, t + 0.3);
      o3.connect(g3); g3.connect(master); o3.start(t); o3.stop(t + 0.32);
      noise(t, 0.03, 900, 1, 0.15 * vel);
    }
  };

  /**
   * Play a sequence of events [{m: midi|array|null, d: beats, v: vel}] at bpm.
   * Returns {done: Promise, stop(), t0, times[]} (times = onset seconds in ctx time).
   */
  A.seq = function (events, opts) {
    opts = opts || {};
    var c = ensure();
    var bpm = opts.bpm || 90, spb = 60 / bpm;
    var t0 = (opts.when != null ? opts.when : (c ? c.currentTime : 0) + 0.12);
    var t = t0, times = [], stopped = false, timers = [], voices = [];
    events.forEach(function (e, i) {
      times.push(t);
      var dur = e.d * spb;
      if (c && e.m != null && !stopped) {
        var hold = e.hold != null ? e.hold : (opts.legato === false ? dur * 0.5 : dur * 0.92);
        if (e.stac) hold = Math.min(hold, dur * 0.35);
        var v = A.note(e.m, { when: t, dur: hold, vel: e.v != null ? e.v : opts.vel, inst: e.inst || opts.inst, ring: opts.ring });
        voices.push(v);
      }
      if (e.hit && c) A.hit(e.hit, t, e.v);
      if (opts.onNote) { (function (idx, when) { timers.push(setTimeout(function () { if (!stopped) opts.onNote(idx, events[idx]); }, Math.max(0, (when - (c ? c.currentTime : 0)) * 1000))); })(i, t); }
      t += dur;
    });
    var end = t;
    var done = new Promise(function (res) { timers.push(setTimeout(res, Math.max(0, (end - (c ? c.currentTime : 0)) * 1000) + 40)); });
    return {
      t0: t0, times: times, end: end, done: done,
      stop: function () { stopped = true; timers.forEach(clearTimeout); voices.forEach(function (v) { if (!v) return; (Array.isArray(v) ? v : [v]).forEach(function (x) { try { x.stopAt(ctx.currentTime); } catch (e) {} }); }); },
    };
  };

  // ---------- metronome (lookahead scheduler) ----------
  A.metronome = function (opts) {
    opts = opts || {};
    var bpm = opts.bpm || 80, beats = opts.beats || 4, sub = opts.sub || 1, on = false, timer = null, next = 0, n = 0, cbTimers = [];
    var api = {
      get bpm() { return bpm; }, get running() { return on; },
      setBpm: function (b) { bpm = MQ.clamp(Math.round(b), 30, 220); if (opts.onChange) opts.onChange(bpm); },
      setBeats: function (b) { beats = b; },
      start: function (at) {
        var c = ensure(); if (!c || on) return api;
        on = true; n = 0; next = at || c.currentTime + 0.1;
        timer = setInterval(tick, 25); tick();
        return api;
      },
      stop: function () { on = false; clearInterval(timer); cbTimers.forEach(clearTimeout); cbTimers = []; },
      startTime: function () { return next; },
    };
    function tick() {
      var c = ctx;
      while (next < c.currentTime + 0.12) {
        var beatIdx = Math.floor(n / sub), isBeat = n % sub === 0, accent = isBeat && beatIdx % beats === 0;
        if (opts.sound !== false) A.hit(isBeat ? (accent ? 'tick' : 'tock') : 'tock', next, isBeat ? (accent ? 1 : 0.7) : 0.3);
        if (opts.onBeat && isBeat) (function (b, when) { cbTimers.push(setTimeout(function () { if (on) opts.onBeat(b % beats, b, when); }, Math.max(0, (when - c.currentTime) * 1000))); })(beatIdx, next);
        next += 60 / bpm / sub; n++;
        if (cbTimers.length > 64) cbTimers = cbTimers.slice(-32);
      }
    }
    return api;
  };

  // ---------- kit music + sfx ----------
  var bgmTrack = null;
  A.bgm = function (track) {
    var HM = window.Questmusic; if (!HM) return;
    var want = (MQ.P && MQ.P.settings.music === false) ? null : track;
    if (want === bgmTrack) return;
    bgmTrack = want;
    try { if (want) { HM.setMusicVolume && HM.setMusicVolume(0.35); HM.play(want, { fade: 0.8 }); } else HM.stop(0.6); } catch (e) {}
  };
  A.sfx = function (name) {
    if (MQ.P && MQ.P.settings.sfx === false) return;
    try { if (window.Questmusic) window.Questmusic.sfx(name); } catch (e) {}
  };
  A.stopAll = function () { try { if (master) { master.gain.cancelScheduledValues(0); } } catch (e) {} };

  // unlock on the first gesture
  ['pointerdown', 'keydown', 'touchstart'].forEach(function (ev) {
    window.addEventListener(ev, function once() { A.unlock(); }, { capture: true, passive: true });
  });
})();

/* 02-theory.js */
/* Music Quest — music theory helpers and the public-domain / original song library. */
(function () {
  'use strict';
  var MQ = window.MQ;
  var T = (MQ.theory = {});
  var LET = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
  var PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  T.LET = LET; T.PC = PC;
  T.SHARP_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  T.FLAT_NAMES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];

  /** 'F#4' -> 66 ; 'Bb3' -> 58 ; numbers pass through */
  T.midi = function (s) {
    if (typeof s === 'number') return s;
    var m = /^([A-Ga-g])(#{1,2}|b{1,2}|n)?(-?\d)$/.exec(String(s).trim());
    if (!m) return null;
    var acc = m[2] === '#' ? 1 : m[2] === '##' ? 2 : m[2] === 'b' ? -1 : m[2] === 'bb' ? -2 : 0;
    return (+m[3] + 1) * 12 + PC[m[1].toUpperCase()] + acc;
  };
  /** spelled note object from a name: {letter, acc, oct, midi, step} (step = diatonic index, C4 = 28) */
  T.spell = function (s) {
    if (typeof s === 'number') s = T.name(s);
    var m = /^([A-G])(#{1,2}|b{1,2}|n)?(-?\d)$/.exec(s);
    if (!m) return null;
    var acc = m[2] === '#' ? 1 : m[2] === '##' ? 2 : m[2] === 'b' ? -1 : m[2] === 'bb' ? -2 : 0;
    return { letter: m[1], acc: acc, oct: +m[3], midi: T.midi(s), step: +m[3] * 7 + LET.indexOf(m[1]), name: s, natural: m[2] === 'n' };
  };
  T.name = function (m, flats) { var n = flats ? T.FLAT_NAMES : T.SHARP_NAMES; return n[((m % 12) + 12) % 12] + (Math.floor(m / 12) - 1); };
  T.letterOf = function (s) { return String(s).replace(/-?\d+$/, ''); };
  T.pcName = function (m, flats) { return (flats ? T.FLAT_NAMES : T.SHARP_NAMES)[((m % 12) + 12) % 12]; };
  T.stepName = function (step) { return LET[((step % 7) + 7) % 7] + Math.floor(step / 7); };
  T.isBlack = function (m) { return [1, 3, 6, 8, 10].indexOf(((m % 12) + 12) % 12) >= 0; };

  // ---------- durations ----------
  T.DUR = { w: 4, 'h.': 3, h: 2, 'q.': 1.5, q: 1, 'e.': 0.75, e: 0.5, s: 0.25 };
  T.durOf = function (code) { return T.DUR[code] || 1; };

  /**
   * Parse a song string: "E4:q D4:q C4:h | r:q C4:e. D4:s" ; '|' = bar line; '~' suffix = tie to next; '!' = staccato.
   * Returns [{n: 'E4' | null, m, code, d, bar (true if a bar line follows), tie, stac}]
   */
  T.parse = function (str) {
    var out = [];
    String(str).trim().split(/\s+/).forEach(function (tok) {
      if (tok === '|') { if (out.length) out[out.length - 1].bar = true; return; }
      var tie = /~$/.test(tok), stac = /!$/.test(tok);
      tok = tok.replace(/[~!]+$/, '');
      var p = tok.split(':'), n = p[0], code = p[1] || 'q';
      var chord = n.indexOf('+') > 0 ? n.split('+') : null;
      var isRest = n === 'r';
      out.push({ n: isRest ? null : (chord ? chord : n), m: isRest ? null : (chord ? chord.map(T.midi) : T.midi(n)), code: code, d: T.durOf(code), tie: tie, stac: stac });
    });
    return out;
  };
  T.events = function (parsed) { // merge ties for playback
    var ev = [];
    parsed.forEach(function (e, i) {
      var prev = ev[ev.length - 1];
      if (prev && prev.tieFrom && prev.m === e.m) { prev.d += e.d; prev.tieFrom = e.tie; return; }
      ev.push({ m: e.m, d: e.d, stac: e.stac, tieFrom: e.tie, idx: i });
    });
    return ev;
  };
  T.totalBeats = function (parsed) { return parsed.reduce(function (a, e) { return a + e.d; }, 0); };

  // ---------- keys, scales, chords ----------
  var SHARP_ORDER = ['F', 'C', 'G', 'D', 'A', 'E', 'B'], FLAT_ORDER = ['B', 'E', 'A', 'D', 'G', 'C', 'F'];
  var MAJ_ACC = { C: 0, G: 1, D: 2, A: 3, E: 4, B: 5, 'F#': 6, F: -1, Bb: -2, Eb: -3, Ab: -4, Db: -5, Gb: -6 };
  var MIN_ACC = { A: 0, E: 1, B: 2, 'F#': 3, 'C#': 4, D: -1, G: -2, C: -3, F: -4, Bb: -5 };
  /** key('G major') -> {tonic:'G', mode:'major', acc:1, sharps:['F'], flats:[], label} */
  T.key = function (s) {
    var m = /^\s*([A-G][#b]?)\s*(major|minor|maj|min|m)?\s*$/i.exec(String(s || 'C major'));
    if (!m) return T.key('C major');
    var tonic = m[1][0].toUpperCase() + (m[1][1] || ''), mode = /^min|^m$/i.test(m[2] || '') ? 'minor' : 'major';
    var acc = mode === 'major' ? MAJ_ACC[tonic] : MIN_ACC[tonic];
    if (acc == null) { acc = 0; }
    return { tonic: tonic, mode: mode, acc: acc, sharps: acc > 0 ? SHARP_ORDER.slice(0, acc) : [], flats: acc < 0 ? FLAT_ORDER.slice(0, -acc) : [], label: tonic.replace('b', '♭').replace('#', '♯') + ' ' + mode };
  };
  T.keyTonicMidi = function (k, oct) { var t = T.key(k); return T.midi(t.tonic + (oct == null ? 4 : oct)); };
  var MAJ = [0, 2, 4, 5, 7, 9, 11, 12], NMIN = [0, 2, 3, 5, 7, 8, 10, 12], HMIN = [0, 2, 3, 5, 7, 8, 11, 12];
  /** scale midi list (ascending) for a key, `octaves` long */
  T.scale = function (k, octaves, oct) {
    var key = T.key(k), root = T.keyTonicMidi(k, oct == null ? 4 : oct), steps = key.mode === 'minor' ? HMIN : MAJ, out = [];
    for (var o = 0; o < (octaves || 1); o++) for (var i = 0; i < 7; i++) out.push(root + 12 * o + steps[i]);
    out.push(root + 12 * (octaves || 1));
    return out;
  };
  /** spelled scale names, e.g. G major -> G4 A4 B4 C5 D5 E5 F#5 G5 */
  T.scaleNames = function (k, octaves, oct) {
    var key = T.key(k), start = LET.indexOf(key.tonic[0]), o0 = oct == null ? 4 : oct, mids = T.scale(k, octaves, o0), out = [];
    for (var i = 0; i < mids.length; i++) {
      var li = (start + i) % 7, letter = LET[li], oc = o0 + Math.floor((start + i) / 7);
      var natural = (oc + 1) * 12 + PC[letter], acc = mids[i] - natural;
      out.push(letter + (acc === 1 ? '#' : acc === -1 ? 'b' : acc === 2 ? '##' : acc === -2 ? 'bb' : '') + oc);
    }
    return out;
  };
  /** five-finger position names (scale degrees 1-5) */
  T.fivefinger = function (k, oct) { return T.scaleNames(k, 1, oct).slice(0, 5); };
  T.CHORD_Q = { major: [0, 4, 7], minor: [0, 3, 7], dim: [0, 3, 6], aug: [0, 4, 8], dom7: [0, 4, 7, 10] };
  T.triad = function (rootMidi, q, inv) { var c = T.CHORD_Q[q || 'major'].map(function (x) { return rootMidi + x; }); for (var i = 0; i < (inv || 0); i++) { var lo = c.shift(); c.push(lo + 12); } return c; };
  /** primary chords I, IV, V(7) in a major key, root position, near middle C */
  T.primary = function (k) {
    var r = T.keyTonicMidi(k, 3), key = T.key(k);
    if (key.mode === 'minor') return { i: T.triad(r, 'minor'), iv: T.triad(r + 5, 'minor'), V: T.triad(r + 7, 'major'), V7: T.triad(r + 7, 'dom7') };
    return { I: T.triad(r, 'major'), IV: T.triad(r + 5, 'major'), V: T.triad(r + 7, 'major'), V7: T.triad(r + 7, 'dom7') };
  };
  T.INTERVALS = { 1: 'unison', 2: '2nd', 3: '3rd', 4: '4th', 5: '5th', 6: '6th', 7: '7th', 8: 'octave' };
  /** diatonic interval number between two spelled notes */
  T.intervalNum = function (a, b) { var A = T.spell(a), B = T.spell(b); return Math.abs(B.step - A.step) + 1; };
  T.SOLFA = ['do', 're', 'mi', 'fa', 'sol', 'la', 'ti'];
  T.solfa = function (m, tonicMidi) { var d = ((m - tonicMidi) % 12 + 12) % 12; var map = { 0: 'do', 2: 're', 4: 'mi', 5: 'fa', 7: 'sol', 9: 'la', 11: 'ti' }; return map[d] || ''; };
  T.label = function (m, mode) { // display a midi note per the names setting
    mode = mode || (MQ.P && MQ.P.settings.names) || 'letters';
    if (mode === 'none') return '';
    if (mode === 'solfa') return T.solfa(m, 60);
    return T.pcName(m);
  };

  // ---------- songs (public domain folk/classical melodies, plus original tunes) ----------
  // Each: id, title, ts (time signature), bpm, key, parts: {rh: string, lh?: string}, source.
  T.SONGS = [
    { id: 'hot_cross_buns', title: 'Hot Cross Buns', ts: '4/4', bpm: 92, key: 'C major', src: 'Traditional English street cry (18th century), public domain', level: 1,
      rh: 'E4:q D4:q C4:h | E4:q D4:q C4:h | C4:e C4:e C4:e C4:e D4:e D4:e D4:e D4:e | E4:q D4:q C4:h' },
    { id: 'mary', title: 'Mary Had a Little Lamb', ts: '4/4', bpm: 100, key: 'C major', src: 'Traditional American nursery song (1830s), public domain', level: 1,
      rh: 'E4:q D4:q C4:q D4:q | E4:q E4:q E4:h | D4:q D4:q D4:h | E4:q G4:q G4:h | E4:q D4:q C4:q D4:q | E4:q E4:q E4:q E4:q | D4:q D4:q E4:q D4:q | C4:w' },
    { id: 'au_clair', title: 'Au Clair de la Lune', ts: '4/4', bpm: 96, key: 'C major', src: 'Traditional French song (18th century), public domain', level: 1,
      rh: 'C4:q C4:q C4:q D4:q | E4:h D4:h | C4:q E4:q D4:q D4:q | C4:w' },
    { id: 'twinkle', title: 'Twinkle Twinkle Little Star', ts: '4/4', bpm: 96, key: 'C major', src: 'Traditional French melody "Ah! vous dirai-je, maman" (18th century), public domain', level: 2,
      rh: 'C4:q C4:q G4:q G4:q | A4:q A4:q G4:h | F4:q F4:q E4:q E4:q | D4:q D4:q C4:h | G4:q G4:q F4:q F4:q | E4:q E4:q D4:h | G4:q G4:q F4:q F4:q | E4:q E4:q D4:h | C4:q C4:q G4:q G4:q | A4:q A4:q G4:h | F4:q F4:q E4:q E4:q | D4:q D4:q C4:h' },
    { id: 'ode_to_joy', title: 'Ode to Joy', ts: '4/4', bpm: 100, key: 'C major', src: 'Ludwig van Beethoven, Symphony No. 9 (1824), public domain', level: 2,
      rh: 'E4:q E4:q F4:q G4:q | G4:q F4:q E4:q D4:q | C4:q C4:q D4:q E4:q | E4:q. D4:e D4:h | E4:q E4:q F4:q G4:q | G4:q F4:q E4:q D4:q | C4:q C4:q D4:q E4:q | D4:q. C4:e C4:h' },
    { id: 'frere_jacques', title: 'Frère Jacques', ts: '4/4', bpm: 100, key: 'C major', src: 'Traditional French round (18th century), public domain', level: 2,
      rh: 'C4:q D4:q E4:q C4:q | C4:q D4:q E4:q C4:q | E4:q F4:q G4:h | E4:q F4:q G4:h | G4:e A4:e G4:e F4:e E4:q C4:q | G4:e A4:e G4:e F4:e E4:q C4:q | C4:q G3:q C4:h | C4:q G3:q C4:h' },
    { id: 'lightly_row', title: 'Lightly Row', ts: '4/4', bpm: 100, key: 'C major', src: 'Traditional German melody "Haenschen klein" (19th century), public domain', level: 2,
      rh: 'G4:q E4:q E4:h | F4:q D4:q D4:h | C4:q D4:q E4:q F4:q | G4:q G4:q G4:h | G4:q E4:q E4:h | F4:q D4:q D4:h | C4:q E4:q G4:q G4:q | C4:w' },
    { id: 'old_macdonald', title: 'Old MacDonald', ts: '4/4', bpm: 108, key: 'C major', src: 'Traditional folk song, public domain', level: 2,
      rh: 'C4:q C4:q C4:q G3:q | A3:q A3:q G3:h | E4:q E4:q D4:q D4:q | C4:w' },
    { id: 'jingle_bells', title: 'Jingle Bells', ts: '4/4', bpm: 112, key: 'C major', src: 'James Lord Pierpont (1857), public domain', level: 3,
      rh: 'E4:q E4:q E4:h | E4:q E4:q E4:h | E4:q G4:q C4:q. D4:e | E4:w | F4:q F4:q F4:q. F4:e | F4:q E4:q E4:q E4:e E4:e | E4:q D4:q D4:q E4:q | D4:h G4:h' },
    { id: 'happy_birthday', title: 'Happy Birthday', ts: '3/4', bpm: 100, key: 'C major', src: 'Mildred J. Hill and Patty Hill (1893), public domain', level: 3,
      rh: 'G3:e. G3:s | A3:q G3:q C4:q | B3:h G3:e. G3:s | A3:q G3:q D4:q | C4:h G3:e. G3:s | G4:q E4:q C4:q | B3:q A3:q F4:e. F4:s | E4:q C4:q D4:q | C4:h.' },
    { id: 'minuet_g', title: 'Minuet in G', ts: '3/4', bpm: 104, key: 'G major', src: 'Christian Petzold (1725), public domain', level: 4,
      rh: 'D5:q G4:e A4:e B4:e C5:e | D5:q G4:q G4:q | E5:q C5:e D5:e E5:e F#5:e | G5:q G4:q G4:q | C5:q D5:e C5:e B4:e A4:e | B4:q C5:e B4:e A4:e G4:e | F#4:q G4:e A4:e B4:e G4:e | A4:h.' },
    { id: 'bells_ostinato', title: 'Bell Carol (Shchedryk theme)', ts: '3/4', bpm: 120, key: 'G minor', src: 'Mykola Leontovych, "Shchedryk" (1916), public domain; arrangement original for PrepQuest', level: 4,
      rh: 'Bb4:q A4:e Bb4:e G4:q | Bb4:q A4:e Bb4:e G4:q | Bb4:q A4:e Bb4:e G4:q | Bb4:q A4:e Bb4:e G4:q | D5:q C5:e D5:e Bb4:q | D5:q C5:e D5:e Bb4:q | Bb4:q A4:e Bb4:e G4:q | Bb4:q A4:e Bb4:e G4:q',
      lh: 'G3:h. | F3:h. | Eb3:h. | D3:h. | G3:h. | F3:h. | Eb3:h. | D3:h.' },
    // original tunes (written for Music Quest)
    { id: 'forest_lullaby', title: 'Forest Lullaby', ts: '4/4', bpm: 84, key: 'G major', src: 'original for PrepQuest', level: 1,
      rh: 'B4:h A4:h | G4:w | A4:q B4:q A4:h | G4:w' },
    { id: 'treetop_climb', title: 'Treetop Climb', ts: '4/4', bpm: 96, key: 'G major', src: 'original for PrepQuest', level: 2,
      rh: 'G4:q A4:q B4:q C5:q | B4:q A4:q G4:h | G4:q A4:q B4:q C5:q | B4:h G4:h' },
    { id: 'windmill_waltz', title: 'Windmill Waltz', ts: '3/4', bpm: 120, key: 'C major', src: 'original for PrepQuest', level: 3,
      rh: 'C4:q E4:q G4:q | G4:h E4:q | F4:q A4:q F4:q | E4:h. | D4:q F4:q A4:q | G4:h E4:q | D4:q B3:q D4:q | C4:h.',
      lh: 'C3:h. | C3:h. | F3:h. | C3:h. | G3:h. | C3:h. | G3:h. | C3:h.' },
  ];
  T.song = function (id) { for (var i = 0; i < T.SONGS.length; i++) if (T.SONGS[i].id === id) return T.SONGS[i]; return null; };
  /** transpose a song string by semitones (keeps spelling simple: sharps) */
  T.transpose = function (str, semis, flats) {
    return String(str).split(/\s+/).map(function (tok) {
      if (tok === '|' || /^r:/.test(tok)) return tok;
      var p = tok.split(':'); var suf = (p[1] || 'q');
      var notes = p[0].split('+').map(function (n) { return T.name(T.midi(n) + semis, flats); });
      return notes.join('+') + ':' + suf;
    }).join(' ');
  };
  T.tsBeats = function (ts) { var m = /^(\d+)\/(\d+)$/.exec(ts || '4/4'); if (!m) return 4; var n = +m[1], d = +m[2]; return d === 8 ? n / 2 : n * 4 / d; };
})();

/* 03-notation.js */
/* Music Quest — notation: SVG staff (1-5 lines, treble/bass/grand), notes, rests, beams, keys, time signatures,
   keyboard diagrams, recorder fingering charts, Curwen hand signs. Glyphs come from the bundled Noto Music font. */
(function () {
  'use strict';
  var MQ = window.MQ, T = MQ.theory;
  var N = (MQ.notation = {});
  var GAP = 12; // staff space in SVG units
  var GL = { gclef: '\uD834\uDD1E', fclef: '\uD834\uDD22', rw: '\uD834\uDD3B', rh: '\uD834\uDD3C', rq: '\uD834\uDD3D', re: '\uD834\uDD3E', rs: '\uD834\uDD3F', sharp: '\u266F', flat: '\u266D', natural: '\u266E' };
  N.GL = GL;
  var INK = '#1b1a17';
  var TOP = { treble: 38, bass: 26 }; // diatonic step of the top line
  var KEY_POS = {
    treble: { sharps: [38, 35, 39, 36, 33, 37, 34], flats: [34, 37, 33, 36, 32, 35, 31] },
    bass: { sharps: [24, 21, 25, 22, 19, 23, 20], flats: [20, 23, 19, 22, 18, 21, 17] },
  };
  N.KEY_POS = KEY_POS;

  function esc(s) { return MQ.esc(s); }
  function noteHead(x, y, hollow, color, whole) {
    var rx = GAP * 0.66, ry = GAP * 0.47;
    if (whole) return '<ellipse cx="' + x + '" cy="' + y + '" rx="' + (rx * 1.15) + '" ry="' + ry + '" fill="none" stroke="' + color + '" stroke-width="2.6"/>';
    return '<ellipse cx="' + x + '" cy="' + y + '" rx="' + rx + '" ry="' + ry + '" transform="rotate(-22 ' + x + ' ' + y + ')" fill="' + (hollow ? '#fffdf6' : color) + '" stroke="' + color + '" stroke-width="' + (hollow ? 2.4 : 1) + '"/>';
  }
  function line(x1, y1, x2, y2, w, c) { return '<line x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 + '" stroke="' + (c || INK) + '" stroke-width="' + (w || 1.3) + '" stroke-linecap="round"/>'; }
  function text(x, y, s, size, opts) {
    opts = opts || {};
    return '<text x="' + x + '" y="' + y + '" font-size="' + size + '" text-anchor="' + (opts.anchor || 'middle') + '" fill="' + (opts.fill || INK) + '"' + (opts.font ? ' font-family="' + opts.font + '"' : '') + (opts.weight ? ' font-weight="' + opts.weight + '"' : '') + (opts.cls ? ' class="' + opts.cls + '"' : '') + '>' + esc(s) + '</text>';
  }
  function glyph(x, y, g, size, fill) { return '<text x="' + x + '" y="' + y + '" font-size="' + size + '" text-anchor="middle" font-family="Noto Music, MQMusic, serif" fill="' + (fill || INK) + '">' + g + '</text>'; }
  N.glyph = glyph;

  /**
   * staff(opts) -> SVG markup.
   * opts.clef: 'treble' | 'bass' | 'grand' | 'none';  opts.lines: 1..5 (for 'none')
   * opts.notes: song string or parsed events. Each event may carry {staff:'treble'|'bass', slot, label, color}.
   * opts.key, opts.ts, opts.highlight (index), opts.colors {idx: color}, opts.labels (array or 'names'|'solfa'|'rhythm')
   * opts.stick (Kodaly stick notation, no heads for q/e), opts.headsOnly (contour dots), opts.width (min viewBox width)
   */
  N.staff = function (opts) {
    opts = opts || {};
    var clef = opts.clef || 'treble';
    var ev = typeof opts.notes === 'string' ? T.parse(opts.notes) : (opts.notes || []);
    var nLines = clef === 'none' ? (opts.lines || 5) : 5;
    var grand = clef === 'grand';
    var padTop = GAP * (opts.padTop != null ? opts.padTop : 4), staffH = (nLines - 1) * GAP;
    var y0 = padTop; // top line of the (upper) staff
    var gapStaves = GAP * 4;
    var yB = grand ? y0 + staffH + gapStaves : null; // top line of the bass staff in grand
    var bottom = (grand ? yB + staffH : y0 + staffH) + GAP * (opts.padBottom != null ? opts.padBottom : 4) + (opts.labels ? GAP * 2 : 0);
    var parts = [];
    var x = GAP * 1.2;
    // clef(s)
    var clefW = clef === 'none' ? GAP * 0.6 : GAP * 3.4;
    var key = opts.key ? T.key(opts.key) : null;
    var nAcc = key ? Math.abs(key.acc) : 0;
    var keyW = nAcc * GAP * 1.05 + (nAcc ? GAP * 0.6 : 0);
    var tsW = opts.ts && !opts.hideTs ? GAP * 2.6 : 0;
    var start = x + clefW + keyW + tsW + GAP * 1.2;
    // note x positions
    var xs = [], cx = start, headInfo = {};
    var minSp = opts.spacing || 1;
    ev.forEach(function (e) {
      var wAcc = 0;
      xs.push(cx + wAcc);
      var sp = GAP * (2.6 + 2.2 * Math.sqrt(Math.max(e.d || 1, 0.25))) * minSp;
      if (e.bar) sp += GAP * 1.2;
      cx += sp;
    });
    var width = Math.max(opts.width || 0, cx + GAP * 1.5);
    var staffYs = grand ? [y0, yB] : [y0];
    // staff lines
    staffYs.forEach(function (sy) { for (var i = 0; i < nLines; i++) parts.push(line(GAP * 0.6, sy + i * GAP, width - GAP * 0.6, sy + i * GAP, 1.4, '#4a4337')); });
    if (grand) { parts.push(line(GAP * 0.6, y0, GAP * 0.6, yB + staffH, 2.2)); parts.push('<path d="M' + (GAP * 0.1) + ' ' + y0 + ' q -' + GAP * 0.6 + ' ' + (yB + staffH - y0) / 4 + ' 0 ' + (yB + staffH - y0) / 2 + ' q ' + GAP * 0.6 + ' ' + (yB + staffH - y0) / 4 + ' 0 ' + (yB + staffH - y0) / 2 + '" fill="none" stroke="' + INK + '" stroke-width="2"/>'); }
    // clefs
    function yOf(step, which) {
      if (which === 'bass') return (grand ? yB : y0) + (TOP.bass - step) * GAP / 2;
      return y0 + (TOP.treble - step) * GAP / 2;
    }
    if (clef === 'treble' || grand) parts.push(glyph(x + GAP * 1.5, y0 + GAP * 3, GL.gclef, GAP * 4.1));
    if (clef === 'bass') parts.push(glyph(x + GAP * 1.4, y0 + GAP * 1, GL.fclef, GAP * 4.1));
    if (grand) parts.push(glyph(x + GAP * 1.4, yB + GAP * 1, GL.fclef, GAP * 4.1));
    // key signature
    if (key && nAcc) {
      var sharp = key.acc > 0, kx = x + clefW + GAP * 0.4;
      staffYs.forEach(function (sy, si) {
        var which = (grand && si === 1) || clef === 'bass' ? 'bass' : 'treble';
        var pos = KEY_POS[which][sharp ? 'sharps' : 'flats'];
        for (var i = 0; i < nAcc; i++) parts.push(glyph(kx + i * GAP * 1.05, yOf(pos[i], which) + GAP * (sharp ? 0.45 : 0.3), sharp ? GL.sharp : GL.flat, GAP * 2.6));
      });
    }
    // time signature
    if (opts.ts && !opts.hideTs) {
      var tsp = String(opts.ts).split('/'), tx = x + clefW + keyW + GAP * 1.2;
      staffYs.forEach(function (sy) {
        parts.push(text(tx, sy + GAP * 1.82, tsp[0], GAP * 2.5, { weight: 800, font: 'Georgia, serif' }));
        parts.push(text(tx, sy + GAP * 3.82, tsp[1], GAP * 2.5, { weight: 800, font: 'Georgia, serif' }));
      });
    }
    // notes
    var beamGroups = beams(ev, opts.ts);
    var stemInfo = [];
    ev.forEach(function (e, i) {
      var nx = xs[i];
      var color = (opts.colors && opts.colors[i]) || (opts.highlight === i ? '#c98a12' : (e.color || INK));
      if (e.m == null && e.slot == null) { // rest
        var which0 = e.staff || 'treble';
        var sy0 = which0 === 'bass' && grand ? yB : y0;
        var midY = sy0 + (nLines === 1 ? 0 : GAP * 2);
        if (nLines < 5 && clef === 'none') midY = sy0 + (nLines - 1) * GAP / 2;
        var g = { 4: GL.rw, 3: GL.rh, 2: GL.rh, 1.5: GL.rq, 1: GL.rq, 0.5: GL.re, 0.75: GL.re, 0.25: GL.rs }[e.d] || GL.rq;
        var dy = e.d >= 4 ? -GAP * 0.0 : e.d >= 2 ? GAP * 0.0 : GAP * 0.0;
        parts.push(glyph(nx, midY + GAP * 1.0 + dy, g, GAP * 4, color));
        if (opts.labels === 'rhythm') parts.push(text(nx, bottom - GAP * 0.8, e.d >= 1 ? 'sh' : 'sh', GAP * 1.5, { fill: '#6b6152', font: 'Nunito, sans-serif', weight: 700 }));
        stemInfo.push(null);
        if (e.bar) parts.push(barline(nx, i));
        return;
      }
      var chord = Array.isArray(e.n) ? e.n : [e.n];
      var heads = [];
      chord.forEach(function (nm, ci) {
        var which, step, ny;
        if (e.slot != null) { which = 'treble'; ny = y0 + staffH - e.slot * GAP / 2; step = null; }
        else {
          var sp = T.spell(nm);
          which = grand ? (e.staff || (sp.step < 28 ? 'bass' : 'treble')) : (clef === 'bass' ? 'bass' : 'treble');
          step = sp.step; ny = yOf(step, which);
          // ledger lines
          var top = which === 'bass' ? TOP.bass : TOP.treble, bot = top - 8;
          for (var s = top + 2; s <= step; s += 2) parts.push(line(nx - GAP * 1.05, yOf(s, which), nx + GAP * 1.05, yOf(s, which), 1.6));
          for (var s2 = bot - 2; s2 >= step; s2 -= 2) parts.push(line(nx - GAP * 1.05, yOf(s2, which), nx + GAP * 1.05, yOf(s2, which), 1.6));
          // accidental (shown unless the key signature covers it)
          if ((sp.acc !== 0 || sp.natural) && !e.hideAcc) {
            var inKey = key && ((sp.acc === 1 && key.sharps.indexOf(sp.letter) >= 0) || (sp.acc === -1 && key.flats.indexOf(sp.letter) >= 0));
            if (!inKey || opts.showAcc) parts.push(glyph(nx - GAP * 1.75, ny + GAP * 0.4, sp.acc === 1 ? GL.sharp : sp.acc === -1 ? GL.flat : GL.natural, GAP * 2.6, color));
          } else if (key && !opts.noNaturals) {
            var cov = (key.sharps.indexOf(sp.letter) >= 0) || (key.flats.indexOf(sp.letter) >= 0);
            if (cov && e.forceNatural) parts.push(glyph(nx - GAP * 1.75, ny + GAP * 0.4, GL.natural, GAP * 2.6, color));
          }
        }
        var hollow = e.d >= 2 && !opts.headsOnly;
        if (!(opts.stick && e.d < 2)) parts.push(noteHead(nx, ny, hollow, color, e.d >= 4 && !opts.headsOnly));
        heads.push({ y: ny, which: which, step: step }); headInfo[i] = { x: nx, y: ny };
        if (opts.labels && opts.labels !== 'rhythm' && ci === 0) {
          var lab = Array.isArray(opts.labels) ? opts.labels[i] : opts.labels === 'solfa' ? T.solfa(e.m, opts.tonic || 60) : opts.labels === 'names' ? T.letterOf(nm) : (e.label || '');
          if (lab) parts.push(text(nx, bottom - GAP * 0.8, lab, GAP * 1.6, { fill: color === INK ? '#3a352c' : color, font: 'Nunito, sans-serif', weight: 800 }));
        }
      });
      if (opts.labels === 'rhythm') parts.push(text(nx, bottom - GAP * 0.8, e.d >= 4 ? 'ta-a-a-a' : e.d >= 3 ? 'ta-a-a' : e.d >= 2 ? 'ta-a' : e.d >= 1 ? 'ta' : e.d >= 0.5 ? 'ti' : 'ti', GAP * 1.5, { fill: '#3a352c', font: 'Nunito, sans-serif', weight: 800 }));
      // dot
      if ([3, 1.5, 0.75].indexOf(e.d) >= 0) heads.forEach(function (hd) { var dy = (hd.step != null && hd.step % 2 === 0) ? -GAP / 2 : 0; parts.push('<circle cx="' + (nx + GAP * 1.25) + '" cy="' + (hd.y + dy) + '" r="' + GAP * 0.2 + '" fill="' + color + '"/>'); });
      // stem
      if (e.d < 4 && !opts.headsOnly) {
        var ys = heads.map(function (hd) { return hd.y; });
        var hi = Math.min.apply(null, ys), lo = Math.max.apply(null, ys);
        var which2 = heads[0].which, mid = (which2 === 'bass' ? (grand ? yB : y0) : y0) + GAP * 2;
        var up = opts.stemsUp != null ? opts.stemsUp : (clef === 'none' ? true : ((hi + lo) / 2 >= mid));
        if (e.stem) up = e.stem === 'up';
        var sx = up ? nx + GAP * 0.58 : nx - GAP * 0.58;
        var y1 = up ? lo : hi, y2 = up ? hi - GAP * 3.4 : lo + GAP * 3.4;
        if (opts.stick) { sx = nx; y1 = (clef === 'none' ? y0 + staffH : lo) + GAP * 0.5; y2 = y1 - GAP * 3.6; up = true; }
        stemInfo.push({ x: sx, y1: y1, y2: y2, up: up, color: color, d: e.d });
      } else stemInfo.push(null);
      if (e.stac) { var sy2 = stemInfo[i] && stemInfo[i].up ? Math.max.apply(null, heads.map(function (hd) { return hd.y; })) + GAP * 1.1 : Math.min.apply(null, heads.map(function (hd) { return hd.y; })) - GAP * 1.1; parts.push('<circle cx="' + nx + '" cy="' + sy2 + '" r="' + GAP * 0.22 + '" fill="' + color + '"/>'); }
      if (e.bar) parts.push(barline(nx, i));
    });
    // beams: align stems in a group, then draw
    var beamed = {};
    beamGroups.forEach(function (gr) {
      var st = gr.map(function (i) { return stemInfo[i]; });
      if (st.some(function (s) { return !s; })) return;
      var up = st.filter(function (s) { return s.up; }).length * 2 >= st.length;
      st.forEach(function (s, k) { var nx = xs[gr[k]]; s.up = up; s.x = up ? nx + GAP * 0.58 : nx - GAP * 0.58; if (opts.stick) s.x = nx; });
      var ends = st.map(function (s) { return up ? s.y1 - GAP * 3.3 : s.y1 + GAP * 3.3; });
      var yEnd = up ? Math.min.apply(null, ends) : Math.max.apply(null, ends);
      if (opts.stick) yEnd = st[0].y2;
      st.forEach(function (s) { s.y2 = yEnd; });
      var bw = GAP * 0.5, c = st[0].color;
      var x1 = st[0].x, x2 = st[st.length - 1].x;
      parts.push('<rect x="' + (x1 - 0.7) + '" y="' + (up ? yEnd : yEnd - bw) + '" width="' + (x2 - x1 + 1.4) + '" height="' + bw + '" fill="' + c + '"/>');
      // second beam for sixteenths
      for (var k = 0; k < st.length; k++) {
        if (st[k].d <= 0.25) {
          var a = st[k].x, b = (st[k + 1] && st[k + 1].d <= 0.25) ? st[k + 1].x : (k > 0 ? st[k].x - GAP * 0.9 : st[k].x + GAP * 0.9);
          var yy = up ? yEnd + bw * 1.7 : yEnd - bw * 2.7;
          if (!(k > 0 && st[k - 1].d <= 0.25 && !(st[k + 1] && st[k + 1].d <= 0.25))) parts.push('<rect x="' + Math.min(a, b) + '" y="' + yy + '" width="' + Math.abs(b - a) + '" height="' + bw + '" fill="' + c + '"/>');
        }
      }
      gr.forEach(function (i) { beamed[i] = true; });
    });
    stemInfo.forEach(function (s, i) {
      if (!s) return;
      parts.push(line(s.x, s.y1, s.x, s.y2, 1.7, s.color));
      if (!beamed[i] && s.d < 1) { // flags
        var dir = s.up ? 1 : -1, fx = s.x, fy = s.y2;
        var flag = function (oy) { return '<path d="M' + fx + ' ' + (fy + oy) + ' c ' + GAP * 0.2 + ' ' + dir * GAP * 1.1 + ' ' + GAP * 1.4 + ' ' + dir * GAP * 1.3 + ' ' + GAP * 0.9 + ' ' + dir * GAP * 2.8 + ' c ' + GAP * 0.25 + ' ' + (-dir) * GAP * 1.2 + ' ' + (-GAP * 0.5) + ' ' + (-dir) * GAP * 1.6 + ' ' + (-GAP * 0.9) + ' ' + (-dir) * GAP * 1.9 + 'z" fill="' + s.color + '"/>'; };
        parts.push(flag(0));
        if (s.d <= 0.25) parts.push(flag(dir * GAP * 0.9));
      }
    });
    (opts.arcs || []).forEach(function (a) {
      var A0 = headInfo[a[0]], B0 = headInfo[a[1]]; if (!A0 || !B0) return;
      var mid = y0 + 2 * GAP, dir = A0.y >= mid ? 1 : -1, xa = A0.x + GAP * 0.6, xb = B0.x - GAP * 0.6, ya = A0.y + dir * GAP * 0.8, yb = B0.y + dir * GAP * 0.8;
      var lift = (a[2] === 'slur' ? 2.2 : 1.3) * GAP * dir, yc = (dir > 0 ? Math.max(ya, yb) : Math.min(ya, yb)) + lift;
      parts.push('<path d="M' + xa.toFixed(1) + ' ' + ya.toFixed(1) + ' Q ' + ((xa + xb) / 2).toFixed(1) + ' ' + yc.toFixed(1) + ' ' + xb.toFixed(1) + ' ' + yb.toFixed(1) + '" fill="none" stroke="' + INK + '" stroke-width="' + (a[2] === 'slur' ? 2.2 : 2) + '" stroke-linecap="round"/>');
    });
    if (opts.endBar !== false && ev.length && clef !== 'none') {
      var ex = width - GAP * 0.6, eyTop = y0, eyBot = grand ? yB + staffH : y0 + staffH;
      parts.push(line(ex - GAP * 0.55, eyTop, ex - GAP * 0.55, eyBot, 1.4));
      parts.push('<rect x="' + (ex - GAP * 0.3) + '" y="' + eyTop + '" width="' + GAP * 0.35 + '" height="' + (eyBot - eyTop) + '" fill="' + INK + '"/>');
    }
    function barline(nx, i) {
      var bx = (xs[i + 1] != null ? (nx + xs[i + 1]) / 2 + GAP * 0.2 : nx + GAP * 2);
      if (i === ev.length - 1) return '';
      var top = y0, bot = grand ? yB + staffH : y0 + staffH;
      if (nLines === 1) { top = y0 - GAP * 1.5; bot = y0 + GAP * 1.5; }
      return line(bx, top, bx, bot, 1.4);
    }
    var h = bottom;
    var cls = opts.cls ? ' class="' + opts.cls + '"' : '';
    return '<svg' + cls + ' viewBox="0 0 ' + Math.round(width) + ' ' + Math.round(h) + '" role="img" aria-label="' + esc(opts.aria || 'music') + '" xmlns="http://www.w3.org/2000/svg" style="max-height:' + (opts.maxH || 260) + 'px">' + parts.join('') + '</svg>';
  };
  /** beam groups (arrays of event indices): eighths/sixteenths inside one beat (4/4, 3/4, 2/4) or 3 eighths (6/8) */
  function beams(ev, ts) {
    var groupLen = /\/8$/.test(ts || '') ? 1.5 : 1, out = [], cur = [], pos = 0, curStart = 0;
    ev.forEach(function (e, i) {
      var g = Math.floor(pos / groupLen + 1e-6);
      var beamable = e.d < 1 && (e.m != null || e.slot != null);
      if (beamable && cur.length && Math.floor(curStart / groupLen + 1e-6) === g) cur.push(i);
      else { if (cur.length > 1) out.push(cur); cur = beamable ? [i] : []; curStart = pos; }
      pos += e.d;
      if (e.bar) { if (cur.length > 1) out.push(cur); cur = []; }
    });
    if (cur.length > 1) out.push(cur);
    return out;
  }
  N.beams = beams;

  // ---------- keyboard diagram ----------
  /** keys({from, to, marks:{midi: color}, labels:{midi: text}, fingers:{midi: n}}) -> SVG */
  N.keys = function (o) {
    o = o || {};
    var from = o.from || 60, to = o.to || 72, W = 40, H = 150, BW = 24, BH = 92;
    var whites = []; for (var m = from; m <= to; m++) if (!T.isBlack(m)) whites.push(m);
    var parts = [], wx = {};
    whites.forEach(function (m, i) { wx[m] = i * W; var c = (o.marks && o.marks[m]) || '#fffdf6'; parts.push('<rect x="' + (i * W + 1) + '" y="1" width="' + (W - 2) + '" height="' + H + '" rx="5" fill="' + c + '" stroke="#5a3a22" stroke-width="2"/>'); });
    for (var b = from; b <= to; b++) if (T.isBlack(b) && wx[b - 1] != null) { var c2 = (o.marks && o.marks[b]) || '#2a2118'; parts.push('<rect x="' + (wx[b - 1] + W - BW / 2) + '" y="1" width="' + BW + '" height="' + BH + '" rx="4" fill="' + c2 + '" stroke="#1b1a17" stroke-width="1.5"/>'); }
    whites.forEach(function (m) { var lab = o.labels && o.labels[m]; if (lab) parts.push(text(wx[m] + W / 2, H - 14, lab, 20, { weight: 800, font: 'Nunito, sans-serif' })); var f = o.fingers && o.fingers[m]; if (f) parts.push('<circle cx="' + (wx[m] + W / 2) + '" cy="' + (H - 48) + '" r="13" fill="#2e6fb5"/>' + text(wx[m] + W / 2, H - 41, String(f), 19, { fill: '#fff', weight: 800, font: 'Nunito, sans-serif' })); });
    return '<svg viewBox="0 0 ' + (whites.length * W + 2) + ' ' + (H + 3) + '" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="keyboard" style="max-height:' + (o.maxH || 170) + 'px">' + parts.join('') + '</svg>';
  };

  // ---------- recorder fingering chart ----------
  // holes: string of 8 chars for thumb + holes 1..7: 'x' closed, 'o' open, 'h' half (thumb pinch)
  N.FINGERINGS = {
    baroque: { C4: 'xxxxxxxx', D4: 'xxxxxxxo', E4: 'xxxxxxoo', F4: 'xxxxxoxx', 'F#4': 'xxxxoxxo', G4: 'xxxxoooo', 'G#4': 'xxxoxxxo', A4: 'xxxooooo', Bb4: 'xxoxxooo', B4: 'xxoooooo', C5: 'xoxooooo', 'C#5': 'oxxooooo', D5: 'ooxooooo', E5: 'hxxxxxoo' },
    german: { C4: 'xxxxxxxx', D4: 'xxxxxxxo', E4: 'xxxxxxoo', F4: 'xxxxxooo', 'F#4': 'xxxxoxxx', G4: 'xxxxoooo', 'G#4': 'xxxoxooo', A4: 'xxxooooo', Bb4: 'xxoxxooo', B4: 'xxoooooo', C5: 'xoxooooo', 'C#5': 'oxxooooo', D5: 'ooxooooo', E5: 'hxxxxxoo' },
  };
  N.fingering = function (note, system) { var f = N.FINGERINGS[system || 'baroque'] || N.FINGERINGS.baroque; return f[note] || f[T.name(T.midi(note))] || null; };
  N.recorder = function (note, system, o) {
    o = o || {};
    var f = N.fingering(note, system);
    var parts = [];
    var W = 120, H = 360;
    parts.push('<defs><linearGradient id="rwood" x1="0" x2="1"><stop offset="0" stop-color="#e9d9b4"/><stop offset=".5" stop-color="#fbf1da"/><stop offset="1" stop-color="#d9c294"/></linearGradient></defs>');
    parts.push('<path d="M48 8 h32 q6 0 6 8 v18 l-4 6 v300 q0 12 -10 14 h-22 q-10 -2 -10 -14 v-300 l-4 -6 v-18 q0 -8 6 -8z" fill="url(#rwood)" stroke="#8a5a33" stroke-width="2.5"/>');
    parts.push('<rect x="56" y="18" width="16" height="7" rx="2" fill="#5a3a22"/>');
    var ys = [86, 120, 154, 206, 240, 274, 308];
    if (f) {
      // thumb (back) hole drawn to the left
      var th = f[0];
      parts.push('<circle cx="20" cy="70" r="13" fill="' + (th === 'x' ? '#2a2118' : '#fffdf6') + '" stroke="#2a2118" stroke-width="2.5"/>' + (th === 'h' ? '<path d="M20 57 a13 13 0 0 0 0 26z" fill="#2a2118"/>' : '') + text(20, 100, 'T', 18, { weight: 800, font: 'Nunito, sans-serif', fill: '#5a3a22' }));
      for (var i = 0; i < 7; i++) {
        var st = f[i + 1], cy = ys[i];
        parts.push('<circle cx="64" cy="' + cy + '" r="12" fill="' + (st === 'x' ? '#2a2118' : '#fffdf6') + '" stroke="#2a2118" stroke-width="2.5"/>');
        parts.push(text(100, cy + 7, String(i + 1), 18, { weight: 800, font: 'Nunito, sans-serif', fill: '#8a7a62' }));
      }
      parts.push(line(34, 180, 94, 180, 2, '#b88a2e'));
      parts.push(text(64, 352, (o.label != null ? o.label : T.letterOf(note).replace('#', '♯').replace('b', '♭')), 22, { weight: 800, font: 'Nunito, sans-serif' }));
    }
    return '<svg viewBox="0 0 ' + W + ' ' + H + '" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="recorder fingering for ' + esc(note) + '" style="max-height:' + (o.maxH || 300) + 'px">' + parts.join('') + '</svg>';
  };

  // ---------- Curwen hand signs (simple pictograms) ----------
  N.handSign = function (syl, o) {
    o = o || {};
    var skin = '#f1c9a0', st = '#8a5a33', p;
    var shapes = {
      'do': '<rect x="18" y="22" width="44" height="36" rx="12" fill="' + skin + '" stroke="' + st + '" stroke-width="3"/><path d="M24 30 h32 M24 40 h32 M24 50 h32" stroke="' + st + '" stroke-width="2"/><rect x="14" y="30" width="12" height="22" rx="6" fill="' + skin + '" stroke="' + st + '" stroke-width="3"/>',
      're': '<g transform="rotate(-30 40 40)"><rect x="10" y="30" width="58" height="20" rx="9" fill="' + skin + '" stroke="' + st + '" stroke-width="3"/><path d="M40 34 v12 M50 34 v12 M60 35 v10" stroke="' + st + '" stroke-width="2"/></g>',
      'mi': '<rect x="8" y="30" width="64" height="20" rx="9" fill="' + skin + '" stroke="' + st + '" stroke-width="3"/><path d="M42 34 v12 M52 34 v12 M62 35 v10" stroke="' + st + '" stroke-width="2"/>',
      'fa': '<rect x="20" y="16" width="40" height="32" rx="11" fill="' + skin + '" stroke="' + st + '" stroke-width="3"/><rect x="34" y="40" width="12" height="28" rx="6" fill="' + skin + '" stroke="' + st + '" stroke-width="3"/>',
      'sol': '<rect x="30" y="8" width="22" height="64" rx="10" fill="' + skin + '" stroke="' + st + '" stroke-width="3"/><path d="M34 22 h14 M34 32 h14 M34 42 h14" stroke="' + st + '" stroke-width="2"/><rect x="18" y="40" width="16" height="10" rx="5" fill="' + skin + '" stroke="' + st + '" stroke-width="3"/>',
      'la': '<path d="M10 26 q30 -6 46 10 q10 10 6 26 l-14 0 q2 -12 -6 -18 q-12 -8 -32 -4z" fill="' + skin + '" stroke="' + st + '" stroke-width="3"/>',
      'ti': '<rect x="20" y="38" width="34" height="28" rx="10" fill="' + skin + '" stroke="' + st + '" stroke-width="3"/><g transform="rotate(35 46 40)"><rect x="40" y="4" width="11" height="38" rx="5.5" fill="' + skin + '" stroke="' + st + '" stroke-width="3"/></g>',
    };
    p = shapes[syl] || shapes['do'];
    return '<svg viewBox="0 0 80 80" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="hand sign ' + esc(syl) + '" style="max-height:' + (o.maxH || 90) + 'px">' + p + '</svg>';
  };
})();

/* 04-dsp.js */
/* Music Quest — DSP and scoring (pure functions; also loaded by the Node tests). */
(function (root) {
  'use strict';
  var D = {};
  /** RMS level of a frame */
  D.rms = function (buf) { var s = 0; for (var i = 0; i < buf.length; i++) s += buf[i] * buf[i]; return Math.sqrt(s / buf.length); };
  /**
   * YIN pitch detector (de Cheveigné & Kawahara 2002) with parabolic interpolation.
   * Returns {freq, prob} or null. minF/maxF bound the search (defaults 70..2600 Hz).
   */
  D.yin = function (buf, sr, opts) {
    opts = opts || {};
    var thr = opts.threshold || 0.12, minF = opts.minF || 70, maxF = opts.maxF || 2600;
    var n = buf.length, half = Math.floor(n / 2);
    var tauMin = Math.max(2, Math.floor(sr / maxF)), tauMax = Math.min(half - 1, Math.ceil(sr / minF));
    var d = new Float32Array(tauMax + 2);
    for (var tau = 1; tau <= tauMax + 1; tau++) {
      var s = 0;
      for (var i = 0; i < half; i++) { var df = buf[i] - buf[i + tau]; s += df * df; }
      d[tau] = s;
    }
    // cumulative mean normalized difference
    var cmnd = new Float32Array(tauMax + 2); cmnd[0] = 1; var run = 0;
    for (var t = 1; t <= tauMax + 1; t++) { run += d[t]; cmnd[t] = run ? d[t] * t / run : 1; }
    var best = -1;
    for (var t2 = tauMin; t2 <= tauMax; t2++) {
      if (cmnd[t2] < thr) { while (t2 + 1 <= tauMax && cmnd[t2 + 1] < cmnd[t2]) t2++; best = t2; break; }
    }
    if (best < 0) { // no dip under the threshold: take the global minimum if it is reasonably low
      var mv = 1e9; for (var t3 = tauMin; t3 <= tauMax; t3++) if (cmnd[t3] < mv) { mv = cmnd[t3]; best = t3; }
      if (mv > (opts.loose || 0.3)) return null;
    }
    var x0 = best > 1 ? cmnd[best - 1] : cmnd[best], x2 = best + 1 <= tauMax + 1 ? cmnd[best + 1] : cmnd[best], x1 = cmnd[best];
    var denom = 2 * (2 * x1 - x2 - x0), shift = denom ? (x2 - x0) / denom : 0;
    if (Math.abs(shift) > 1) shift = 0;
    var period = best + shift;
    return { freq: sr / period, prob: 1 - Math.min(1, cmnd[best]) };
  };
  D.freqToMidi = function (f) { return 69 + 12 * Math.log2(f / 440); };
  D.midiToFreq = function (m) { return 440 * Math.pow(2, (m - 69) / 12); };
  /** nearest note + cents offset */
  D.noteOf = function (f) { var m = D.freqToMidi(f), r = Math.round(m); return { midi: r, cents: Math.round((m - r) * 100), exact: m }; };
  /**
   * Does a heard frequency match a target written note?
   * transpose: semitones the instrument sounds above written (soprano recorder: +12). Octave slips are forgiven when octaveOk.
   */
  D.matches = function (freq, targetMidi, opts) {
    opts = opts || {};
    var tr = opts.transpose || 0, tol = opts.cents || 45;
    var m = D.freqToMidi(freq) - tr;
    var diff = (m - targetMidi) * 100;
    if (Math.abs(diff) <= tol) return { ok: true, cents: Math.round(diff), octave: 0 };
    if (opts.octaveOk) for (var o = -1; o <= 1; o += 2) { var d2 = (m - targetMidi - 12 * o) * 100; if (Math.abs(d2) <= tol) return { ok: true, cents: Math.round(d2), octave: o }; }
    return { ok: false, cents: Math.round(diff), octave: 0 };
  };

  /**
   * Rhythm scoring. expected: onset times (s); taps: tap times (s), both relative to the same clock.
   * Returns {grades:[{exp, tap, err, grade}], perfect, good, miss, extra, score (0..1), meanErr, pass}
   */
  D.scoreTaps = function (expected, taps, opts) {
    opts = opts || {};
    var win = opts.window || 0.22, perfect = opts.perfect || 0.075, good = opts.good || 0.15;
    var used = new Array(taps.length).fill(false), grades = [], errs = [];
    expected.forEach(function (et) {
      var bi = -1, be = 1e9;
      for (var i = 0; i < taps.length; i++) { if (used[i]) continue; var e = Math.abs(taps[i] - et); if (e < be) { be = e; bi = i; } }
      if (bi >= 0 && be <= win) {
        used[bi] = true;
        var err = taps[bi] - et; errs.push(err);
        grades.push({ exp: et, tap: taps[bi], err: err, grade: Math.abs(err) <= perfect ? 'perfect' : Math.abs(err) <= good ? 'good' : 'ok' });
      } else grades.push({ exp: et, tap: null, err: null, grade: 'miss' });
    });
    var extra = used.filter(function (u) { return !u; }).length;
    var c = { perfect: 0, good: 0, ok: 0, miss: 0 };
    grades.forEach(function (g) { c[g.grade]++; });
    var n = expected.length || 1;
    var score = Math.max(0, (c.perfect + 0.8 * c.good + 0.5 * c.ok - 0.5 * extra) / n);
    var meanErr = errs.length ? errs.reduce(function (a, b) { return a + b; }, 0) / errs.length : 0;
    return { grades: grades, perfect: c.perfect, good: c.good, ok: c.ok, miss: c.miss, extra: extra, score: score, meanErr: meanErr, pass: score >= (opts.passAt || 0.7) && c.miss <= Math.max(1, Math.floor(n / 6)) };
  };
  /** onset times (s) from beat durations at bpm starting at t0 (rests skipped) */
  D.onsets = function (events, bpm, t0) {
    var spb = 60 / bpm, t = t0 || 0, out = [];
    events.forEach(function (e) { if (e.m != null || e.tap) out.push(t); t += e.d * spb; });
    return out;
  };
  /** simple sound-activity detector state machine: feed levels, get whether the player is playing */
  D.activity = function (opts) {
    opts = opts || {};
    var thr = opts.threshold || 0.02, last = -1e9;
    return { feed: function (level, t) { if (level > thr) last = t; return t - last < (opts.holdMs || 1500); }, lastActive: function () { return last; } };
  };

  if (root && root.MQ) root.MQ.dsp = D;
  if (typeof module === 'object' && module.exports) module.exports = D;
})(typeof window !== 'undefined' ? window : null);

/* 05-input.js */
/* Music Quest — instrument input: on-screen piano, Mac keyboard, Web MIDI, microphone pitch, tap pad. */
(function () {
  'use strict';
  var MQ = window.MQ, T = MQ.theory, A = MQ.audio, D = MQ.dsp;
  var I = (MQ.input = {});
  var subs = [];
  I.on = function (fn) { subs.push(fn); return function () { subs = subs.filter(function (f) { return f !== fn; }); }; };
  I.emit = function (ev) {
    ev.t = ev.t != null ? ev.t : A.now();
    if (ev.type === 'note') { if (MQ.P) MQ.P.stats.notesPlayed = (MQ.P.stats.notesPlayed || 0) + 1; I.lastActivity = Date.now(); }
    subs.slice().forEach(function (f) { try { f(ev); } catch (e) { MQ.logError(e); } });
    MQ.emit('input', ev);
  };
  I.lastActivity = 0;
  /** convert a DOM event time to AudioContext time */
  I.ctxTime = function (domEvent) {
    var now = A.now();
    if (!domEvent || !domEvent.timeStamp) return now;
    var lag = (performance.now() - domEvent.timeStamp) / 1000;
    return now - Math.max(0, Math.min(lag, 0.2));
  };

  // ---------- on-screen piano ----------
  var KEYMAP = { a: 0, w: 1, s: 2, e: 3, d: 4, f: 5, t: 6, g: 7, y: 8, h: 9, u: 10, j: 11, k: 12, o: 13, l: 14, p: 15, ';': 16, "'": 17 };
  I.KEYMAP = KEYMAP;
  var pianos = [];
  /**
   * MQ.piano({from, to, labels:'auto'|'letters'|'solfa'|'none', sound:true, inst, onNote(midi), keyBase})
   * returns {el, mark(midi, cls), unmark(midi), clear(), flash(midi, cls), destroy()}
   */
  MQ.piano = function (opts) {
    opts = opts || {};
    var from = opts.from || 60, to = opts.to || 72;
    var el = MQ.h('div.piano', { 'data-instrument': 'piano', role: 'group', 'aria-label': 'Piano keyboard' });
    var keys = {}, held = {};
    var whites = [];
    for (var m = from; m <= to; m++) if (!T.isBlack(m)) whites.push(m);
    var whiteW = 100 / whites.length;
    var inner = MQ.h('div.piano-keys', { style: { '--n': whites.length } });
    el.appendChild(inner);
    function labelFor(mm) {
      var mode = opts.labels || 'auto';
      if (mode === 'auto') mode = (MQ.P && MQ.P.settings.names) || 'letters';
      if (mode === 'none') return '';
      if (mode === 'solfa') return T.solfa(mm, opts.tonic || 60);
      if (mode === 'cmark') return mm % 12 === 0 ? 'C' : '';
      return T.pcName(mm);
    }
    whites.forEach(function (mm, i) {
      var k = MQ.h('div.key.white', { 'data-midi': mm, style: { left: (i * whiteW) + '%', width: whiteW + '%' } }, MQ.h('span.klabel', labelFor(mm)));
      if (mm === 60 && opts.markC !== false) k.classList.add('middle-c');
      keys[mm] = k; inner.appendChild(k);
    });
    for (var b = from; b <= to; b++) if (T.isBlack(b)) {
      var wi = whites.indexOf(b - 1); if (wi < 0) continue;
      var kb = MQ.h('div.key.black', { 'data-midi': b, style: { left: ((wi + 1) * whiteW - whiteW * 0.3) + '%', width: (whiteW * 0.6) + '%' } });
      keys[b] = kb; inner.appendChild(kb);
    }
    var pointerDown = false;
    function press(mm, ev, src) {
      if (!keys[mm] || held[mm]) return;
      keys[mm].classList.add('down');
      held[mm] = opts.sound === false ? { off: function () {} } : A.noteOn(mm, 0.8, opts.inst);
      var e = { type: 'note', midi: mm, vel: 0.8, src: src || 'screen', t: I.ctxTime(ev) };
      if (opts.onNote) opts.onNote(mm, e);
      I.emit(e);
    }
    function release(mm) { if (!held[mm]) return; held[mm].off(); delete held[mm]; if (keys[mm]) keys[mm].classList.remove('down'); I.emit({ type: 'noteoff', midi: mm, src: 'screen' }); }
    inner.addEventListener('pointerdown', function (e) {
      var k = e.target.closest('.key'); if (!k) return;
      e.preventDefault(); pointerDown = true;
      try { inner.setPointerCapture && inner.releasePointerCapture(e.pointerId); } catch (x) {}
      press(+k.getAttribute('data-midi'), e);
    });
    inner.addEventListener('pointerover', function (e) { if (!pointerDown) return; var k = e.target.closest('.key'); if (k) press(+k.getAttribute('data-midi'), e); });
    inner.addEventListener('pointerout', function (e) { var k = e.target.closest('.key'); if (k) release(+k.getAttribute('data-midi')); });
    var up = function () { pointerDown = false; Object.keys(held).forEach(function (mm) { release(+mm); }); };
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    var api = {
      el: el, from: from, to: to,
      mark: function (mm, cls) { if (keys[mm]) keys[mm].classList.add(cls || 'mark'); },
      unmark: function (mm, cls) { if (keys[mm]) keys[mm].classList.remove(cls || 'mark'); },
      clear: function () { Object.keys(keys).forEach(function (mm) { keys[mm].classList.remove('mark', 'good', 'hint', 'bad', 'next', 'played'); }); },
      flash: function (mm, cls) { if (!keys[mm]) return; keys[mm].classList.add(cls || 'good'); setTimeout(function () { if (keys[mm]) keys[mm].classList.remove(cls || 'good'); }, 450); },
      setLabels: function (mode) { opts.labels = mode; Object.keys(keys).forEach(function (mm) { var s = keys[mm].querySelector('.klabel'); if (s) s.textContent = labelFor(+mm); }); },
      press: press, release: release, keys: keys,
      keyBase: opts.keyBase || (from <= 60 && to >= 72 ? 60 : from - (from % 12)),
      destroy: function () { window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up); pianos = pianos.filter(function (p) { return p !== api; }); },
    };
    pianos.push(api);
    return api;
  };
  // Mac keyboard: A W S E D F T G Y H U J K ... plays the most recent piano; Z / X shift the octave.
  var downKeys = {};
  window.addEventListener('keydown', function (e) {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    var tg = e.target; if (tg && (tg.tagName === 'INPUT' || tg.tagName === 'TEXTAREA' || tg.isContentEditable)) return;
    var p = pianos[pianos.length - 1];
    var k = (e.key || '').toLowerCase();
    if (e.key === ' ' || e.code === 'Space') { if (I.tapListeners > 0) { e.preventDefault(); if (!e.repeat) I.emit({ type: 'tap', src: 'space', t: I.ctxTime(e) }); } return; }
    if (!p || !document.body.contains(p.el)) return;
    if (k === 'z') { p.keyBase -= 12; MQ.toast('Keys start at ' + T.name(p.keyBase)); return; }
    if (k === 'x') { p.keyBase += 12; MQ.toast('Keys start at ' + T.name(p.keyBase)); return; }
    if (!(k in KEYMAP) || e.repeat) return;
    var mm = p.keyBase + KEYMAP[k];
    if (mm < p.from || mm > p.to) return;
    e.preventDefault(); downKeys[k] = mm; p.press(mm, e, 'keyboard');
  });
  window.addEventListener('keyup', function (e) {
    var k = (e.key || '').toLowerCase(); var p = pianos[pianos.length - 1];
    if (downKeys[k] != null && p) { p.release(downKeys[k]); delete downKeys[k]; }
  });

  // ---------- tap pad (rhythm) ----------
  I.tapListeners = 0;
  MQ.tapPad = function (opts) {
    opts = opts || {};
    var el = MQ.h('div.tappad', { 'data-instrument': 'tap', role: 'button', 'aria-label': opts.label || 'Tap', tabindex: '-1' }, [MQ.h('span.tappad-icon', opts.icon || '🥁'), MQ.h('span.tappad-label', opts.label || 'Tap')]);
    el.addEventListener('pointerdown', function (e) {
      e.preventDefault(); el.classList.add('hit'); setTimeout(function () { el.classList.remove('hit'); }, 110);
      if (opts.sound !== false) A.hit(opts.hit || 'wood');
      I.emit({ type: 'tap', src: 'pad', t: I.ctxTime(e) });
    });
    I.tapListeners++;
    return { el: el, destroy: function () { I.tapListeners = Math.max(0, I.tapListeners - 1); } };
  };

  // ---------- Web MIDI ----------
  var midi = (MQ.midi = { access: null, inputs: [], status: 'off', sustain: false });
  midi.supported = function () { return !!navigator.requestMIDIAccess; };
  midi.init = function () {
    if (!midi.supported()) { midi.status = 'unsupported'; return Promise.resolve(false); }
    if (midi.access) return Promise.resolve(true);
    return navigator.requestMIDIAccess({ sysex: false }).then(function (acc) {
      midi.access = acc; midi.status = 'on';
      var hook = function () {
        midi.inputs = [];
        acc.inputs.forEach(function (inp) { midi.inputs.push(inp.name || 'MIDI device'); inp.onmidimessage = onMsg; });
        MQ.emit('midi', midi.inputs);
      };
      hook(); acc.onstatechange = hook;
      return true;
    }, function () { midi.status = 'denied'; return false; });
  };
  function onMsg(e) {
    var d = e.data; if (!d || d.length < 2) return;
    var cmd = d[0] & 0xf0, note = d[1], vel = d.length > 2 ? d[2] : 0;
    var t = I.ctxTime(e);
    if (cmd === 0x90 && vel > 0) {
      if (MQ.P && MQ.P.settings.midiSound) A.note(note, { vel: vel / 127, dur: 0.5 });
      I.emit({ type: 'note', midi: note, vel: vel / 127, src: 'midi', t: t });
      pianos.forEach(function (p) { if (p.keys[note]) { p.keys[note].classList.add('down'); } });
    } else if (cmd === 0x80 || (cmd === 0x90 && vel === 0)) {
      I.emit({ type: 'noteoff', midi: note, src: 'midi', t: t });
      pianos.forEach(function (p) { if (p.keys[note]) p.keys[note].classList.remove('down'); });
    } else if (cmd === 0xb0 && note === 64) midi.sustain = vel >= 64;
  }
  midi._onMsg = onMsg; // for tests

  // ---------- microphone ----------
  var mic = (MQ.mic = { on: false, level: 0, lastActive: 0, stream: null, transpose: 0 });
  var analyser = null, buf = null, loopId = null, srcNode = null, stable = { m: null, n: 0, emitted: false }, silentFrames = 0;
  mic.supported = function () { return !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia); };
  mic.start = function () {
    if (mic.on) return Promise.resolve(true);
    if (!mic.supported()) return Promise.resolve(false);
    var ctx = A.ctx(); if (!ctx) return Promise.resolve(false);
    return navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } }).then(function (stream) {
      mic.stream = stream; mic.on = true;
      srcNode = ctx.createMediaStreamSource(stream); mic.source = srcNode;
      analyser = ctx.createAnalyser(); analyser.fftSize = 2048; buf = new Float32Array(analyser.fftSize);
      srcNode.connect(analyser);
      loopId = setInterval(poll, 40);
      MQ.emit('mic', true);
      return true;
    }, function (err) { mic.error = String(err && err.name || err); return false; });
  };
  mic.stop = function () {
    if (!mic.on) return;
    clearInterval(loopId); mic.on = false;
    try { mic.stream.getTracks().forEach(function (t) { t.stop(); }); } catch (e) {}
    try { srcNode.disconnect(); } catch (e) {}
    MQ.emit('mic', false);
  };
  mic.threshold = 0.012;
  function poll() {
    if (!analyser) return;
    analyser.getFloatTimeDomainData(buf);
    var lvl = D.rms(buf); mic.level = lvl;
    var now = Date.now();
    if (lvl > mic.threshold * 1.5) { mic.lastActive = now; I.lastActivity = now; }
    MQ.emit('miclevel', lvl);
    if (lvl < mic.threshold) { silentFrames++; if (silentFrames > 2) { stable = { m: null, n: 0, emitted: false }; } return; }
    silentFrames = 0;
    var r = D.yin(buf, A.ctx().sampleRate, { threshold: 0.15 });
    if (!r || r.prob < 0.7) return;
    var nn = D.noteOf(r.freq);
    if (nn.midi === stable.m) stable.n++; else stable = { m: nn.midi, n: 1, emitted: false };
    MQ.emit('micpitch', { freq: r.freq, midi: nn.midi, cents: nn.cents, level: lvl });
    if (stable.n >= 3 && !stable.emitted) {
      stable.emitted = true;
      I.emit({ type: 'micnote', midi: nn.midi, freq: r.freq, cents: nn.cents, level: lvl, src: 'mic', t: MQ.audio.now() - 0.05 });
    }
  }
  mic._poll = poll;
})();

/* 06-wallet.js */
/* Music Quest — rewards: Family Wallet hooks (shared module), Gold Goldbeetle secrets, belt badges, activity. */
(function () {
  'use strict';
  var MQ = window.MQ;
  var W = (MQ.wallet = {});
  var APP = 'music';
  function FW() { return window.FamilyWallet || null; }
  W.FW = FW;
  W.skin = function () { return (MQ.P && MQ.P.settings.look === 'grove') ? 'grove' : 'oldrealm'; };
  W.log = []; // every hook call (tests read this)
  function rec(kind, data) { W.log.push({ kind: kind, data: data, at: Date.now() }); if (W.log.length > 200) W.log.shift(); MQ.emit('wallet', { kind: kind, data: data }); }

  // ---------- earning hooks ----------
  // v2 "no farming": correct answers pay gemcoins once per item (30 days); wrong answers still feed the guessing check
  W.answer = function (correct, lessonId, itemId) {
    rec('answer', { correct: correct, lessonId: lessonId });
    var f = FW(); if (!f) return 0;
    if (!correct) { try { return f.answer(APP, false, 'music:' + lessonId); } catch (e) { MQ.logError(e); } return 0; }
    return MQ.v2 ? MQ.v2.gemcoinsOnce('classic:' + lessonId + (itemId ? ':' + itemId : ''), 1, 'New correct answers') : 0;
  };
  W.wrong = function (lessonId) { var f = FW(); if (f) try { f.answer(APP, false, 'music:' + lessonId); } catch (e) { MQ.logError(e); } };
  function once(id, n, reason) { var r = MQ.v2 ? MQ.v2.earnOnce(id, n, reason) : { paid: 0, banked: 0 }; W.lastPaid = r; return r.paid; }
  /** what the last classic finish really paid (v2: once per lesson; repeats pay nothing) */
  W.rewardChips = function (extra) {
    if (!MQ.who.earns()) { W.lastPaid = null; return MQ.h('div.reward', [MQ.h('span.rw', 'Nice!')]); } // the Grown-up: no rewards shown
    if ((MQ.flags && MQ.flags.TOKENS_ONLY)) { W.lastPaid = null; return MQ.h('div.reward', [MQ.h('span.rw', 'Nice work!')]); } // v2.3: tokens come from learning time only
    var r = W.lastPaid || { paid: 0, banked: 0 }, chips = [];
    if (r.paid) chips.push(MQ.h('span.rw', '+' + r.paid + ' ♪ Song shards'));
    else if (r.banked) chips.push(MQ.h('span.rw', '+' + r.banked + ' ♪ saved for tomorrow'));
    else chips.push(MQ.h('span.rw', 'Practice round: no new tokens'));
    (extra || []).forEach(function (x) { chips.push(MQ.h('span.rw', x)); });
    W.lastPaid = null;
    return MQ.h('div.reward', chips);
  };
  W.finish = function (reason, ref) { rec('finish', { reason: reason }); var daily = /^Practice quest|^Recorder practice/.test(reason); return once('classic:' + (ref || reason) + (daily ? ':' + MQ.today() : ''), 2, reason); };
  W.boss = function (reason, ref) { rec('boss', { reason: reason }); return once('classic:boss:' + (ref || reason), 3, reason); };
  W.comeback = function (reason) { rec('comeback', { reason: reason }); return 0; }; // v2: effort shows in time shards; no per-answer bonus to farm
  W.bonus = function (n, reason, tag) { rec('bonus', { n: n, reason: reason }); return once('classic:' + (tag || 'bonus') + ':' + MQ.today(), n, reason); };
  W.gemcoins = function (n, reason) { rec('gemcoins', { n: n, reason: reason }); if ((MQ.flags && MQ.flags.TOKENS_ONLY)) return 0; var f = FW(); if (f && f.earnGemcoins) try { return f.earnGemcoins(APP, n, reason); } catch (e) { MQ.logError(e); } return 0; };
  W.balance = function () { var f = FW(); try { return f ? f.balance() : null; } catch (e) { return null; } };

  // ---------- activity tracker (active learning minutes) ----------
  var tracker = null, practiceTimer = null;
  W.isLearning = function () { var c = MQ.current(); return !!(c && c.learning) && (!MQ.path || MQ.path.counts(c)); }; // v2.3: Watch never; Play only after Today
  W.isRepeat = function () { var c = MQ.current(); return !!(c && c.repeat); }; // review of graduated content: minutes count, no shards
  W.start = function () {
    var f = FW(); if (!f || tracker) return;
    if (MQ.who.earns() && !(MQ.flags && MQ.flags.TOKENS_ONLY)) { try { f.migrateApp(APP, { gemcoins: 0, tokens: 0, owned: [] }); } catch (e) { MQ.logError(e); } registerBelts(); } // v2.3: the wallet's balances are never written here
    try { tracker = f.startTracker(APP, { isLearning: W.isLearning, isRepeat: W.isRepeat }); } catch (e) { MQ.logError(e); }
    try { if (f.releaseBanked && MQ.who.earns() && !(MQ.flags && MQ.flags.TOKENS_ONLY)) f.releaseBanked(APP); } catch (e) { MQ.logError(e); }
    // sound counts as activity: the mic hears him playing his real piano or recorder
    MQ.on('miclevel', function (lvl) { if (lvl > (MQ.mic.threshold * 1.5) && W.isLearning()) W.poke('mic'); });
    MQ.on('input', function (ev) { if (ev.type === 'note' || ev.type === 'micnote' || ev.type === 'tap') W.poke(ev.src); });
  };
  W.poke = function (why) { if (tracker && tracker.poke) tracker.poke(); W.lastPoke = { why: why, at: Date.now() }; };
  /** practice timer: while it runs, recent sound (mic) or a tap within 3 minutes keeps the time active */
  W.practiceTimer = function (on) {
    clearInterval(practiceTimer); practiceTimer = null;
    if (!on) return;
    var started = Date.now();
    W.practiceStartedAt = started;
    practiceTimer = setInterval(function () {
      var now = Date.now();
      var heard = MQ.mic && MQ.mic.on && now - (MQ.mic.lastActive || 0) < 60000;
      var touched = now - (MQ.input.lastActivity || 0) < 180000;
      if (W.isLearning() && (heard || touched)) W.poke('practice');
    }, 5000);
  };

  // ---------- UI mounts (from the shared module) ----------
  W.imageFor = function (kitId) { if (MQ.art && MQ.art.isGrove()) return null; return MQ.art ? MQ.art.byKitId(kitId) : null; }; // the grove look shows emoji, never older art
  W.pinCheck = function () { return MQ.parent ? MQ.parent.askPin() : Promise.resolve(false); };
  // one counter for the whole session (re-attached to each new top bar; re-mounted only when the look changes)
  var counter = null;
  W.mountCounter = function (el) {
    var f = FW();
    if (!f) { el.appendChild(MQ.h('span.tb-fallback', '♪')); return; }
    if (counter && counter.skin !== W.skin()) { try { counter.api.destroy(); } catch (e) {} counter = null; }
    if (!counter) {
      var holder = MQ.h('span.tb-counter');
      try { counter = { skin: W.skin(), holder: holder, api: f.mountCounter(holder, { app: APP, skin: W.skin(), kidLabel: MQ.who.kidLabel(), onSwitch: function () { MQ.who.onChanged(); }, onOpen: function () { MQ.audio.sfx('select'); MQ.go('tokens'); } }) }; } catch (e) { MQ.logError(e); return; }
    }
    el.appendChild(counter.holder);
    try { counter.api.update(); } catch (e) {}
  };
  W.updateCounter = function () { if (counter && counter.api) try { counter.api.update(); } catch (e) {} };
  W.mountWallet = function (el) {
    var f = FW(); if (!f) return;
    return f.mountWallet(el, { app: APP, skin: W.skin(), imageFor: W.imageFor, pinCheck: W.pinCheck, renderSecrets: W.renderSecrets, onOpenMarket: function () { MQ.go('market'); } });
  };
  W.mountMarket = function (el) { var f = FW(); if (!f) return; return f.mountMarket(el, { app: APP, skin: W.skin(), imageFor: W.imageFor }); };
  W.mountParent = function (el) { var f = FW(); if (!f) return; return f.mountParent(el, { app: APP, skin: W.skin() }); };
  W.applyEquipped = function () {
    var f = FW(); if (!f || W._unsub || (MQ.flags && MQ.flags.TOKENS_ONLY)) return; // v2.3: no cosmetics on his screens (his items stay in the wallet)
    try {
      W._unsub = f.applyEquipped({
        setBackground: function (item) { W.equippedBg = item ? (item.image || null) : null; W.equippedBgTall = item ? (item.portrait || null) : null; if (MQ.current() && MQ.current().name === 'home') MQ.setScene('home'); },
        setBuddy: function (item) { W.buddy = item ? item.image : null; MQ.emit('buddy', W.buddy); },
        setGlimmerColor: function (item) { document.documentElement.style.setProperty('--glimmer-hue', item && item.hue != null ? item.hue : 205); },
        setMusic: function (item) { W.homeTrack = item ? item.track : null; },
        setTitle: function (item) { W.title = item ? f.itemName(item, W.skin()) : null; MQ.emit('title', W.title); },
      });
    } catch (e) { MQ.logError(e); }
  };

  // ---------- Gold Goldbeetles (18: 6 hidden finds + 12 effort achievements) ----------
  W.SECRETS = [
    { id: 'tap_glimmer', kind: 'find', name: 'Fairy tickle', hint: 'Someone on Home likes taps.' },
    { id: 'secret_song', kind: 'find', name: 'Old forest song', hint: 'Play a song from a fairy tale reedpipe.' },
    { id: 'scale_run', kind: 'find', name: 'Staircase', hint: 'Climb all the white keys from C to C.' },
    { id: 'chord_bloom', kind: 'find', name: 'Chord flower', hint: 'Three friends in one sound.' },
    { id: 'midi_hello', kind: 'find', name: 'Real piano', hint: 'Plug in a digital piano.' },
    { id: 'mic_hello', kind: 'find', name: 'Listening ears', hint: 'Let the app hear you play.' },
    { id: 'first_lesson', kind: 'effort', name: 'First steps', hint: 'Finish a path lesson.' },
    { id: 'placement', kind: 'effort', name: 'Know your level', hint: 'Finish Check my level.' },
    { id: 'boss_1', kind: 'effort', name: 'Boss beaten', hint: 'Win a boss battle.' },
    { id: 'bosses_5', kind: 'effort', name: 'Five bosses', hint: 'Win five boss battles.' },
    { id: 'practice_1', kind: 'effort', name: 'Practice quest', hint: 'Finish a piano practice quest.' },
    { id: 'practice_3days', kind: 'effort', name: 'Three days', hint: 'Practice three days in a row.' },
    { id: 'perfect3', kind: 'effort', name: 'Three perfect', hint: 'Play it right 3 times in a row.' },
    { id: 'tempo_full', kind: 'effort', name: 'Full speed', hint: 'Reach 100% tempo on a piece.' },
    { id: 'recording', kind: 'effort', name: 'Studio star', hint: 'Record yourself and listen back.' },
    { id: 'signoff3', kind: 'effort', name: 'Grown-up applause', hint: 'A grown-up hears you 3 times.' },
    { id: 'belt_white', kind: 'effort', name: 'White belt', hint: 'Earn the recorder white belt.' },
    { id: 'composer', kind: 'effort', name: 'Composer', hint: 'Save a song you wrote.' },
  ];
  W.found = function (id) { return !!(MQ.P && MQ.P.secrets.found[id]); };
  W.foundCount = function () { return MQ.P ? Object.keys(MQ.P.secrets.found).length : 0; };
  W.secret = function (id) {
    if ((MQ.flags && MQ.flags.TOKENS_ONLY)) return false; // v2.3: no Secret Treasures / Gold Goldbeetle hunt (his finds stay saved)
    if (!MQ.P || W.found(id)) return false;
    var s = W.SECRETS.filter(function (x) { return x.id === id; })[0]; if (!s) return false;
    MQ.P.secrets.found[id] = new Date().toISOString(); MQ.save();
    rec('secret', { id: id });
    var f = FW(); if (f && MQ.who.earns()) try { f.secret(APP, MQ.word('goldbeetle') + ': ' + s.name); } catch (e) { MQ.logError(e); }
    MQ.celebrateSecret && MQ.celebrateSecret(s); // shows (with its sound) at a calm moment
    return true;
  };
  W.renderSecrets = function (el) {
    el.innerHTML = '';
    var n = W.foundCount();
    el.appendChild(MQ.h('p.secrets-count', n + ' of 18 ' + MQ.word('goldbeetles')));
    var grid = MQ.h('div.secrets-grid');
    W.SECRETS.forEach(function (s) {
      var got = W.found(s.id);
      grid.appendChild(MQ.h('div.secret' + (got ? '.got' : ''), [MQ.h('span.secret-icon', got ? '🕷️' : '❔'), MQ.h('b', got ? s.name : (s.kind === 'find' ? 'Hidden' : s.name)), MQ.h('small', got ? 'Found!' : s.hint)]));
    });
    el.appendChild(grid);
    var belts = MQ.recorder ? MQ.recorder.earnedBelts() : [];
    if (belts.length) el.appendChild(MQ.h('p.secrets-count', 'Recorder belts: ' + belts.map(function (b) { return b.name; }).join(', ')));
  };
  // belt badges are free cosmetic trophies that appear once earned
  function registerBelts() {
    var f = FW(); if (!f || !MQ.recorder) return;
    var items = MQ.recorder.earnedBelts().map(W.beltItem);
    try { if (items.length) f.registerItems(items); } catch (e) { MQ.logError(e); }
  }
  W.beltItem = function (b) { return { id: 'music.belt_' + b.id, app: 'music', cat: 'trophy', price: 0, free: true, emoji: '🥋', image: null, name: { oldrealm: b.name + ' (recorder)', grove: b.name + ' (recorder)', classic: b.name + ' (recorder)' } }; };
  W.registerBelt = function (b) { var f = FW(); if (f) try { f.registerItems([W.beltItem(b)]); } catch (e) { MQ.logError(e); } };

  // ---------- streak bookkeeping for the practice track (the wallet does its own 3-day streak) ----------
  W.markPracticeDay = function () {
    var P = MQ.P, d = MQ.today();
    if (!P.practice.days[d]) P.practice.days[d] = { quests: 0 };
    P.practice.days[d].quests++;
    var streak = 0, t = new Date();
    for (var i = 0; i < 60; i++) { var k = MQ.today(new Date(t.getFullYear(), t.getMonth(), t.getDate() - i)); if (P.practice.days[k]) streak++; else break; }
    if (streak >= 3) W.secret('practice_3days');
    MQ.save();
    return streak;
  };
})();

/* 07-curriculum.js */
/* Music Quest — curriculum: item generators and the level/lesson path (L0-L10). */
(function () {
  'use strict';
  var MQ = window.MQ, T = MQ.theory, N = MQ.notation, A = MQ.audio;
  var C = (MQ.curr = {});
  var pick = MQ.pick, shuffle = MQ.shuffle, R = MQ.rand;

  // ---------- sound helpers ----------
  function playSeq(str, bpm, inst, slow) { return A.seq(T.events(T.parse(str)), { bpm: (bpm || 96) * (slow ? 0.7 : 1), inst: inst }).done; }
  function playNotes(ms, gap, inst, slow, vel) { var ev = ms.map(function (m) { return { m: m, d: 1, v: vel }; }); return A.seq(ev, { bpm: (gap || 100) * (slow ? 0.7 : 1), inst: inst }).done; }
  C.playSeq = playSeq; C.playNotes = playNotes;
  function staff(o) { return N.staff(o); }
  function choice(say, choices, answer, extra) { var it = { kind: 'choice', say: say, choices: choices, answer: answer }; for (var k in extra) it[k] = extra[k]; return it; }

  // ---------- rhythm patterns ----------
  var R1 = ['q q q q', 'q q e e q', 'e e q q q', 'q e e q q', 'e e e e q q', 'q q r q', 'q r q q', 'e e q r q', 'q q e e e e', 'e e e e e e q', 'q r e e q', 'r q q q'];
  var R5 = ['h q q', 'h h', 'w', 'h. q', 'q h q', 'q q h', 'q. e q q', 'q. e h', 'e q e q q', 'e q e h', 'q e q e q', 'h r q', 'q r h'];
  var R6 = ['q. q.', 'q e q e', 'e e e q.', 'q. e e e', 'q e e e e'];
  var R16 = ['s s s s q q q', 'q s s s s q q', 'e s s q q q', 's s e q h'];
  function rhythmEvents(pat, pitch) { return pat.split(' ').map(function (c) { var rest = c === 'r'; var code = rest ? 'q' : c; return { m: rest ? null : (pitch || 72), d: T.durOf(code), n: rest ? null : T.name(pitch || 72), code: code }; }); }
  C.rhythmEvents = rhythmEvents;
  function rhythmSvg(pat, o) { o = o || {}; var ev = rhythmEvents(pat, 71).map(function (e) { return { n: e.n, m: e.m, d: e.d, slot: e.m != null ? 0 : null }; }); return staff({ clef: 'none', lines: 1, notes: ev, labels: o.labels === false ? null : 'rhythm', stick: !!o.stick, padTop: 4, padBottom: 1.5, ts: o.ts, hideTs: !o.ts, maxH: o.maxH || 150, endBar: false, stemsUp: true }); }
  C.rhythmSvg = rhythmSvg;

  // ---------- generators (each returns an item) ----------
  var G = (C.gen = {});
  // L0 musical ears
  G.beat = function (d) { var song = pick(['mary', 'hot_cross_buns', 'twinkle', 'au_clair', 'lightly_row']); var s = T.song(song); var bpm = 80 + R(3) * 10; var n = 8; return { kind: 'tap', mode: 'beat', say: 'Tap the steady beat.', hint: 'Tap when the drum ticks.', bpm: bpm, beats: n, song: s, pattern: new Array(n).fill(0).map(function () { return { d: 1, m: 72 }; }), countIn: 4, guide: true }; };
  G.highlow = function (d) { var iv = d >= 2 ? pick([3, 4, 5]) : d >= 1 ? pick([5, 7]) : pick([12, 10, 9]); var a = 60 + R(8), up = Math.random() < 0.5; var b = up ? a + iv : a - iv; if (b < 48) { b = a + iv; up = true; }
    return choice('Is the second sound higher or lower?', [{ label: 'Higher', icon: '⬆️', value: 'up' }, { label: 'Lower', icon: '⬇️', value: 'down' }], up ? 'up' : 'down', { hint: 'Birds sing high, bears growl low.', play: function (slow) { return playNotes([a, b], 70, 'piano', slow); }, skill: 'ear:highlow' }); };
  G.loudsoft = function () { var loud = Math.random() < 0.5; return choice('Loud or soft?', [{ label: 'Loud', icon: '🦁', value: 'loud' }, { label: 'Soft', icon: '🐭', value: 'soft' }], loud ? 'loud' : 'soft', { hint: 'A lion roars, a mouse whispers.', play: function (slow) { return A.seq(T.events(T.parse('C4:q E4:q G4:h')), { bpm: 100, vel: loud ? 1 : 0.08 }).done; }, skill: 'ear:loudsoft' }); };
  G.fastslow = function () { var fast = Math.random() < 0.5; return choice('Fast or slow?', [{ label: 'Fast', icon: '🐇', value: 'fast' }, { label: 'Slow', icon: '🐢', value: 'slow' }], fast ? 'fast' : 'slow', { hint: 'Count the sounds in your head.', play: function () { return playSeq('C4:q D4:q E4:q F4:q G4:q', fast ? 170 : 62); }, skill: 'ear:fastslow' }); };
  G.longshort = function () { var long = Math.random() < 0.5; return choice('Long or short?', [{ label: 'Long', icon: '〰️', value: 'long' }, { label: 'Short', icon: '•', value: 'short' }], long ? 'long' : 'short', { hint: 'A long sound keeps going.', play: function () { var m = 64 + R(5); return A.seq([{ m: m, d: 1, hold: long ? 1.6 : 0.12 }], { bpm: 60, inst: 'recorder' }).done; }, skill: 'ear:longshort' }); };
  G.echo = function (d) { var pat = pick(d >= 1 ? R1 : R1.slice(0, 5)); return { kind: 'tap', mode: 'echo', say: 'Listen, then tap it back.', hint: 'Say it: ta, ti-ti, ta.', bpm: 84, pattern: rhythmEvents(pat), countIn: 0, skill: 'rhythm:echo' }; };
  // L1 rhythm I
  G.rhythm_read = function (d, o) { o = o || {}; var pool = o.pool || (d >= 2 ? R1 : R1.slice(0, 6)); var pat = pick(pool); return { kind: 'tap', mode: 'read', say: 'Read it, then tap it.', hint: 'Ta is one tap, ti-ti is two quick taps.', bpm: o.bpm || 76, pattern: rhythmEvents(pat), countIn: 4, visual: function () { return rhythmSvg(pat, { stick: o.stick, ts: o.ts }); }, skill: 'rhythm:read' }; };
  G.rhythm_hear = function (d, o) { o = o || {}; var pool = o.pool || R1; var opts = MQ.sample(pool, 3); var ans = opts[0]; var ch = shuffle(opts).map(function (p) { return { svg: rhythmSvg(p, { labels: o.labels !== false, maxH: 110 }), value: p, label: '' }; });
    return choice('Which rhythm did you hear?', ch, ans, { hint: 'Count the quick ti-ti sounds.', play: function (slow) { return A.seq(rhythmEvents(ans), { bpm: slow ? 66 : 84 }).done; }, skill: 'rhythm:hear' }); };
  G.rest_find = function () { var pat = pick(['q q r q', 'q r q q', 'r q q q', 'q q q r']); var idx = pat.split(' ').indexOf('r'); var opts3 = MQ.shuffle([1, 2, 3, 4].filter(function (n) { return n !== idx + 1; })).slice(0, 2).concat([idx + 1]).sort(); return choice('Which beat is silent?', opts3.map(function (n) { return { label: 'Beat ' + n, value: n }; }), idx + 1, { hint: 'The rest is a quiet beat.', visual: function () { return rhythmSvg(pat); }, play: function (slow) { return A.seq(rhythmEvents(pat), { bpm: slow ? 60 : 80 }).done; }, skill: 'rhythm:rest' }); };
  // L2 pitch I (sol = G4, mi = E4, la = A4, do = C4)
  var SOL = { mi: 64, sol: 67, la: 69, do: 60, re: 62 };
  function contourSvg(syls, lines) { var slotOf = { do: -2, re: -1, mi: 0, fa: 1, sol: 2, la: 3 }; var ev = syls.map(function (s) { return { n: 'C4', m: SOL[s], d: 1, slot: lines === 5 ? null : slotOf[s] }; }); if (lines === 5) ev = syls.map(function (s) { return { n: T.name(SOL[s]), m: SOL[s], d: 1 }; }); return staff({ clef: lines === 5 ? 'treble' : 'none', lines: lines || 2, notes: ev, headsOnly: true, labels: null, padTop: 2.5, padBottom: 2.5, maxH: 120, endBar: false }); }
  C.contourSvg = contourSvg;
  G.solmi_hear = function (d, o) { o = o || {}; var set = o.set || (d >= 1 ? ['sol', 'mi', 'la'] : ['sol', 'mi']); var len = o.len || 3; var make = function () { var a = []; for (var i = 0; i < len; i++) a.push(pick(set)); return a; };
    var ans = make(), seen = { }; seen[ans.join()] = 1; var opts = [ans]; var guard = 0; while (opts.length < 3 && guard++ < 50) { var x = make(); if (!seen[x.join()]) { seen[x.join()] = 1; opts.push(x); } }
    var lines = o.lines || 2;
    return choice('Which picture matches the song?', shuffle(opts).map(function (s) { return { svg: contourSvg(s, lines), value: s.join(), label: '' }; }), ans.join(), { hint: 'Sol is high, mi is a little lower.', play: function (slow) { return playNotes(ans.map(function (s) { return SOL[s]; }), 84, 'voice', slow); }, skill: 'pitch:solmi' }); };
  G.solmi_sign = function (d) { var set = d >= 1 ? ['sol', 'mi', 'la'] : ['sol', 'mi']; var s = pick(set);
    return choice('Sol, then which note?', set.map(function (x) { return { svg: N.handSign(x, { maxH: 70 }), label: x, value: x }; }), s, { hint: 'Listen: same, lower or higher?', play: function (slow) { return playNotes([SOL.sol, SOL[s]], 80, 'voice', slow); }, skill: 'pitch:sign' }); };
  G.contour = function (d) { var a = 62 + R(7); var mv = pick(['up', 'down', 'same']); var b = mv === 'up' ? a + 2 + R(3) : mv === 'down' ? a - 2 - R(3) : a;
    return choice('Did the melody go up, down or stay?', [{ label: 'Up', icon: '↗️', value: 'up' }, { label: 'Down', icon: '↘️', value: 'down' }, { label: 'Same', icon: '➡️', value: 'same' }], mv, { hint: 'Hum the two notes softly.', play: function (slow) { return playNotes([a, b], 80, 'reedpipe', slow); }, skill: 'pitch:contour' }); };
  // L3 staff landmarks
  var TREBLE_EASY = ['C4', 'D4', 'E4', 'F4', 'G4'], TREBLE_MID = ['C4', 'D4', 'E4', 'F4', 'G4', 'A4', 'B4', 'C5'], TREBLE_ALL = ['A3', 'B3', 'C4', 'D4', 'E4', 'F4', 'G4', 'A4', 'B4', 'C5', 'D5', 'E5', 'F5', 'G5', 'A5', 'C6'];
  var BASS_EASY = ['C3', 'D3', 'E3', 'F3', 'G3'], BASS_ALL = ['C2', 'E2', 'F2', 'G2', 'A2', 'B2', 'C3', 'D3', 'E3', 'F3', 'G3', 'A3', 'B3', 'C4', 'D4', 'E4'];
  C.TREBLE_EASY = TREBLE_EASY; C.TREBLE_ALL = TREBLE_ALL; C.BASS_ALL = BASS_ALL;
  G.line_space = function () { var n = pick(['E4', 'F4', 'G4', 'A4', 'B4', 'C5', 'D5', 'E5', 'F5']); var sp = T.spell(n); var onLine = sp.step % 2 === 0;
    return choice('Is this note on a line or a space?', [{ label: 'Line', icon: '➖', value: 'line' }, { label: 'Space', icon: '⬜', value: 'space' }], onLine ? 'line' : 'space', { hint: 'A line note has a line through it.', visual: function () { return staff({ clef: 'treble', notes: n + ':w', maxH: 170 }); }, play: function () { return playNotes([sp.midi], 80); }, skill: 'staff:ls' }); };
  G.landmark = function (d, o) { o = o || {}; var target = o.target || pick(['C4', 'G4']); var others = shuffle(TREBLE_MID.filter(function (x) { return x !== target; })).slice(0, 2); var opts = shuffle([target].concat(others));
    var nm = target === 'C4' ? 'Middle C' : target === 'G4' ? 'Treble G' : target === 'F3' ? 'Bass F' : target;
    var clef = o.clef || 'treble';
    return choice('Which one is ' + nm + '?', opts.map(function (n) { return { svg: staff({ clef: clef, notes: n + ':w', maxH: 120, padTop: 3, padBottom: 3 }), value: n, label: '' }; }), target, { hint: target === 'C4' ? 'Middle C sits on its own little line.' : target === 'G4' ? 'The clef curls around the G line.' : 'The two dots hug the F line.', skill: 'staff:landmark:' + target }); };
  G.step_skip = function (d) { var a = pick(['D4', 'E4', 'F4', 'G4', 'A4', 'B4']); var step = Math.random() < 0.5; var dir = Math.random() < 0.5 ? 1 : -1; var as = T.spell(a); var bStep = as.step + dir * (step ? 1 : 2); var b = T.stepName(bStep);
    return choice('Step or skip?', [{ label: 'Step', icon: '👣', value: 'step' }, { label: 'Skip', icon: '🦘', value: 'skip' }], step ? 'step' : 'skip', { hint: 'A step goes line to space.', visual: function () { return staff({ clef: 'treble', notes: a + ':h ' + b + ':h', maxH: 170 }); }, play: function (slow) { return playNotes([T.midi(a), T.midi(b)], 80, 'piano', slow); }, skill: 'staff:stepskip' }); };
  G.note_name = function (d, o) {
    o = o || {}; var clef = o.clef || 'treble'; var pool = o.pool || (clef === 'bass' ? (d >= 2 ? BASS_ALL : BASS_EASY) : (d >= 2 ? TREBLE_ALL : d >= 1 ? TREBLE_MID : TREBLE_EASY));
    var n = MQ.srs.pickNote(clef, pool); var letter = n[0]; var letters = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
    var wrong = shuffle(letters.filter(function (x) { return x !== letter; })).slice(0, 2);
    return choice('What is this note?', shuffle([letter].concat(wrong)).map(function (x) { return { label: x, value: x, big: true }; }), letter, { hint: clef === 'bass' ? 'Count from Bass F.' : 'Count from Middle C or Treble G.', visual: function () { return staff({ clef: clef, notes: n + ':w', maxH: 200, width: 170 }); }, play: function () { return playNotes([T.midi(n)], 80); }, skill: 'note:' + clef + ':' + n, pianoAnswer: T.midi(n) });
  };
  // L4 keyboard
  G.black_groups = function () { var two = Math.random() < 0.5; return { kind: 'find', say: 'Tap a group of ' + (two ? 'two' : 'three') + ' black keys.', hint: two ? 'Look for the black-key pairs.' : 'Look for three black keys together.', range: [48, 72], test: function (m) { var pc = m % 12; return two ? (pc === 1 || pc === 3) : (pc === 6 || pc === 8 || pc === 10); }, need: 1, skill: 'kb:groups' }; };
  G.find_note = function (d, o) { o = o || {}; var L = o.letter || pick(d >= 1 ? ['C', 'D', 'E', 'F', 'G', 'A', 'B'] : ['C', 'F']); var pc = T.PC[L];
    return { kind: 'find', say: 'Find every ' + L + '.', hint: L === 'C' ? 'C is left of the two black keys.' : L === 'F' ? 'F is left of the three black keys.' : 'Use the black key groups as signs.', range: [48, 72], test: function (m) { return m % 12 === pc; }, need: 2, all: true, skill: 'kb:find:' + L }; };
  G.finger_num = function () { var f = 1 + R(5); var names = { 1: 'thumb', 2: 'pointer', 3: 'middle', 4: 'ring', 5: 'pinky' };
    return choice('Which finger is number ' + f + '?', shuffle([f, ((f % 5) + 1), (((f + 2) % 5) + 1)]).map(function (x) { return { label: names[x], icon: ['', '👍', '☝️', '🖕', '💍', '🤙'][x], value: x }; }), f, { hint: 'Thumbs are number 1 on both hands.', skill: 'kb:finger' }); };
  G.five_finger = function (d, o) { o = o || {}; var key = o.key || 'C major'; var names = T.fivefinger(key, 4); var ms = names.map(T.midi); if (o.down) ms = ms.slice().reverse();
    return { kind: 'play', say: 'Play ' + names.map(function (n) { return T.letterOf(n); }).join(' ') + ' with fingers 1 to 5.', hint: 'Thumb on ' + T.letterOf(names[0]) + '.', target: ms, ordered: true, range: [ms[0] - (ms[0] % 12 === 0 ? 0 : 2), ms[0] + 12], fingers: true, play: function (slow) { return playNotes(ms, 100, 'piano', slow); }, skill: 'kb:five:' + key }; };
  G.song_play = function (d, o) { o = o || {}; var s = T.song(o.song || pick(['hot_cross_buns', 'mary', 'au_clair'])); var ev = T.events(T.parse(s.rh)); var ms = ev.filter(function (e) { return e.m != null; }).map(function (e) { return e.m; });
    if (o.phrase) ms = ms.slice(0, o.phrase);
    return { kind: 'play', say: 'Play ' + s.title + ' with the glow.', hint: 'The glowing key is next.', target: ms, ordered: true, range: [Math.min.apply(null, ms) - 2, Math.max.apply(null, ms) + 3], guideAll: true, play: function (slow) { return A.seq(ev, { bpm: s.bpm * (slow ? 0.7 : 1) }).done; }, song: s.id, skill: 'song:' + s.id }; };
  // L5 rhythm II
  G.count_value = function () { var opts = [['h', 2, 'half note'], ['w', 4, 'whole note'], ['h.', 3, 'dotted half'], ['q', 1, 'quarter note'], ['q.', 1.5, 'dotted quarter']]; var o = pick(opts.slice(0, 4));
    var three = shuffle([1, 2, 3, 4].filter(function (x) { return x !== o[1]; })).slice(0, 2).concat([o[1]]).sort(); return choice('How many beats does it get?', three.map(function (x) { return { label: String(x), value: x, big: true }; }), o[1], { hint: 'A dot adds half again.', visual: function () { return staff({ clef: 'none', lines: 1, notes: [{ n: 'B4', m: 71, d: T.durOf(o[0]), slot: 0 }], padTop: 4, padBottom: 2, maxH: 130, endBar: false, stemsUp: true }); }, skill: 'rhythm:value' }); };
  G.rhythm_read2 = function (d, o) { o = o || {}; return G.rhythm_read(d, { pool: o.pool || R5, bpm: 72, ts: o.ts }); };
  G.rests_tap = function () { var pat = pick(['q r q r', 'h r q', 'q q r r', 'e e r q r', 'r e e q q', 'q r e e r']); var it = G.rhythm_read(1, { pool: [pat] }); it.say = 'Tap the notes and count the rests.'; it.hint = 'Whisper the rest counts.'; it.skill = 'rhythm:rests'; return it; };
  G.syncopation = function () { var it = G.rhythm_read(2, { pool: ['e q e q q', 'q e q e q', 'e q e h', 'q e q e e e', 'e q e e q e'], bpm: 72 }); it.say = 'Tap the ragtime rhythm.'; it.hint = 'Short, long, short: ti-ta-ti.'; it.skill = 'rhythm:sync'; return it; };
  G.six_eight = function () { var jig = Math.random() < 0.5; return choice('Marching 2 or skipping 6/8?', [{ label: 'March', icon: '🥁', value: 'march' }, { label: 'Skip (6/8)', icon: '🦘', value: 'jig' }], jig ? 'jig' : 'march', { hint: 'Skipping feels like ONE-two-three.', play: function () { var ev = jig ? T.parse('C4:q E4:e G4:q E4:e C4:q E4:e G4:q.') : T.parse('C4:e E4:e G4:e E4:e C4:e E4:e G4:q'); return A.seq(T.events(ev), { bpm: 92 }).done; }, skill: 'rhythm:68' }); };
  G.sixteenths = function () { var it = G.rhythm_read(2, { pool: R16, bpm: 60 }); it.say = 'Tap ti-ka-ti-ka.'; it.hint = 'Four quick taps fill one beat.'; it.skill = 'rhythm:16'; return it; };
  G.count_and = function () { var opts = [['q e e q q', 3, '2 &'], ['e e q q q', 2, '1 &'], ['q q e e q', 4, '3 &']]; var o = pick(opts);
    return choice('Where are the ti-ti notes?', [{ label: 'On 1 &', value: '1 &' }, { label: 'On 2 &', value: '2 &' }, { label: 'On 3 &', value: '3 &' }], o[2], { hint: 'Count 1 & 2 & 3 & 4 &.', visual: function () { return rhythmSvg(o[0]); }, skill: 'rhythm:and' }); };
  // L6 pitch II
  G.scale_play = function (d, o) { o = o || {}; var key = o.key || 'C major'; var names = T.scaleNames(key, 1, 4); var ms = names.map(T.midi);
    return { kind: 'play', say: 'Play the ' + T.key(key).label + ' scale up.', hint: o.hint || 'Tuck your thumb under after 3.', target: ms, ordered: true, range: [ms[0] - 2, ms[ms.length - 1] + 2], guideAll: d < 1, play: function (slow) { return playNotes(ms, 120, 'piano', slow); }, skill: 'scale:' + key }; };
  G.key_sig = function (d) { var keys = d >= 2 ? ['G major', 'D major', 'A major', 'F major', 'Bb major', 'Eb major', 'Ab major', 'Db major', 'E major'] : ['G major', 'D major', 'F major', 'Bb major'];
    var k = pick(keys), others = shuffle(keys.filter(function (x) { return x !== k; })).slice(0, 2);
    return choice('Which major key is this?', shuffle([k].concat(others)).map(function (x) { return { label: T.key(x).label, value: x }; }), k, { hint: 'Sharps: one step above the last sharp.', visual: function () { return staff({ clef: 'treble', key: k, notes: [], maxH: 160, width: 260 }); }, skill: 'theory:keysig:' + k }); };
  G.sharp_flat = function () { var opts = [['F#', 66], ['C#', 61], ['Bb', 70], ['Eb', 63], ['G#', 68], ['Ab', 68], ['Db', 61]]; var o = pick(opts);
    return { kind: 'find', say: 'Find ' + o[0].replace('#', ' sharp').replace('b', ' flat') + '.', hint: o[0].indexOf('#') > 0 ? 'Sharp means one key to the right.' : 'Flat means one key to the left.', range: [55, 76], test: function (m) { return m % 12 === o[1] % 12; }, need: 1, skill: 'theory:acc' }; };
  G.harmonic_minor = function () { var keys = [['A minor', 'G#'], ['D minor', 'C#'], ['E minor', 'D#']]; var k = pick(keys); var names = T.scaleNames(k[0], 1, 4);
    return choice('Which note is raised in ' + T.key(k[0]).label + ' harmonic?', shuffle([k[1], names[5].replace(/\d/, ''), names[2].replace(/\d/, '')]).map(function (x) { return { label: x.replace('#', '♯').replace('b', '♭'), value: x }; }), k[1], { hint: 'The 7th note goes up a half step.', visual: function () { return staff({ clef: 'treble', notes: names.map(function (n) { return n + ':q'; }).join(' '), maxH: 170 }); }, play: function (slow) { return playNotes(names.map(T.midi), 140, 'piano', slow); }, skill: 'theory:hminor' }); };
  G.thumb_cross = function (d, o) { o = o || {}; var key = o.key || pick(['G major', 'D major', 'A major', 'E major']); var lh = o.hand !== 'right'; var names = T.scaleNames(key, 1, lh ? 3 : 4); var ms = names.map(T.midi);
    var down = lh ? ms : ms; // LH plays up: 5 4 3 2 1, then 3 crosses over the thumb
    var fingers = lh ? [5, 4, 3, 2, 1, 3, 2, 1] : [1, 2, 3, 1, 2, 3, 4, 5];
    return { kind: 'play', say: (lh ? 'Left hand: ' : 'Right hand: ') + T.key(key).label + ' up.', hint: lh ? 'Finger 3 crosses over the thumb.' : 'Thumb tucks under after 3.', target: down, ordered: true, range: [ms[0] - 2, ms[ms.length - 1] + 2], fingerList: fingers, play: function (slow) { return playNotes(ms, 110, 'piano', slow); }, skill: 'tech:thumb:' + key + (lh ? ':L' : ':R') }; };
  G.ledger_c = function () { var n = pick(['C4', 'C6', 'A5', 'B5', 'A3', 'B3']); var letter = n[0];
    return choice('Name this ledger-line note.', shuffle([letter].concat(shuffle(['C', 'A', 'B', 'D', 'G'].filter(function (x) { return x !== letter; })).slice(0, 2))).map(function (x) { return { label: x, value: x, big: true }; }), letter, { hint: 'Count lines and spaces from the staff.', visual: function () { return staff({ clef: 'treble', notes: n + ':w', maxH: 190 }); }, play: function () { return playNotes([T.midi(n)], 80); }, skill: 'note:treble:' + n }); };
  // L7 bass clef, grand staff, octaves
  G.octave_find = function (d) { var L = pick(['C', 'D', 'F', 'G', 'A']); var oct = pick([3, 4, 5]); var n = L + oct; var m = T.midi(n);
    return { kind: 'find', say: 'Play this exact note.', hint: 'Middle C is the C in the middle.', range: [48, 84], test: function (x) { return x === m; }, need: 1, visual: function () { return staff({ clef: 'grand', notes: [{ n: n, m: m, d: 4 }], maxH: 300, width: 200 }); }, skill: 'octave:' + n }; };
  G.octave_jump = function () { var L = pick(['C', 'F', 'G', 'D']); var lo = T.midi(L + '3'), hi = lo + 12; var seq = [lo, hi, lo, hi];
    return { kind: 'play', say: 'Jump the octave: low, high, low, high.', hint: 'Keep your hand stretched: thumb and 5.', target: seq, ordered: true, range: [lo - 2, hi + 3], guideAll: true, play: function (slow) { return playNotes(seq, 100, 'piano', slow); }, skill: 'octave:jump' }; };
  G.grand_which = function () { var n = pick(['C3', 'G2', 'F3', 'E4', 'G4', 'B4', 'D3', 'A3']); var bass = T.spell(n).step < 28;
    return choice('Which hand usually plays it?', [{ label: 'Left hand', icon: '🫲', value: 'L' }, { label: 'Right hand', icon: '🫱', value: 'R' }], bass ? 'L' : 'R', { hint: 'Bass clef is usually the left hand.', visual: function () { return staff({ clef: 'grand', notes: [{ n: n, m: T.midi(n), d: 4 }], maxH: 300, width: 200 }); }, skill: 'grand:hand' }); };
  // L8 ear training
  var IV = { 2: [2, '2nd'], 3: [4, '3rd'], 4: [5, '4th'], 5: [7, '5th'], 6: [9, '6th'], 8: [12, 'octave'] };
  G.interval_hear = function (d, o) { o = o || {}; var set = o.set || (d >= 1 ? [2, 3, 4, 5, 8] : [2, 3, 5]); var k = pick(set); var a = 60 + R(5); var opts = shuffle(set).filter(function (x) { return x !== k; }).slice(0, 2).concat([k]);
    return choice('Which interval is it?', shuffle(opts).map(function (x) { return { label: IV[x][1], value: x }; }), k, { hint: k === 8 ? 'Same letter, far apart.' : 'Sing up from the first note.', play: function (slow) { return playNotes([a, a + IV[k][0]], 76, 'harp', slow); }, skill: 'ear:int:' + k }); };
  G.majmin = function () { var maj = Math.random() < 0.5; var r = 57 + R(8);
    return choice('Happy (major) or sad (minor)?', [{ label: 'Happy', icon: '😊', value: 'major' }, { label: 'Sad', icon: '😢', value: 'minor' }], maj ? 'major' : 'minor', { hint: 'Minor sounds a bit like rain.', play: function () { var c = T.triad(r, maj ? 'major' : 'minor'); return A.seq([{ m: c[0], d: 0.5 }, { m: c[1], d: 0.5 }, { m: c[2], d: 0.5 }, { m: c, d: 2 }], { bpm: 90 }).done; }, skill: 'ear:majmin' }); };
  G.chord_hear = function () { var p = T.primary('C major'); var k = pick(['I', 'IV', 'V7']);
    return choice('C chord, then which chord?', [{ label: 'I (C)', value: 'I' }, { label: 'IV (F)', value: 'IV' }, { label: 'V7 (G7)', value: 'V7' }], k, { hint: 'V7 wants to go home to I.', play: function () { return A.seq([{ m: p.I, d: 2 }, { m: p[k], d: 2 }], { bpm: 80 }).done; }, skill: 'ear:chord' }); };
  G.triad_inv = function () { var root = pick(['C4', 'F4', 'G4']); var inv = R(3); var notes = T.triad(T.midi(root), 'major', inv).map(function (m) { return T.name(m); });
    return choice('Root, 1st or 2nd inversion?', [{ label: 'Root', value: 0 }, { label: '1st inv.', value: 1 }, { label: '2nd inv.', value: 2 }], inv, { hint: 'Root position looks like a snowman.', visual: function () { return staff({ clef: 'treble', notes: notes.join('+') + ':w', maxH: 180 }); }, play: function () { return A.seq([{ m: T.triad(T.midi(root), 'major', inv), d: 2 }], { bpm: 70 }).done; }, skill: 'theory:inv' }); };
  // L9 composing helpers
  G.alberti = function () { var seq = [48, 55, 52, 55, 48, 55, 52, 55]; return { kind: 'play', say: 'Play the Alberti bass: C G E G.', hint: 'Low, high, middle, high.', target: seq, ordered: true, range: [46, 60], guideAll: true, play: function (slow) { return playNotes(seq, 140, 'piano', slow); }, skill: 'style:alberti' }; };
  G.answer_phrase = function () { var q = 'C4:q E4:q G4:q E4:q | D4:q F4:q D4:h'; var good = 'E4:q D4:q C4:h'; var bad1 = 'B4:q A4:q F4:h', bad2 = 'D5:q B4:q A4:h';
    return choice('Which answer sounds finished?', shuffle([good, bad1, bad2]).map(function (s, i) { return { label: 'Answer ' + (i + 1), value: s, play: function () { return playSeq(q + ' | ' + s, 110); } }; }), good, { hint: 'A finished answer ends on C (do).', play: function () { return playSeq(q, 110); }, skill: 'comp:answer', listenChoices: true }); };
  // L10 sight-reading
  G.sight_read = function (d, o) { o = o || {}; var key = o.key || pick(d >= 1 ? ['G major', 'F major', 'D major'] : ['C major', 'G major']); var bars = o.bars || 4; var sc = T.scaleNames(key, 1, 4); var pos = 0, out = [], i;
    for (var b = 0; b < bars; b++) { var beats = 0; while (beats < 4) { var dur = (beats === 3 || Math.random() < 0.7) ? 'q' : 'h'; if (beats + T.durOf(dur) > 4) dur = 'q'; pos = MQ.clamp(pos + pick([-2, -1, 1, 1, 2, 0]), 0, 7); if (b === bars - 1 && beats + T.durOf(dur) >= 4) { pos = 0; dur = beats === 2 ? 'h' : 'q'; } out.push(sc[pos] + ':' + dur); beats += T.durOf(dur); } if (b < bars - 1) out.push('|'); }
    var str = out.join(' '); var ms = T.parse(str).map(function (e) { return e.m; });
    return { kind: 'play', say: 'Look first, then play it.', hint: 'Find the key and the first note.', target: ms, ordered: true, range: [Math.min.apply(null, ms) - 2, Math.max.apply(null, ms) + 3], visual: function () { return staff({ clef: 'treble', key: key, ts: '4/4', notes: str, maxH: 190 }); }, play: function (slow) { return playSeq(str, slow ? 70 : 96); }, skill: 'sight:' + key }; };

  // Bell Carol (Shchedryk theme, public domain): the 4-note ostinato in 3/4 as an ear-rhythm game and a play-along
  G.bells_tap = function () { var ev = [{ m: 70, d: 1, n: 'Bb4' }, { m: 69, d: 0.5, n: 'A4' }, { m: 70, d: 0.5, n: 'Bb4' }, { m: 67, d: 1, n: 'G4' }]; return { kind: 'tap', mode: 'echo', say: 'Hear the bells, then tap them back.', hint: 'Ding, ding-ding, dong.', bpm: 96, pattern: ev, countIn: 0, visual: function () { return rhythmSvg('q e e q', { ts: '3/4' }); }, skill: 'rhythm:bells' }; };
  G.bells_play = function () { var t = [70, 69, 70, 67, 70, 69, 70, 67]; return { kind: 'play', say: 'Play the bell pattern twice: B♭ A B♭ G.', hint: 'Fingers 4 3 4 2 in G position.', target: t, ordered: true, range: [60, 74], guideAll: true, visual: function () { return staff({ clef: 'treble', key: 'G minor', ts: '3/4', notes: 'Bb4:q A4:e Bb4:e G4:q | Bb4:q A4:e Bb4:e G4:q', maxH: 160 }); }, play: function (slow) { return playSeq('Bb4:q A4:e Bb4:e G4:q Bb4:q A4:e Bb4:e G4:q', slow ? 84 : 120); }, skill: 'song:bells' }; };
  // Twinhex: two voices at once; which one moved?
  G.twin_voices = function () { var lo = 55 + R(5), hi = lo + 7 + R(5); var moveHigh = Math.random() < 0.5; var step = pick([-2, 2, 3, -3]);
    return choice('Two voices sing. Which voice moved?', [{ label: 'High voice', icon: '🔥', value: 'high' }, { label: 'Low voice', icon: '❄️', value: 'low' }], moveHigh ? 'high' : 'low', { hint: 'Hum the low voice, then listen again.', play: function (slow) { return A.seq([{ m: [lo, hi], d: 1.5 }, { m: moveHigh ? [lo, hi + step] : [lo + step, hi], d: 1.5 }], { bpm: slow ? 60 : 80, inst: 'voice' }).done; }, skill: 'ear:twin' }); };
  // Phantom Nightbeast: call and response on the piano
  G.pitch_echo = function (d) { var set = d >= 1 ? [64, 67, 69] : [64, 67]; var call = []; for (var i = 0; i < 3; i++) call.push(pick(set));
    return { kind: 'play', say: 'He calls. Answer with the same notes.', hint: 'Sol is G, mi is E, la is A.', target: call, ordered: true, range: [60, 72], play: function (slow) { return playNotes(call, 84, 'voice', slow); }, autoPlay: true, skill: 'pitch:echo' }; };
  /** make an item: gen id + difficulty + options */
  C.make = function (spec, d) {
    var g = G[spec.gen]; if (!g) throw new Error('no generator ' + spec.gen);
    var it = g(d == null ? (spec.d || 0) : d, spec.o || {});
    it.gen = spec.gen; it.spec = spec;
    return it;
  };

  // ---------- the path ----------
  function L(id, title, ican, mentor, ido, wedo, youdo) { return { id: id, title: title, ican: ican, mentor: mentor, ido: ido, wedo: wedo, youdo: youdo }; }
  C.LEVELS = [
    { id: 0, name: 'Musical ears', place: 'mosswood', mentor: 'fernlyn', boss: 'thornqueen', youAre: 'You can hear music like a musician.', lessons: [
      L('0.1', 'Steady beat', 'I can tap a steady beat.', 'fernlyn', { say: 'Music has a heartbeat. Tap with me.', demo: 'beat' }, { gen: 'beat', n: 1 }, { gen: 'beat', n: 2 }),
      L('0.2', 'High and low', 'I can hear high and low.', 'fernlyn', { say: 'Birds sing high, bears sing low.', demo: 'highlow' }, { gen: 'highlow', n: 2 }, { gen: 'highlow', n: 5, d: 1 }),
      L('0.3', 'Loud, soft, fast, slow', 'I can hear loud, soft, fast and slow.', 'fernlyn', { say: 'Lions are loud, mice are soft.', demo: 'loudsoft' }, { gen: 'loudsoft', n: 2 }, { mix: ['loudsoft', 'fastslow'], n: 6 }),
      L('0.4', 'Long and short', 'I can hear long and short sounds.', 'fernlyn', { say: 'Some sounds stay, some hop away.', demo: 'longshort' }, { gen: 'longshort', n: 2 }, { gen: 'longshort', n: 5 }),
      L('0.5', 'Echo games', 'I can echo a rhythm.', 'fernlyn', { say: 'I tap, then you tap the same.', demo: 'echo' }, { gen: 'echo', n: 1 }, { gen: 'echo', n: 3 }),
    ], bossMix: ['highlow', 'loudsoft', 'fastslow', 'longshort'] },
    { id: 1, name: 'Rhythm I', place: 'hillhaven', mentor: 'windmill', boss: 'drumshade_drumshade', youAre: 'You can read and tap simple rhythms.', lessons: [
      L('1.1', 'Ta', 'I can tap ta (a quarter note).', 'windmill', { say: 'Ta is one sound on one beat.', demo: 'rhythm', pat: 'q q q q' }, { gen: 'rhythm_read', n: 1, o: { pool: ['q q q q'], stick: true } }, { gen: 'rhythm_read', n: 3, o: { pool: ['q q q q', 'q q h', 'q q q q'], stick: true } }),
      L('1.2', 'Ti-ti', 'I can tap ti-ti (two eighths).', 'windmill', { say: 'Ti-ti is two quick sounds in one beat.', demo: 'rhythm', pat: 'q q e e q' }, { gen: 'rhythm_read', n: 1, o: { pool: ['q q e e q'], stick: true } }, { gen: 'rhythm_read', n: 4, o: { pool: R1.slice(0, 5), stick: true } }),
      L('1.3', 'Rest', 'I can rest for a beat.', 'windmill', { say: 'A rest is a quiet beat. Shh!', demo: 'rhythm', pat: 'q q r q' }, { gen: 'rest_find', n: 1 }, { mix: ['rest_find', 'rhythm_read'], n: 4, o: { pool: ['q q r q', 'q r q q', 'r q q q', 'e e q r q'] } }),
      L('1.4', 'Read and tap', 'I can read and tap 4 beats.', 'windmill', { say: 'Look at the beats, then tap.', demo: 'rhythm', pat: 'e e q e e q' }, { gen: 'rhythm_read', n: 1 }, { gen: 'rhythm_read', n: 4, d: 2 }),
      L('1.5', 'Hear and choose', 'I can match a rhythm I hear.', 'windmill', { say: 'Listen and find the right card.', demo: 'rhythm', pat: 'q e e q q' }, { gen: 'rhythm_hear', n: 1 }, { gen: 'rhythm_hear', n: 5 }),
    ], bossMix: ['echo', 'rhythm_read'] },
    { id: 2, name: 'Pitch I', place: 'sunnymead_ranch', mentor: 'cloverly', boss: 'phantom_nightbeast', youAre: 'You can sing and read sol, mi and la.', lessons: [
      L('2.1', 'Sol and mi', 'I can hear sol and mi.', 'cloverly', { say: 'Sol is high, mi is a little lower.', demo: 'solmi' }, { gen: 'solmi_hear', n: 1, o: { set: ['sol', 'mi'], len: 2 } }, { gen: 'solmi_hear', n: 4, o: { set: ['sol', 'mi'], len: 3 } }),
      L('2.2', 'Hand signs', 'I can show sol and mi with my hand.', 'cloverly', { say: 'My hand shows how high we sing.', demo: 'signs' }, { gen: 'solmi_sign', n: 1 }, { gen: 'solmi_sign', n: 4 }),
      L('2.3', 'Add la', 'I can hear la.', 'cloverly', { say: 'La sits just above sol.', demo: 'sollami' }, { gen: 'solmi_sign', n: 1, d: 1 }, { mix: ['solmi_sign', 'solmi_hear'], n: 5, d: 1 }),
      L('2.4', 'Up, down, same', 'I can follow a melody shape.', 'cloverly', { say: 'Melodies climb, slide and stay.', demo: 'contour' }, { gen: 'contour', n: 1 }, { gen: 'contour', n: 5 }),
      L('2.5', 'Two lines to five', 'I can read sol, mi and la on a staff.', 'cloverly', { say: 'Now our notes live on lines.', demo: 'staffs' }, { gen: 'solmi_hear', n: 1, o: { lines: 3, set: ['sol', 'mi', 'la'] } }, { gen: 'solmi_hear', n: 4, o: { lines: 5, set: ['sol', 'mi', 'la'], len: 4 } }),
    ], bossMix: ['pitch_echo', 'solmi_hear', 'contour'] },
    { id: 3, name: 'Staff landmarks', place: 'temple_of_dawn', mentor: 'hootwise', boss: 'cinderwyrm', youAre: 'You can find your way on the treble staff.', lessons: [
      L('3.1', 'Lines and spaces', 'I can tell lines from spaces.', 'hootwise', { say: 'Five lines and four spaces. Hoo!', demo: 'staff' }, { gen: 'line_space', n: 1 }, { gen: 'line_space', n: 5 }),
      L('3.2', 'Middle C', 'I can find Middle C.', 'hootwise', { say: 'Middle C sits on its own little line.', demo: 'middlec' }, { gen: 'landmark', n: 1, o: { target: 'C4' } }, { gen: 'landmark', n: 4, o: { target: 'C4' } }),
      L('3.3', 'Treble G', 'I can find Treble G.', 'hootwise', { say: 'The treble clef curls around G.', demo: 'trebleg' }, { gen: 'landmark', n: 1, o: { target: 'G4' } }, { mix: ['landmark'], n: 4 }),
      L('3.4', 'Steps and skips', 'I can read steps and skips.', 'hootwise', { say: 'Line to space is a step.', demo: 'stepskip' }, { gen: 'step_skip', n: 1 }, { gen: 'step_skip', n: 5 }),
      L('3.5', 'Note names C to G', 'I can name C D E F G.', 'hootwise', { say: 'Count up from Middle C.', demo: 'cdefg' }, { gen: 'note_name', n: 2 }, { gen: 'note_name', n: 7 }),
    ], bossMix: ['note_name'] },
    { id: 4, name: 'Keyboard geography', place: 'music_room', mentor: 'fernlyn', boss: 'king_emberjaw', youAre: 'You can find any key and play in C position.', lessons: [
      L('4.1', 'Black key groups', 'I can find groups of 2 and 3 black keys.', 'fernlyn', { say: 'Black keys come in twos and threes.', demo: 'groups' }, { gen: 'black_groups', n: 1 }, { gen: 'black_groups', n: 4 }),
      L('4.2', 'Find C and F', 'I can find every C and F.', 'fernlyn', { say: 'C hides left of the two black keys.', demo: 'findc' }, { gen: 'find_note', n: 1, o: { letter: 'C' } }, { gen: 'find_note', n: 4 }),
      L('4.3', 'Finger numbers', 'I can number my fingers 1 to 5.', 'fernlyn', { say: 'Thumbs are 1, pinkies are 5.', demo: 'fingers' }, { gen: 'finger_num', n: 1 }, { gen: 'finger_num', n: 4 }),
      L('4.4', 'C position', 'I can play C D E F G.', 'fernlyn', { say: 'Thumb on C, one finger per key.', demo: 'cpos' }, { gen: 'five_finger', n: 1 }, { gen: 'five_finger', n: 2, o: { down: true } }),
      L('4.5', 'First songs', 'I can play Hot Cross Buns and Mary.', 'fernlyn', { say: 'Now make real music!', demo: 'song' }, { gen: 'song_play', n: 1, o: { song: 'hot_cross_buns' } }, { gen: 'song_play', n: 2, o: { song: 'mary' } }),
    ], bossMix: ['find_note', 'black_groups'] },
    { id: 5, name: 'Rhythm II', place: 'stonekin_city', mentor: 'windmill', boss: 'stingbloom', youAre: 'You can count long notes, rests, 3/4, 6/8 and ragtime.', lessons: [
      L('5.1', 'Long notes', 'I can count half, whole and dotted half notes.', 'windmill', { say: 'Long notes keep counting inside.', demo: 'rhythm', pat: 'h q q' }, { gen: 'count_value', n: 1 }, { mix: ['count_value', 'rhythm_read2'], n: 5 }),
      L('5.2', 'Three-four time', 'I can feel 3 beats in a bar.', 'windmill', { say: 'Waltzes count ONE two three.', demo: 'waltz' }, { gen: 'rhythm_read2', n: 1, o: { pool: ['h q', 'q q q', 'h.'], ts: '3/4' } }, { mix: ['rhythm_read2', 'bells_tap', 'bells_play'], n: 5, o: { pool: ['h q', 'q q q', 'h.', 'q h', 'e e q q'], ts: '3/4' } }),
      L('5.3', 'Rests that count', 'I can count every rest.', 'windmill', { say: 'Rests are beats too. Count them!', demo: 'rhythm', pat: 'q r q r' }, { gen: 'rests_tap', n: 1 }, { gen: 'rests_tap', n: 5 }),
      L('5.4', 'Counting 1 &', 'I can count 1 & 2 &.', 'windmill', { say: 'Ti-ti fits on 1 and &.', demo: 'rhythm', pat: 'q e e q q' }, { gen: 'count_and', n: 1 }, { mix: ['count_and', 'rhythm_read'], n: 5, d: 2 }),
      L('5.5', 'Dotted quarter and ragtime', 'I can tap dotted and syncopated rhythms.', 'windmill', { say: 'Ragtime puts the beat in surprise places.', demo: 'rhythm', pat: 'e q e q q' }, { gen: 'syncopation', n: 1 }, { mix: ['syncopation', 'rhythm_read2'], n: 5, o: { pool: ['q. e q q', 'q. e h', 'e q e q q'] } }),
      L('5.6', 'Six-eight and sixteenths', 'I can feel 6/8 and ti-ka-ti-ka.', 'windmill', { say: '6/8 skips and sixteenths race.', demo: 'jig' }, { gen: 'six_eight', n: 1 }, { mix: ['six_eight', 'sixteenths'], n: 5 }),
    ], bossMix: ['count_value', 'rests_tap', 'syncopation'] },
    { id: 6, name: 'Pitch II', place: 'riverkins_domain', mentor: 'veilwalker', boss: 'tidewraith', youAre: 'You can play scales, read keys and find sharps and flats.', lessons: [
      L('6.1', 'C major scale', 'I can play the C scale with a thumb tuck.', 'veilwalker', { say: 'Thumb tucks under, nice and smooth.', demo: 'scale' }, { gen: 'scale_play', n: 1, d: 0 }, { gen: 'scale_play', n: 2, d: 1 }),
      L('6.2', 'Sharps and flats', 'I can find sharps and flats.', 'veilwalker', { say: 'Sharp goes right, flat goes left.', demo: 'sharps' }, { gen: 'sharp_flat', n: 1 }, { gen: 'sharp_flat', n: 5 }),
      L('6.3', 'Key signatures', 'I can name key signatures.', 'veilwalker', { say: 'The key signature is the secret code.', demo: 'keysig' }, { gen: 'key_sig', n: 1 }, { gen: 'key_sig', n: 5, d: 2 }),
      L('6.4', 'Flat keys D♭ and A♭', 'I can play D♭ and A♭ major scales.', 'veilwalker', { say: 'Flat keys love the black keys.', demo: 'flatkeys' }, { gen: 'scale_play', n: 1, o: { key: 'Db major', hint: 'Thumbs on F and C.' } }, { gen: 'scale_play', n: 1, o: { key: 'Ab major', hint: 'Thumbs on C and F.' } }),
      L('6.5', 'Harmonic minor', 'I can find the raised 7th.', 'veilwalker', { say: 'Harmonic minor lifts the 7th note.', demo: 'hminor' }, { gen: 'harmonic_minor', n: 1 }, { mix: ['harmonic_minor', 'scale_play'], n: 3, o: { key: 'A minor' } }),
      L('6.6', 'Thumb crossings', 'I can cross my thumb smoothly in both hands.', 'veilwalker', { say: 'Left hand: 3 crosses over the thumb.', demo: 'thumb' }, { gen: 'thumb_cross', n: 1, o: { key: 'G major' } }, { gen: 'thumb_cross', n: 3 }),
    ], bossMix: ['key_sig', 'harmonic_minor', 'sharp_flat'] },
    { id: 7, name: 'Bass clef and grand staff', place: 'moon_hall', mentor: 'hootwise', boss: 'dark_ranger', youAre: 'You can read both clefs, ledger lines and octaves.', lessons: [
      L('7.1', 'Bass F', 'I can find Bass F and Middle C.', 'hootwise', { say: 'The bass clef dots hug F.', demo: 'bassf' }, { gen: 'landmark', n: 1, o: { target: 'F3', clef: 'bass' } }, { gen: 'note_name', n: 5, o: { clef: 'bass' } }),
      L('7.2', 'Grand staff', 'I can read both staves.', 'hootwise', { say: 'Two staves, joined by Middle C.', demo: 'grand' }, { gen: 'grand_which', n: 1 }, { mix: ['grand_which', 'note_name'], n: 5, o: { clef: 'bass' } }),
      L('7.3', 'Ledger lines', 'I can read ledger-line notes.', 'hootwise', { say: 'Ledger lines are little ladders.', demo: 'ledger' }, { gen: 'ledger_c', n: 1 }, { mix: ['ledger_c', 'note_name'], n: 5, d: 2 }),
      L('7.4', 'Which octave?', 'I can read which octave.', 'hootwise', { say: 'Same letter, different floor.', demo: 'octave' }, { gen: 'octave_find', n: 1 }, { gen: 'octave_find', n: 4 }),
      L('7.5', 'Octave jumps', 'I can jump octaves cleanly.', 'hootwise', { say: 'Stretch, look, then jump.', demo: 'octjump' }, { gen: 'octave_jump', n: 1 }, { gen: 'octave_jump', n: 2 }),
    ], bossMix: ['note_name', 'octave_find', 'ledger_c'] },
    { id: 8, name: 'Ear training', place: 'sun_hall', mentor: 'veilwalker', boss: 'twinhex', youAre: 'You can hear intervals, major and minor, and chords.', lessons: [
      L('8.1', 'Seconds and thirds', 'I can hear 2nds and 3rds.', 'veilwalker', { say: 'A 2nd steps, a 3rd skips.', demo: 'int23' }, { gen: 'interval_hear', n: 1, o: { set: [2, 3] } }, { gen: 'interval_hear', n: 5, o: { set: [2, 3, 5] } }),
      L('8.2', 'Up to an octave', 'I can hear 4ths, 5ths and octaves.', 'veilwalker', { say: 'Fifths sound open, like a horn.', demo: 'int58' }, { gen: 'interval_hear', n: 1, o: { set: [4, 5, 8] } }, { gen: 'interval_hear', n: 5, d: 1, o: { set: [2, 3, 4, 5, 6, 8] } }),
      L('8.3', 'Happy or sad', 'I can hear major and minor.', 'veilwalker', { say: 'Major smiles, minor sighs.', demo: 'majmin' }, { gen: 'majmin', n: 1 }, { gen: 'majmin', n: 5 }),
      L('8.4', 'Chords I, IV, V7', 'I can hear primary chords.', 'veilwalker', { say: 'I is home, and V7 wants to go home.', demo: 'chords' }, { gen: 'chord_hear', n: 1 }, { gen: 'chord_hear', n: 5 }),
      L('8.5', 'Triads and inversions', 'I can read triad inversions.', 'veilwalker', { say: 'Same three notes, new order.', demo: 'inv' }, { gen: 'triad_inv', n: 1 }, { gen: 'triad_inv', n: 5 }),
    ], bossMix: ['twin_voices', 'interval_hear', 'majmin', 'chord_hear'] },
    { id: 9, name: 'Composing', place: 'music_room', mentor: 'fernlyn', boss: 'composer', youAre: 'You can write and play your own songs.', lessons: [
      L('9.1', 'Alberti bass', 'I can play an Alberti bass.', 'fernlyn', { say: 'Classical pieces love this pattern.', demo: 'alberti' }, { gen: 'alberti', n: 1 }, { gen: 'alberti', n: 2 }),
      L('9.2', 'Question and answer', 'I can finish a musical phrase.', 'fernlyn', { say: 'A good answer goes home to do.', demo: 'qa' }, { gen: 'answer_phrase', n: 1 }, { gen: 'answer_phrase', n: 3 }),
      L('9.3', 'Write a 4-bar song', 'I can write my own song.', 'fernlyn', { say: 'Write four bars, and I will play them!', demo: 'compose' }, { compose: true }, null),
    ], bossMix: ['answer_phrase', 'interval_hear'] },
    { id: 10, name: 'Sight-reading', place: 'nightbeast_castle', mentor: 'hootwise', boss: 'nightlord', youAre: 'You can sight-read short phrases in many keys.', lessons: [
      L('10.1', 'Look first', 'I can spot the key and time first.', 'hootwise', { say: 'First find the key, time and first note.', demo: 'look' }, { gen: 'key_sig', n: 1, d: 2 }, { mix: ['key_sig', 'sight_read'], n: 3 }),
      L('10.2', 'Four-bar phrases', 'I can sight-read 4 bars.', 'hootwise', { say: 'Keep going, even after a slip.', demo: 'sight' }, { gen: 'sight_read', n: 1 }, { gen: 'sight_read', n: 3, d: 1 }),
      L('10.3', 'Eight-bar phrases', 'I can sight-read 8 bars.', 'hootwise', { say: 'Eight bars: look for patterns.', demo: 'sight' }, { gen: 'sight_read', n: 1, o: { bars: 8 } }, { gen: 'sight_read', n: 2, d: 1, o: { bars: 8 } }),
    ], bossMix: ['sight_read', 'interval_hear', 'key_sig'] },
  ];
  C.lesson = function (id) { for (var i = 0; i < C.LEVELS.length; i++) for (var j = 0; j < C.LEVELS[i].lessons.length; j++) if (C.LEVELS[i].lessons[j].id === id) return { level: C.LEVELS[i], lesson: C.LEVELS[i].lessons[j], index: j }; return null; };
  C.allLessons = function () { var a = []; C.LEVELS.forEach(function (lv) { lv.lessons.forEach(function (l) { a.push(l.id); }); }); return a; };
  /** progress helpers */
  C.done = function (id) { return !!(MQ.P.path.lessons[id] && MQ.P.path.lessons[id].done); };
  C.levelDone = function (lv) { var st = MQ.P.path.levels[lv.id] || {}; return !!(st.boss || st.tested); };
  C.levelState = function (lv) { return MQ.P.path.levels[lv.id] || (MQ.P.path.levels[lv.id] = {}); };
  /** the next thing on the path: {type:'lesson'|'boss', level, lesson} */
  C.next = function () {
    for (var i = 0; i < C.LEVELS.length; i++) {
      var lv = C.LEVELS[i];
      if (C.levelDone(lv)) continue;
      for (var j = 0; j < lv.lessons.length; j++) if (!C.done(lv.lessons[j].id)) return { type: 'lesson', level: lv, lesson: lv.lessons[j], index: j };
      return { type: 'boss', level: lv };
    }
    return { type: 'review', level: C.LEVELS[C.LEVELS.length - 1] };
  };
})();

/* 08-engine.js */
/* Music Quest — engine: spaced review, mentors, item runner with the Help ladder, lessons, bosses, placement. */
(function () {
  'use strict';
  var MQ = window.MQ, T = MQ.theory, N = MQ.notation, A = MQ.audio, D = MQ.dsp, C = MQ.curr, h = MQ.h;

  // ---------- spaced repetition (Leitner boxes) ----------
  var S = (MQ.srs = {});
  var GAPS = [0, 1, 2, 4, 7, 14, 30];
  function dayNum(d) { var x = d || new Date(); return Math.floor((x.getTime() - x.getTimezoneOffset() * 60000) / 864e5); }
  S.dayNum = dayNum;
  S.record = function (skill, correct, spec) {
    if (!skill) return;
    var s = MQ.P.srs[skill] || (MQ.P.srs[skill] = { box: 0, due: 0, seen: 0 });
    s.seen++;
    if (spec && !s.spec) s.spec = { gen: spec.gen, d: spec.d || 0, o: spec.o || {} };
    s.box = correct ? Math.min(6, s.box + 1) : 0;
    s.due = dayNum() + GAPS[s.box];
  };
  S.dueSkills = function (exclude, n) {
    var today = dayNum();
    var list = Object.keys(MQ.P.srs).filter(function (k) { var s = MQ.P.srs[k]; return s.spec && s.due <= today && (!exclude || exclude.indexOf(s.spec.gen) < 0); });
    list.sort(function (a, b) { return MQ.P.srs[a].box - MQ.P.srs[b].box || MQ.P.srs[a].due - MQ.P.srs[b].due; });
    return list.slice(0, n || 2).map(function (k) { return MQ.P.srs[k].spec; });
  };
  /** pick a note to read, favoring weak / unseen notes */
  S.pickNote = function (clef, pool) {
    var w = pool.map(function (n) { var s = MQ.P.srs['note:' + clef + ':' + n]; return s ? Math.max(1, 6 - s.box) : 4; });
    var tot = w.reduce(function (a, b) { return a + b; }, 0), r = Math.random() * tot;
    for (var i = 0; i < pool.length; i++) { r -= w[i]; if (r <= 0) return pool[i]; }
    return pool[pool.length - 1];
  };

  // ---------- mentors ----------
  MQ.MENTORS = {
    fernlyn: { name: 'Fernlyn', grove: 'Fern', role: 'Music teacher', img: 'fernlyn_bust_happy', img2: 'fernlyn_bust_curious' },
    cloverly: { name: 'Cloverly', grove: 'Poppy', role: 'Singing', img: 'cloverly_bust' },
    hootwise: { name: 'Hootwise Greywing', grove: 'Old Owl', role: 'Reading guide', img: 'hootwise_greywing' },
    veilwalker: { name: 'Veilwalker', grove: 'Lark', role: 'Harp and scales', img: 'veilwalker_bust' },
    windmill: { name: 'The Windmill Music Man', grove: 'The Miller', role: 'Rhythm', img: 'windmill_man_bust' },
    glimmer: { name: 'Glimmer', grove: 'Glim', role: 'Guide', img: 'glimmer_idle' },
  };
  MQ.mentorName = function (id) { var m = MQ.MENTORS[id] || MQ.MENTORS.glimmer; return MQ.P && MQ.P.settings.look === 'grove' ? m.grove : m.name; };
  /** mentor speech bubble */
  MQ.say = function (id, text, opts) {
    opts = opts || {};
    var m = MQ.MENTORS[id] || MQ.MENTORS.glimmer;
    var img = MQ.art ? MQ.art.portrait(id) : '';
    return h('div.bubble' + (opts.big ? '.big' : ''), [img ? h('img.bubble-face', { src: img, alt: '' }) : null, h('div.bubble-body', [h('div.bubble-name', MQ.mentorName(id)), h('p.say', text)])]);
  };

  // ---------- item runner ----------
  /**
   * runItem(host, item, opts) -> Promise<{correct, firstTry, misses, helped}>
   * opts: {mentor, guided (we do), demo (I do: show the answer), boss, timeLimit (s), noHelp}
   */
  MQ.runItem = function (host, item, opts) {
    opts = opts || {};
    return new Promise(function (resolve) {
      var st = { misses: 0, rung: 0, done: false, shown: false };
      var root = h('div.item', { 'data-kind': item.kind });
      MQ._item = { item: item, opts: opts, st: st };
      var bubbleText = h('p.say', item.say);
      var bubble = h('div.bubble', [MQ.art ? h('img.bubble-face', { src: MQ.art.portrait(opts.mentor || 'glimmer'), alt: '' }) : null, h('div.bubble-body', [h('div.bubble-name', MQ.mentorName(opts.mentor || 'glimmer')), bubbleText])]);
      root.appendChild(bubble);
      var stage = h('div.stage');
      root.appendChild(stage);
      var actions = h('div.actions');
      root.appendChild(actions);
      host.innerHTML = ''; host.appendChild(root);
      var cleanups = [];
      function cleanup() { cleanups.forEach(function (f) { try { f(); } catch (e) {} }); cleanups = []; }
      function finish(correct) {
        if (st.done) return; st.done = true;
        var firstTry = correct && st.misses === 0 && st.rung < 3;
        if (item.skill && !opts.demo) S.record(item.skill, firstTry, item.spec);
        if (!opts.demo) {
          MQ.wallet.answer(correct && !st.shown, opts.lessonId || 'free');
          if (correct && st.misses > 0 && !st.shown) { MQ.P.stats.comebacks++; MQ.wallet.comeback('Got it after a miss'); }
          if (correct) MQ.P.stats.correct++;
        }
        cleanup();
        setTimeout(function () { resolve({ correct: correct, firstTry: firstTry, misses: st.misses, helped: st.rung > 0 }); }, (opts.demo ? 300 : 650) / (MQ.speed || 1));
      }
      function setSay(t, cls) { bubbleText.textContent = t; bubbleText.className = 'say' + (cls ? ' ' + cls : ''); }
      function praise() { return MQ.pick(['Yes! Nice listening.', 'You got it!', 'Great ears!', 'Exactly right!', 'Super!']); }
      function nudge() { return MQ.pick(['Almost. Try again.', 'Not yet. Listen once more.', 'Close! One more try.']); }
      var api = { setSay: setSay, finish: finish };
      var helpBtn = opts.noHelp ? null : h('button.btn.help', { onclick: function () { MQ.audio.sfx('tap'); help(); } }, '💡 Help');
      function help(auto) {
        st.rung = Math.min(4, st.rung + 1);
        var r = st.rung;
        if (r === 1) { setSay('Listen again, slowly.'); if (ui.replay) ui.replay(true); }
        else if (r === 2) setSay(item.hint || 'You can do it.', 'hint');
        else if (r === 3) { setSay(item.hint || 'Here is a smaller choice.', 'hint'); if (ui.fewer) ui.fewer(); }
        else { st.shown = true; setSay('Watch. Then you try.', 'hint'); if (ui.show) ui.show(); }
        if (helpBtn && r >= 4) helpBtn.disabled = true;
      }
      function miss() {
        st.misses++;
        MQ.audio.sfx('wrong');
        if (st.misses === 1) { setSay(nudge(), 'nudge'); if (ui.replay) setTimeout(function () { ui.replay(true); }, 500); }
        else if (st.misses === 2) { st.rung = Math.max(st.rung, 2); help(true); }
        else if (st.misses >= 3 && !st.shown) { st.rung = 3; help(true); }
        if (opts.boss && opts.onMiss) opts.onMiss();
      }
      function good() { MQ.audio.sfx('correct'); setSay(praise(), 'yay'); finish(true); }
      var ui = (MQ.itemUI[item.kind] || MQ.itemUI.choice)(stage, actions, item, { miss: miss, good: good, setSay: setSay, opts: opts, st: st, cleanups: cleanups, finish: finish });
      if (helpBtn) actions.appendChild(helpBtn);
      if (opts.timeLimit && item.kind === 'choice') {
        var bar = h('div.timebar', h('span.timefill')); root.insertBefore(bar, stage);
        var limit = opts.timeLimit * 1000 / (MQ.speed || 1), t0 = Date.now();
        var tid = setInterval(function () { if (st.done) { clearInterval(tid); return; } var left = 1 - (Date.now() - t0) / limit; bar.firstChild.style.width = Math.max(0, left * 100) + '%'; if (left <= 0) { t0 = Date.now() + 1500; limit += 1500; miss(); } }, 100);
        cleanups.push(function () { clearInterval(tid); });
      }
      if (opts.guided && ui.guide) ui.guide();
      if (opts.demo && ui.demo) { helpBtn && helpBtn.remove(); ui.demo().then(function () { finish(true); }); }
    });
  };

  MQ.itemUI = {};
  // ----- choice -----
  MQ.itemUI.choice = function (stage, actions, item, X) {
    var vis = item.visual ? item.visual() : null;
    if (vis) stage.appendChild(typeof vis === 'string' ? MQ.svg(vis, 'visual') : vis);
    var playing = null;
    function replay(slow) { if (item.play) { var p = item.play(slow); if (item.listenChoices && p && p.then) p.then(playChoices); return p; } }
    var grid = h('div.choices' + (item.choices.some(function (c) { return c.svg; }) ? '.pics' : ''));
    var btns = item.choices.map(function (c) {
      var b = h((X.opts.demo ? 'div' : 'button') + '.choice' + (c.big ? '.big' : ''), { 'data-value': String(c.value), onclick: X.opts.demo ? null : function () { pickIt(c, b); } }, [c.icon ? h('span.cicon', c.icon) : null, c.svg ? MQ.svg(c.svg, 'cpic') : null, c.label ? h('span.clabel', c.label) : null]);
      grid.appendChild(b); return b;
    });
    stage.appendChild(grid);
    function playChoices() { var i = 0; (function next() { if (i >= item.choices.length || X.st.done) return; var c = item.choices[i], b = btns[i]; b.classList.add('listening'); var p = c.play ? c.play() : Promise.resolve(); i++; (p && p.then ? p : Promise.resolve()).then(function () { b.classList.remove('listening'); setTimeout(next, 250); }); })(); }
    function pickIt(c, b) {
      if (X.st.done || b.disabled) return;
      if (String(c.value) === String(item.answer)) { b.classList.add('right'); X.good(); }
      else { b.classList.add('wrong'); b.disabled = true; X.miss(); }
    }
    // a MIDI / keyboard answer for note names
    if (item.pianoAnswer != null) {
      var off = MQ.input.on(function (ev) { if (ev.type !== 'note' && ev.type !== 'micnote') return; var b = btns.filter(function (x) { return x.getAttribute('data-value') === T.pcName(ev.midi)[0] && T.pcName(ev.midi).length === 1; })[0]; if (b) pickIt({ value: T.pcName(ev.midi) }, b); else if (!X.st.done) X.miss(); });
      X.cleanups.push(off);
    }
    if (item.play && !X.opts.demo) setTimeout(function () { if (!X.st.done) replay(false); }, 350);
    return {
      replay: replay,
      fewer: function () { var wrong = btns.filter(function (b) { return b.getAttribute('data-value') !== String(item.answer) && !b.disabled; }); if (wrong.length) { wrong[0].disabled = true; wrong[0].classList.add('gone'); } },
      show: function () { var b = btns.filter(function (x) { return x.getAttribute('data-value') === String(item.answer); })[0]; if (b) b.classList.add('reveal'); replay(true); },
      guide: function () { X.setSay(MQ.two(item.say, item.hint)); },
      demo: function () { var p = replay(false) || Promise.resolve(); return Promise.resolve(p).then(function () { var b = btns.filter(function (x) { return x.getAttribute('data-value') === String(item.answer); })[0]; if (b) b.classList.add('reveal'); X.setSay('This one! ' + (item.hint || '')); return MQ.sleep(1600); }); },
    };
  };
  // ----- tap (rhythm) -----
  MQ.itemUI.tap = function (stage, actions, item, X) {
    var vis = item.visual ? item.visual() : null;
    if (vis) stage.appendChild(typeof vis === 'string' ? MQ.svg(vis, 'visual') : vis);
    var dots = h('div.tapdots');
    var expectedCount = item.pattern.filter(function (e) { return e.m != null; }).length;
    for (var i = 0; i < expectedCount; i++) dots.appendChild(h('span.tdot'));
    stage.appendChild(dots);
    var pad = MQ.tapPad({ label: 'Tap here or press Space', icon: '🥁' });
    stage.appendChild(pad.el);
    X.cleanups.push(pad.destroy);
    var bpm = item.bpm || 80, guide = !!X.opts.guided || item.guide, running = false, slowFactor = 1;
    var startBtn = h('button.btn.primary.go', { onclick: function () { MQ.audio.sfx('tap'); run(); } }, item.mode === 'echo' ? '▶ Listen' : '▶ Start');
    actions.appendChild(startBtn);
    function flashPad() { pad.el.classList.add('guide'); setTimeout(function () { pad.el.classList.remove('guide'); }, 140); }
    function run(showOnly) {
      if (running || X.st.done) return; running = true; startBtn.disabled = true;
      var ctxNow = A.now(); var b = bpm * slowFactor * (MQ.speed || 1), spb = 60 / b;
      var t0 = ctxNow + 0.25, patT0, events = item.pattern;
      var taps = [], off = null;
      dots.querySelectorAll('.tdot').forEach(function (d) { d.className = 'tdot'; });
      var seqs = [];
      if (item.mode === 'echo' || showOnly) { // teacher plays first
        X.setSay(showOnly ? 'Watch and listen.' : 'Listen…');
        seqs.push(A.seq(events.map(function (e) { return { m: null, d: e.d, hit: e.m != null ? 'drum' : null }; }), { bpm: b, when: t0, onNote: function (i, e) { if (e.hit) flashPad(); } }));
        t0 += C.totalBeats(events) * spb + spb; // a beat of breath
      }
      if (showOnly) { setTimeout(function () { running = false; startBtn.disabled = false; }, (t0 - ctxNow) * 1000); return seqs[0].done; }
      var count = item.countIn != null ? item.countIn : 4; if (item.mode === 'echo') count = 2;
      for (var c = 0; c < count; c++) A.hit(c === 0 ? 'tick' : 'tock', t0 + c * spb, 0.9);
      patT0 = t0 + count * spb;
      if (item.mode === 'beat' && item.song) { var sev = T.events(T.parse(item.song.rh)); var tot = 0, cut = []; for (var k = 0; k < sev.length && tot < item.beats; k++) { cut.push(sev[k]); tot += sev[k].d; } seqs.push(A.seq(cut, { bpm: b, when: patT0, vel: 0.5 })); }
      if (item.mode !== 'echo') { var nb = Math.ceil(C.totalBeats(events)); for (var k2 = 0; k2 < nb; k2++) A.hit('tock', patT0 + k2 * spb, item.mode === 'beat' ? 0.5 : 0.35); }
      var lat = A.latency() + ((MQ.P && MQ.P.settings.latencyMs) || 0) / 1000;
      var expected = D.onsets(events, b, patT0).map(function (t) { return t + lat; });
      if (guide) expected.forEach(function (t) { setTimeout(flashPad, Math.max(0, (t - lat - A.now()) * 1000)); });
      X.setSay(item.mode === 'echo' ? 'Your turn! Tap it back.' : item.mode === 'beat' ? 'Tap with the beat.' : 'Ready… tap!');
      off = MQ.input.on(function (ev) {
        if (ev.type !== 'tap' && ev.type !== 'note') return;
        taps.push(ev.t);
        var di = taps.length - 1, dd = dots.children[di]; if (dd) dd.classList.add('hit');
      });
      X.cleanups.push(off);
      var endT = patT0 + C.totalBeats(events) * spb + 0.45;
      MQ.itemUI._lastTap = { expected: expected, patT0: patT0, bpm: b };
      setTimeout(function () {
        off(); running = false; startBtn.disabled = false;
        var res = D.scoreTaps(expected, taps, { passAt: X.opts.boss ? 0.65 : 0.7 });
        MQ.itemUI._lastScore = res;
        res.grades.forEach(function (g, i) { var dd = dots.children[i]; if (dd) dd.className = 'tdot ' + g.grade; });
        if (res.perfect === expected.length && expected.length >= 4) MQ.P.stats.tapsPerfect++;
        if (res.pass) X.good(); else { X.miss(); startBtn.textContent = item.mode === 'echo' ? '▶ Listen again' : '▶ Try again'; }
      }, Math.max(0, (endT - A.now()) * 1000));
    }
    return {
      replay: function (slow) { if (slow) slowFactor = 0.85; },
      fewer: function () { guide = true; slowFactor = 0.8; X.setSay('I will light the drum for you.', 'hint'); },
      show: function () { run(true); },
      guide: function () { guide = true; },
      demo: function () { return run(true) || Promise.resolve(); },
      _run: run,
    };
  };
  // ----- play (ordered notes on the piano / MIDI / mic) -----
  MQ.itemUI.play = function (stage, actions, item, X) {
    var vis = item.visual ? item.visual() : null;
    if (vis) stage.appendChild(typeof vis === 'string' ? MQ.svg(vis, 'visual') : vis);
    var lo = Math.max(36, item.range ? item.range[0] : 60), hi = Math.min(96, item.range ? item.range[1] : 72);
    while (T.isBlack(lo)) lo--; while (T.isBlack(hi)) hi++;
    var piano = MQ.piano({ from: lo, to: hi });
    stage.appendChild(piano.el);
    X.cleanups.push(piano.destroy);
    var idx = 0, wrongRun = 0, guide = !!(item.guideAll || X.opts.guided);
    var fingersOn = item.fingers || item.fingerList;
    function showNext() {
      piano.clear();
      for (var j = 0; j < idx; j++) piano.mark(item.target[j], 'played');
      if (guide && idx < item.target.length) piano.mark(item.target[idx], 'next');
      if (fingersOn) { var fl = item.fingerList || [1, 2, 3, 4, 5, 4, 3, 2, 1]; MQ.$$('.fing', piano.el).forEach(function (x) { x.remove(); }); var tm = item.target[idx]; if (tm != null && piano.keys[tm]) piano.keys[tm].appendChild(h('span.fing', String(fl[idx] || ''))); }
    }
    var progress = h('div.noteprog', item.target.map(function () { return h('span.np'); }));
    stage.insertBefore(progress, piano.el);
    var listen = item.play ? h('button.btn.go', { onclick: function () { MQ.audio.sfx('tap'); item.play(false); } }, '🔊 Listen') : null;
    if (listen) actions.appendChild(listen);
    var off = MQ.input.on(function (ev) {
      if (X.st.done) return;
      if (ev.type !== 'note' && ev.type !== 'micnote') return;
      var want = item.target[idx];
      var ok = ev.type === 'micnote' ? D.matches(ev.freq, want, { transpose: MQ.mic.transpose || 0, octaveOk: true }).ok : ev.midi === want;
      if (ok) { progress.children[idx].classList.add('ok'); idx++; wrongRun = 0; piano.flash(want, 'good'); if (idx >= item.target.length) { X.good(); return; } showNext(); }
      else { wrongRun++; piano.flash(ev.midi, 'bad'); if (wrongRun >= 2) { wrongRun = 0; X.miss(); guide = true; showNext(); } else X.setSay('Oops. Try that note again.', 'nudge'); }
    });
    X.cleanups.push(off);
    showNext();
    if (item.autoPlay && item.play && !X.opts.demo) setTimeout(function () { if (!X.st.done) item.play(false); }, 400);
    return {
      replay: function (slow) { if (item.play) return item.play(slow); },
      fewer: function () { guide = true; showNext(); },
      show: function () { guide = true; var i0 = idx; var ev = item.target.slice(idx).map(function (m) { return { m: m, d: 1 }; }); return A.seq(ev, { bpm: 90, onNote: function (i) { piano.flash(item.target[i0 + i], 'hint'); } }).done.then(showNext); },
      guide: function () { guide = true; showNext(); },
      demo: function () { var ev = item.target.map(function (m) { return { m: m, d: 1 }; }); return A.seq(ev, { bpm: 100, onNote: function (i) { piano.flash(item.target[i], 'hint'); } }).done; },
      piano: piano,
    };
  };
  // ----- find (tap matching keys) -----
  MQ.itemUI.find = function (stage, actions, item, X) {
    var vis = item.visual ? item.visual() : null;
    if (vis) stage.appendChild(typeof vis === 'string' ? MQ.svg(vis, 'visual') : vis);
    var lo = item.range ? item.range[0] : 48, hi = item.range ? item.range[1] : 72;
    if (window.innerWidth < 700 && hi - lo > 14) { lo = Math.max(lo, 55); hi = Math.min(hi, lo + 14); }
    while (T.isBlack(lo)) lo--; while (T.isBlack(hi)) hi++;
    var piano = MQ.piano({ from: lo, to: hi, labels: item.labels || 'cmark' });
    stage.appendChild(piano.el);
    X.cleanups.push(piano.destroy);
    var targets = []; for (var m = lo; m <= hi; m++) if (item.test(m)) targets.push(m);
    var found = {}, need = item.all ? targets.length : (item.need || 1);
    var off = MQ.input.on(function (ev) {
      if (X.st.done || ev.type !== 'note') return;
      if (item.test(ev.midi)) { if (!found[ev.midi]) { found[ev.midi] = 1; piano.mark(ev.midi, 'good'); } if (Object.keys(found).length >= need) X.good(); else X.setSay('Yes! Find another one.', 'yay'); }
      else { piano.flash(ev.midi, 'bad'); X.miss(); }
    });
    X.cleanups.push(off);
    return {
      replay: function () {},
      fewer: function () { var t = targets.filter(function (x) { return !found[x]; })[0]; if (t != null) piano.mark(t, 'hint'); },
      show: function () { targets.forEach(function (t) { piano.mark(t, 'hint'); }); },
      guide: function () { var t = targets[0]; if (t != null) piano.mark(t, 'hint'); },
      demo: function () { targets.forEach(function (t, i) { setTimeout(function () { piano.mark(t, 'hint'); A.note(t, { dur: 0.3 }); }, i * 350); }); return MQ.sleep(targets.length * 350 + 900); },
    };
  };
  C.totalBeats = function (ev) { return ev.reduce(function (a, e) { return a + e.d; }, 0); };

  // ---------- lesson screen ----------
  function dotsBar(n, at) { return h('div.dots', new Array(n).fill(0).map(function (_, i) { return h('span.dot' + (i < at ? '.done' : i === at ? '.now' : '')); })); }
  MQ.screens.lessonIntro = function (p) {
    var info = C.lesson(p.id); var lv = info.level, ls = info.lesson;
    var el = h('div.card.center', [
      h('div.chip', 'Level ' + lv.id + ' · Lesson ' + (info.index + 1) + ' of ' + lv.lessons.length),
      h('h1.title', ls.title),
      MQ.say(ls.mentor, ls.ican.replace(/^I can/, 'Today you will learn: I can') .length < 60 ? ls.ican : ls.ican),
      dotsBar(lv.lessons.length + 1, info.index),
      h('div.actions', [h('button.btn.primary.big', { onclick: function () { MQ.audio.sfx('select'); MQ.go('lesson', { id: ls.id }, { replace: true }); } }, '▶ Start'), h('button.btn', { onclick: function () { MQ.go('path', { level: lv.id }); } }, '🗺 Path')]),
    ]);
    return { el: el, title: lv.name, bg: lv.place, music: 'forest', learning: true };
  };
  MQ.screens.lesson = function (p) {
    var info = C.lesson(p.id); var lv = info.level, ls = info.lesson;
    var host = h('div.lessonhost');
    var el = h('div.card.lesson', [h('div.chip', 'Level ' + lv.id + ' · ' + ls.title), host]);
    var stats = { right: 0, total: 0, first: 0 };
    var alive = true;
    async function flow() {
      // spaced review first (from earlier lessons)
      var rev = S.dueSkills(null, 2);
      for (var i = 0; i < rev.length && alive; i++) { try { var it = C.make(rev[i]); it.say = 'Quick review! ' + it.say; await MQ.runItem(host, it, { mentor: 'glimmer', lessonId: ls.id }); } catch (e) { MQ.logError(e); } }
      if (ls.wedo && ls.wedo.compose) { if (alive) MQ.go('compose', { lessonId: ls.id }, { replace: true }); return; }
      // I do
      if (!alive) return;
      var demoSpec = ls.wedo.mix ? { gen: ls.wedo.mix[0], d: ls.wedo.d, o: ls.wedo.o } : ls.wedo;
      host.innerHTML = '';
      var ido = h('div.ido', [MQ.say(ls.mentor, ls.ido.say, { big: true })]);
      var dh = h('div.demohost'); ido.appendChild(dh); host.appendChild(ido);
      var demoItem = C.make(demoSpec);
      var goBtn = h('button.btn.primary.big', { onclick: function () { MQ.audio.sfx('select'); goBtn.resolve && goBtn.resolve(); } }, 'My turn ▶');
      await new Promise(function (res) {
        var watch = h('button.btn', { onclick: function () { MQ.audio.sfx('tap'); runDemo(); } }, '👀 Show me');
        ido.appendChild(h('div.actions', [watch, goBtn]));
        goBtn.resolve = res;
        function runDemo() { MQ.runItem(dh, C.make(demoSpec), { mentor: ls.mentor, demo: true }); }
        // v2.1: one main button per screen ("My turn"); the demo's own buttons are secondary
        var calm = function () { Array.prototype.forEach.call(dh.querySelectorAll('.primary'), function (b) { b.classList.remove('primary'); }); };
        try { var mo = new MutationObserver(calm); mo.observe(dh, { subtree: true, childList: true, attributes: true, attributeFilter: ['class'] }); var r0 = res; res = function () { mo.disconnect(); r0(); }; goBtn.resolve = res; } catch (e) {}
        setTimeout(runDemo, 400);
      });
      // we do (guided)
      var wn = ls.wedo.n || 1;
      for (var w = 0; w < wn && alive; w++) { var wi = mk(ls.wedo); var r = await MQ.runItem(host, wi, { mentor: ls.mentor, guided: true, lessonId: ls.id }); tally(r); }
      // you do
      var yn = ls.youdo ? ls.youdo.n : 0;
      for (var y = 0; y < yn && alive; y++) { var yi = mk(ls.youdo); var r2 = await MQ.runItem(host, yi, { mentor: ls.mentor, lessonId: ls.id }); tally(r2); }
      if (alive) MQ.go('lessonDone', { id: ls.id, right: stats.right, total: stats.total, first: stats.first }, { replace: true });
    }
    function mk(spec) { if (spec.mix) { var g = MQ.pick(spec.mix); return C.make({ gen: g, d: spec.d, o: spec.o }); } return C.make(spec); }
    function tally(r) { stats.total++; if (r.correct) stats.right++; if (r.firstTry) stats.first++; }
    setTimeout(function () { flow().catch(MQ.logError); }, 0);
    return { el: el, title: lv.name, bg: lv.place, music: null, learning: true, cleanup: function () { alive = false; } };
  };
  MQ.screens.lessonDone = function (p) {
    var info = C.lesson(p.id); var lv = info.level, ls = info.lesson;
    var acc = p.total ? p.first / p.total : 1, stars = acc >= 0.85 ? 3 : acc >= 0.6 ? 2 : 1;
    var prev = MQ.P.path.lessons[ls.id] || {};
    MQ.P.path.lessons[ls.id] = { done: true, stars: Math.max(stars, prev.stars || 0), at: new Date().toISOString() };
    MQ.P.stats.lessons++;
    MQ.save();
    MQ.wallet.finish('Lesson ' + ls.id + ': ' + ls.title);
    MQ.wallet.secret('first_lesson');
    MQ.audio.sfx('levelup');
    var nx = C.next();
    var el = h('div.card.center.done', [
      h('div.stars', [1, 2, 3].map(function (i) { return h('span.star' + (i <= stars ? '.on' : ''), '★'); })),
      h('h1.title', 'Lesson complete!'),
      MQ.say(ls.mentor, '✓ ' + ls.ican),
      MQ.wallet.rewardChips(),
      h('div.actions', [h('button.btn.primary.big', { onclick: function () { MQ.audio.sfx('select'); MQ.continueNext(); } }, nx.type === 'boss' ? '⚔ Boss battle' : '▶ Next'), h('button.btn', { onclick: function () { MQ.home(); } }, '🏠 Home')]),
    ]);
    return { el: el, title: lv.name, bg: lv.place, music: 'victory', learning: false };
  };

  // ---------- bosses ----------
  MQ.BOSS_INFO = {
    thornqueen: { name: 'Queen Thornqueen', grove: 'Bramble Shade', say: 'Her eye opens on every sound. Answer fast!', hits: 6 },
    drumshade_drumshade: { name: 'Drumshade Drumshade', grove: 'Night Shade', say: 'He drums. You drum it back!', hits: 5, tap: true },
    phantom_nightbeast: { name: 'Phantom Nightbeast', grove: 'Mist Shade', say: 'He calls. You answer with the same song.', hits: 6 },
    cinderwyrm: { name: 'Cinderwyrm', grove: 'Ember Shade', say: 'Read each note before the flame!', hits: 8, timer: 7 },
    king_emberjaw: { name: 'King Emberjaw', grove: 'Cinder Shade', say: 'Find the keys before he rolls!', hits: 6 },
    stingbloom: { name: 'Stingbloom', grove: 'Tide Shade', say: 'Count every beat and rest!', hits: 6 },
    tidewraith: { name: 'Tidewraith', grove: 'Thorn Shade', say: 'Scales and keys tame the water.', hits: 6 },
    dark_ranger: { name: 'Dark Ranger', grove: 'Dusk Shade', say: 'He mirrors you. Read every clef!', hits: 7 },
    twinhex: { name: 'Twinhex', grove: 'Sun Shade', say: 'Two voices! Which one did you hear?', hits: 7, twin: true },
    composer: { name: 'Grand Recital', grove: 'Grand Recital', say: 'Show the forest your best ears!', hits: 6, friendly: true },
    nightlord: { name: 'Nightlord', grove: 'Storm King', say: 'The final battle. Read, listen, play!', hits: 8 },
  };
  MQ.bossName = function (id) { var b = MQ.BOSS_INFO[id]; if (!b) return id; return MQ.P.settings.look === 'grove' ? b.grove : b.name; };
  MQ.screens.boss = function (p) {
    var lv = C.LEVELS[p.level]; var info = MQ.BOSS_INFO[lv.boss];
    var st = { hp: info.hits, hearts: 3, revived: false };
    var face = h('img.bossimg', { src: MQ.art.boss(lv.boss, 'battle'), alt: MQ.bossName(lv.boss) });
    var hpFill = h('span.hpfill');
    var hearts = h('div.hearts');
    function drawHearts() { hearts.innerHTML = ''; for (var i = 0; i < 3; i++) hearts.appendChild(h('span.heart' + (i < st.hearts ? '' : '.empty'), '♥')); }
    drawHearts();
    var host = h('div.lessonhost');
    var el = h('div.card.boss', [h('div.bosshead', [face, h('div.bossinfo', [h('div.bossname', MQ.bossName(lv.boss)), h('div.hpbar', hpFill), hearts])]), host]);
    var alive = true;
    async function flow() {
      host.innerHTML = '';
      host.appendChild(MQ.say(lv.mentor, info.say));
      await MQ.sleep(1400);
      while (alive && st.hp > 0) {
        var g = MQ.pick(lv.bossMix); var it = C.make({ gen: g, d: Math.min(2, lv.id >= 3 ? 2 : 1) });
        var timer = null;
        if (info.timer && it.kind === 'choice') { timer = info.timer; }
        var r = await MQ.runItem(host, it, { mentor: 'glimmer', boss: true, lessonId: 'boss' + lv.id, onMiss: function () { st.hearts = Math.max(0, st.hearts - 0.5); drawHearts(); face.classList.add('attack'); setTimeout(function () { face.classList.remove('attack'); }, 400); }, timeLimit: timer });
        if (!alive) return;
        if (r.correct) { st.hp--; hpFill.style.width = (100 * st.hp / info.hits) + '%'; face.classList.add('hit'); MQ.audio.hit('drum'); setTimeout(function () { face.classList.remove('hit'); }, 350); }
        if (st.hearts <= 0) {
          if (!st.revived) { st.revived = true; st.hearts = 2; drawHearts(); host.innerHTML = ''; host.appendChild(MQ.say('glimmer', 'A ' + MQ.word('fairy') + ' heals you! Keep going.')); MQ.audio.sfx('heart'); await MQ.sleep(1500); }
          else { if (alive) MQ.go('bossRest', { level: lv.id }, { replace: true }); return; }
        }
      }
      if (alive) MQ.go('bossWin', { level: lv.id }, { replace: true });
    }
    setTimeout(function () { flow().catch(MQ.logError); }, 0);
    return { el: el, title: 'Boss battle', bg: lv.place, music: 'boss', learning: true, cleanup: function () { alive = false; } };
  };
  MQ.screens.bossRest = function (p) {
    var lv = C.LEVELS[p.level];
    var el = h('div.card.center', [h('h1.title', 'Rest and try again'), MQ.say('glimmer', 'Bosses take practice. You got stronger!'), h('div.actions', [h('button.btn.primary.big', { onclick: function () { MQ.go('boss', { level: lv.id }, { replace: true }); } }, '⚔ Try again'), h('button.btn', { onclick: function () { MQ.home(); } }, '🏠 Home')])]);
    return { el: el, title: 'Boss battle', bg: lv.place, music: 'village' };
  };
  MQ.screens.bossWin = function (p) {
    var lv = C.LEVELS[p.level]; var stl = C.levelState(lv);
    var first = !stl.boss;
    stl.boss = new Date().toISOString(); MQ.P.stats.bosses++; MQ.save();
    MQ.wallet.boss('Beat ' + MQ.bossName(lv.boss));
    MQ.wallet.secret('boss_1'); if (MQ.P.stats.bosses >= 5) MQ.wallet.secret('bosses_5');
    MQ.audio.sfx('chest');
    var el = h('div.card.center.done', [
      h('img.bossimg.big', { src: MQ.art.boss(lv.boss, 'defeated'), alt: '' }),
      h('h1.title', MQ.bossName(lv.boss) + ' is beaten!'),
      MQ.say(lv.mentor, first ? 'Level ' + lv.id + ' complete! ' + lv.youAre.replace(/^You/, 'You') : 'Another win!'),
      MQ.wallet.rewardChips(),
      h('div.actions', [h('button.btn.primary.big', { onclick: function () { MQ.continueNext(); } }, '▶ Next'), h('button.btn', { onclick: function () { MQ.home(); } }, '🏠 Home')]),
    ]);
    return { el: el, title: 'Victory', bg: lv.place, music: 'victory' };
  };

  // ---------- placement: Check my level (L0-L4) ----------
  MQ.screens.placement = function () {
    var host = h('div.lessonhost');
    var el = h('div.card.lesson', [h('div.chip', 'Check my level'), host]);
    var alive = true, results = [];
    async function flow() {
      host.appendChild(MQ.say('hootwise', 'A few quick questions. Skip what you know!'));
      await MQ.sleep(1500);
      for (var li = 0; li <= 4 && alive; li++) {
        var lv = C.LEVELS[li], right = 0, n = 3;
        for (var k = 0; k < n && alive; k++) {
          var g = lv.bossMix[k % lv.bossMix.length]; var it = C.make({ gen: g, d: 1 });
          it.say = 'Level ' + li + ': ' + it.say;
          var r = await MQ.runItem(host, it, { mentor: 'hootwise', noHelp: false, lessonId: 'placement' });
          if (r.firstTry) right++;
        }
        var pass = right >= 2;
        results.push({ level: li, pass: pass });
        if (pass) { var stl = C.levelState(lv); stl.tested = new Date().toISOString(); lv.lessons.forEach(function (l) { if (!MQ.P.path.lessons[l.id]) MQ.P.path.lessons[l.id] = { done: true, tested: true, stars: 2 }; }); MQ.save(); }
        else break;
      }
      if (!alive) return;
      MQ.P.path.placement = { at: new Date().toISOString(), results: results }; MQ.save();
      MQ.wallet.finish('Check my level');
      MQ.wallet.secret('placement');
      MQ.go('placementDone', { results: results }, { replace: true });
    }
    setTimeout(function () { flow().catch(MQ.logError); }, 0);
    return { el: el, title: 'Check my level', bg: 'temple_of_dawn', music: null, learning: true, cleanup: function () { alive = false; } };
  };
  MQ.screens.placementDone = function (p) {
    var passed = p.results.filter(function (r) { return r.pass; }).length;
    var nx = C.next();
    var el = h('div.card.center.done', [
      h('h1.title', passed ? 'You tested out of ' + passed + (passed === 1 ? ' level!' : ' levels!') : 'Let us start at the beginning!'),
      MQ.say('hootwise', nx.type === 'lesson' ? 'Your next stop: Level ' + nx.level.id + ', ' + nx.level.name + '.' : 'Your next stop: ' + nx.level.name + '.'),
      MQ.wallet.rewardChips(),
      h('div.actions', [h('button.btn.primary.big', { onclick: function () { MQ.continueNext(); } }, '▶ Continue')]),
    ]);
    return { el: el, title: 'Check my level', bg: 'temple_of_dawn', music: 'victory' };
  };
  /** go to the next path step */
  MQ.continueNext = function () {
    var nx = C.next();
    if (nx.type === 'lesson') MQ.go('lessonIntro', { id: nx.lesson.id }, { replace: true });
    else if (nx.type === 'boss') MQ.go('bossIntro', { level: nx.level.id }, { replace: true });
    else MQ.go('path', {}, { replace: true });
  };
  MQ.screens.bossIntro = function (p) {
    var lv = C.LEVELS[p.level]; var info = MQ.BOSS_INFO[lv.boss];
    var el = h('div.card.center', [h('div.chip', 'Level ' + lv.id + ' boss'), h('img.bossimg.big', { src: MQ.art.boss(lv.boss, 'battle'), alt: '' }), h('h1.title', MQ.bossName(lv.boss)), MQ.say(lv.mentor, info.say), h('div.actions', [h('button.btn.primary.big', { onclick: function () { MQ.audio.sfx('select'); MQ.go('boss', { level: lv.id }, { replace: true }); } }, '⚔ Fight')])]);
    return { el: el, title: 'Boss battle', bg: lv.place, music: 'boss' };
  };
})();

/* 09-art.js */
/* Music Quest — art lookup (packed images for file:// and previews), Oldrealm vs Starlit Grove looks. */
(function () {
  'use strict';
  var MQ = window.MQ;
  var ART = (MQ.art = {});
  function packed() { return window.MQ_ART || {}; }
  /** best packed file for a kit path stem like 'img/chars/fernlyn_bust_happy' (tries sizes) */
  ART.find = function (stem, sizes) {
    var P = packed();
    sizes = sizes || ['256', '512', '128', '800', '1600', '400'];
    for (var i = 0; i < sizes.length; i++) { var k = stem + '_' + sizes[i] + '.webp'; if (P[k]) return P[k]; }
    if (P[stem]) return P[stem];
    if (window.MQ_DEV_KIT) return 'kit/' + stem + '_' + sizes[0] + '.webp';
    return '';
  };
  ART.svg = function (path) { var P = packed(); return P[path] || (window.MQ_DEV_KIT ? 'kit/' + path : ''); };
  function grove() { return MQ.P && MQ.P.settings.look === 'grove'; }
  ART.isGrove = grove;
  var GROVE_FACE = { fernlyn: ['#3f7a3a', '🌿'], cloverly: ['#d9892b', '🌻'], veilwalker: ['#2e6fb5', '🎵'], windmill: ['#8a5a33', '🌾'] };
  function badge(color, emoji) { return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><circle cx="50" cy="50" r="46" fill="' + color + '" stroke="#f0d58a" stroke-width="5"/><text x="50" y="66" font-size="46" text-anchor="middle">' + emoji + '</text></svg>'); }
  ART.portrait = function (id) {
    if (grove()) {
      if (id === 'glimmer') return ART.svg('fallback/firefly.svg');
      if (id === 'hootwise') return ART.svg('fallback/old_oak.svg');
      var g = GROVE_FACE[id] || ['#5c6470', '♪']; return badge(g[0], g[1]);
    }
    var m = (MQ.MENTORS && MQ.MENTORS[id]) || { img: 'glimmer_idle' };
    return ART.find('img/chars/' + m.img);
  };
  var BOSS_ORDER = ['thornqueen', 'king_emberjaw', 'stingbloom', 'phantom_nightbeast', 'cinderwyrm', 'tidewraith', 'drumshade_drumshade', 'twinhex', 'dark_ranger', 'nightlord'];
  var SHADES = ['green', 'red', 'blue', 'violet', 'gold'];
  ART.boss = function (id, pose) {
    if (id === 'composer') return ART.portrait('fernlyn');
    if (grove()) { var i = Math.max(0, BOSS_ORDER.indexOf(id)); return ART.svg('fallback/shade_' + SHADES[i % 5] + (pose === 'defeated' ? '_defeated' : '') + '.svg'); }
    return ART.find('img/chars/boss_' + id + '_' + (pose || 'battle'));
  };
  var GROVE_PLACE = { mosswood: 'hub', home: 'hub', music_room: 'hub', mist_woods: 'meadow', sunnymead_ranch: 'meadow', hillhaven: 'meadow', stonekin_city: 'caves', riverkins_domain: 'caves', temple_of_dawn: 'hub', moon_hall: 'caves', sun_hall: 'meadow', nightbeast_castle: 'caves' };
  ART.place = function (id) {
    var tall = window.innerHeight > window.innerWidth * 1.2;
    if (grove()) { var g = GROVE_PLACE[id] || 'hub'; return ART.svg('fallback/bg_' + g + (tall ? '_tall' : '') + '.svg'); }
    if (id === 'home') { var eq = MQ.wallet && (tall ? (MQ.wallet.equippedBgTall || MQ.wallet.equippedBg) : MQ.wallet.equippedBg); if (eq) { var u = ART.byKitId(eq); if (u) return u; } id = 'mosswood'; }
    var stem = id === 'music_room' ? 'img/places/music_room' : 'img/places/' + id;
    return tall ? ART.find(stem + '_9x16', ['800', '400']) || ART.find(stem + '_16x9', ['800', '1600']) : ART.find(stem + '_16x9', window.innerWidth > 1000 ? ['1600', '800'] : ['800', '1600']);
  };
  /** the Family Wallet asks for kit ids such as 'mosswood_16x9', 'fernlyn_bust_happy', 'bottle' */
  ART.byKitId = function (kitId) {
    if (!kitId) return null;
    var P = packed(), keys = Object.keys(P);
    var hit = null;
    ['img/places/', 'img/chars/', 'img/items/'].some(function (dir) {
      var stem = dir + kitId + '_';
      var cands = keys.filter(function (k) { return k.indexOf(stem) === 0; });
      if (cands.length) { cands.sort(function (a, b) { return parseInt(b.slice(stem.length), 10) - parseInt(a.slice(stem.length), 10); }); hit = P[cands[cands.length > 1 && /places/.test(dir) ? 0 : cands.length - 1]]; return true; }
      return false;
    });
    return hit || null;
  };
  ART.item = function (id) { return ART.find('img/items/' + id, ['128', '256']); };
})();

/* 10-mylessons.js */
/* Music Quest — My Piano Lessons: local-only data model, lesson-code import/export, daily practice quest builder. */
(function (root) {
  'use strict';
  var MQ = root.MQ;
  var L = {};
  var KEY = 'musicQuest.myLessons.v1';
  L.KEY = KEY;
  L.SKILLS = ['hands-separate', 'hands-together', 'staccato', 'legato', 'slurs', 'dynamics', 'crescendo', 'fingering', 'position', 'position-shift', 'thumb-under', 'finger-crossing', 'rhythm', 'counting', 'rests', 'eighth-notes', 'dotted-notes', 'ties', '3/4-time', '6/8-time', 'sharps-flats', 'accidentals', 'chords', 'scales', 'pedal', 'tempo', 'phrasing', 'memorize', 'sight-reading', 'bass-clef', 'ledger-lines',
    // also accepted (teacher focus drills)
    'octaves', 'octave-jumps', 'syncopation', 'alberti-bass', 'harmonic-minor', 'sixteenths', 'hand-crossing'];
  var DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
  L.DAYS = DAYS;
  function str(v, max) { if (v == null) return ''; return String(v).replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, max || 200); }
  function isDate(s) { return /^\d{4}-\d{2}-\d{2}$/.test(String(s || '')); }
  function num(v, lo, hi, d) { var n = Number(v); return isFinite(n) && n >= lo && n <= hi ? Math.round(n) : d; }
  var KEY_RE = /^\s*([A-Ga-g])\s*([#b♯♭])?\s*(major|minor|maj|min|m)?\s*$/i;
  /** normalize "db major", "A minor", "Ab", "F# minor" -> "Db major" etc. Returns null if not a key. */
  L.normKey = function (k) {
    var m = KEY_RE.exec(String(k || '')); if (!m) return null;
    var acc = m[2] === '♯' ? '#' : m[2] === '♭' ? 'b' : (m[2] || '');
    var mode = /^(minor|min|m)$/i.test(m[3] || '') ? 'minor' : 'major';
    return m[1].toUpperCase() + acc + ' ' + mode;
  };
  /** decode a lesson code: "MQ1:<base64>", plain base64, or raw JSON */
  L.decode = function (code) {
    if (code && typeof code === 'object') return code;
    var s = String(code || '').trim();
    if (!s) throw new Error('The lesson code is empty.');
    if (s[0] === '{') return JSON.parse(s);
    s = s.replace(/^MQ1:/i, '').replace(/\s+/g, '').replace(/-/g, '+').replace(/_/g, '/');
    while (s.length % 4) s += '=';
    var txt;
    try {
      var bin = (root.atob ? root.atob(s) : Buffer.from(s, 'base64').toString('binary'));
      txt = decodeURIComponent(Array.prototype.map.call(bin, function (c) { return '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2); }).join(''));
    } catch (e) { throw new Error('That code could not be read. Check it was copied fully.'); }
    try { return JSON.parse(txt); } catch (e) { throw new Error('The code was read, but it is not valid lesson data.'); }
  };
  L.encode = function (obj) {
    var json = JSON.stringify(obj);
    var bin = unescape(encodeURIComponent(json));
    return 'MQ1:' + (root.btoa ? root.btoa(bin) : Buffer.from(bin, 'binary').toString('base64'));
  };
  /** validate + fill defaults. Returns {data, warnings}. Throws a friendly Error when unusable. */
  L.normalize = function (raw) {
    if (!raw || typeof raw !== 'object') throw new Error('Lesson data must be a JSON object.');
    var w = [];
    var v2 = raw.schema === 'music-quest/lessons@2' || !!raw.teacher || !!raw.method || (Array.isArray(raw.nextLessons) && raw.nextLessons.length > 0) || !!raw.partyPiece;
    var out = { schema: v2 ? 'music-quest/lessons@2' : 'music-quest/lessons@1', normalized: 1, updated: isDate(raw.updated) ? raw.updated : null };
    // v2 (all optional): teacher first name (shown as "<name>'s tip"), method, nextLessons dates, partyPiece
    var tm = /^[A-Za-z\u00C0-\u024F][A-Za-z\u00C0-\u024F'\u2019-]{0,19}/.exec(String(raw.teacher || '').trim());
    out.teacher = tm ? tm[0] : null;
    if (raw.teacher && !tm) w.push('teacher: use a first name only');
    out.method = str(raw.method, 60);
    out.nextLessons = Array.isArray(raw.nextLessons) ? raw.nextLessons.filter(isDate).sort().slice(0, 12) : [];
    if (raw.nextLessons && !Array.isArray(raw.nextLessons)) w.push('nextLessons must be a list of dates (YYYY-MM-DD)');
    var pp = raw.partyPiece;
    if (typeof pp === 'string' && pp.trim()) out.partyPiece = { title: str(pp, 80), pieceId: null, songId: null, date: null, name: null };
    else if (pp && typeof pp === 'object') out.partyPiece = { title: str(pp.title, 80), pieceId: str(pp.pieceId, 40), songId: /^[a-z0-9_]{1,40}$/.test(String(pp.songId || '')) ? pp.songId : null, date: isDate(pp.date) ? pp.date : null, name: str(pp.name, 60) };
    else out.partyPiece = null;
    if (out.partyPiece && !out.partyPiece.title && !out.partyPiece.pieceId) out.partyPiece = null;
    var ld = raw.lessonDay;
    if (typeof ld === 'number' && ld >= 0 && ld <= 6) out.lessonDay = ld;
    else if (typeof ld === 'string' && DAYS.indexOf(ld.trim().toLowerCase()) >= 0) out.lessonDay = DAYS.indexOf(ld.trim().toLowerCase());
    else if (typeof ld === 'string' && DAYS.map(function (d) { return d.slice(0, 3); }).indexOf(ld.trim().toLowerCase().slice(0, 3)) >= 0) out.lessonDay = DAYS.map(function (d) { return d.slice(0, 3); }).indexOf(ld.trim().toLowerCase().slice(0, 3));
    else { out.lessonDay = null; if (ld != null) w.push('lessonDay not understood: ' + ld); }
    out.lessonTime = /^\d{1,2}:\d{2}$/.test(String(raw.lessonTime || '')) ? String(raw.lessonTime) : null;
    out.teacherNotes = str(raw.teacherNotes, 400);
    out.weeklyGoals = Array.isArray(raw.weeklyGoals) ? raw.weeklyGoals.map(function (g) { return str(g, 120); }).filter(Boolean).slice(0, 6) : [];
    out.recital = null;
    if (raw.recital && typeof raw.recital === 'object' && isDate(raw.recital.date)) out.recital = { date: raw.recital.date, title: str(raw.recital.title, 80) || 'Recital', pieceIds: Array.isArray(raw.recital.pieceIds) ? raw.recital.pieceIds.map(String).slice(0, 6) : [] };
    else if (raw.recital) w.push('recital needs a date (YYYY-MM-DD)');
    out.technique = (Array.isArray(raw.technique) ? raw.technique : []).slice(0, 12).map(function (t, i) {
      if (!t || typeof t !== 'object') return null;
      var name = str(t.name, 80); if (!name) { w.push('technique item ' + (i + 1) + ' has no name'); return null; }
      var key = L.normKey(t.key) || (t.key ? (w.push('technique key not understood: ' + t.key), null) : null);
      return { id: str(t.id, 40) || 't' + (i + 1), name: name, type: ['scale', 'five-finger', 'arpeggio', 'chord', 'exercise'].indexOf(t.type) >= 0 ? t.type : 'exercise', key: key, hands: ['RH', 'LH', 'separate', 'together'].indexOf(t.hands) >= 0 ? t.hands : 'separate', octaves: num(t.octaves, 1, 4, 1), targetTempo: num(t.targetTempo, 30, 240, null), notes: str(t.notes, 200) };
    }).filter(Boolean);
    if (!Array.isArray(raw.pieces) || !raw.pieces.length) throw new Error('Add at least one piece (pieces[] with a title).');
    var ids = {};
    out.pieces = raw.pieces.slice(0, 20).map(function (p, i) {
      if (!p || typeof p !== 'object') return null;
      var title = str(p.title, 80); if (!title) { w.push('piece ' + (i + 1) + ' has no title (skipped)'); return null; }
      var id = str(p.id, 40) || 'p' + (i + 1); while (ids[id]) id += 'x'; ids[id] = 1;
      var key = L.normKey(p.key);
      if (p.key && !key) w.push('"' + title + '": key not understood (' + p.key + '), using C major');
      var ts = /^(2|3|4|5|6|9|12)\/(2|4|8)$/.test(String(p.timeSignature || '')) ? String(p.timeSignature) : '4/4';
      var target = num(p.targetTempo, 30, 240, 96);
      var measures = num(p.measures, 1, 400, null);
      var chunks = Array.isArray(p.chunks) ? p.chunks.filter(function (c) { return Array.isArray(c) && c.length === 2 && +c[0] >= 1 && +c[1] >= +c[0]; }).map(function (c) { return [+c[0], +c[1]]; }).slice(0, 30) : [];
      var unknown = p.measuresUnknown === true || (!measures && !chunks.length);
      if (!chunks.length) { var M = measures || 16; for (var s = 1; s <= M; s += 4) chunks.push([s, Math.min(M, s + 3)]); }
      var focusSrc = (Array.isArray(p.focusChunks) ? p.focusChunks : []).concat(Array.isArray(p.spots) ? p.spots : []);
      var focus = focusSrc.filter(function (c) { return Array.isArray(c) && c.length === 2 && +c[0] >= 1 && +c[1] >= +c[0]; }).map(function (c) { return [+c[0], +c[1]]; }).filter(function (c, k, a) { return a.findIndex(function (d) { return d[0] === c[0] && d[1] === c[1]; }) === k; }).slice(0, 6);
      var skills = (Array.isArray(p.skills) ? p.skills : []).map(function (s) { return String(s).toLowerCase().trim(); }).filter(function (s, k, a) { return L.SKILLS.indexOf(s) >= 0 && a.indexOf(s) === k; });
      return {
        id: id, instrument: p.instrument === 'recorder' ? 'recorder' : 'piano', title: title, book: str(p.book, 80), page: str(p.page, 20),
        key: key || 'C major', timeSignature: ts, targetTempo: target, startTempo: num(p.startTempo, 20, 240, Math.round(target * 0.6)),
        measures: measures, measuresUnknown: unknown, chunks: chunks, focusChunks: focus,
        hands: ['RH', 'LH', 'separate', 'together'].indexOf(p.hands) >= 0 ? p.hands : 'separate', position: str(p.position, 40),
        skills: skills, teacherNotes: str(p.teacherNotes, 300), dueDate: isDate(p.dueDate) ? p.dueDate : null, memorize: p.memorize === true,
        status: ['new', 'learning', 'polishing', 'ready'].indexOf(p.status) >= 0 ? p.status : 'learning',
        pieceNotes: Array.isArray(p.pieceNotes) ? p.pieceNotes.map(function (t) { return str(t, 140); }).filter(Boolean).slice(0, 8) : [],
        songId: /^[a-z0-9_]{1,40}$/.test(String(p.songId || '')) ? p.songId : null,
      };
    }).filter(Boolean);
    if (!out.pieces.length) throw new Error('No piece had a title.');
    if (out.partyPiece) { var pq = out.partyPiece; var hit = out.pieces.filter(function (x) { return x.id === pq.pieceId || (pq.title && x.title.toLowerCase() === pq.title.toLowerCase()); })[0]; if (hit) { pq.pieceId = hit.id; pq.title = pq.title || hit.title; if (!pq.songId && hit.songId) pq.songId = hit.songId; } }
    return { data: out, warnings: w };
  };

  L.SAMPLE = function () {
    var d = new Date(); var rec = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 24);
    var iso = function (x) { return x.getFullYear() + '-' + ('0' + (x.getMonth() + 1)).slice(-2) + '-' + ('0' + x.getDate()).slice(-2); };
    return {
      schema: 'music-quest/lessons@1', sample: true, lessonDay: 3, lessonTime: '16:00',
      teacherNotes: 'Slow practice first. Curved fingers.', weeklyGoals: ['Slow practice with the metronome', 'Curved fingers'],
      recital: { date: iso(rec), title: 'Spring recital', pieceIds: ['s1'] },
      technique: [{ id: 't1', name: 'C major scale', type: 'scale', key: 'C major', hands: 'separate', octaves: 1, targetTempo: 80, notes: 'Thumb tucks under on F.' }, { id: 't2', name: 'A harmonic minor scale', type: 'scale', key: 'A minor', hands: 'separate', octaves: 1, targetTempo: 72, notes: 'The 7th note is G sharp.' }],
      pieces: [
        { id: 's1', instrument: 'piano', title: 'Sample: Lightly Row', book: 'Music Quest songbook', page: '', key: 'C major', timeSignature: '4/4', targetTempo: 100, startTempo: 60, measures: 16, measuresUnknown: false, chunks: [[1, 4], [5, 8], [9, 12], [13, 16]], focusChunks: [[5, 8]], hands: 'separate', position: 'C position', skills: ['legato', 'counting', 'dynamics'], teacherNotes: 'Sing the melody in your head.', dueDate: null, memorize: false, status: 'learning' },
        { id: 's2', instrument: 'piano', title: 'Sample: Minuet in G', book: 'Classical favorites', page: '', key: 'G major', timeSignature: '3/4', targetTempo: 104, startTempo: 62, measures: 16, measuresUnknown: false, chunks: [[1, 4], [5, 8], [9, 12], [13, 16]], focusChunks: [], hands: 'separate', position: 'G position', skills: ['legato', 'thumb-under', 'fingering'], teacherNotes: 'Smooth and even.', dueDate: null, memorize: false, status: 'learning' },
        { id: 's3', instrument: 'piano', title: 'Sample: Ragtime Stroll', book: 'Your lesson book', page: '', key: 'C major', timeSignature: '4/4', targetTempo: 96, startTempo: 58, measures: null, measuresUnknown: true, chunks: [[1, 4], [5, 8], [9, 12], [13, 16]], focusChunks: [], hands: 'together', position: '', skills: ['octaves', 'syncopation', 'rests'], teacherNotes: 'Watch the octave jumps.', dueDate: null, memorize: false, status: 'polishing' },
      ],
    };
  };
  // The lesson data may be written by this app (normalized JSON) or by the Family Hub (the parent's decoded lesson
  // code, or the MQ1 code itself). Read any of them; normalize on read (pure, cached by the raw text).
  var loadCache = { raw: undefined, data: null };
  L.parseStored = function (raw) {
    if (raw == null || raw === '') return null;
    var v = raw, t = String(raw).trim();
    if (t[0] === '{' || t[0] === '"') v = JSON.parse(t);
    if (typeof v === 'string') v = L.decode(v);
    if (!v || typeof v !== 'object' || !Array.isArray(v.pieces)) return null;
    if (v.normalized === 1) return v;
    var d = L.normalize(v).data;
    if (v.importedAt) d.importedAt = v.importedAt;
    return d;
  };
  L.load = function () {
    if (!MQ) return null;
    var raw = MQ.store.raw(KEY);
    if (raw === loadCache.raw) return loadCache.data;
    var d = null;
    try { d = L.parseStored(raw); } catch (e) { d = null; }
    loadCache = { raw: raw, data: d };
    return d;
  };
  L.data = function () { return L.load() || L.SAMPLE(); };
  L.isSample = function () { return !L.load(); };
  L.save = function (data) { if (MQ.sync) return MQ.sync.writeLessons(data); MQ.store.set(KEY, data); return true; };
  L.importCode = function (code, mode) {
    var res = L.normalize(L.decode(code));
    var cur = L.load();
    if (mode === 'merge' && cur) {
      var byId = {}; cur.pieces.forEach(function (p) { byId[p.id] = p; });
      res.data.pieces.forEach(function (p) { byId[p.id] = p; });
      var merged = res.data; merged.pieces = Object.keys(byId).map(function (k) { return byId[k]; });
      res.data = merged;
    }
    res.data.importedAt = new Date().toISOString();
    if (L.save(res.data) === false) throw new Error(MQ.sync ? MQ.sync.HUB_LINE : 'Could not save.');
    return res;
  };
  L.clear = function () { if (MQ.sync) return MQ.sync.writeLessons(null); MQ.store.remove(KEY); return true; };

  // ---------- countdowns ----------
  /** days until the next lesson day (0 = today) */
  L.daysToLesson = function (data, now) {
    if (data.lessonDay == null) return null;
    var d = (now || new Date()).getDay();
    return (data.lessonDay - d + 7) % 7;
  };
  L.chunkLabel = function (piece, c) { return 'measures ' + c[0] + '–' + c[1] + (piece.measuresUnknown ? ' of your book' : ''); };
  /** the passage to polish before the lesson: teacher focus first, then the least practiced chunk */
  L.polishChunk = function (piece, st) {
    if (piece.focusChunks && piece.focusChunks.length) return piece.focusChunks[0];
    var counts = (st && st.chunks) || {};
    var best = piece.chunks[0], bc = 1e9;
    piece.chunks.forEach(function (c) { var n = counts[c[0] + '-' + c[1]] || 0; if (n < bc) { bc = n; best = c; } });
    return best;
  };
  L.countdownText = function (data, piece, st, now) {
    var n = L.daysToLesson(data, now); if (n == null) return null;
    var c = piece ? L.polishChunk(piece, st) : null;
    var lead = n === 0 ? 'Piano lesson today' : n === 1 ? '1 day to piano lesson' : n + ' days to piano lesson';
    return c ? lead + ': polish ' + L.chunkLabel(piece, c) + '.' : lead + '.';
  };
  L.recitalText = function (data, now) {
    if (!data.recital) return null;
    var t = new Date((now || new Date()).getFullYear(), (now || new Date()).getMonth(), (now || new Date()).getDate());
    var p = data.recital.date.split('-'); var r = new Date(+p[0], +p[1] - 1, +p[2]);
    var n = Math.round((r - t) / 864e5); if (n < 0) return null;
    return n === 0 ? data.recital.title + ' is today!' : n + (n === 1 ? ' day' : ' days') + ' to ' + data.recital.title + '.';
  };

  // ---------- skill drills (original exercises, never the book's notes) ----------
  L.DRILLS = {
    'staccato': { title: 'Bouncy staccato', say: 'Short and crisp, like popcorn.', gen: null, ex: 'C4:q! E4:q! G4:q! E4:q! | C4:q! E4:q! G4:h' },
    'legato': { title: 'Smooth legato', say: 'Connect every note, like a slide.', gen: null, ex: 'C4:q D4:q E4:q F4:q | G4:q F4:q E4:q D4:q | C4:w' },
    'slurs': { title: 'Drop and lift', say: 'Drop into the first note, lift on the last.', gen: null, ex: 'E4:q D4:q C4:h | G4:q F4:q E4:h' },
    'phrasing': { title: 'Shape the phrase', say: 'Grow to the middle, relax at the end.', gen: null, ex: 'C4:q E4:q G4:q C5:q | G4:q E4:q C4:h' },
    'dynamics': { title: 'Loud and soft echo', say: 'Play it loud, then echo it soft.', gen: null, ex: 'G4:q E4:q C4:h | G4:q E4:q C4:h', dyn: true },
    'crescendo': { title: 'Grow louder', say: 'Start soft. Get louder each note.', gen: null, ex: 'C4:q D4:q E4:q F4:q | G4:w', dyn: true },
    'counting': { gen: 'rests_tap' }, 'rests': { gen: 'rests_tap' }, 'rhythm': { gen: 'rhythm_read2' }, 'eighth-notes': { gen: 'rhythm_read' }, 'dotted-notes': { gen: 'syncopation' }, 'syncopation': { gen: 'syncopation' }, 'ties': { gen: 'rhythm_read2' }, 'sixteenths': { gen: 'sixteenths' },
    '3/4-time': { gen: 'rhythm_read2', o: { pool: ['h q', 'q q q', 'h.', 'q h'], ts: '3/4' } }, '6/8-time': { gen: 'six_eight' },
    'fingering': { gen: 'thumb_cross' }, 'thumb-under': { gen: 'thumb_cross' }, 'finger-crossing': { gen: 'thumb_cross', o: { hand: 'left' } },
    'octaves': { gen: 'octave_jump' }, 'octave-jumps': { gen: 'octave_jump' }, 'position-shift': { gen: 'octave_jump' }, 'hand-crossing': { gen: 'octave_find' },
    'sharps-flats': { gen: 'sharp_flat' }, 'accidentals': { gen: 'sharp_flat' }, 'chords': { gen: 'chord_hear' }, 'scales': { gen: 'scale_play' }, 'harmonic-minor': { gen: 'harmonic_minor' },
    'sight-reading': { gen: 'sight_read' }, 'bass-clef': { gen: 'note_name', o: { clef: 'bass' } }, 'ledger-lines': { gen: 'ledger_c' }, 'alberti-bass': { gen: 'alberti' },
    'hands-together': { title: 'Mirror hands', say: 'Both thumbs on C. Move out together.', gen: null, ex: 'C4:q D4:q E4:q F4:q | G4:w', mirror: true },
    'hands-separate': { title: 'One hand at a time', say: 'Right hand first, then left hand.', gen: null, ex: 'C4:q E4:q G4:q E4:q | C4:w' },
    'pedal': { title: 'Clean pedal', say: 'Play, then press the pedal. Lift with the next chord.', gen: null, ex: 'C4+E4+G4:w | F4+A4+C5:w' },
    'tempo': { gen: 'rhythm_read2' }, 'memorize': { title: 'Play from memory', say: 'Close the book for one chunk.', gen: null, ex: null }, 'position': { gen: 'five_finger' },
  };
  /** choose today's skill drill for a piece (rotates by day, teacher focus skills first) */
  L.drillFor = function (piece, dayIdx) {
    var sk = piece.skills.length ? piece.skills : ['counting'];
    var s = sk[dayIdx % sk.length];
    var d = L.DRILLS[s] || L.DRILLS.counting;
    var out = { skill: s, title: d.title || null, say: d.say || null, gen: d.gen || null, o: d.o || {}, ex: d.ex || null, dyn: !!d.dyn, mirror: !!d.mirror };
    if (out.gen === 'thumb_cross') out.o = Object.assign({ key: /major/.test(piece.key) && ['G major', 'D major', 'A major', 'E major'].indexOf(piece.key) >= 0 ? piece.key : 'G major' }, out.o);
    if (out.gen === 'scale_play') out.o = { key: piece.key };
    if (!out.ex && !out.gen) out.ex = null;
    return out;
  };
  /** build today's practice quest (pure; no DOM) */
  L.buildQuest = function (piece, data, opts) {
    opts = opts || {};
    var dayIdx = opts.dayIdx != null ? opts.dayIdx : Math.floor(Date.now() / 864e5);
    var st = opts.state || {};
    var key = piece.key || 'C major';
    var tech = data.technique && data.technique.length ? data.technique[dayIdx % data.technique.length] : null;
    var warm = { type: 'warmup', key: key, position: piece.position || (MQ && MQ.theory ? MQ.theory.key(key).tonic + ' position' : ''), pattern: null, technique: tech };
    if (MQ && MQ.theory) { var ff = MQ.theory.fivefinger(key, 4); warm.pattern = ff.concat(ff.slice(0, 4).reverse()); }
    var drill = L.drillFor(piece, dayIdx);
    var order = piece.chunks.slice();
    if (piece.focusChunks.length) { var fk = piece.focusChunks.map(function (c) { return c.join('-'); }); order.sort(function (a, b) { return (fk.indexOf(b.join('-')) >= 0) - (fk.indexOf(a.join('-')) >= 0); }); }
    var chunks = order.slice(0, opts.maxChunks || 3).map(function (c) { return { from: c[0], to: c[1], label: L.chunkLabel(piece, c), focus: piece.focusChunks.some(function (f) { return f[0] === c[0] && f[1] === c[1]; }), reps: 3 }; });
    var t = piece.targetTempo;
    var ladder = [0.6, 0.8, 1].map(function (f) { return { pct: Math.round(f * 100), bpm: Math.max(30, Math.round(t * f)) }; });
    var steps = [
      { type: 'warmup', title: 'Warm-up', data: warm },
      { type: 'drill', title: 'Skill drill', data: drill },
      { type: 'chunks', title: 'Chunk practice', data: { chunks: chunks } },
      { type: 'tempo', title: 'Slow to fast', data: { ladder: ladder, ts: piece.timeSignature } },
      { type: 'perfect3', title: '3 perfect in a row', data: { chunk: chunks[0] } },
      { type: 'record', title: 'Record and listen', data: {} },
      { type: 'finish', title: 'Finish line', data: { memorize: piece.memorize } },
    ];
    if (piece.status === 'ready') steps = steps.filter(function (s) { return ['warmup', 'perfect3', 'record', 'finish'].indexOf(s.type) >= 0; });
    return { pieceId: piece.id, title: piece.title, key: key, steps: steps, countdown: L.countdownText(data, piece, st), recital: L.recitalText(data) };
  };
  /** which piece is due today: not ready, soonest due date, least recently practiced */
  L.duePiece = function (data, P) {
    var ps = data.pieces.filter(function (p) { return p.instrument === 'piano' || !p.instrument; });
    if (!ps.length) ps = data.pieces;
    var today = MQ ? MQ.today() : '';
    var stOf = function (p) { return (P && P.practice.pieces[p.id]) || {}; };
    var active = ps.filter(function (p) { return p.status !== 'ready'; });
    var pool = active.length ? active : ps;
    pool = pool.slice().sort(function (a, b) {
      var ad = stOf(a).last === today, bd = stOf(b).last === today; if (ad !== bd) return ad ? 1 : -1;
      var ax = a.dueDate || '9999', bx = b.dueDate || '9999'; if (ax !== bx) return ax < bx ? -1 : 1;
      return (stOf(a).last || '') < (stOf(b).last || '') ? -1 : 1;
    });
    return pool[0];
  };
  L.questDoneToday = function (P, pieceId) { var d = P.practice.days[MQ.today()]; return !!(d && d.pieces && (pieceId ? d.pieces.indexOf(pieceId) >= 0 : d.pieces.length)); };

  if (MQ) MQ.lessons = L;
  if (typeof module === 'object' && module.exports) module.exports = L;
})(typeof window !== 'undefined' ? window : globalThis);

/* 11-practice.js */
/* Music Quest — My Piano Lessons screens: lesson board, daily practice quest, recording, grown-up sign-off. */
(function () {
  'use strict';
  var MQ = window.MQ, T = MQ.theory, N = MQ.notation, A = MQ.audio, L = MQ.lessons, h = MQ.h;

  // ---------- local recordings (IndexedDB; never uploaded) ----------
  var REC = (MQ.recordings = { mem: [] });
  function db() { return new Promise(function (res, rej) { try { var r = indexedDB.open(MQ.who.db('musicQuest'), 1); r.onupgradeneeded = function () { r.result.createObjectStore('recordings', { keyPath: 'id' }); }; r.onsuccess = function () { res(r.result); }; r.onerror = function () { rej(r.error); }; } catch (e) { rej(e); } }); }
  REC.save = function (rec) { if (MQ.who.loaded === 'view') return Promise.resolve(false); return db().then(function (d) { return new Promise(function (res) { var tx = d.transaction('recordings', 'readwrite'); tx.objectStore('recordings').put(rec); tx.oncomplete = function () { res(true); }; tx.onerror = function () { res(false); }; }); }).catch(function () { REC.mem.push(rec); return true; }); };
  REC.list = function (pieceId) { return db().then(function (d) { return new Promise(function (res) { var out = []; var tx = d.transaction('recordings', 'readonly'); var c = tx.objectStore('recordings').openCursor(); c.onsuccess = function () { var cur = c.result; if (cur) { if (!pieceId || cur.value.pieceId === pieceId) out.push(cur.value); cur.continue(); } else res(out); }; c.onerror = function () { res(out); }; }); }).catch(function () { return REC.mem.filter(function (r) { return !pieceId || r.pieceId === pieceId; }); }); };
  REC.prune = function (pieceId, keep) { if (MQ.who.loaded === 'view') return Promise.resolve(false); return REC.list(pieceId).then(function (all) { all.sort(function (a, b) { return a.at < b.at ? 1 : -1; }); var drop = all.slice(keep || 6); return db().then(function (d) { var tx = d.transaction('recordings', 'readwrite'); drop.forEach(function (r) { tx.objectStore('recordings').delete(r.id); }); }).catch(function () {}); }); };

  function pstate(id) { var P = MQ.P; return P.practice.pieces[id] || (P.practice.pieces[id] = { chunks: {}, tempo: {}, quests: 0 }); }
  MQ.pstate = pstate;

  // ---------- board ----------
  MQ.screens.myLessons = function (p) {
    var data = L.data();
    var pieces = data.pieces;
    var idx = MQ.clamp(p.idx != null ? p.idx : Math.max(0, pieces.indexOf(L.duePiece(data, MQ.P))), 0, pieces.length - 1);
    var piece = pieces[idx], st = pstate(piece.id);
    var cd = L.countdownText(data, piece, st), rc = L.recitalText(data);
    var done = L.questDoneToday(MQ.P, piece.id);
    var info = [piece.book ? piece.book + (piece.page ? ', page ' + piece.page : '') : null, T.key(piece.key).label, piece.timeSignature].filter(Boolean).join(' · ');
    var el = h('div.card.center.board', [
      cd ? h('div.banner', '⏳ ' + cd) : null,
      rc ? h('div.banner.gold', '🎹 ' + rc) : null,
      h('div.piececard', [h('div.chip', (idx + 1) + ' of ' + pieces.length + (L.isSample() ? ' · sample' : '')), h('h1.title', piece.title), h('p.meta', info), piece.teacherNotes ? h('p.note', '“' + piece.teacherNotes + '”') : null]),
      data.weeklyGoals && data.weeklyGoals.length ? h('p.goals', '🎯 This week: ' + data.weeklyGoals[0] + (data.weeklyGoals[1] ? '; ' + data.weeklyGoals[1] : '') + '.') : null,
      h('div.actions.nav', [
        h('button.btn.arrow', { 'aria-label': 'Previous piece', disabled: pieces.length < 2, onclick: function () { MQ.go('myLessons', { idx: (idx - 1 + pieces.length) % pieces.length }, { replace: true }); } }, '◀'),
        h('button.btn.primary.big', { onclick: function () { MQ.audio.sfx('select'); MQ.go('quest', { pieceId: piece.id }); } }, done ? '↻ Practice again' : '▶ Today\'s quest'),
        h('button.btn.arrow', { 'aria-label': 'Next piece', disabled: pieces.length < 2, onclick: function () { MQ.go('myLessons', { idx: (idx + 1) % pieces.length }, { replace: true }); } }, '▶'),
      ]),
    ]);
    return { el: el, title: 'My Piano Lessons', bg: 'music_room', music: 'ranch', learning: false };
  };

  // ---------- the quest ----------
  MQ.screens.quest = function (p) {
    var data = L.data(); var piece = data.pieces.filter(function (x) { return x.id === p.pieceId; })[0] || data.pieces[0];
    var st = pstate(piece.id);
    var q = L.buildQuest(piece, data, { state: st });
    var step = p.step || 0;
    var host = h('div.questhost');
    var mins = 0; try { mins = Math.round(window.FamilyWallet.today().music.minutes || 0); } catch (e) {}
    var timer = h('span.qtimer', '⏱ ' + mins + ' min today');
    var tick = setInterval(function () { try { timer.textContent = '⏱ ' + Math.round(window.FamilyWallet.today().music.minutes || 0) + ' min today'; } catch (e) {} }, 15000);
    var el = h('div.card.lesson.quest', [h('div.chip', piece.title + ' · step ' + (step + 1) + ' of ' + q.steps.length), timer, dots(q.steps.length, step), host]);
    var cleanups = [];
    function next() { MQ.go('quest', { pieceId: piece.id, step: step + 1 }, { replace: true }); }
    var s = q.steps[step];
    if (!s) { MQ.home(); return { el: h('div') }; }
    A.unlock();
    MQ.wallet.practiceTimer(true);
    (STEP[s.type] || STEP.finish)(host, s, piece, st, next, cleanups, q, data);
    return { el: el, title: 'Practice quest', bg: 'music_room', music: null, learning: true, practice: true, cleanup: function () { clearInterval(tick); cleanups.forEach(function (f) { try { f(); } catch (e) {} }); MQ.wallet.practiceTimer(false); } };
  };
  function dots(n, at) { return h('div.dots', new Array(n).fill(0).map(function (_, i) { return h('span.dot' + (i < at ? '.done' : i === at ? '.now' : '')); })); }
  function listenBtn(fn, label) { return h('button.btn', { onclick: function () { MQ.audio.sfx('tap'); fn(); } }, label || '🔊 Listen'); }
  function nextBtn(next, label) { return h('button.btn.primary.big', { onclick: function () { MQ.audio.sfx('select'); next(); } }, label || 'Done ✓'); }

  var STEP = {};
  STEP.warmup = function (host, s, piece, st, next, cleanups) {
    var w = s.data; var names = w.pattern || [];
    var fingers = {}; T.fivefinger(w.key, 4).forEach(function (n, i) { fingers[T.midi(n)] = i + 1; });
    host.appendChild(MQ.say('fernlyn', 'Warm up in ' + T.key(w.key).label + '. Fingers 1 to 5 and back.'));
    host.appendChild(MQ.svg(N.staff({ clef: 'treble', key: w.key, notes: names.map(function (n) { return n + ':q'; }).join(' '), maxH: 150 }), 'visual'));
    var ms = names.map(T.midi);
    var lo = Math.min.apply(null, ms) - 2, hi = Math.max.apply(null, ms) + 2; while (T.isBlack(lo)) lo--; while (T.isBlack(hi)) hi++;
    host.appendChild(MQ.svg(N.keys({ from: lo, to: hi, fingers: fingers, maxH: 120 }), 'visual small'));
    if (w.technique) host.appendChild(h('p.note', '🎼 Also today: ' + w.technique.name + (w.technique.targetTempo ? ' at ♩ = ' + w.technique.targetTempo : '') + '.'));
    // auto-complete when he plays the pattern (MIDI or mic)
    var idx = 0;
    var off = MQ.input.on(function (ev) { if (ev.type !== 'note' && ev.type !== 'micnote') return; var ok = ev.type === 'micnote' ? (((ev.midi - ms[idx]) % 12) + 12) % 12 === 0 : ev.midi === ms[idx]; if (ok) { idx++; if (idx >= ms.length) { MQ.audio.sfx('correct'); MQ.toast('I heard it! Great warm-up.'); setTimeout(next, 900); } } else if (ev.type === 'note') idx = ev.midi === ms[0] ? 1 : 0; });
    cleanups.push(off);
    host.appendChild(h('div.actions', [listenBtn(function () { MQ.curr.playNotes(ms, 132); }), nextBtn(next, 'I played it ✓')]));
  };
  STEP.drill = function (host, s, piece, st, next, cleanups) {
    var d = s.data;
    if (d.gen) {
      var item = MQ.curr.make({ gen: d.gen, d: 1, o: d.o });
      var ih = h('div'); host.appendChild(ih);
      MQ.runItem(ih, item, { mentor: 'windmill', lessonId: 'quest-' + piece.id }).then(function () { host.innerHTML = ''; host.appendChild(MQ.say('windmill', 'Drill done: ' + d.skill.replace(/-/g, ' ') + '!')); host.appendChild(h('div.actions', [nextBtn(next, 'Next ▶')])); });
      return;
    }
    host.appendChild(MQ.say('windmill', (d.title ? d.title + '. ' : '') + (d.say || 'Play along slowly.')));
    if (d.ex && (d.skill === 'staccato' || d.skill === 'legato' || d.skill === 'slurs' || d.skill === 'phrasing')) {
      // listen to how long he holds each key (digital piano via MIDI, or the screen piano): short = staccato, connected = legato
      var downs = {}, holds = [], gaps = [], lastUp = null, fb = h('p.say.hint', d.skill === 'staccato' ? 'Play it on your piano. I check the bounce.' : 'Play it on your piano. I check the smoothness.');
      host.appendChild(fb);
      cleanups.push(MQ.input.on(function (e) {
        if (e.type === 'note') { downs[e.midi] = e.t; if (lastUp != null) gaps.push(e.t - lastUp); }
        else if (e.type === 'noteoff' && downs[e.midi] != null) { holds.push(e.t - downs[e.midi]); lastUp = e.t; delete downs[e.midi]; }
        if (holds.length >= 4 && holds.length % 2 === 0) {
          var avgHold = holds.slice(-6).reduce(function (a, b) { return a + b; }, 0) / Math.min(6, holds.length);
          var avgGap = gaps.length ? gaps.slice(-6).reduce(function (a, b) { return a + b; }, 0) / Math.min(6, gaps.length) : 0;
          if (d.skill === 'staccato') fb.textContent = avgHold < 0.22 ? 'Crisp and bouncy! That is staccato.' : 'Make them shorter, like popcorn.';
          else fb.textContent = avgGap < 0.06 ? 'Smooth as a slide! Lovely legato.' : 'Connect the notes: no gaps.';
          MQ.P.stats.articulation = (MQ.P.stats.articulation || 0) + 1;
        }
      }));
    }
    if (d.ex) {
      var ev = T.parse(d.ex);
      host.appendChild(MQ.svg(N.staff({ clef: 'treble', notes: ev, maxH: 160 }), 'visual'));
      host.appendChild(h('div.actions', [listenBtn(function () { if (d.dyn) { A.seq(T.events(ev), { bpm: 96, vel: 1 }).done.then(function () { A.seq(T.events(ev), { bpm: 96, vel: 0.12 }); }); } else A.seq(T.events(ev), { bpm: 96, legato: d.skill !== 'staccato' }); }), nextBtn(next, 'I played it ✓')]));
    } else host.appendChild(h('div.actions', [nextBtn(next, 'I did it ✓')]));
  };
  STEP.chunks = function (host, s, piece, st, next, cleanups) {
    var chunks = s.data.chunks; var ci = 0, reps = 0;
    var title = h('h2.subtitle'), counter = h('div.beads'), say = h('p.say');
    host.appendChild(MQ.say('fernlyn', 'Book on the stand. Play each chunk 3 times, slowly.'));
    host.appendChild(h('div.chunkcard', [title, say, counter]));
    var btn = h('button.btn.primary.big', { onclick: function () { MQ.audio.sfx('tap'); rep(); } }, 'Played it ✓');
    host.appendChild(h('div.actions', [btn]));
    function draw() { var c = chunks[ci]; title.textContent = (c.focus ? '⭐ ' : '') + c.label.charAt(0).toUpperCase() + c.label.slice(1); say.textContent = c.focus ? 'Your teacher picked this one.' : 'Slow and steady wins.'; counter.innerHTML = ''; for (var i = 0; i < c.reps; i++) counter.appendChild(h('span.bead' + (i < reps ? '.on' : ''))); }
    function rep() {
      reps++; var c = chunks[ci];
      if (reps >= c.reps) { var k = c.from + '-' + c.to; st.chunks[k] = (st.chunks[k] || 0) + 1; MQ.save(); ci++; reps = 0; MQ.audio.sfx('gemcoin'); if (ci >= chunks.length) { next(); return; } }
      draw();
    }
    draw();
  };
  STEP.tempo = function (host, s, piece, st, next, cleanups) {
    var ladder = s.data.ladder; var ri = 0; var beats = T.tsBeats(s.data.ts);
    var met = null;
    var label = h('h2.subtitle'), bar = h('div.ladder', ladder.map(function (r) { return h('span.rung', r.pct + '%'); }));
    host.appendChild(MQ.say('windmill', 'Play with my metronome. Slow first, then faster.'));
    host.appendChild(h('div.chunkcard', [bar, label]));
    var toggle = h('button.btn', { onclick: function () { if (met && met.running) { met.stop(); toggle.textContent = '▶ Metronome'; } else { met = A.metronome({ bpm: ladder[ri].bpm, beats: Math.round(beats) || 4 }); met.start(); toggle.textContent = '⏸ Stop'; } } }, '▶ Metronome');
    var done = h('button.btn.primary.big', { onclick: function () { MQ.audio.sfx('gemcoin'); st.tempo[ladder[ri].pct] = MQ.today(); if (ladder[ri].pct === 100) MQ.wallet.secret('tempo_full'); MQ.save(); ri++; if (met) { met.stop(); toggle.textContent = '▶ Metronome'; } if (ri >= ladder.length) { next(); return; } draw(); } }, 'Played it ✓');
    var easier = h('button.btn', { onclick: function () { ladder[ri].bpm = Math.max(30, Math.round(ladder[ri].bpm * 0.9)); if (met) met.setBpm(ladder[ri].bpm); draw(); } }, '🐢 Slower');
    host.appendChild(h('div.actions', [toggle, easier, done]));
    function draw() { MQ.$$('.rung', bar).forEach(function (r, i) { r.className = 'rung' + (i < ri ? ' done' : i === ri ? ' now' : ''); }); label.textContent = ladder[ri].pct + '% speed: ♩ = ' + ladder[ri].bpm; }
    draw();
    cleanups.push(function () { if (met) met.stop(); });
  };
  STEP.perfect3 = function (host, s, piece, st, next) {
    var n = 0;
    var beads = h('div.beads.big');
    host.appendChild(MQ.say('fernlyn', 'Play your chunk perfectly 3 times in a row.'));
    if (s.data.chunk) host.appendChild(h('h2.subtitle', s.data.chunk.label.charAt(0).toUpperCase() + s.data.chunk.label.slice(1)));
    host.appendChild(beads);
    function draw() { beads.innerHTML = ''; for (var i = 0; i < 3; i++) beads.appendChild(h('span.bead' + (i < n ? '.on' : ''))); }
    var ok = h('button.btn.primary.big', { onclick: function () { n++; MQ.audio.sfx('correct'); draw(); if (n >= 3) { MQ.wallet.secret('perfect3'); setTimeout(next, 700); } } }, 'Perfect ✓');
    var oops = h('button.btn', { onclick: function () { n = 0; MQ.audio.sfx('wrong'); draw(); MQ.toast('No problem. Start the count again.'); } }, 'Oops ↺');
    host.appendChild(h('div.actions', [oops, ok]));
    draw();
  };
  STEP.record = function (host, s, piece, st, next, cleanups) {
    host.appendChild(MQ.say('cloverly', 'Record yourself, then listen like a teacher.'));
    var status = h('p.say', 'Your recording stays on this device.');
    var audioEl = h('audio', { controls: true, style: { display: 'none' } });
    host.appendChild(status); host.appendChild(audioEl);
    var mr = null, chunks = [], stream = null;
    var rec = h('button.btn', { onclick: toggle }, '⏺ Record');
    var canRec = !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder);
    function toggle() {
      if (mr && mr.state === 'recording') { mr.stop(); return; }
      if (!canRec) { status.textContent = 'Recording is not available here.'; return; }
      navigator.mediaDevices.getUserMedia({ audio: true }).then(function (s2) {
        stream = s2; chunks = [];
        mr = new MediaRecorder(stream); mr.ondataavailable = function (e) { if (e.data && e.data.size) chunks.push(e.data); };
        mr.onstop = function () {
          stream.getTracks().forEach(function (t) { t.stop(); });
          var blob = new Blob(chunks, { type: mr.mimeType || 'audio/webm' });
          audioEl.src = URL.createObjectURL(blob); audioEl.style.display = '';
          rec.textContent = '⏺ Record again'; status.textContent = 'Listen. What sounded great?';
          MQ.recordings.save({ id: MQ.uid('rec'), pieceId: piece.id, at: new Date().toISOString(), blob: blob }).then(function () { MQ.recordings.prune(piece.id, 6); });
          MQ.P.stats.recordings++; MQ.save(); MQ.wallet.secret('recording');
        };
        mr.start(); rec.textContent = '⏹ Stop'; status.textContent = 'Recording… play now!';
      }, function () { status.textContent = 'No microphone. You can skip this step.'; });
    }
    cleanups.push(function () { try { if (mr && mr.state === 'recording') mr.stop(); } catch (e) {} });
    host.appendChild(h('div.actions', [rec, nextBtn(next, 'Next ▶')]));
  };
  STEP.finish = function (host, s, piece, st, next) {
    host.appendChild(MQ.say('fernlyn', s.data.memorize ? 'Finish line! Play it from memory, top to bottom.' : 'Finish line! Play it top to bottom.'));
    var go = h('button.btn.primary.big', { onclick: function () { finishQuest(piece, st); } }, 'I did it! 🎉');
    host.appendChild(h('div.actions', [go]));
  };
  function finishQuest(piece, st) {
    var P = MQ.P, today = MQ.today();
    st.last = today; st.quests = (st.quests || 0) + 1;
    var day = P.practice.days[today] || (P.practice.days[today] = { quests: 0, pieces: [] });
    if (!day.pieces) day.pieces = [];
    var firstToday = day.pieces.indexOf(piece.id) < 0;
    if (firstToday) day.pieces.push(piece.id);
    if (MQ.keepSmall) MQ.keepSmall();
    MQ.save();
    MQ.wallet.markPracticeDay();
    if (firstToday) MQ.wallet.finish('Practice quest: ' + piece.title);
    MQ.wallet.secret('practice_1');
    MQ.audio.sfx('levelup');
    MQ.go('questDone', { pieceId: piece.id, rewarded: firstToday }, { replace: true });
  }
  MQ.screens.questDone = function (p) {
    var data = L.data(); var piece = data.pieces.filter(function (x) { return x.id === p.pieceId; })[0] || data.pieces[0];
    var signed = MQ.P.practice.signoffs[MQ.today()];
    var el = h('div.card.center.done', [
      h('h1.title', 'Quest complete!'),
      MQ.say('fernlyn', piece.title + ' is getting stronger every day.'),
      p.rewarded ? MQ.wallet.rewardChips() : h('p.say', 'Extra practice makes it shine.'),
      h('div.actions', [
        signed ? null : h('button.btn', { onclick: function () { MQ.parent.askPin('A grown-up heard it today?').then(function (ok) { if (!ok) return; MQ.P.practice.signoffs[MQ.today()] = piece.id; var mo = MQ.P.practice.months || {}; var n = Object.keys(MQ.P.practice.signoffs).length + Object.keys(mo).reduce(function (a, k) { return a + ((mo[k] && mo[k].signoffs) || 0); }, 0); MQ.save(); MQ.wallet.bonus(2, 'Grown-up heard it today', 'signoff'); if (n >= 3) MQ.wallet.secret('signoff3'); MQ.toast('A happy grown-up heard you!'); MQ.refresh(); }); } }, '👏 Grown-up heard it'),
        h('button.btn.primary.big', { onclick: function () { MQ.home(); } }, '🏠 Home'),
      ]),
    ]);
    return { el: el, title: 'Practice quest', bg: 'music_room', music: 'victory' };
  };
})();

/* 12-recorder.js */
/* Music Quest — Recorder Belts: B-A-G first, school-style belt levels, Baroque/German fingering, mic check with tap fallback. */
(function () {
  'use strict';
  var MQ = window.MQ, T = MQ.theory, N = MQ.notation, A = MQ.audio, D = MQ.dsp, h = MQ.h;
  var R = (MQ.recorder = {});
  R.SONGS = {
    hcb: { title: 'Hot Cross Buns', bpm: 88, s: 'B4:q A4:q G4:h | B4:q A4:q G4:h | G4:e G4:e G4:e G4:e A4:e A4:e A4:e A4:e | B4:q A4:q G4:h' },
    merrily: { title: 'Merrily We Roll Along', bpm: 92, s: 'B4:q A4:q G4:q A4:q | B4:q B4:q B4:h | A4:q A4:q A4:h | B4:q B4:q B4:h | B4:q A4:q G4:q A4:q | B4:q B4:q B4:q B4:q | A4:q A4:q B4:q A4:q | G4:w' },
    auclair: { title: 'Au Clair de la Lune', bpm: 88, s: 'G4:q G4:q G4:q A4:q | B4:h A4:h | G4:q B4:q A4:q A4:q | G4:w' },
    lullaby: { title: 'Forest Lullaby (original)', bpm: 80, s: 'B4:h A4:h | G4:w | A4:q B4:q A4:h | G4:w' },
    treetop: { title: 'Treetop Climb (original)', bpm: 92, s: 'G4:q A4:q B4:q C5:q | B4:q A4:q G4:h | G4:q A4:q B4:q C5:q | B4:h G4:h' },
    lightly: { title: 'Lightly Row', bpm: 96, s: 'D5:q B4:q B4:h | C5:q A4:q A4:h | G4:q A4:q B4:q C5:q | D5:q D5:q D5:h | D5:q B4:q B4:h | C5:q A4:q A4:h | G4:q B4:q D5:q D5:q | G4:w' },
    jingle: { title: 'Jingle Bells', bpm: 104, s: 'B4:q B4:q B4:h | B4:q B4:q B4:h | B4:q D5:q G4:q A4:q | B4:w | C5:q C5:q C5:q C5:q | C5:q B4:q B4:q B4:q | B4:q A4:q A4:q B4:q | A4:h D5:h' },
    raining: { title: "It's Raining", bpm: 96, s: 'G4:h E4:q A4:q | G4:q G4:q E4:h | G4:q G4:q E4:q A4:q | G4:q G4:q E4:h' },
    macdonald: { title: 'Old MacDonald', bpm: 100, s: 'G4:q G4:q G4:q D4:q | E4:q E4:q D4:h | B4:q B4:q A4:q A4:q | G4:w' },
    ode: { title: 'Ode to Joy', bpm: 96, s: 'B4:q B4:q C5:q D5:q | D5:q C5:q B4:q A4:q | G4:q G4:q A4:q B4:q | B4:q. A4:e A4:h | B4:q B4:q C5:q D5:q | D5:q C5:q B4:q A4:q | G4:q G4:q A4:q B4:q | A4:q. G4:e G4:h' },
    marylow: { title: 'Mary Had a Little Lamb', bpm: 96, s: 'E4:q D4:q C4:q D4:q | E4:q E4:q E4:h | D4:q D4:q D4:h | E4:q E4:q E4:h | E4:q D4:q C4:q D4:q | E4:q E4:q E4:q E4:q | D4:q D4:q E4:q D4:q | C4:w' },
    twinkled: { title: 'Twinkle Twinkle (in D)', bpm: 96, s: 'D4:q D4:q A4:q A4:q | B4:q B4:q A4:h | G4:q G4:q F#4:q F#4:q | E4:q E4:q D4:h | A4:q A4:q G4:q G4:q | F#4:q F#4:q E4:h | D4:q D4:q A4:q A4:q | B4:q B4:q A4:h | G4:q G4:q F#4:q F#4:q | E4:q E4:q D4:h' },
    oded: { title: 'Ode to Joy (in D)', bpm: 96, s: 'F#4:q F#4:q G4:q A4:q | A4:q G4:q F#4:q E4:q | D4:q D4:q E4:q F#4:q | F#4:q. E4:e E4:h' },
  };
  R.BELTS = [
    { id: 'white', name: 'White belt', color: '#f7f4ea', ink: '#3a352c', newNotes: ['B4', 'A4', 'G4'], song: 'hcb', tip: 'Left hand on top. Cover each hole with the soft finger pad.' },
    { id: 'yellow', name: 'Yellow belt', color: '#f6d64a', ink: '#3a2a00', newNotes: [], song: 'merrily', tip: 'Start every note with a soft "too".' },
    { id: 'orange', name: 'Orange belt', color: '#f39b3c', ink: '#3a1d00', newNotes: [], song: 'auclair', tip: 'Hold long notes with steady, warm air.' },
    { id: 'green', name: 'Green belt', color: '#58a65a', ink: '#ffffff', newNotes: ['C5'], song: 'treetop', tip: 'High C: thumb and finger 2 only.' },
    { id: 'purple', name: 'Purple belt', color: '#8a5cc7', ink: '#ffffff', newNotes: ['D5'], song: 'lightly', tip: 'High D: lift the thumb, keep finger 2 down.' },
    { id: 'blue', name: 'Blue belt', color: '#3b7dd8', ink: '#ffffff', newNotes: ['E4'], song: 'raining', tip: 'Low notes need gentle air. Seal every hole.' },
    { id: 'red', name: 'Red belt', color: '#d6453d', ink: '#ffffff', newNotes: ['D4'], song: 'macdonald', tip: 'Low D: six fingers down. Blow very softly.' },
    { id: 'brown', name: 'Brown belt', color: '#8a5a33', ink: '#ffffff', newNotes: ['C4'], song: 'marylow', tip: 'Low C: every hole closed. Whisper the air.' },
    { id: 'black', name: 'Black belt', color: '#1b1a17', ink: '#ffffff', newNotes: ['F#4'], song: 'twinkled', tip: 'F sharp: lift finger 4, keep 5 and 6 down.' },
  ];
  R.belt = function (id) { return R.BELTS.filter(function (b) { return b.id === id; })[0]; };
  R.state = function () { return MQ.P.recorder; };
  R.earned = function (id) { return !!(MQ.P && MQ.P.recorder.belts[id]); };
  R.earnedBelts = function () { return MQ.P ? R.BELTS.filter(function (b) { return R.earned(b.id); }) : []; };
  R.current = function () { for (var i = 0; i < R.BELTS.length; i++) if (!R.earned(R.BELTS[i].id)) return i; return R.BELTS.length - 1; };
  R.system = function () { return (MQ.P && MQ.P.settings.recorderChart) || 'baroque'; };
  R.notesUpTo = function (i) { var a = []; for (var k = 0; k <= i; k++) a = a.concat(R.BELTS[k].newNotes); return a; };
  function label(n) { return T.letterOf(n).replace('#', '♯').replace('b', '♭') + (n === 'C5' || n === 'D5' ? '′' : ''); }
  R.label = label;

  // ---------- board ----------
  MQ.screens.recorder = function (p) {
    var i = p.i != null ? p.i : R.current();
    var b = R.BELTS[i], got = R.earned(b.id), locked = MQ.who.loaded !== 'grownup' && i > R.current();
    var song = R.SONGS[b.song];
    var newNotes = b.newNotes.length ? b.newNotes : R.notesUpTo(i).slice(-3);
    var charts = h('div.charts', newNotes.map(function (n) { return MQ.svg(N.recorder(n, R.system(), { maxH: 150, label: label(n) }), 'chart'); }));
    var el = h('div.card.center.beltboard', { style: { '--belt': b.color, '--beltink': b.ink } }, [
      h('div.belt', [h('span.beltknot'), h('span.beltname', b.name + (got ? ' ✓' : ''))]),
      h('p.say', (b.newNotes.length ? 'New: ' + b.newNotes.map(label).join(' ') + '. ' : 'Review: ' + newNotes.map(label).join(' ') + '. ') + 'Song: ' + song.title + '.'),
      charts,
      h('div.actions', [
        h('button.btn.arrow', { 'aria-label': 'Previous belt', disabled: i === 0, onclick: function () { MQ.go('recorder', { i: i - 1 }, { replace: true }); } }, '◀'),
        h('button.btn.primary.big', { disabled: locked, onclick: function () { MQ.audio.sfx('select'); MQ.go('recLesson', { i: i, step: 0 }); } }, locked ? '🔒 Earn the belt before' : got ? '↻ Practice' : '▶ Start ' + b.name.toLowerCase()),
        h('button.btn.arrow', { 'aria-label': 'Next belt', disabled: i === R.BELTS.length - 1, onclick: function () { MQ.go('recorder', { i: i + 1 }, { replace: true }); } }, '▶'),
        h('button.btn', { onclick: function () { MQ.P.settings.recorderChart = R.system() === 'baroque' ? 'german' : 'baroque'; MQ.save(); MQ.refresh(); } }, R.system() === 'baroque' ? 'Baroque chart' : 'German chart'),
      ]),
    ]);
    return { el: el, title: 'Recorder Belts', bg: 'mist_woods', music: 'forest', learning: false };
  };

  // ---------- belt lesson flow ----------
  function steps(i) {
    var b = R.BELTS[i], out = [];
    b.newNotes.forEach(function (n) { out.push({ type: 'note', note: n }); });
    if (!b.newNotes.length) out.push({ type: 'review' });
    out.push({ type: 'breath' });
    out.push({ type: 'song', guided: true });
    out.push({ type: 'test' });
    return out;
  }
  R.steps = steps;
  MQ.screens.recLesson = function (p) {
    var i = p.i, b = R.BELTS[i], st = steps(i), k = p.step || 0, s = st[k];
    var host = h('div.lessonhost');
    var el = h('div.card.lesson', { style: { '--belt': b.color, '--beltink': b.ink } }, [h('div.chip.beltchip', b.name + ' · ' + (k + 1) + ' of ' + st.length), host]);
    var alive = true;
    function next() { if (alive) MQ.go('recLesson', { i: i, step: k + 1 }, { replace: true }); }
    var song = R.SONGS[b.song];
    var item;
    if (s.type === 'note') item = { kind: 'recplay', say: 'Finger ' + label(s.note) + ' like the picture, three times.', hint: b.tip, target: [s.note, s.note, s.note], showChart: true, intro: true };
    else if (s.type === 'review') { var pool = R.notesUpTo(i); var seq = []; for (var r = 0; r < 4; r++) seq.push(MQ.pick(pool)); item = { kind: 'recplay', say: 'Play the notes you know.', hint: 'Look at the picture for each note.', target: seq, showChart: true }; }
    else if (s.type === 'breath') { var n0 = (b.newNotes[0] || 'B4'); item = { kind: 'recplay', say: 'Say "too" on every note with warm air.', hint: 'Whisper air, like fogging a window.', target: [n0, n0, n0, n0], showChart: true, rhythm: n0 + ':q ' + n0 + ':q ' + n0 + ':q ' + n0 + ':q', breath: true }; }
    else if (s.type === 'song') item = { kind: 'recplay', say: 'Play ' + song.title + ' slowly with the glow.', hint: 'Look ahead to the next picture.', song: song, guided: true, showChart: true };
    else { item = { kind: 'recplay', say: 'Belt test: play ' + song.title + ' all the way.', hint: 'Breathe at the bar lines.', song: song, test: true, showChart: false }; }
    if (!s) { MQ.go('recorder', { i: i }, { replace: true }); return { el: h('div') }; }
    if (item.song) { var ev = T.parse(item.song.s); item.target = ev.filter(function (e) { return e.n; }).map(function (e) { return e.n; }); item.notesStr = item.song.s; item.bpm = item.song.bpm; }
    setTimeout(function () {
      MQ.runItem(host, item, { mentor: 'glimmer', lessonId: 'rec-' + b.id, guided: !!item.guided }).then(function (res) {
        if (!alive) return;
        if (s.type === 'test') return MQ.go('recBelt', { i: i }, { replace: true });
        next();
      });
    }, 0);
    return { el: el, title: 'Recorder Belts', bg: 'mist_woods', music: null, learning: true, practice: true, cleanup: function () { alive = false; } };
  };
  MQ.screens.recBelt = function (p) {
    var i = p.i, b = R.BELTS[i], first = !R.earned(b.id);
    if (first) {
      MQ.P.recorder.belts[b.id] = new Date().toISOString(); MQ.save();
      MQ.wallet.boss('Recorder ' + b.name); MQ.wallet.registerBelt(b);
      if (b.id === 'white') MQ.wallet.secret('belt_white');
    } else MQ.wallet.finish('Recorder practice: ' + b.name);
    MQ.audio.sfx('chest');
    var el = h('div.card.center.done', { style: { '--belt': b.color, '--beltink': b.ink } }, [
      h('div.belt.big', [h('span.beltknot'), h('span.beltname', b.name)]),
      h('h1.title', first ? 'You earned the ' + b.name + '!' : 'Belt test passed again!'),
      MQ.say('glimmer', first ? 'Your belt badge is in your Treasure room.' : 'Practice keeps your belt shiny.'),
      MQ.wallet.rewardChips(first ? ['🥋 Belt badge'] : []),
      h('div.actions', [h('button.btn.primary.big', { onclick: function () { MQ.go('recorder', { i: Math.min(i + 1, R.BELTS.length - 1) }, { replace: true }); } }, '▶ Next belt'), h('button.btn', { onclick: function () { MQ.home(); } }, '🏠 Home')]),
    ]);
    return { el: el, title: 'Recorder Belts', bg: 'mist_woods', music: 'victory' };
  };

  // ---------- the recorder play item (mic check + tap fallback) ----------
  MQ.itemUI.recplay = function (stage, actions, item, X) {
    var notes = item.target, idx = 0, sys = R.system();
    var useMic = MQ.mic.on;
    var staffHost = h('div.svgwrap.visual');
    var chartHost = h('div.charts');
    var choiceHost = h('div.choices.pics.rec');
    var micBar = h('div.micbar', [h('span.miclvl')]);
    stage.appendChild(staffHost); stage.appendChild(chartHost); stage.appendChild(micBar); stage.appendChild(choiceHost);
    var parsed = item.notesStr ? T.parse(item.notesStr) : T.parse(notes.map(function (n) { return n + ':q'; }).join(' '));
    var noteIdx = []; parsed.forEach(function (e, j) { if (e.n) noteIdx.push(j); });
    function drawStaff() { var colors = {}; for (var j = 0; j < idx; j++) colors[noteIdx[j]] = '#3f9b4a'; staffHost.innerHTML = N.staff({ clef: 'treble', notes: parsed, colors: colors, highlight: (item.guided || !item.test) ? noteIdx[idx] : null, maxH: 130, ts: item.song ? '4/4' : null }); }
    function drawChart() { chartHost.innerHTML = ''; if ((item.showChart || item.guided || X.st.rung >= 3) && notes[idx]) chartHost.appendChild(MQ.svg(N.recorder(notes[idx], sys, { maxH: 150, label: label(notes[idx]) }), 'chart')); }
    function drawChoices() {
      choiceHost.innerHTML = '';
      if (useMic || !notes[idx]) return;
      var known = R.notesUpTo(R.current()).concat(['B4', 'A4', 'G4', 'C5', 'D5']).filter(function (n, k, a) { return a.indexOf(n) === k; });
      var wrong = MQ.shuffle(known.filter(function (n) { return n !== notes[idx]; })).slice(0, 1); // 2 pictures + mic + Help = 4 controls
      MQ.shuffle([notes[idx]].concat(wrong)).forEach(function (n) {
        var bt = h('button.choice', { 'data-value': n, 'aria-label': 'fingering ' + n, onclick: function () { if (n === notes[idx]) advance(); else { bt.disabled = true; bt.classList.add('wrong'); X.miss(); } } }, MQ.svg(N.recorder(n, sys, { maxH: 170, label: '' }), 'cpic rpic'));
        choiceHost.appendChild(bt);
      });
    }
    function draw() { drawStaff(); drawChart(); drawChoices(); micBar.style.display = useMic ? '' : 'none'; }
    MQ._recWant = function () { return notes[idx]; };
    function advance() {
      A.note(T.midi(notes[idx]), { inst: 'recorder', dur: 0.35, vel: useMic ? 0.15 : 0.7 });
      idx++;
      if (idx >= notes.length) { X.good(); return; }
      X.setSay(MQ.pick(['Yes!', 'Good!', 'Nice tone!', 'Keep going!']), 'yay');
      draw();
    }
    var lastWarn = 0;
    var offPitch = MQ.on('micpitch', function (pp) {
      if (!useMic || X.st.done) return;
      var want = T.midi(notes[idx]);
      var m = D.matches(pp.freq, want, { transpose: 12, octaveOk: false, cents: 60 });
      var squeak = D.matches(pp.freq, want + 12, { transpose: 12, cents: 60 }).ok;
      if ((squeak || pp.level > 0.45) && Date.now() - lastWarn > 2500) { lastWarn = Date.now(); X.setSay('Softer breath: warm air, like "too".', 'hint'); }
    });
    var offLvl = MQ.on('miclevel', function (lvl) { var bar = micBar.firstChild; if (bar) bar.style.width = Math.min(100, lvl * 400) + '%'; });
    var offNote = MQ.input.on(function (ev) {
      if (X.st.done || ev.type !== 'micnote' || !useMic) return;
      var want = T.midi(notes[idx]);
      if (D.matches(ev.freq, want, { transpose: 12, octaveOk: true, cents: 55 }).ok) advance();
    });
    X.cleanups.push(offPitch, offLvl, offNote);
    var listen = h('button.btn', { onclick: function () { MQ.audio.sfx('tap'); playModel(); } }, '🔊 Listen');
    var micBtn = h('button.btn', { onclick: function () { if (useMic) { useMic = false; micBtn.textContent = '🎤 Use mic'; draw(); return; } MQ.mic.start().then(function (ok) { if (ok) { useMic = true; MQ.P.settings.mic = true; MQ.save(); micBtn.textContent = '👆 Tap instead'; X.setSay('I am listening. Play!'); MQ.wallet.secret('mic_hello'); } else X.setSay('No mic. Tap the right finger picture.', 'hint'); draw(); }); } }, useMic ? '👆 Tap instead' : '🎤 Use mic');
    actions.appendChild(micBtn);
    function playModel(slow) { var ev = T.events(parsed); return A.seq(ev, { bpm: (item.bpm || 88) * (slow ? 0.75 : 1), inst: 'recorder' }).done; }
    if (!useMic) X.setSay(MQ.two(item.say.split(/(?<=[.!?])\s+/)[0], 'Tap the matching finger picture.'));
    draw();
    if (item.intro || item.guided) setTimeout(function () { playModel(); }, 400);
    return {
      replay: function (slow) { return playModel(slow); },
      fewer: function () { item.showChart = true; draw(); },
      show: function () { item.showChart = true; draw(); return A.note(T.midi(notes[idx]), { inst: 'recorder', dur: 0.8 }); },
      guide: function () { item.showChart = true; draw(); },
      demo: function () { return playModel(); },
    };
  };
})();

/* 13-free.js */
/* Music Quest — Free practice (piano, note display, metronome), My songs, the composer, hidden finds. */
(function () {
  'use strict';
  var MQ = window.MQ, T = MQ.theory, N = MQ.notation, A = MQ.audio, h = MQ.h;
  // Secret songs: only salted hashes of interval patterns are stored here (no melody is kept, shown or played).
  var SECRET_HASHES = ['49cb56b5', '8256293a', 'b33dbc78', '1b9d324d', 'dfe964db', 'b6834c65'];
  function fnv(s) { var x = 0x811c9dc5; for (var i = 0; i < s.length; i++) { x ^= s.charCodeAt(i); x = Math.imul(x, 0x01000193) >>> 0; } return x.toString(16); }
  var recent = [], held = {};
  MQ.freeListen = function (ev) {
    if (ev.type === 'noteoff') { delete held[ev.midi]; return; }
    if (ev.type !== 'note') return;
    held[ev.midi] = Date.now();
    recent.push(ev.midi); if (recent.length > 12) recent.shift();
    if (recent.length >= 6) {
      var last = recent.slice(-6), iv = []; for (var i = 1; i < 6; i++) iv.push(last[i] - last[i - 1]);
      if (SECRET_HASHES.indexOf(fnv('mq:' + iv.join(','))) >= 0) { MQ.glimmersReaction(); recent = []; }
    }
    if (recent.length >= 8) { var s = recent.slice(-8); var steps = [2, 2, 1, 2, 2, 2, 1]; if (s[0] % 12 === 0 && steps.every(function (d, k) { return s[k + 1] - s[k] === d; })) MQ.wallet.secret('scale_run'); }
    var now = Date.now(), ns = Object.keys(held).map(Number).filter(function (m) { return now - held[m] < 400; }).sort(function (a, b) { return a - b; });
    if (ns.length >= 3) { var pcs = ns.map(function (m) { return m % 12; }); for (var r = 0; r < ns.length; r++) { var root = pcs[r]; if (pcs.indexOf((root + 4) % 12) >= 0 && pcs.indexOf((root + 7) % 12) >= 0) { MQ.wallet.secret('chord_bloom'); break; } } }
  };
  MQ.glimmersReaction = function () {
    MQ.audio.sfx('secret');
    var m = MQ.modal(h('div.center', [h('img.glimmer-big', { src: MQ.art.portrait('glimmer'), alt: '' }), h('h2.title', 'Psst! Over here!'), h('p.say', 'You played a secret song all by yourself!'), h('button.btn.primary.big', { onclick: function () { m.close(); } }, 'Yay!')]));
    MQ.wallet.secret('secret_song');
  };

  MQ.screens.free = function () {
    var wide = window.innerWidth >= 900;
    var piano = MQ.piano({ from: wide ? 48 : 60, to: wide ? 84 : 72 });
    var big = h('div.bignote', '♪');
    var staffHost = h('div.svgwrap.visual.freestaff');
    var shown = [];
    var off = MQ.input.on(function (ev) {
      MQ.freeListen(ev);
      if (ev.type !== 'note' && ev.type !== 'micnote') return;
      var nm = T.name(ev.midi);
      big.textContent = T.label(ev.midi) || '♪';
      shown.push(nm); if (shown.length > 8) shown.shift();
      staffHost.innerHTML = N.staff({ clef: ev.midi < 57 ? 'bass' : 'treble', notes: shown.filter(function (n) { return (T.midi(n) < 57) === (ev.midi < 57); }).map(function (n) { return n + ':q'; }).join(' '), maxH: 150, endBar: false });
    });
    var met = null, bpm = 80;
    var bpmLabel = h('span', '♩ ' + bpm);
    var metBtn = h('button.btn', { onclick: function () { if (met && met.running) { met.stop(); metBtn.firstChild.textContent = '▶ '; } else { met = A.metronome({ bpm: bpm, onBeat: function (b) { big.classList.toggle('pulse', b % 2 === 0); } }); met.start(); metBtn.firstChild.textContent = '⏸ '; } } }, [h('span', '▶ '), bpmLabel]);
    function setBpm(d) { bpm = MQ.clamp(bpm + d, 40, 208); bpmLabel.textContent = '♩ ' + bpm; if (met) met.setBpm(bpm); }
    var el = h('div.card.free', [
      h('div.freetop', [big, staffHost]),
      piano.el,
      h('div.actions', [h('button.btn', { 'aria-label': 'Slower', onclick: function () { setBpm(-4); } }, '🐢'), metBtn, h('button.btn', { 'aria-label': 'Faster', onclick: function () { setBpm(4); } }, '🐇'), h('button.btn.primary', { onclick: function () { MQ.go('songs'); } }, '🎵 My songs')]),
    ]);
    return { el: el, title: 'Free practice', bg: 'music_room', music: null, learning: true, practice: true, cleanup: function () { off(); piano.destroy(); if (met) met.stop(); } };
  };

  // ---------- My songs ----------
  function library() {
    var mine = (MQ.archivedSongs ? MQ.archivedSongs() : []).concat(MQ.P.songs || []).map(function (s) { return { id: s.id, title: s.title, rh: s.s, ts: '4/4', bpm: 96, mine: true }; }).reverse();
    return [{ id: '__new', title: 'Write a new song', compose: true }, { id: '__uke', title: 'Ukulele chords', trail: 'ukulele' }, { id: '__oca', title: 'Reedpipe (12-hole)', trail: 'reedpipe' }].concat(mine, T.SONGS);
  }
  MQ.screens.songs = function (p) {
    var lib = library(); var i = MQ.clamp(p.i != null ? p.i : (lib.length > 1 ? 1 : 0), 0, lib.length - 1); var s = lib[i];
    var body;
    if (s.compose) body = [h('h1.title', '✏️ ' + s.title), MQ.say('fernlyn', 'Write four bars. Save it here.')];
    else if (s.trail) body = [h('h1.title', (s.trail === 'ukulele' ? '🪕 ' : '🎵 ') + s.title), MQ.say(s.trail === 'ukulele' ? 'cloverly' : 'glimmer', s.trail === 'ukulele' ? 'Four chords open a world of songs.' : 'Eight notes, one finger at a time.'), MQ.svg(s.trail === 'ukulele' ? MQ.trails.ukeSvg('C', { maxH: 170 }) : MQ.trails.reedpipeSvg('C5', { maxH: 150 }), 'visual')];
    else body = [h('h1.title', s.title), h('p.meta', (s.mine ? 'My song' : (s.src || 'Public domain')) + ' · ' + (s.ts || '4/4')), MQ.svg(N.staff({ clef: 'treble', key: s.key, ts: s.ts, notes: s.rh.split('|').slice(0, window.innerWidth < 600 ? 2 : 4).join('|'), maxH: 170 }), 'visual')];
    var playing = null;
    var el = h('div.card.center', body.concat([h('div.actions', [
      h('button.btn.arrow', { 'aria-label': 'Previous song', onclick: function () { MQ.go('songs', { i: (i - 1 + lib.length) % lib.length }, { replace: true }); } }, '◀'),
      s.trail ? h('button.btn.primary.big', { onclick: function () { MQ.go('trail', { inst: s.trail }); } }, '▶ Start') : s.compose ? h('button.btn.primary.big', { onclick: function () { MQ.go('compose', {}); } }, '✏️ Write') : h('button.btn', { onclick: function () { if (playing) playing.stop(); var ev = T.events(T.parse(s.rh)); var evs = [A.seq(ev, { bpm: s.bpm || 96 })]; if (s.lh) evs.push(A.seq(T.events(T.parse(s.lh)), { bpm: s.bpm || 96, when: evs[0].t0, vel: 0.5 })); playing = { stop: function () { evs.forEach(function (x) { x.stop(); }); } }; } }, '🔊 Listen'),
      (s.compose || s.trail) ? null : h('button.btn.primary', { onclick: function () { MQ.go('songPlay', { id: s.id }); } }, '🎹 Play it'),
      h('button.btn.arrow', { 'aria-label': 'Next song', onclick: function () { MQ.go('songs', { i: (i + 1) % lib.length }, { replace: true }); } }, '▶'),
    ])]));
    return { el: el, title: 'My songs', bg: 'music_room', music: null, learning: false, cleanup: function () { if (playing) playing.stop(); } };
  };
  MQ.screens.songPlay = function (p) {
    var s = library().filter(function (x) { return x.id === p.id; })[0];
    var host = h('div.lessonhost');
    var el = h('div.card.lesson', [h('div.chip', s.title), host]);
    var ev = T.events(T.parse(s.rh)); var ms = ev.filter(function (e) { return e.m != null; }).map(function (e) { return e.m; });
    var item = { kind: 'play', say: 'Play ' + s.title + '. Follow the glow.', hint: 'The glowing key is next.', target: ms, ordered: true, range: [Math.min.apply(null, ms) - 2, Math.max.apply(null, ms) + 3], guideAll: true, play: function (slow) { return A.seq(ev, { bpm: (s.bpm || 96) * (slow ? 0.7 : 1) }).done; } };
    setTimeout(function () { MQ.runItem(host, item, { mentor: 'fernlyn', lessonId: 'song-' + s.id }).then(function () { host.innerHTML = ''; host.appendChild(MQ.say('fernlyn', 'Beautiful! You played ' + s.title + '.')); host.appendChild(h('div.actions', [h('button.btn.primary.big', { onclick: function () { MQ.back(); } }, 'Done ✓')])); }); }, 0);
    return { el: el, title: 'My songs', bg: 'music_room', music: null, learning: true, practice: true };
  };

  // ---------- composer (4 bars of 4/4) ----------
  MQ.screens.compose = function (p) {
    var notes = [], len = 'q';
    var staffHost = h('div.svgwrap.visual');
    var piano = MQ.piano({ from: 60, to: 72 });
    function beats() { return notes.reduce(function (a, n) { return a + T.durOf(n.split(':')[1]); }, 0); }
    function str() { var out = [], b = 0; notes.forEach(function (n) { out.push(n); b += T.durOf(n.split(':')[1]); if (b % 4 === 0 && b < 16) out.push('|'); }); return out.join(' '); }
    function draw() { staffHost.innerHTML = N.staff({ clef: 'treble', ts: '4/4', notes: notes.length ? str() : [], width: 420, maxH: 170 }); counter.textContent = beats() + ' of 16 beats'; }
    var counter = h('p.say');
    var off = MQ.input.on(function (ev) { if (ev.type !== 'note') return; var d = T.durOf(len); if (beats() + d > 16) { MQ.toast('Four bars are full!'); return; } notes.push(T.name(ev.midi) + ':' + len); draw(); });
    var lenBtn = h('button.btn', { onclick: function () { len = len === 'q' ? 'h' : len === 'h' ? 'e' : 'q'; lenBtn.textContent = len === 'q' ? '♩ quarter' : len === 'h' ? '𝅗𝅥 half' : '♪ eighth'; } }, '♩ quarter');
    var el = h('div.card.lesson', [MQ.say('fernlyn', 'Tap keys to write. Fill 16 beats.'), staffHost, counter, piano.el, h('div.actions', [
      lenBtn,
      h('button.btn', { onclick: function () { notes.pop(); draw(); } }, '↶ Undo'),
      h('button.btn', { onclick: function () { if (notes.length) A.seq(T.events(T.parse(str())), { bpm: 100 }); } }, '🔊 Play'),
      h('button.btn.primary', { onclick: function () {
        if (beats() < 4) { MQ.toast('Write at least one bar.'); return; }
        var n = (MQ.P.songs || []).length + (MQ.archivedSongs ? MQ.archivedSongs().length : 0) + 1;
        MQ.P.songs.push({ id: MQ.uid('song'), title: 'My song ' + n, s: str(), at: new Date().toISOString() }); MQ.save();
        MQ.wallet.secret('composer'); MQ.audio.sfx('item');
        if (p.lessonId) { MQ.go('lessonDone', { id: p.lessonId, right: 1, total: 1, first: 1 }, { replace: true }); return; }
        MQ.toast('Saved in My songs!'); MQ.back();
      } }, '💾 Save'),
    ])]);
    draw();
    return { el: el, title: 'Write a song', bg: 'music_room', music: null, learning: true, cleanup: function () { off(); piano.destroy(); } };
  };
})();

/* 14-parent.js */
/* Music Quest — settings (gear), PIN pad, Parent corner (lesson code import, rewards, data). */
(function () {
  'use strict';
  var MQ = window.MQ, T = MQ.theory, L = MQ.lessons, h = MQ.h;
  var PA = (MQ.parent = {});
  function S() { return MQ.P.settings; }
  function hashPin(p) { var x = 0x811c9dc5, s = 'mqpin:' + p; for (var i = 0; i < s.length; i++) { x ^= s.charCodeAt(i); x = Math.imul(x, 0x01000193) >>> 0; } return x.toString(16); }
  /** PIN pad: first use sets the PIN. Resolves true when the right PIN is entered. */
  PA.askPin = function (title) {
    return new Promise(function (resolve) {
      var family = !!(MQ.sync && MQ.sync.pinIsSet());
      var setting = !family && !MQ.who.pinHash(), first = null, val = '';
      var disp = h('div.pindisp', '○○○○');
      var msg = h('p.say', setting ? 'Grown-up: choose a 4-digit PIN.' : (title || 'Grown-ups only: enter the PIN.') + (window.MQ_PREVIEW && MQ.who.PREVIEW_PIN && !family ? ' (Preview PIN: ' + MQ.who.PREVIEW_PIN + ')' : ''));
      var pad = h('div.pinpad');
      var m;
      function draw() { disp.textContent = '●●●●'.slice(0, val.length) + '○○○○'.slice(val.length); }
      function key(d) {
        if (d === 'del') { val = val.slice(0, -1); draw(); return; }
        if (val.length >= 4) return; val += d; draw();
        if (val.length < 4) return;
        setTimeout(function () {
          if (setting) {
            if (!first) { first = val; val = ''; msg.textContent = 'Type it once more.'; draw(); return; }
            if (first === val) { MQ.who.setPinHash(hashPin(val)); MQ.who.holdPin(val); m.close(); resolve(true); return; }
            first = null; val = ''; msg.textContent = 'Those did not match. Choose a PIN.'; draw(); return;
          }
          if (family) {
            msg.textContent = 'Checking…';
            MQ.sync.checkPin(val).then(function (ok) { if (ok) { MQ.who.holdPin(val); m.close(); resolve(true); } else { val = ''; msg.textContent = 'Not quite. Try again.'; draw(); } }, function () { val = ''; msg.textContent = 'Not quite. Try again.'; draw(); });
            return;
          }
          if (hashPin(val) === MQ.who.pinHash()) { MQ.who.holdPin(val); m.close(); resolve(true); } // held in memory for 2 minutes: one PIN entry to the Grown-up else { val = ''; msg.textContent = 'Not quite. Try again.'; draw(); }
        }, 120);
      }
      ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'del', '0', 'x'].forEach(function (d) {
        if (d === 'x') pad.appendChild(h('button.pinkey', { onclick: function () { m.close(); resolve(false); } }, 'Cancel'));
        else pad.appendChild(h('button.pinkey', { onclick: function () { key(d); } }, d === 'del' ? '⌫' : d));
      });
      m = MQ.modal(h('div.center', [h('h2.title', '🔒 Grown-ups'), msg, disp, pad]), { onClose: function () {}, dismiss: false });
      draw();
    });
  };
  PA.hashPin = hashPin;

  // ---------- kid settings (≤4 controls each) ----------
  MQ.screens.settings = function () {
    var el = h('div.card.center', [h('h1.title', 'Settings'), h('div.menu', [
      (MQ.sync && MQ.sync.look()) ? h('p.say.lookline', (S().look === 'grove' ? '✨ Look: Starlit Grove' : '🌲 Look: Oldrealm') + '') :
      h('button.btn.big', { onclick: function () { S().look = S().look === 'grove' ? 'oldrealm' : 'grove'; MQ.save(); MQ.applyLook(); MQ.refresh(); } }, S().look === 'grove' ? '✨ Look: Starlit Grove' : '🌲 Look: Oldrealm'),
      h('button.btn.big', { onclick: function () { MQ.go('settingsSound'); } }, '🔊 Sound and notes'),
      h('button.btn.big', { onclick: function () { MQ.go('settingsInst'); } }, '🎹 Piano, mic and recorder'),
      h('button.btn.big', { onclick: function () { PA.askPin().then(function (ok) { if (ok) MQ.go('parent'); }); } }, '🔒 Grown-ups'),
    ]), h('p.credit', MQ.CREDIT)]);
    return { el: el, title: 'Settings', bg: 'hillhaven', music: 'village' };
  };
  MQ.screens.settingsSound = function () {
    var names = { letters: 'Letters (C D E)', solfa: 'Do re mi', none: 'No names' };
    var voices = { piano: 'Piano', harp: 'Harp', reedpipe: 'Reedpipe', bell: 'Bells' };
    var el = h('div.card.center', [h('h1.title', 'Sound and notes'), h('div.menu', [
      h('button.btn.big', { onclick: function () { S().music = !S().music; MQ.save(); MQ.audio.bgm(S().music ? 'village' : null); MQ.refresh(); } }, S().music ? '🎵 Music: on' : '🎵 Music: off'),
      h('button.btn.big', { onclick: function () { S().sfx = !S().sfx; MQ.save(); MQ.refresh(); } }, S().sfx ? '🔔 Sound effects: on' : '🔔 Sound effects: off'),
      h('button.btn.big', { onclick: function () { var k = Object.keys(names); S().names = k[(k.indexOf(S().names) + 1) % k.length]; MQ.save(); MQ.refresh(); } }, '🔤 Key names: ' + names[S().names || 'letters']),
      h('button.btn.big', { onclick: function () { var k = Object.keys(voices); S().voice = k[(k.indexOf(S().voice || 'piano') + 1) % k.length]; MQ.save(); MQ.audio.note(67, { dur: 0.5 }); MQ.refresh(); } }, '🎹 App sound: ' + voices[S().voice || 'piano']),
    ])]);
    return { el: el, title: 'Settings', bg: 'hillhaven', music: 'village' };
  };
  MQ.screens.settingsInst = function () {
    var midiTxt = MQ.midi.status === 'on' ? (MQ.midi.inputs.length ? '✅ ' + MQ.midi.inputs[0] : 'MIDI on: plug in your piano') : MQ.midi.supported() ? '🎹 Connect a USB piano' : 'USB piano needs Chrome';
    var lvl = h('span.miclvl');
    var micBtn = h('button.btn.big', { onclick: function () { if (MQ.mic.on) { MQ.mic.stop(); MQ.refresh(); return; } MQ.mic.start().then(function (ok) { MQ.P.settings.mic = ok; MQ.save(); MQ.toast(ok ? 'Mic on. Play a note!' : 'The mic is blocked or missing.'); MQ.refresh(); }); } }, MQ.mic.on ? '🎤 Mic on (tap to stop)' : '🎤 Test the microphone');
    var heard = h('p.say', MQ.mic.on ? 'Play one note…' : 'The mic listens to your recorder or piano.');
    var off1 = MQ.on('micpitch', function (pp) { heard.textContent = 'I hear ' + T.name(pp.midi) + (Math.abs(pp.cents) > 15 ? (pp.cents > 0 ? ' (a bit high)' : ' (a bit low)') : '') + '.'; });
    var off2 = MQ.on('miclevel', function (v) { lvl.style.width = Math.min(100, v * 400) + '%'; });
    var el = h('div.card.center', [h('h1.title', 'Piano, mic and recorder'), heard, h('div.micbar', lvl), h('div.menu', [
      h('button.btn.big', { onclick: function () { MQ.midi.init().then(function (ok) { MQ.toast(ok ? 'MIDI is on.' : 'MIDI is not available here.'); MQ.refresh(); }); } }, midiTxt),
      micBtn,
      h('button.btn.big', { onclick: function () { S().recorderChart = S().recorderChart === 'german' ? 'baroque' : 'german'; MQ.save(); MQ.refresh(); } }, '🪈 Recorder chart: ' + (S().recorderChart === 'german' ? 'German' : 'Baroque (school)')),
    ])]);
    return { el: el, title: 'Settings', bg: 'hillhaven', music: null, cleanup: function () { off1(); off2(); } };
  };

  // ---------- Parent corner (grown-up screen; not a kid screen) ----------
  MQ.screens.parent = function (p) {
    var tab = p.tab || 'lessons';
    var tabs = h('div.tabs', [['lessons', 'My Lessons data'], ['learn', 'Learn units'], ['rewards', 'Rewards'], ['sync', 'This device'], ['data', 'Progress & privacy'], ['settings', 'Settings']].map(function (t) { return h('button.tab' + (tab === t[0] ? '.on' : ''), { onclick: function () { MQ.go('parent', { tab: t[0] }, { replace: true }); } }, t[1]); }));
    var body = h('div.parentbody');
    var head = h('div.parenthead', [h('h1.title', 'Parent corner')]);
    var el = h('div.card.parent', [head, MQ.who.card ? MQ.who.card() : null, tabs, body]); // Who's playing? (the kid or the Grown-up)
    var mounts = [];
    if (MQ.sync) { mounts.push(MQ.sync.mountStatus(head)); var pb = h('div.practicebox'); head.appendChild(pb); mounts.push(MQ.sync.mountPracticeBanner(pb)); }
    var kid = !!(MQ.sync && MQ.sync.isKid());
    if (tab === 'lessons') lessonsTab(body, kid);
    else if (tab === 'rewards') {
      if (kid) body.appendChild(h('p.hubline', MQ.sync.HUB_LINE + ' Approving a ticket with the PIN still works here.'));
      else { var mount = h('div'); body.appendChild(mount); var r = MQ.wallet.mountParent(mount); if (!r) body.appendChild(h('p', 'The rewards module is not loaded.')); mounts.push(r); }
    }
    else if (tab === 'sync') syncTab(body, mounts);
    else if (tab === 'learn' && MQ.learnTab) MQ.learnTab(body);
    else if (tab === 'settings' && MQ.settingsTab) MQ.settingsTab(body);
    else if (tab === 'extras' && MQ.extrasTab) MQ.extrasTab(body);
    else dataTab(body);
    return { el: el, title: 'Parent corner', bg: 'hillhaven', music: null, parent: true, cleanup: function () { mounts.forEach(function (m) { try { if (m && m.destroy) m.destroy(); } catch (e) {} }); } };
  };
  function syncTab(body, mounts) {
    var S2 = MQ.sync;
    if (!S2 || !S2.FS()) { body.appendChild(h('p', 'This edition keeps everything on this device.')); return; }
    body.appendChild(h('p', S2.connected() ? (S2.isKid() ? 'Progress is shared from this device.' : 'This is a grown-up device. Music Quest here is a practice copy: the kid’s progress is not changed from this device.') : 'No account and no cloud.'));
    var box = h('div.syncbox'); body.appendChild(box);
    mounts.push(S2.mountConnect(box));
    body.appendChild(h('p.small', 'Recordings never leave this device. Music Quest makes no network calls.'));
  }
  function lessonsTab(body, kid) {
    var cur = L.load();
    if (kid) {
      body.appendChild(h('p.hubline', MQ.sync.HUB_LINE));
      body.appendChild(h('p', cur ? 'Lesson data: ' + cur.pieces.length + ' pieces.' : 'No lesson data yet: the app shows generic sample pieces.'));
      piecesList(body);
      return;
    }
    body.appendChild(h('p', cur ? 'Lesson data loaded (' + cur.pieces.length + ' pieces' + (cur.importedAt ? ', imported ' + cur.importedAt.slice(0, 10) : '') + '). ' + (MQ.sync && MQ.sync.isGrownup() ? 'It stays on this device only.' : 'It stays on this device only.') : 'No lesson data yet: the app shows sample pieces. Add your child’s own pieces with “Edit lessons by hand”, or paste a lesson code and Import.'));
    var ta = h('textarea.code', { rows: 5, placeholder: 'Paste the lesson code (starts with MQ1:) or JSON', spellcheck: 'false' });
    var out = h('div.importout');
    body.appendChild(ta);
    body.appendChild(h('div.row', [
      h('button.btn.primary', { onclick: function () { doImport('replace'); } }, 'Import (replace)'),
      h('button.btn', { onclick: function () { doImport('merge'); } }, 'Import (merge by id)'),
      h('button.btn', { onclick: function () { var d = L.load(); if (!d) { out.textContent = 'Nothing to export yet.'; return; } ta.value = L.encode(d); ta.select(); out.textContent = 'Export code shown above (copy it to move to another device).'; } }, 'Export code'),
      h('button.btn', { onclick: function () { if (confirm('Remove the lesson data from this device?')) { L.clear(); MQ.refresh(); } } }, 'Remove data'),
    ]));
    body.appendChild(out);
    function doImport(mode) {
      try {
        var res = L.importCode(ta.value, mode);
        out.innerHTML = '';
        out.appendChild(h('p.ok', '✅ Imported ' + res.data.pieces.length + ' pieces, ' + res.data.technique.length + ' technique items.' + (res.data.lessonDay != null ? ' Lesson day: ' + L.DAYS[res.data.lessonDay] + (res.data.lessonTime ? ' ' + res.data.lessonTime : '') + '.' : '')));
        res.warnings.forEach(function (w) { out.appendChild(h('p.warn', '⚠ ' + w)); });
        ta.value = '';
        MQ.lastImport = res;
      } catch (e) { out.innerHTML = ''; out.appendChild(h('p.warn', '⚠ ' + e.message)); }
    }
    piecesList(body);
    body.appendChild(h('div.row', [h('button.btn', { onclick: function () { MQ.go('lessonEditor', {}); } }, '✏️ Edit lessons by hand')]));
    body.appendChild(h('p.small', 'Format: music-quest/lessons@2 (also reads @1; pieces[].title required). Lesson codes are never sent anywhere' + (MQ.sync && MQ.sync.isGrownup() ? '.' : '.')));
  }
  function piecesList(body) {
    var d = L.data();
    var list = h('div.plist', [h('h3', L.isSample() ? 'Sample pieces (generic)' : 'Pieces')].concat(d.pieces.map(function (pc) {
      var q = L.buildQuest(pc, d, { state: MQ.pstate(pc.id) });
      return h('div.pitem', [h('b', pc.title), h('span', ' · ' + T.key(pc.key).label + ' · ' + pc.timeSignature + ' · ♩=' + pc.targetTempo + ' · ' + pc.status + (pc.memorize ? ' · memorize' : '')), h('div.small', 'Today: ' + q.steps.map(function (s) { return s.title; }).join(' → ') + (q.steps[1] && q.steps[1].data.skill ? ' (drill: ' + q.steps[1].data.skill + ')' : ''))]);
    })));
    body.appendChild(list);
    if (d.technique && d.technique.length) body.appendChild(h('div.plist', [h('h3', 'Technique')].concat(d.technique.map(function (t) { return h('div.pitem', t.name + (t.key ? ' · ' + T.key(t.key).label : '') + (t.targetTempo ? ' · ♩=' + t.targetTempo : '') + (t.notes ? ' · ' + t.notes : '')); }))));
  }
  // ---------- hand editor (grown-up screen) ----------
  MQ.screens.lessonEditor = function (p) {
    if (MQ.sync && MQ.sync.isKid()) return { el: h('div.card.parent', [h('h1.title', 'Edit lessons'), h('p.hubline', MQ.sync.HUB_LINE)]), title: 'Parent corner', bg: 'hillhaven', music: null, parent: true };
    var d = JSON.parse(JSON.stringify(L.load() || { schema: 'music-quest/lessons@1', pieces: [] }));
    var body = h('div.parentbody');
    function field(label, value, onChange, type) { var inp = h('input.code', { type: type || 'text', value: value == null ? '' : String(value) }); inp.addEventListener('change', function () { onChange(inp.value); }); return h('label.efield', [h('span', label), inp]); }
    function sel(label, value, opts, onChange) { var s = h('select.code', opts.map(function (o) { return h('option', { value: o, selected: o === value }, o); })); s.addEventListener('change', function () { onChange(s.value); }); return h('label.efield', [h('span', label), s]); }
    body.appendChild(h('h3', 'Lesson basics'));
    body.appendChild(sel('Lesson day', d.lessonDay == null ? '' : L.DAYS[d.lessonDay], [''].concat(L.DAYS), function (v) { d.lessonDay = v ? L.DAYS.indexOf(v) : null; }));
    body.appendChild(field('Lesson time (HH:MM)', d.lessonTime, function (v) { d.lessonTime = v; }));
    body.appendChild(field('Recital date (YYYY-MM-DD)', d.recital && d.recital.date, function (v) { d.recital = v ? { date: v, title: (d.recital && d.recital.title) || 'Recital', pieceIds: [] } : null; }));
    body.appendChild(field('Weekly goals (separate with ;)', (d.weeklyGoals || []).join('; '), function (v) { d.weeklyGoals = v.split(';').map(function (x) { return x.trim(); }).filter(Boolean); }));
    body.appendChild(field('Teacher notes', d.teacherNotes, function (v) { d.teacherNotes = v; }));
    body.appendChild(field('Teacher first name (shown as "<name>\u2019s tip")', d.teacher, function (v) { d.teacher = v; }));
    body.appendChild(field('Method (e.g. Piano Adventures 3B)', d.method, function (v) { d.method = v; }));
    body.appendChild(field('Next lesson dates (YYYY-MM-DD; separate with ;)', (d.nextLessons || []).join('; '), function (v) { d.nextLessons = v.split(';').map(function (x) { return x.trim(); }).filter(Boolean); }));
    body.appendChild(field('Party piece (title)', d.partyPiece && d.partyPiece.title, function (v) { d.partyPiece = v ? Object.assign({}, d.partyPiece || {}, { title: v }) : null; }));
    body.appendChild(field('Party date (YYYY-MM-DD)', d.partyPiece && d.partyPiece.date, function (v) { if (d.partyPiece) d.partyPiece.date = v || null; }));
    (d.pieces || []).forEach(function (pc, i) {
      body.appendChild(h('h3', 'Piece ' + (i + 1)));
      body.appendChild(field('Title', pc.title, function (v) { pc.title = v; }));
      body.appendChild(field('Book / page', [pc.book || '', pc.page || ''].join(' / ').replace(/^ \/ $/, ''), function (v) { var a = v.split('/'); pc.book = (a[0] || '').trim(); pc.page = (a[1] || '').trim(); }));
      body.appendChild(field('Key (e.g. G major, A minor, Db major)', pc.key, function (v) { pc.key = v; }));
      body.appendChild(sel('Time signature', pc.timeSignature || '4/4', ['2/4', '3/4', '4/4', '6/8'], function (v) { pc.timeSignature = v; }));
      body.appendChild(field('Target tempo (BPM)', pc.targetTempo, function (v) { pc.targetTempo = +v || null; }, 'number'));
      body.appendChild(field('Measures', pc.measuresUnknown ? '' : pc.measures, function (v) { pc.measures = +v || null; pc.chunks = null; pc.measuresUnknown = !(+v); }, 'number'));
      body.appendChild(field('Skills (comma list)', (pc.skills || []).join(', '), function (v) { pc.skills = v.split(',').map(function (x) { return x.trim(); }).filter(Boolean); }));
      body.appendChild(field('Teacher notes', pc.teacherNotes, function (v) { pc.teacherNotes = v; }));
      body.appendChild(field('Teacher\u2019s checklist for this piece (separate with ;)', (pc.pieceNotes || []).join('; '), function (v) { pc.pieceNotes = v.split(';').map(function (x) { return x.trim(); }).filter(Boolean); }));
      body.appendChild(field('Tricky measures (e.g. 5-8; 13-16)', (pc.focusChunks || []).map(function (c) { return c[0] + '-' + c[1]; }).join('; '), function (v) { pc.focusChunks = v.split(';').map(function (x) { var m = /(\d+)\s*-\s*(\d+)/.exec(x); return m ? [+m[1], +m[2]] : null; }).filter(Boolean); }));
      body.appendChild(field('Due date (YYYY-MM-DD)', pc.dueDate, function (v) { pc.dueDate = v || null; }));
      body.appendChild(sel('Status', pc.status || 'learning', ['new', 'learning', 'polishing', 'ready'], function (v) { pc.status = v; }));
      body.appendChild(h('label.efield', [h('span', 'Memorize'), (function () { var c = h('input', { type: 'checkbox' }); c.checked = !!pc.memorize; c.addEventListener('change', function () { pc.memorize = c.checked; }); return c; })()]));
      body.appendChild(h('div.row', [h('button.btn', { onclick: function () { d.pieces.splice(i, 1); L.save(d); MQ.refresh(); } }, 'Remove this piece')]));
    });
    var out = h('div.importout');
    body.appendChild(h('div.row', [
      h('button.btn', { onclick: function () { d.pieces = d.pieces || []; d.pieces.push({ id: 'p' + Date.now().toString(36), title: 'New piece', key: 'C major', timeSignature: '4/4', targetTempo: 90, skills: [], status: 'new' }); L.save(L.normalize(d).data); MQ.refresh(); } }, '+ Add a piece'),
      h('button.btn.primary', { onclick: function () { try { (d.pieces || []).forEach(function (pc) { if (pc.chunks === null) delete pc.chunks; }); var res = L.normalize(d); L.save(res.data); out.innerHTML = ''; out.appendChild(h('p.ok', '✅ Saved on this device.')); res.warnings.forEach(function (w) { out.appendChild(h('p.warn', '⚠ ' + w)); }); } catch (e) { out.innerHTML = ''; out.appendChild(h('p.warn', '⚠ ' + e.message)); } } }, 'Save'),
    ]));
    body.appendChild(out);
    var el = h('div.card.parent', [h('h1.title', 'Edit lessons'), body]);
    return { el: el, title: 'Parent corner', bg: 'hillhaven', music: null, parent: true };
  };
  function dataTab(body) {
    var P = MQ.P;
    // minutes from the family wallet (all 6 apps count the same way); the Grown-up's own minutes from its stats
    var mins = 0; try { if (MQ.who.loaded === 'grownup') mins = MQ.who.minutesWeek(); else { var fw = window.FamilyWallet, wk = fw && fw.timeWeek ? fw.timeWeek(0) : null; (wk && wk.days || []).forEach(function (d) { mins += (d.apps && d.apps.music) || 0; }); } } catch (e) {}
    body.appendChild(h('div.plist', [h('h3', 'Progress'),
      h('div.pitem', 'Nickname: ' + (P.nickname || '(none)')),
      h('div.pitem', 'Path lessons done: ' + Object.keys(P.path.lessons).filter(function (k) { return P.path.lessons[k].done; }).length + ' · bosses: ' + P.stats.bosses),
      h('div.pitem', 'Recorder belts: ' + (MQ.recorder.earnedBelts().map(function (b) { return b.name; }).join(', ') || 'none yet')),
      h('div.pitem', 'Practice days: ' + Object.keys(P.practice.days).length + ' · active music minutes this week: ' + Math.round(mins)),
      h('div.pitem', MQ.word('goldbeetles') + ': ' + MQ.wallet.foundCount() + ' of 18')]));
    body.appendChild(h('div.row', [
      h('button.btn', { onclick: function () { var nn = prompt('New nickname (no real names):', P.nickname || ''); if (nn != null) { P.nickname = nn.slice(0, 16); MQ.save(); MQ.refresh(); } } }, 'Change nickname'),
      (MQ.sync && MQ.sync.pinIsSet()) ? h('span.hubline', 'The PIN is already set.') : h('button.btn', { onclick: function () { MQ.who.setPinHash(null); PA.askPin().then(function () { MQ.refresh(); }); } }, 'Change PIN'),
      h('button.btn', { onclick: function () { if (confirm(MQ.who.loaded === 'grownup' ? 'Erase the Grown-up’s Music Quest progress on this device? The kid’s run stays as it is.' : (MQ.sync && MQ.sync.isKid()) ? 'Erase Music Quest progress on this device? (The shared wallet stays.)' : 'Erase Music Quest progress on this device? (Shared wallet stays.)')) { var pin = S().pin; MQ.resetProgress(); MQ.P.settings.pin = pin; MQ.save(); MQ.home(); } } }, 'Reset Music Quest progress'),
    ]));
    body.appendChild(h('p.small', 'Privacy: everything stays in this browser (progress, lesson data, recordings). Nothing is uploaded. The microphone is used only while a mic step is open.'));
    body.appendChild(h('p.small', MQ.CREDIT));
    body.appendChild(h('p.small', 'Songs: public-domain folk and classical melodies plus original tunes. Version ' + MQ.version + '.'));
  }
})();

/* 15-screens.js */
/* Music Quest — main screens: welcome, home, path map, placement choice, treasure (wallet), market. */
(function () {
  'use strict';
  var MQ = window.MQ, C = MQ.curr, L = MQ.lessons, h = MQ.h;
  MQ.CREDIT = '';

  MQ.screens.welcome = function () {
    var PQ = window.PREPQUEST || {}; // GUEST-QS: a guest plays as "Friend"; a signed-in learner's name is prefilled
    if (PQ.guest && !MQ.P.nickname) { MQ.P.nickname = 'Friend'; MQ.save(); return MQ.screens.home(); }
    var inp = h('input.nick', { type: 'text', maxlength: '16', placeholder: 'Your hero nickname', autocomplete: 'off', 'aria-label': 'Nickname' });
    if (PQ.learner && PQ.learner.name) inp.value = String(PQ.learner.name).slice(0, 16);
    var go = h('button.btn.primary.big', { onclick: start }, '▶ Begin');
    inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') start(); });
    function start() { MQ.P.nickname = (inp.value || '').trim().slice(0, 16) || 'Hero'; MQ.save(); MQ.audio.unlock(); MQ.audio.sfx('select'); MQ.home(); }
    var el = h('div.card.center.welcome', [h('h1.display', 'Music Quest'), MQ.say('glimmer', 'Ready to learn music? Type a nickname.'), inp, h('div.actions', [go]), h('p.credit', MQ.CREDIT)]);
    return { el: el, title: 'Music Quest', bg: 'mosswood', music: 'forest' };
  };

  /** what Continue does now: today's practice quest (when real lesson data exists) or the next path step */
  MQ.continueTarget = function () {
    var data = L.load();
    if (data) { var pc = L.duePiece(data, MQ.P); if (pc && !L.questDoneToday(MQ.P)) return { kind: 'quest', label: 'Today\'s practice: ' + pc.title, piece: pc }; }
    var anyDone = Object.keys(MQ.P.path.lessons).length > 0;
    if (!MQ.P.path.placement && !anyDone) return { kind: 'placementAsk', label: 'Start your music path' };
    var nx = C.next();
    if (nx.type === 'lesson') return { kind: 'lesson', label: 'Level ' + nx.level.id + ': ' + nx.lesson.title, next: nx };
    if (nx.type === 'boss') return { kind: 'boss', label: 'Boss: ' + MQ.bossName(nx.level.boss), next: nx };
    return { kind: 'path', label: 'Review your path' };
  };
  MQ.doContinue = function () {
    var t = MQ.continueTarget();
    if (t.kind === 'quest') MQ.go('quest', { pieceId: t.piece.id });
    else if (t.kind === 'placementAsk') MQ.go('placementAsk');
    else if (t.kind === 'lesson') MQ.go('lessonIntro', { id: t.next.lesson.id });
    else if (t.kind === 'boss') MQ.go('bossIntro', { level: t.next.level.id });
    else MQ.go('path');
  };

  MQ.screens.home = function () {
    if (!MQ.P.nickname) return MQ.screens.welcome();
    var t = MQ.continueTarget();
    var glimmer = h('img.home-glimmer', { src: MQ.art.portrait('glimmer'), alt: '' });
    var taps = 0; glimmer.addEventListener('click', function () { taps++; glimmer.classList.add('wiggle'); setTimeout(function () { glimmer.classList.remove('wiggle'); }, 400); if (taps >= 3) MQ.wallet.secret('tap_glimmer'); });
    var buddy = MQ.wallet.buddy ? h('img.home-buddy', { src: MQ.art.byKitId(MQ.wallet.buddy) || '', alt: '' }) : null;
    var el = h('div.home', [
      h('div.home-hello', [glimmer, h('div', [h('h1.display.small', 'Music Quest'), h('p.say', 'Hi, ' + MQ.P.nickname + (MQ.wallet.title ? ', ' + MQ.wallet.title : '') + '! What shall we play?')]), buddy]),
      h('div.home-grid', [
        h('button.tile.primary', { onclick: function () { MQ.audio.sfx('select'); MQ.doContinue(); } }, [h('span.ticon', '▶'), h('span.tlabel', 'Continue'), h('span.tsub', t.label)]),
        h('button.tile', { onclick: function () { MQ.audio.sfx('select'); MQ.go('myLessons'); } }, [h('span.ticon', '🎹'), h('span.tlabel', 'My Piano Lessons')]),
        h('button.tile', { onclick: function () { MQ.audio.sfx('select'); MQ.go('recorder'); } }, [h('span.ticon', '🪈'), h('span.tlabel', 'Recorder Belts')]),
        h('button.tile', { onclick: function () { MQ.audio.sfx('select'); MQ.go('free'); } }, [h('span.ticon', '🎶'), h('span.tlabel', 'Free practice')]),
      ]),
    ]);
    return { el: el, title: 'Music Quest', bg: 'home', music: MQ.wallet.homeTrack || 'forest', learning: false };
  };

  MQ.screens.placementAsk = function () {
    var el = h('div.card.center', [h('h1.title', 'Where should we start?'), MQ.say('hootwise', 'Already play piano? Check your level!'), h('div.actions.col', [
      h('button.btn.primary.big', { onclick: function () { MQ.go('placement', {}, { replace: true }); } }, '🦉 Check my level'),
      h('button.btn.big', { onclick: function () { MQ.P.path.placement = { at: new Date().toISOString(), skipped: true }; MQ.save(); MQ.continueNext(); } }, '🌱 Start at the beginning'),
    ])]);
    return { el: el, title: 'Music path', bg: 'temple_of_dawn', music: 'field' };
  };

  // ---------- path: one level at a time ----------
  MQ.screens.path = function (p) {
    var nx = C.next();
    var here = nx.level ? nx.level.id : C.LEVELS.length - 1;
    var li = MQ.clamp(p.level != null ? p.level : here, 0, C.LEVELS.length - 1);
    var lv = C.LEVELS[li], done = C.levelDone(lv), isHere = li === here && nx.type !== 'review';
    var stones = h('div.stones', lv.lessons.map(function (l, i) { var d = C.done(l.id); var cur = isHere && nx.type === 'lesson' && nx.lesson.id === l.id; return h('span.stone' + (d ? '.done' : cur ? '.here' : ''), { title: l.title }, d ? '✓' : String(i + 1)); }).concat([h('span.stone.bossstone' + (done ? '.done' : isHere && nx.type === 'boss' ? '.here' : ''), '⚔')]));
    var main;
    if (isHere && nx.type === 'lesson') main = h('button.btn.primary.big', { onclick: function () { MQ.go('lessonIntro', { id: nx.lesson.id }); } }, '▶ ' + nx.lesson.title);
    else if (isHere && nx.type === 'boss') main = h('button.btn.primary.big', { onclick: function () { MQ.go('bossIntro', { level: lv.id }); } }, '⚔ ' + MQ.bossName(lv.boss));
    else if (done) main = h('button.btn.primary.big', { onclick: function () { MQ.go('review', { level: lv.id }); } }, '↻ Review drills');
    else main = h('button.btn.primary.big', { onclick: function () { MQ.go('bossIntro', { level: lv.id }); } }, '⚔ Test out');
    var el = h('div.card.center.pathcard', [
      h('div.chip', (isHere ? '📍 You are here · ' : '') + 'Level ' + lv.id + ' of ' + (C.LEVELS.length - 1)),
      h('h1.title', lv.name),
      h('p.say', lv.youAre),
      stones,
      h('p.ican', '🎯 ' + ((isHere && nx.type === 'lesson') ? nx.lesson.ican : done ? 'Level done: ' + lv.lessons[lv.lessons.length - 1].ican : lv.lessons[0].ican)),
      h('img.bossthumb', { src: MQ.art.boss(lv.boss, done ? 'defeated' : 'battle'), alt: '' }),
      h('div.actions.nav', [
        h('button.btn.arrow', { 'aria-label': 'Previous level', disabled: li === 0, onclick: function () { MQ.go('path', { level: li - 1 }, { replace: true }); } }, '◀'),
        main,
        h('button.btn.arrow', { 'aria-label': 'Next level', disabled: li === C.LEVELS.length - 1, onclick: function () { MQ.go('path', { level: li + 1 }, { replace: true }); } }, '▶'),
      ]),
    ]);
    return { el: el, title: 'Music path', bg: lv.place, music: 'field' };
  };
  // review drills for a finished level (always available)
  MQ.screens.review = function (p) {
    var lv = C.LEVELS[p.level];
    var host = h('div.lessonhost');
    var el = h('div.card.lesson', [h('div.chip', 'Review · ' + lv.name), host]);
    var alive = true;
    (async function () {
      var specs = []; lv.lessons.forEach(function (l) { if (l.youdo) specs.push(l.youdo); });
      for (var i = 0; i < 6 && alive; i++) { var sp = MQ.pick(specs); var g = sp.mix ? MQ.pick(sp.mix) : sp.gen; await MQ.runItem(host, C.make({ gen: g, d: Math.max(1, sp.d || 0), o: sp.o }), { mentor: lv.mentor, lessonId: 'review' + lv.id }); }
      if (!alive) return;
      MQ.wallet.finish('Review: ' + lv.name);
      host.innerHTML = ''; host.appendChild(MQ.say(lv.mentor, 'Review done! Your skills stay sharp.'));
      host.appendChild(MQ.wallet.rewardChips());
      host.appendChild(h('div.actions', [h('button.btn.primary.big', { onclick: function () { MQ.back(); } }, 'Done ✓')]));
    })().catch(MQ.logError);
    return { el: el, title: lv.name, bg: lv.place, music: null, learning: true, cleanup: function () { alive = false; } };
  };

  // ---------- treasure (Family Wallet) + market ----------
  MQ.screens.treasure = function () {
    var mount = h('div.fwmount');
    var el = h('div.card.wide.fwcard', [mount]);
    var r = null;
    setTimeout(function () { try { r = MQ.wallet.mountWallet(mount); } catch (e) { MQ.logError(e); } if (!r) mount.appendChild(h('p.say', 'Treasure wallet is not loaded.')); }, 0);
    return { el: el, title: 'Treasure', bg: 'hillhaven', music: 'village', cls: 'module', cleanup: function () { if (r && r.destroy) r.destroy(); } };
  };
  MQ.screens.market = function () {
    var mount = h('div.fwmount');
    var el = h('div.card.wide.fwcard', [mount]);
    var r = null;
    setTimeout(function () { try { r = MQ.wallet.mountMarket(mount); } catch (e) { MQ.logError(e); } }, 0);
    return { el: el, title: MQ.word('market'), bg: 'hillhaven', music: 'village', cls: 'module', cleanup: function () { if (r && r.destroy) r.destroy(); } };
  };

  MQ.celebrateSecret = function (s) {
    var m = MQ.modal(h('div.center', [h('div.skull', '🕷️'), h('h2.title', MQ.word('goldbeetle') + '!'), h('p.say', s.name + '. +1 Song shard.'), h('button.btn.primary.big', { onclick: function () { m.close(); } }, 'Nice!')]));
    setTimeout(function () { try { m.close(); } catch (e) {} }, 3500);
  };
})();

/* 16-trails.js */
/* Music Quest — New instruments trail: 12-hole reedpipe (alto C) and ukulele chords. Short, step by step. */
(function () {
  'use strict';
  var MQ = window.MQ, T = MQ.theory, A = MQ.audio, D = MQ.dsp, h = MQ.h;
  var TR = (MQ.trails = {});
  // 12-hole alto C reedpipe. Holes: LP LR LM LI | RI RM RR RP, sub-holes LS RS, thumbs LT RT. 'x' = covered.
  var HOLES = ['LP', 'LR', 'LM', 'LI', 'RI', 'RM', 'RR', 'RP', 'LS', 'RS', 'LT', 'RT'];
  var MAIN = 'xxxxxxxx', SUBS_OPEN = 'oo', THUMBS = 'xx';
  function oc(main, subs, thumbs) { return main + (subs || SUBS_OPEN) + (thumbs || THUMBS); }
  TR.REEDPIPE = {
    C5: oc('xxxxxxxx'), D5: oc('xxxxxxxo'), E5: oc('xxxxxxoo'), F5: oc('xxxxxooo'), G5: oc('xxxxoooo'),
    A5: oc('xoxxoooo'), B5: oc('xooxoooo'), C6: oc('xoooooooo'.slice(0, 8)), D6: oc('xooooooo', 'oo', 'ox'), E6: oc('xooooooo', 'oo', 'oo'),
  };
  TR.reedpipeSvg = function (note, o) {
    o = o || {};
    var f = TR.REEDPIPE[note] || TR.REEDPIPE.C5;
    var xs = [70, 112, 150, 186, 262, 298, 336, 378];
    var parts = ['<ellipse cx="225" cy="95" rx="210" ry="78" fill="#7a9cc6" stroke="#2e4a6e" stroke-width="4"/>', '<rect x="0" y="80" width="40" height="30" rx="8" fill="#5f80aa" stroke="#2e4a6e" stroke-width="3"/>'];
    var labels = ['L pinky', 'L ring', 'L middle', 'L index', 'R index', 'R middle', 'R ring', 'R pinky'];
    for (var i = 0; i < 8; i++) { var y = i < 4 ? 70 + (i === 0 ? 14 : 0) : 70 + (i === 7 ? 14 : 0); var r = (i === 0 || i === 7) ? 10 : 15; parts.push('<circle cx="' + xs[i] + '" cy="' + y + '" r="' + r + '" fill="' + (f[i] === 'x' ? '#1b1a17' : '#fffdf6') + '" stroke="#1b1a17" stroke-width="3"/>'); }
    parts.push('<circle cx="150" cy="122" r="7" fill="' + (f[8] === 'x' ? '#1b1a17' : '#fffdf6') + '" stroke="#1b1a17" stroke-width="2.5"/>', '<circle cx="298" cy="122" r="7" fill="' + (f[9] === 'x' ? '#1b1a17' : '#fffdf6') + '" stroke="#1b1a17" stroke-width="2.5"/>');
    parts.push('<text x="120" y="215" font-size="20" text-anchor="middle" font-family="Nunito,sans-serif" font-weight="800" fill="#3a352c">L thumb</text><circle cx="120" cy="185" r="13" fill="' + (f[10] === 'x' ? '#1b1a17' : '#fffdf6') + '" stroke="#1b1a17" stroke-width="3"/>');
    parts.push('<text x="330" y="215" font-size="20" text-anchor="middle" font-family="Nunito,sans-serif" font-weight="800" fill="#3a352c">R thumb</text><circle cx="330" cy="185" r="13" fill="' + (f[11] === 'x' ? '#1b1a17' : '#fffdf6') + '" stroke="#1b1a17" stroke-width="3"/>');
    parts.push('<text x="225" y="245" font-size="24" text-anchor="middle" font-family="Nunito,sans-serif" font-weight="800" fill="#1b1a17">' + T.letterOf(note) + (note === 'C6' || note === 'D6' || note === 'E6' ? ' (high)' : '') + '</text>');
    return '<svg viewBox="0 0 450 255" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="reedpipe fingering ' + note + '" style="max-height:' + (o.maxH || 220) + 'px">' + parts.join('') + '</svg>';
  };
  // ukulele (G C E A tuning, G string high). frets per string G C E A
  TR.UKE = { C: [0, 0, 0, 3], Am: [2, 0, 0, 0], F: [2, 0, 1, 0], G7: [0, 2, 1, 2] };
  var OPEN = [67, 60, 64, 69];
  TR.ukeNotes = function (ch) { return TR.UKE[ch].map(function (f, i) { return OPEN[i] + f; }); };
  TR.ukeSvg = function (ch, o) {
    o = o || {};
    var fr = TR.UKE[ch], parts = [];
    parts.push('<rect x="40" y="30" width="180" height="230" rx="6" fill="#f3e3c3" stroke="#8a5a33" stroke-width="3"/><rect x="40" y="26" width="180" height="10" fill="#3e2716"/>');
    for (var s = 0; s < 4; s++) parts.push('<line x1="' + (60 + s * 47) + '" y1="30" x2="' + (60 + s * 47) + '" y2="260" stroke="#5c6470" stroke-width="3"/>');
    for (var f = 1; f <= 4; f++) parts.push('<line x1="40" y1="' + (30 + f * 57) + '" x2="220" y2="' + (30 + f * 57) + '" stroke="#8a5a33" stroke-width="3"/>');
    fr.forEach(function (n, s) {
      var x = 60 + s * 47;
      if (n === 0) parts.push('<circle cx="' + x + '" cy="14" r="9" fill="none" stroke="#1b1a17" stroke-width="3"/>');
      else parts.push('<circle cx="' + x + '" cy="' + (30 + n * 57 - 28) + '" r="16" fill="#2e6fb5"/>');
    });
    ['G', 'C', 'E', 'A'].forEach(function (l, s) { parts.push('<text x="' + (60 + s * 47) + '" y="290" font-size="22" text-anchor="middle" font-family="Nunito,sans-serif" font-weight="800" fill="#3a352c">' + l + '</text>'); });
    parts.push('<text x="130" y="325" font-size="30" text-anchor="middle" font-family="Nunito,sans-serif" font-weight="800">' + ch + '</text>');
    return '<svg viewBox="0 0 260 335" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="ukulele chord ' + ch + '" style="max-height:' + (o.maxH || 240) + 'px">' + parts.join('') + '</svg>';
  };
  TR.LIST = {
    reedpipe: { title: 'Reedpipe (12-hole)', mentor: 'glimmer', bg: 'mist_woods', steps: [
      { say: 'Cover every main hole for C.', note: 'C5' }, { say: 'Lift your right pinky for D.', note: 'D5' }, { say: 'Lift right ring too for E.', note: 'E5' },
      { say: 'Lift right middle too for F.', note: 'F5' }, { say: 'Right hand up: that is G.', note: 'G5' }, { say: 'Lift your left ring for A.', note: 'A5' },
      { say: 'Lift left middle too for B.', note: 'B5' }, { say: 'Lift left index too for high C.', note: 'C6' },
      { say: 'Play Hot Cross Buns: E D C.', song: 'E5:q D5:q C5:h | E5:q D5:q C5:h | C5:e C5:e C5:e C5:e D5:e D5:e D5:e D5:e | E5:q D5:q C5:h' },
    ] },
    ukulele: { title: 'Ukulele chords', mentor: 'cloverly', bg: 'sunnymead_ranch', steps: [
      { say: 'C chord: one finger on the A string.', chord: 'C' }, { say: 'A minor: one finger on the G string.', chord: 'Am' },
      { say: 'F chord: two fingers.', chord: 'F' }, { say: 'G7 chord: three fingers in a triangle.', chord: 'G7' },
      { say: 'Strum along: C, Am, F, G7.', prog: ['C', 'Am', 'F', 'G7'] },
    ] },
  };
  function strum(ch, when) { var t = when == null ? A.now() + 0.05 : when; TR.ukeNotes(ch).forEach(function (m, i) { A.note(m, { when: t + i * 0.03, dur: 0.9, inst: 'harp', vel: 0.7 }); }); }
  TR.strum = strum;

  MQ.screens.trail = function (p) {
    var tr = TR.LIST[p.inst], k = p.step || 0, s = tr.steps[k];
    if (!s) { MQ.wallet.finish(tr.title + ' trail'); MQ.toast('Trail complete!'); setTimeout(function () { MQ.go('songs', {}, { replace: true }); }, 0); return { el: h('div') }; }
    var vis = h('div.svgwrap.visual');
    var met = null, offs = [];
    if (s.note) vis.innerHTML = TR.reedpipeSvg(s.note);
    else if (s.chord) vis.innerHTML = TR.ukeSvg(s.chord);
    else if (s.prog) vis.appendChild(h('div.charts', s.prog.map(function (c) { return MQ.svg(TR.ukeSvg(c, { maxH: 170 }), 'chart'); })));
    else if (s.song) vis.innerHTML = MQ.notation.staff({ clef: 'treble', notes: s.song, maxH: 170 });
    function listen() {
      if (s.note) A.note(T.midi(s.note), { inst: 'reedpipe', dur: 0.9 });
      else if (s.chord) strum(s.chord);
      else if (s.prog) { var t0 = A.now() + 0.1; s.prog.forEach(function (c, i) { for (var b = 0; b < 2; b++) strum(c, t0 + (i * 2 + b) * 0.75); }); }
      else if (s.song) A.seq(T.events(T.parse(s.song)), { bpm: 96, inst: 'reedpipe' });
    }
    function next() { MQ.audio.sfx('correct'); MQ.go('trail', { inst: p.inst, step: k + 1 }, { replace: true }); }
    // reedpipe notes: the mic can check single notes (an alto C reedpipe sounds as written)
    if (s.note && MQ.mic.on) offs.push(MQ.input.on(function (ev) { if (ev.type === 'micnote' && D.matches(ev.freq, T.midi(s.note), { octaveOk: true }).ok) next(); }));
    var el = h('div.card.lesson.center', [h('div.chip', tr.title + ' · ' + (k + 1) + ' of ' + tr.steps.length), MQ.say(tr.mentor, s.say), vis, h('div.actions', [
      h('button.btn', { onclick: function () { MQ.audio.sfx('tap'); listen(); } }, '🔊 Listen'),
      h('button.btn.primary.big', { onclick: next }, 'I played it ✓'),
    ])]);
    setTimeout(listen, 350);
    return { el: el, title: tr.title, bg: tr.bg, music: null, learning: true, practice: true, cleanup: function () { offs.forEach(function (f) { f(); }); if (met) met.stop(); } };
  };
})();

/* 17-sync.js */
/* Music Quest — Family Sync integration (family-sync.js, shared and unchanged) and keeping the progress key small.
   Not connected: FamilySync does nothing (no network, no writes), and neither does anything here. */
(function () {
  'use strict';
  var MQ = window.MQ, h = MQ.h;
  var S = (MQ.sync = {});
  var PROGRESS = 'musicQuest.v1', LESSONS = 'musicQuest.myLessons.v1', ARCHIVE = 'musicQuest.songArchive.v1';
  S.KEYS = { progress: PROGRESS, lessons: LESSONS, archive: ARCHIVE };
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
  S.HUB_LINE = 'Set by a grown-up.';
  /** first-connect merge: which copy has more of his progress */
  S.score = function (parsed) {
    var p = parsed && parsed[PROGRESS]; if (!p || typeof p !== 'object') return 0;
    var n = function (o) { return o && typeof o === 'object' ? Object.keys(o).length : 0; };
    var pr = p.practice || {}, months = pr.months || {}, mdays = 0;
    Object.keys(months).forEach(function (m) { mdays += (months[m] && months[m].days) || 0; });
    // INTEGRATION-1.1: lessons done x10 + practice minutes + belts x20 (v2 units passed and song steps count as lessons)
    var mins = 0; Object.keys(pr.secs || {}).forEach(function (d) { mins += (pr.secs[d] || 0) / 60; }); Object.keys(months).forEach(function (m) { mins += (months[m] && months[m].min) || 0; });
    var units = 0; var U = (p.learn && p.learn.units) || {}; Object.keys(U).forEach(function (k) { var u = U[k] || {}; if (u.graduated) units++; if (u.mastered) units++; });
    var steps = 0; var S2 = p.songs2 || {}; Object.keys(S2).forEach(function (k) { var s = S2[k] || {}; steps += Object.keys(s.steps || {}).filter(function (x) { return x !== 'listen' && s.steps[x] >= 2; }).length + (s.bestStars || 0); });
    var lessons = n((p.path || {}).lessons) + units + steps + n((p.plan || {}).days) * 0.5;
    return Math.round(lessons * 10 + mins + n((p.recorder || {}).belts) * 20);
  };
  S.calm = function () { var c = MQ.current(); return !c || !c.learning; };

  // ---------- boot hooks ----------
  /** before the first render: the family look (reads localStorage only, never the network) */
  S.preBoot = function () { var sk = S.look(); if (sk && MQ.P && MQ.P.settings.look !== sk) { MQ.P.settings.look = sk; MQ.save(); } };
  /** after the first render: start syncing (a no-op when not connected) */
  S.start = function () {
    var f = FS(); if (!f) return;
    try {
      f.register('music', { settings: [LESSONS], progress: [PROGRESS], localOnly: [ARCHIVE], score: S.score });
      f.start({ app: 'music', version: MQ.version });
    } catch (e) { MQ.logError(e); }
    window.addEventListener('familysync:update', function (e) { S.onUpdate((e && e.detail) || {}); });
    // his own progress written by another tab (a first connect that downloaded his cloud progress)
    window.addEventListener('storage', function (e) { if (e && e.key === MQ.who.key(PROGRESS) && MQ.who.loaded !== 'view' && S.connected() && e.newValue !== JSON.stringify(MQ.P)) S.stale(); });
    MQ.on('screen', function () { if (S.role() !== bannerRole) S.mountBanner(); S.onCalm(); S.summary(); });
    S.mountBanner();
    S.summary();
  };
  S.pending = { reload: false, refresh: false, look: false };
  S.stale = function () { MQ.staleProgress = true; if (S.calm()) S.reload(); else S.pending.reload = true; };
  S.reload = function () { try { window.location.reload(); } catch (e) {} };
  S.onUpdate = function (d) {
    var keys = d.keys || [];
    S.lastUpdate = d;
    // a connect may have downloaded his cloud progress: never save the copy in memory over it; reload when calm
    if (MQ.who.loaded !== 'grownup' && (d.source === 'connect' || keys.indexOf(PROGRESS) >= 0)) S.stale(); // the Grown-up's own run is not in the cloud
    if (keys.indexOf('familyApps.look.v1') >= 0) { var sk = S.look(); if (sk && MQ.P.settings.look !== sk) { MQ.P.settings.look = sk; S.pending.look = true; } }
    if (keys.indexOf(LESSONS) >= 0 || keys.indexOf('familyApps.pin.v1') >= 0 || keys.indexOf('familyApps.rewards.v1') >= 0 || keys.indexOf('familyApps.sync.v1') >= 0) S.pending.refresh = true;
    if (keys.indexOf('familyApps.sync.v1') >= 0) S.mountBanner();
    if (MQ.wallet && MQ.wallet.updateCounter) MQ.wallet.updateCounter();
    S.onCalm();
  };
  /** apply waiting updates only on a calm screen: never interrupt a lesson, quest or boss */
  S.onCalm = function () {
    if (!S.calm()) return;
    if (S.pending.reload) { S.pending.reload = false; S.reload(); return; }
    if (S.pending.look) { S.pending.look = false; MQ.applyLook(); S.pending.refresh = true; }
    if (S.pending.refresh) { S.pending.refresh = false; setTimeout(function () { if (S.calm()) MQ.refresh(); else S.pending.refresh = true; }, 0); }
  };

  // ---------- status dot, practice banner, connect panel ----------
  var banner = null, bannerRole = null;
  S.mountBanner = function () {
    var f = FS(), host = document.getElementById('syncBanner'); if (!f || !host) return;
    bannerRole = S.role();
    if (banner) { try { banner.destroy(); } catch (e) {} banner = null; }
    banner = safe(function () { return f.mountPracticeBanner(host); }, null);
  };
  /** the module's "☁ synced" dot, plus "sync paused" when his progress is too big to sync (it stays saved here) */
  S.mountStatus = function (host) {
    var f = FS(); if (!f || !host) return { destroy: function () {} };
    var wrap = h('span.syncstatus');
    var dotHost = h('span.syncdot');
    var paused = h('span.syncpaused', { hidden: true, title: 'Progress is saved on this device.' }, '☁ sync paused');
    wrap.appendChild(dotHost); wrap.appendChild(paused); host.appendChild(wrap);
    var dot = safe(function () { return f.mountStatus(dotHost); }, { update: function () {}, destroy: function () {} });
    function update() {
      var st = safe(function () { return f.status(); }, {});
      var big = !!(st.connected && st.tooBig && (st.tooBig.indexOf(PROGRESS) >= 0));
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
  S.mountPracticeBanner = function (host) { var f = FS(); return f && host ? safe(function () { return f.mountPracticeBanner(host); }, { destroy: function () {} }) : { destroy: function () {} }; };
  /** lesson data writes: a grown-up device sends them to the family; his connected laptop never writes them */
  S.writeLessons = function (data) {
    var f = FS();
    if (S.isKid()) return false;
    if (S.isGrownup() && f) return f.setSetting(LESSONS, data == null ? null : JSON.stringify(data));
    if (data == null) MQ.store.remove(LESSONS); else MQ.store.set(LESSONS, data);
    return true;
  };

  // ---------- weekly summary for the grown-up's dashboard ----------
  var DAYN = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
  S.buildSummary = function (P, now) {
    now = now || new Date();
    var ws = new Date(now.getFullYear(), now.getMonth(), now.getDate() - now.getDay());
    var wsKey = MQ.today(ws), wsMs = ws.getTime();
    var pr = P.practice || {}, secs = pr.secs || {}, days = pr.days || {};
    var week = { lessons: 0, practiceMin: 0, piecesPracticed: 0, quests: 0, signoffs: 0, days: {} };
    Object.keys(P.path.lessons || {}).forEach(function (id) { var r = P.path.lessons[id]; if (r && r.done && !r.tested && r.at && Date.parse(r.at) >= wsMs) week.lessons++; });
    var pieces = {};
    var wm = S.weekMinutes(P, ws);
    for (var i = 0; i < 7; i++) {
      var d = new Date(ws.getFullYear(), ws.getMonth(), ws.getDate() + i), k = MQ.today(d);
      var min = wm[k] || 0;
      week.days[DAYN[i]] = min; week.practiceMin += min;
      if (days[k]) { week.quests += days[k].quests || 0; (days[k].pieces || []).forEach(function (p) { pieces[p] = 1; }); }
      if ((pr.signoffs || {})[k]) week.signoffs++;
    }
    week.piecesPracticed = Object.keys(pieces).length;
    var C = MQ.curr, nx = C.next(), belts = MQ.recorder.earnedBelts();
    var total = {
      lessons: Object.keys(P.path.lessons || {}).filter(function (id) { return P.path.lessons[id].done; }).length,
      beltsEarned: belts.length, belt: belts.length ? belts[belts.length - 1].name : 'none yet',
      pathLevel: nx.level ? nx.level.id : C.LEVELS.length - 1, levelName: nx.level ? nx.level.name : 'Review',
      bosses: (P.stats && P.stats.bosses) || 0, practiceDays: Object.keys(days).length + Object.keys(pr.months || {}).reduce(function (a, m) { return a + ((pr.months[m] && pr.months[m].days) || 0); }, 0),
      piecesLearning: 0, piecesReady: 0, songsWritten: (P.songs || []).length,
    };
    var data = MQ.lessons.load();
    if (data) {
      data.pieces.forEach(function (p) { if (p.status === 'ready') total.piecesReady++; else total.piecesLearning++; });
      var due = MQ.lessons.duePiece(data, P); if (due) total.focusPiece = String(due.title).slice(0, 60);
    }
    return { week: week, total: total, lastActive: Date.now(), weekOf: wsKey };
  };
  S.summary = function () {
    var f = FS(); if (!f || !S.isKid() || !MQ.P || !MQ.who.earns()) return false; // only his own run feeds his weekly summary
    try { var s = S.buildSummary(MQ.P); return f.writeSummary('music', { week: s.week, total: s.total, lastActive: s.lastActive }); } catch (e) { MQ.logError(e); return false; }
  };

  // ---------- practice minutes: counted by the family wallet (1.3) for all apps, read with FW.timeToday() ----------
  function FWt() { var f = window.FamilyWallet; return f && typeof f.timeToday === 'function' ? f : null; }
  S.practiceMinutesToday = function () { if (MQ.who.loaded === 'grownup') return MQ.who.minutesToday(); var f = FWt(); if (f) { try { var t = f.timeToday(); return (t.apps && t.apps.music) || 0; } catch (e) { MQ.logError(e); } } return Math.round(((MQ.P.practice.secs || {})[MQ.today()] || 0) / 60); };
  /** this week's music minutes per day (Sun..Sat) from the wallet; older data from the v2.0 counter */
  S.weekMinutes = function (P, ws) {
    var out = {}, f = FWt(), wk = null; try { wk = f && f.timeWeek ? f.timeWeek(0) : null; } catch (e) { wk = null; }
    for (var i = 0; i < 7; i++) { var k = MQ.today(new Date(ws.getFullYear(), ws.getMonth(), ws.getDate() + i)); var fromW = wk && wk.days ? wk.days.filter(function (d) { return d.day === k; })[0] : null; out[k] = (fromW && fromW.apps && fromW.apps.music) || Math.round((((P.practice || {}).secs || {})[k] || 0) / 60); }
    return out;
  };

  // ---------- keep musicQuest.v1 small (the family server caps a key at 300 KB) ----------
  S.SIZE = { keepDays: 60, keepSongs: 60, maxPieceStates: 40, maxSrs: 300, target: 200000 };
  function dayStr(d) { return MQ.today(d); }
  /** recent days stay detailed; older days become monthly totals. Returns P. */
  MQ.compact = function (P, now, opts) {
    now = now || new Date(); opts = opts || {};
    var keep = opts.keepDays || S.SIZE.keepDays, keepSongs = opts.keepSongs || S.SIZE.keepSongs;
    var cutoff = dayStr(new Date(now.getFullYear(), now.getMonth(), now.getDate() - keep));
    var pr = P.practice = P.practice || {};
    ['days', 'secs', 'signoffs', 'pieces', 'months'].forEach(function (k) { if (!pr[k] || typeof pr[k] !== 'object') pr[k] = {}; });
    function agg(d) { var m = d.slice(0, 7); return pr.months[m] || (pr.months[m] = { days: 0, quests: 0, min: 0, signoffs: 0 }); }
    Object.keys(pr.days).forEach(function (d) { if (d < cutoff) { var a = agg(d); a.days++; a.quests += (pr.days[d] && pr.days[d].quests) || 0; delete pr.days[d]; } });
    Object.keys(pr.secs).forEach(function (d) { if (d < cutoff) { agg(d).min += Math.round((pr.secs[d] || 0) / 60); delete pr.secs[d]; } });
    Object.keys(pr.signoffs).forEach(function (d) { if (d < cutoff) { agg(d).signoffs++; delete pr.signoffs[d]; } });
    var months = Object.keys(pr.months).sort(); if (months.length > 60) months.slice(0, months.length - 60).forEach(function (m) { delete pr.months[m]; });
    if (pr.minutes && typeof pr.minutes === 'object' && !Object.keys(pr.minutes).length) delete pr.minutes;
    // practice state of old pieces (no longer assigned and not practiced for 4 months)
    var current = {}; safe(function () { var L = MQ.lessons.load(); (L ? L.pieces : []).forEach(function (p) { current[p.id] = 1; }); });
    var old = dayStr(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 120));
    Object.keys(pr.pieces).forEach(function (id) { var s = pr.pieces[id] || {}; if (!current[id] && (!s.last || s.last < old)) delete pr.pieces[id]; });
    var ids = Object.keys(pr.pieces);
    if (ids.length > S.SIZE.maxPieceStates) ids.sort(function (a, b) { return String(pr.pieces[a].last || '').localeCompare(String(pr.pieces[b].last || '')); }).slice(0, ids.length - S.SIZE.maxPieceStates).forEach(function (id) { delete pr.pieces[id]; });
    // his songs: the newest stay in progress (synced); older ones move to a local archive on this laptop
    if (Array.isArray(P.songs) && P.songs.length > keepSongs) {
      var move = P.songs.slice(0, P.songs.length - keepSongs);
      if (opts.archive !== false) { var arch = MQ.store.get(ARCHIVE, []); if (!Array.isArray(arch)) arch = []; MQ.store.set(ARCHIVE, arch.concat(move).slice(-500)); }
      P.songs = P.songs.slice(-keepSongs);
    }
    // v2: practice-plan days older than the window, and dated once-ids of the wallet-1.1 fallback
    if (P.plan && P.plan.days) Object.keys(P.plan.days).forEach(function (d) { if (d < cutoff) { agg(d).plans = (agg(d).plans || 0) + (P.plan.days[d].finished ? 1 : 0); delete P.plan.days[d]; } });
    if (P.paidR) { var lim = now.getTime() - 30 * 864e5; Object.keys(P.paidR).forEach(function (k) { if (P.paidR[k] < lim) delete P.paidR[k]; }); }
    if (P.paid) Object.keys(P.paid).forEach(function (k) { var m = /:(\d{4}-\d{2}-\d{2})$/.exec(k); if (m && m[1] < cutoff) delete P.paid[k]; });
    if (P.coach) Object.keys(P.coach).forEach(function (id) { if (!current[id]) { var c = P.coach[id] || {}; if (!c.last3 || c.last3 < old) delete P.coach[id]; } });
    var sk = Object.keys(P.srs || {});
    if (sk.length > S.SIZE.maxSrs) sk.sort(function (a, b) { return (P.srs[a].seen || 0) - (P.srs[b].seen || 0) || (P.srs[a].due || 0) - (P.srs[b].due || 0); }).slice(0, sk.length - S.SIZE.maxSrs).forEach(function (k) { delete P.srs[k]; });
    return P;
  };
  MQ.progressSize = function (P) { return JSON.stringify(P || MQ.P).length; };
  /** compact, and compact harder if it is still big; called at start and after quests */
  MQ.keepSmall = function () {
    if (!MQ.P) return 0;
    MQ.compact(MQ.P);
    var n = MQ.progressSize();
    if (n > S.SIZE.target) { MQ.compact(MQ.P, null, { keepDays: 21, keepSongs: 25 }); n = MQ.progressSize(); }
    return n;
  };
  MQ.archivedSongs = function () { var a = MQ.store.get(ARCHIVE, []); return Array.isArray(a) ? a : []; };
})();

/* 18-who.js */
/* Music Quest — who's playing: the kid (default) or the Grown-up (family-wallet 1.4.1 FamilyWallet.player).
   The Grown-up plays its own run (the "@gp" copy of musicQuest.v1, saved on this device only), starts with a placement
   choice, has every unit open and never earns anything. On a grown-up device his run is view-only. The switch itself
   (family PIN on his laptop, one tap back) and the top-bar badge come from the shared module. */
(function () {
  'use strict';
  var MQ = window.MQ, h = MQ.h, WHO = MQ.who;
  function FW() { return window.FamilyWallet || null; }
  function P() { return WHO.api(); }

  /** his nickname as typed on this device (read from his copy, never written) */
  WHO.kidName = function () {
    var n = null;
    try {
      var fs = window.FamilySync, raw = fs && typeof fs.kidValue === 'function' ? fs.kidValue(MQ.progressKey) : null;
      var his = raw ? JSON.parse(raw) : MQ.store.kidGet(MQ.progressKey, null);
      n = his && his.nickname;
    } catch (e) { n = null; }
    return typeof n === 'string' && n.trim() ? n.trim().slice(0, 16) : null;
  };
  WHO.kidLabel = function () { return WHO.kidName() || 'the kid player'; };

  // ---------- the PIN stays shared: his copy holds the app's own PIN (used only when no family PIN is set) ----------
  WHO.pinHash = function () {
    if (WHO.loaded === 'kid' && MQ.P) return MQ.P.settings.pin || null;
    var his = MQ.store.kidGet(MQ.progressKey, null);
    return (his && his.settings && his.settings.pin) || null;
  };
  WHO.setPinHash = function (hash) {
    if (WHO.loaded === 'kid' && MQ.P) { MQ.P.settings.pin = hash; MQ.save(); return; }
    var his = MQ.store.kidGet(MQ.progressKey, null);
    if (!his || typeof his !== 'object') return; // no run of his on this device: nothing to keep a PIN in
    his.settings = his.settings || {}; his.settings.pin = hash;
    MQ.store.kidSet(MQ.progressKey, his);
  };
  /** the switch's PIN check when no family PIN is set: the same PIN the ⚙ pad checks */
  WHO.checkPin = function (pin) { var hp = WHO.pinHash(); return !!(hp && MQ.parent && MQ.parent.hashPin(String(pin)) === hp); };

  // ---------- switching: reload (a preview keeps its memory-only state and re-initializes in place) ----------
  var pending = false;
  WHO.inPlace = function () { return !MQ.storageOK || !!window.MQ_PREVIEW; };
  WHO.PREVIEW_PIN = '2468';
  WHO.switched = function () {
    if (WHO.inPlace()) { MQ.reinit(); return; }
    try { window.location.reload(); } catch (e) { MQ.reinit(); }
  };
  /** the player changed under us (a switch, or his laptop's 30-minute return): freeze saves, then switch at a calm moment */
  WHO.onChanged = function () {
    if (!WHO.changed()) return;
    MQ.staleProgress = true;
    if (MQ.sync && !MQ.sync.calm()) { pending = true; return; }
    pending = false; WHO.switched();
  };
  MQ.on('screen', function () { if (pending || WHO.changed()) WHO.onChanged(); });
  MQ.reinit = function () {
    MQ.staleProgress = false;
    MQ.P = MQ.load();
    if (MQ.v2) MQ.v2.ensure(MQ.P);
    if (MQ.sync && MQ.sync.preBoot) MQ.sync.preBoot();
    MQ.applyLook();
    WHO.banner();
    WHO.startScreen();
  };
  /** first screen for the player now playing */
  WHO.startScreen = function () {
    if (WHO.loaded === 'grownup' && MQ.P.gp && !MQ.P.gp.start) { MQ.go('gpStart', {}, { replace: true }); return; }
    if (WHO.loaded === 'view' && !MQ.P.nickname) MQ.P.nickname = WHO.kidName() || 'Hero'; // in memory only
    if (MQ.P.nickname) MQ.home(); else MQ.go('welcome', {}, { replace: true });
  };
  WHO.boot = function () {
    var f = FW();
    if (f && typeof f.configure === 'function' && P()) { try { f.configure({ checkPin: WHO.checkPin }); } catch (e) { MQ.logError(e); } }
    window.addEventListener('familyplayer:change', function () { WHO.onChanged(); });
    document.addEventListener('visibilitychange', function () { if (!document.hidden && WHO.changed()) WHO.onChanged(); });
    window.addEventListener('focus', function () { if (WHO.changed()) WHO.onChanged(); });
    // the first tap or key after his laptop's 30-minute return: switch before anything counts or saves
    ['pointerdown', 'keydown'].forEach(function (ev) { document.addEventListener(ev, function () { if (WHO.changed()) WHO.onChanged(); }, true); });
    setInterval(function () { if (WHO.changed()) WHO.onChanged(); }, 60000);
    // the single-file preview has no family: a made-up PIN lets a visitor try the switch (memory only, preview only)
    if (WHO.inPlace() && window.MQ_PREVIEW && WHO.loaded === 'kid' && !WHO.pinHash() && MQ.parent) WHO.setPinHash(MQ.parent.hashPin(WHO.PREVIEW_PIN));
    WHO.banner();
  };

  // ---------- view-only banner (his run on a grown-up device) ----------
  WHO.banner = function () {
    var app = document.getElementById('app'), tb = document.getElementById('topbar'); if (!app || !tb) return;
    var b = document.getElementById('whoBanner');
    if (WHO.loaded !== 'view') { if (b) b.remove(); return; }
    if (!b) { b = h('div#whoBanner.who-banner', { role: 'status' }); app.insertBefore(b, tb); }
    var n = WHO.kidName();
    b.textContent = ''; b.appendChild(MQ.ico('eye')); // the icon system, never an emoji font
    b.appendChild(document.createTextNode(' Viewing ' + (n ? n + '\u2019s' : 'his') + ' run · view only'));
  };

  // ---------- the Grown-up's own stats: lessons done (counted by the module) and how far it got ----------
  var counted = null;
  var RESULT = { lessonDone: 1, bossWin: 1, placementDone: 1, questDone: 1, songResult2: 1, planDone: 1, recBelt: 1 };
  function isLesson(spec) { if (spec.name === 'unitDone') { var r = MQ.learn.lastResult; return !!(r && (r.mode === 'check' || r.mode === 'mem' || r.mode === 'review')); } return !!RESULT[spec.name]; }
  MQ.on('screen', function (spec) {
    if (!spec || WHO.loaded !== 'grownup' || !WHO.isGrownup()) return;
    if (isLesson(spec) && counted !== spec.params) { counted = spec.params; var f = FW(); try { if (f && f.finishUnit) f.finishUnit('music', 'Grown-up: ' + spec.name); } catch (e) { MQ.logError(e); } }
    WHO.report();
  });
  var lastReport = '';
  WHO.mastery = function () {
    var LN = MQ.learn, c = LN.counts(), Pp = MQ.P || {};
    var U = (Pp.learn && Pp.learn.units) || {}, passedHere = Object.keys(U).filter(function (k) { return U[k] && U[k].graduated && !U[k].testedOut; }).length; // tested-out units are not lessons done
    var lessons = passedHere + Object.keys((Pp.path || {}).lessons || {}).filter(function (k) { return Pp.path.lessons[k] && Pp.path.lessons[k].done; }).length +
      Object.keys(Pp.songs2 || {}).filter(function (k) { return (Pp.songs2[k] || {}).bestStars > 0; }).length;
    return { mastered: c.passed, learning: c.learning, of: LN.lane('read').length + LN.lane('count').length, lessons: lessons };
  };
  WHO.report = function () {
    var p = P(); if (!p || !WHO.isGrownup() || WHO.loaded !== 'grownup') return false;
    var m = WHO.mastery(), sig = JSON.stringify(m);
    if (sig === lastReport) return false;
    lastReport = sig;
    try { return p.reportMastery('music', m); } catch (e) { MQ.logError(e); return false; }
  };
  WHO.minutesToday = function () { var p = P(); try { var s = p ? p.stats() : null; return s ? ((s.today.apps || {}).music || {}).minutes || 0 : 0; } catch (e) { return 0; } };
  WHO.minutesWeek = function () { var p = P(); try { return p ? p.stats().week.minutes || 0 : 0; } catch (e) { return 0; } };

  // ---------- one PIN entry: the PIN he just typed to open the grown-ups corner (memory only, never stored) ----------
  // For 2 minutes after the corner opened with the PIN in this tab, "Grown-up player" switches with that PIN; after
  // that (and on every other path) the module's own PIN sheet asks again.
  var held = null, heldAt = 0, heldTimer = 0, HOLD_MS = 120000;
  WHO.holdPin = function (pin) { held = String(pin || ''); heldAt = Date.now(); clearTimeout(heldTimer); heldTimer = setTimeout(WHO.dropPin, HOLD_MS); };
  WHO.dropPin = function () { held = null; heldAt = 0; clearTimeout(heldTimer); };
  WHO.freshPin = function () { return held && Date.now() - heldAt <= HOLD_MS ? held : null; };

  // ---------- "Who's playing?" (the grown-ups corner) ----------
  WHO.card = function () {
    var f = FW(), p = P();
    var card = h('div.whocard', { 'data-key': 'whocard' });
    if (!f || !p || typeof f.mountPlayerSwitch !== 'function') return null;
    var m = WHO.mode();
    var now = m === 'grownup' ? '👤 Grown-up' : m === 'view' ? '👁 ' + WHO.kidLabel() + ' (view only)' : '🧒 ' + WHO.kidLabel();
    card.appendChild(h('h2.whotitle', 'Who\u2019s playing?'));
    card.appendChild(h('p.whonow', ['Now: ', h('b', now)]));
    var row = h('div.whorow');
    var sw = h('span.whoswitch');
    var mount = null;
    try { mount = f.mountPlayerSwitch(sw, { kidLabel: WHO.kidLabel(), onSwitch: function () { WHO.onChanged(); } }); } catch (e) { MQ.logError(e); }
    // the corner was just unlocked with the PIN: switch with it (no second PIN); otherwise the module's sheet asks
    sw.addEventListener('click', function (e) {
      var pin = WHO.freshPin();
      if (!pin || WHO.mode() !== 'kid' || !(p.needsPin && p.needsPin())) return;
      e.preventDefault(); e.stopPropagation();
      WHO.dropPin();
      p.set('grownup', { pin: pin }).then(function (r) { if (r && r.ok) WHO.onChanged(); else if (mount && mount.openPin) mount.openPin(); }, function () { if (mount && mount.openPin) mount.openPin(); });
    }, true);
    row.appendChild(sw);
    if (m === 'grownup') row.appendChild(h('button.btn', { 'data-key': 'gpstats', onclick: function () { try { f.openPlayerStats({ kidLabel: WHO.kidLabel(), onSwitch: function () { WHO.onChanged(); } }); } catch (e) { MQ.logError(e); } } }, '📊 My stats'));
    card.appendChild(row);
    if (m === 'grownup') {
      var mm = WHO.mastery();
      card.appendChild(h('p.whostats', '⏱ ' + MQ.plural(WHO.minutesToday(), 'minute') + ' today · 🎓 ' + MQ.plural(mm.lessons, 'lesson') + ' done · ' + mm.mastered + ' of ' + mm.of + ' units learned'));
    }
    if (window.MQ_PREVIEW) card.appendChild(h('p.whonote', 'Preview PIN: ' + WHO.PREVIEW_PIN));
    card.appendChild(h('p.whonote', m === 'view' ? 'This is a grown-up device: the kid’s run is view only here.' : 'Grown-up progress is saved on this device only. It never earns rewards or changes your child’s run.'));
    return card;
  };

  // ---------- his Treasure room and Market are his: the Grown-up sees its own stats instead ----------
  ['treasure', 'market'].forEach(function (n) {
    var orig = MQ.screens[n]; if (!orig) return;
    MQ.screens[n] = function (p) {
      if (WHO.loaded !== 'grownup') return orig(p);
      var el = h('div.card.center', [h('h1.title', n === 'market' ? '🛒 Market' : '💎 Treasure room'), h('p.say', 'The Treasure room and Market belong to ' + WHO.kidLabel() + '\u2019s run.'), WHO.card()]);
      return { el: el, title: n === 'market' ? 'Market' : 'Treasure', bg: 'hillhaven', music: null, learning: false };
    };
  });

  // ---------- the Grown-up's first start: where to begin (everything stays open either way) ----------
  MQ.screens.gpStart = function () {
    var LN = MQ.learn, order = LN.order();
    function start(level) {
      var n = level === 'middle' ? Math.round(order.length / 3) : level === 'advanced' ? Math.round(order.length * 2 / 3) : 0;
      var at = new Date().toISOString();
      order.slice(0, n).forEach(function (u) { var w = LN.stw(u.id); if (!w.graduated) { w.graduated = at; w.mastered = at; w.testedOut = true; } });
      MQ.P.gp = { start: level, at: at };
      MQ.save(); WHO.report();
      MQ.audio.sfx('select');
      if (level === 'check') MQ.go('placementAsk', {}, { replace: true }); else MQ.home();
    }
    var el = h('div.card.center.gpstart', [
      h('h1.title', '👤 Grown-up player'),
      h('p.say', 'Your own run. It earns no rewards and never changes ' + WHO.kidLabel() + '\u2019s.'),
      h('p.say', 'Where do you want to start? Every unit stays open.'),
      h('div.menu', [
        h('button.btn.big.primary', { 'data-key': 'gp-beginner', onclick: function () { start('beginner'); } }, '🌱 From the beginning'),
        h('button.btn.big', { 'data-key': 'gp-middle', onclick: function () { start('middle'); } }, '🎵 Skip ahead: middle units'),
        h('button.btn.big', { 'data-key': 'gp-advanced', onclick: function () { start('advanced'); } }, '🎼 Skip ahead: advanced units'),
        h('button.btn.big', { 'data-key': 'gp-check', onclick: function () { start('check'); } }, '🦉 Check my level'),
      ]),
    ]);
    return { el: el, title: 'Grown-up player', bg: 'hillhaven', music: 'village', learning: false };
  };
})();

/* 29-icons.js */
/* Music Quest v2 — SVG icons. Every emoji the app shows in its own screens is swapped for a small inline SVG icon
   (currentColor), so titles, buttons, chips and feedback look the same in every browser, with or without an emoji font. */
(function () {
  'use strict';
  var MQ = window.MQ;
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
    person: '<circle ' + S + ' cx="12" cy="8" r="4"/><path ' + S + ' d="M4 20.5c1.5-4 4.5-6 8-6s6.5 2 8 6"/>',
    child: '<circle ' + S + ' cx="12" cy="9.5" r="5"/><path ' + S + ' d="M10 12.2c1.1.9 2.9.9 4 0M5 21c1.3-2.8 3.9-4.2 7-4.2s5.7 1.4 7 4.2"/><circle ' + F + ' cx="10" cy="9" r=".9"/><circle ' + F + ' cx="14" cy="9" r=".9"/>',
    chart: '<path ' + S + ' d="M3 20.5h18M6 20.5v-7M11 20.5V5M16 20.5v-10"/>',
    sprout: '<path ' + S + ' d="M12 21v-9M12 12c0-4 3-7 8-7 0 4-3 7-8 7zM12 14.5c0-3-2.5-5.5-7-5.5 0 3 2.5 5.5 7 5.5z"/>',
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
    '👤': 'person', '🧒': 'child', '👁': 'eye', '📊': 'chart', '🌱': 'sprout', // v2.2 who's playing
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
      if (p.closest && (p.closest('svg') || p.closest('.fw-root') || p.closest('.tb-wallet') || p.closest('textarea') || p.closest('[data-noico]'))) continue;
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
  function schedule() { if (pending) return; pending = true; (window.requestAnimationFrame || setTimeout)(function () { pending = false; convert(document.getElementById('screen')); Array.prototype.forEach.call(document.querySelectorAll('.modal, .findtoast, .toast'), convert); }); }
  MQ.iconsStart = function () {
    schedule();
    try { new MutationObserver(schedule).observe(document.body, { childList: true, subtree: true, characterData: true }); } catch (e) {}
  };
})();

/* 30-v2data.js */
/* Music Quest v2 — progress model (inside musicQuest.v1, migrated in memory), once-only rewards (no farming),
   and the song library. */
(function () {
  'use strict';
  var MQ = window.MQ;
  var V = (MQ.v2 = {});
  /** add the v2 parts to his progress. In memory only: they are saved with his next real action. */
  V.ensure = function (P) {
    P = P || MQ.P; if (!P) return P;
    if (!P.learn || typeof P.learn !== 'object') P.learn = { units: {} };
    if (!P.learn.units || typeof P.learn.units !== 'object') P.learn.units = {};
    if (!P.songs2 || typeof P.songs2 !== 'object') P.songs2 = {};
    if (!P.plan || typeof P.plan !== 'object') P.plan = { days: {} };
    if (!P.plan.days || typeof P.plan.days !== 'object') P.plan.days = {};
    if (!P.coach || typeof P.coach !== 'object') P.coach = {};
    if (!P.paid || typeof P.paid !== 'object') P.paid = {};
    if (!P.paidR || typeof P.paidR !== 'object') P.paidR = {};
    if (!P.settings.inst) P.settings.inst = 'piano';
    P.v = 2;
    return P;
  };
  V.today = function () { return MQ.today(); };

  // ---------- rewards: once per thing learned (family-wallet 1.2: earnOnce / gemcoinsOnce; 1.1: same rule kept here) ----------
  function FW() { return window.FamilyWallet || null; }
  V.log = [];
  /** shards once per onceId (e.g. 'unit:staff:pass', 'song:ode_to_joy:stars2', 'check:staff:d3') */
  V.earnOnce = function (onceId, shards, label) {
    var f = FW(), out = { paid: 0, banked: 0, reason: null };
    if ((MQ.flags && MQ.flags.TOKENS_ONLY)) { out.reason = 'tokens-only'; V.log.push({ kind: 'once', id: onceId, shards: shards, out: out, at: Date.now() }); return out; } // v2.3: tokens only (from learning time)
    if (!f || !shards) return out;
    if (typeof f.earnOnce === 'function') {
      try { out = f.earnOnce('music', onceId, shards, label) || out; } catch (e) { MQ.logError(e); }
    } else {
      if (MQ.P.paid[onceId]) out = { paid: 0, banked: 0, reason: 'repeat' };
      else {
        MQ.P.paid[onceId] = new Date().toISOString(); MQ.save();
        try { var r = f.earn('music', 'progress', shards, label, { tag: 'once', ref: onceId }); out = { paid: (r && r.granted) || 0, banked: 0, reason: null }; } catch (e) { MQ.logError(e); }
      }
    }
    V.log.push({ kind: 'once', id: onceId, shards: shards, out: out, at: Date.now() });
    MQ.wallet.log.push({ kind: 'once', data: { id: onceId, paid: out.paid, reason: out.reason }, at: Date.now() });
    MQ.emit('wallet', { kind: 'once', id: onceId, out: out });
    return out;
  };
  /** gemcoins for the first correct answer per item within 30 days */
  V.gemcoinsOnce = function (itemId, gemcoins, label) {
    if ((MQ.flags && MQ.flags.TOKENS_ONLY)) { MQ.wallet.log.push({ kind: 'gemcoinsOnce', data: { id: itemId, got: 0, reason: 'tokens-only' }, at: Date.now() }); return 0; } // v2.3: tokens only
    var f = FW(); if (!f || !gemcoins) return 0;
    var got = 0;
    if (typeof f.gemcoinsOnce === 'function') { try { got = f.gemcoinsOnce('music', itemId, gemcoins, label) || 0; } catch (e) { MQ.logError(e); } }
    else {
      var R = MQ.P.paidR, now = Date.now();
      if (!(R[itemId] && now - R[itemId] < 30 * 864e5)) {
        R[itemId] = now;
        var ks = Object.keys(R); if (ks.length > 600) ks.sort(function (a, b) { return R[a] - R[b]; }).slice(0, ks.length - 600).forEach(function (k) { delete R[k]; });
        try { got = f.earnGemcoins('music', gemcoins, label, { tag: 'once' }) || 0; } catch (e) { MQ.logError(e); }
      }
    }
    MQ.wallet.log.push({ kind: 'gemcoinsOnce', data: { id: itemId, got: got }, at: Date.now() });
    return got;
  };
  var STAR = 'M12 2.2l2.9 6.3 6.9.7-5.2 4.6 1.5 6.8L12 17.1 5.9 20.6l1.5-6.8L2.2 9.2l6.9-.7z';
  /** n of 3 stars as SVG (works without any special font) */
  V.stars = function (n, size) {
    var d = document.createElement('span'); d.className = 'svgstars'; d.setAttribute('aria-label', n + ' of 3 stars');
    d.innerHTML = [1, 2, 3].map(function (i) { return '<svg viewBox="0 0 24 24" width="' + (size || 56) + '" height="' + (size || 56) + '" class="sv' + (i <= n ? ' on' : '') + '"><path d="' + STAR + '"/></svg>'; }).join('');
    return d;
  };
  /** '1 minute', '2 minutes' */
  V.plural = function (n, word, many) { return n + ' ' + (n === 1 ? word : (many || word + 's')); };
  MQ.plural = V.plural;
  V.paidBefore = function (onceId) { return !!(MQ.P.paid && MQ.P.paid[onceId]); };

  // ---------- the song library ----------
  V.songs = function () { return (window.MQ_SONGS2 || []).slice(); };
  V.song = function (id) { var a = V.songs(); for (var i = 0; i < a.length; i++) if (a[i].id === id) return a[i]; return null; };
  V.byInstrument = function (inst) { return V.songs().filter(function (s) { return (s.instrument || 'piano') === inst; }); };
  function norm(s) { return String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(); }
  V.matchTitle = function (title) {
    var t = norm(title); if (!t) return null;
    var best = null;
    V.songs().forEach(function (s) { var n = norm(s.title); if (n && (t === n || t.indexOf(n) >= 0 || n.indexOf(t) >= 0) && (s.instrument || 'piano') === 'piano') best = best || s; });
    return best;
  };
  // recorder belts: each belt test is a graded recorder song
  V.BELT_SONGS = { white: 'hot_cross_buns', yellow: 'merrily', orange: 'au_clair_rec', green: 'lightly_row_rec', purple: 'ode_to_joy_rec', blue: 'jingle_bells_rec', red: 'saints_rec' };
  V.beltForSong = function (id) { for (var b in V.BELT_SONGS) if (V.BELT_SONGS[b] === id) return MQ.recorder.belt(b); return null; };
  V.songState = function (id) { var s = MQ.P.songs2[id]; if (!s) s = MQ.P.songs2[id] = { best: 0, steps: {}, runs: 0 }; if (!s.steps) s.steps = {}; return s; };
})();

/* 31-score.js */
/* Music Quest v2 — the score engraver: songs on a grand staff (or one staff), measures in systems,
   right and left hand aligned by beat, beams, ties, accidentals against the key signature, finger numbers,
   measure numbers, a colored replay strip and a cursor. Every note is a <g class="nt" data-h data-i> so the
   player and the grader can color it without redrawing. */
(function () {
  'use strict';
  var MQ = window.MQ, T = MQ.theory, N = MQ.notation;
  var GAP = 10, INK = '#1b1a17';
  var TOP = { treble: 38, bass: 26 }, MID = { treble: 34, bass: 22 };
  var GL = N.GL;
  function esc(s) { return MQ.esc(s); }
  function glyph(x, y, g, size, cls) { return '<text class="' + (cls || 'st') + '" x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" font-size="' + size + '" text-anchor="middle" font-family="Noto Music, MQMusic, serif">' + g + '</text>'; }
  function line(x1, y1, x2, y2, w, cls) { return '<line class="' + (cls || 'st') + '" x1="' + x1.toFixed(1) + '" y1="' + y1.toFixed(1) + '" x2="' + x2.toFixed(1) + '" y2="' + y2.toFixed(1) + '" stroke-width="' + (w || 1.3) + '" stroke-linecap="round"/>'; }
  function txt(x, y, s, size, cls, anchor) { return '<text class="' + (cls || 'lbl') + '" x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" font-size="' + size + '" text-anchor="' + (anchor || 'middle') + '">' + esc(s) + '</text>'; }
  var KEY_POS = N.KEY_POS;

  /**
   * N.score(song, opts) -> {svg, layout}
   * opts: {width (viewBox units, default 1000), perSystem (measures per line), hands: ['rh','lh'], clef: 'grand'|'treble'|'bass',
   *        fingers: bool, numbers: bool, strip: bool, fromMeasure, toMeasure, maxSystems}
   */
  N.score = function (song, opts) {
    opts = opts || {};
    var prep = MQ.grade.prepare(song);
    var W = opts.width || 1000, per = opts.perSystem || 4;
    var hasLH = !!prep.hands.lh && opts.clef !== 'treble';
    var clef = opts.clef || (hasLH ? 'grand' : (song.clef === 'bass' ? 'bass' : 'treble'));
    var grand = clef === 'grand';
    var key = T.key(song.key || 'C major'), nAcc = Math.abs(key.acc), sharpKey = key.acc > 0;
    var keyAccOf = {}; key.sharps.forEach(function (l) { keyAccOf[l] = 1; }); key.flats.forEach(function (l) { keyAccOf[l] = -1; });
    var m0 = opts.fromMeasure || 0, m1 = opts.toMeasure != null ? opts.toMeasure : prep.nMeasures - 1;
    var measures = []; for (var mm = m0; mm <= m1; mm++) measures.push(mm);
    var systems = []; for (var s0 = 0; s0 < measures.length; s0 += per) systems.push(measures.slice(s0, s0 + per));
    if (opts.maxSystems) systems = systems.slice(0, opts.maxSystems);
    var fingers = {}; if (opts.fingers !== false && song.rhFingers) { var fi = 0; song.rhFingers.split(/\s+/).forEach(function (t) { if (t !== '|') { fingers[fi] = t; fi++; } }); }
    // geometry
    var stripH = opts.strip === false ? 0 : 14;
    var padTop = 34 + stripH, staffH = 4 * GAP, between = grand ? 62 : 0, padBot = 44 + (grand ? stripH : 0);
    var sysH = padTop + staffH + (grand ? between + staffH : 0) + padBot;
    var parts = [], layout = { pos: { rh: {}, lh: {} }, systems: [], measures: {}, width: W, sysH: sysH, prep: prep, clef: clef };
    var beatsPer = prep.beatsPer;
    systems.forEach(function (sysMeasures, si) {
      var top = si * sysH, y0 = top + padTop, y1 = grand ? y0 + staffH + between : y0;
      var staffY = { treble: y0, bass: grand ? y1 : (clef === 'bass' ? y0 : null) };
      var lastY = grand ? y1 + staffH : y0 + staffH;
      layout.systems.push({ top: top, y0: y0, y1: y1, bottom: top + sysH, measures: sysMeasures });
      var left = 8, right = W - 6;
      // staff lines
      var staves = grand ? [y0, y1] : [y0];
      staves.forEach(function (sy) { for (var l = 0; l < 5; l++) parts.push(line(left, sy + l * GAP, right, sy + l * GAP, 1.2, 'sl')); });
      if (grand) { parts.push(line(left, y0, left, lastY, 2.2)); parts.push('<path class="st" d="M' + (left - 4) + ' ' + y0 + ' q -9 ' + ((lastY - y0) / 4) + ' 0 ' + ((lastY - y0) / 2) + ' q 9 ' + ((lastY - y0) / 4) + ' 0 ' + ((lastY - y0) / 2) + '" fill="none" stroke-width="2.4"/>'); }
      // clefs, key signature, time signature
      var x = left + 6;
      var clefs = grand ? [['treble', y0], ['bass', y1]] : [[clef === 'bass' ? 'bass' : 'treble', y0]];
      clefs.forEach(function (c) { parts.push(c[0] === 'treble' ? glyph(x + 14, c[1] + GAP * 3, GL.gclef, GAP * 4.1) : glyph(x + 13, c[1] + GAP, GL.fclef, GAP * 4.1)); });
      x += 34;
      if (nAcc) {
        clefs.forEach(function (c) {
          var pos = KEY_POS[c[0]][sharpKey ? 'sharps' : 'flats'];
          for (var k = 0; k < nAcc; k++) parts.push(glyph(x + k * 10, c[1] + (TOP[c[0]] - pos[k]) * GAP / 2 + GAP * (sharpKey ? 0.45 : 0.3), sharpKey ? GL.sharp : GL.flat, GAP * 2.6));
        });
        x += nAcc * 10 + 6;
      }
      if (si === 0) {
        var tsp = String(song.ts || '4/4').split('/');
        clefs.forEach(function (c) { parts.push(txt(x + 9, c[1] + GAP * 1.85, tsp[0], GAP * 2.4, 'ts')); parts.push(txt(x + 9, c[1] + GAP * 3.85, tsp[1], GAP * 2.4, 'ts')); });
        x += 26;
      }
      var mw = (right - x) / per;
      sysMeasures.forEach(function (m, k) {
        var mx = x + k * mw;
        var len = (m === 0 && prep.pickup) ? prep.pickup : beatsPer;
        var off = (m === 0 && prep.pickup) ? beatsPer - prep.pickup : 0;
        var mwEff = (m === 0 && prep.pickup) ? mw * Math.max(0.45, len / beatsPer) : mw;
        layout.measures[m] = { sys: si, x: mx, w: mw, top: top, y0: y0, y1: lastY };
        parts.push('<rect class="mhl" data-m="' + m + '" x="' + mx.toFixed(1) + '" y="' + (y0 - 8) + '" width="' + mw.toFixed(1) + '" height="' + (lastY - y0 + 16) + '" rx="6"/>');
        if (k === 0 && opts.numbers !== false && (m > 0 || !prep.pickup)) parts.push(txt(mx + 4, y0 - 12 - stripH, String(prep.pickup ? m : m + 1), 13, 'mn', 'start'));
        // bar line at the end of the measure
        var bx = mx + mw;
        if (m === prep.nMeasures - 1) { parts.push(line(bx - 6, y0, bx - 6, lastY, 1.3)); parts.push('<rect class="stf" x="' + (bx - 3.5) + '" y="' + y0 + '" width="3.5" height="' + (lastY - y0) + '"/>'); }
        else parts.push(line(bx, y0, bx, lastY, 1.3));
        layout.measures[m].xOf = function (inM) { return mx + 16 + ((inM - off) / len) * (mw - 30) * (mwEff / mw) + (mw - mwEff) * 0; };
      });
      // notes of both hands
      ['rh', 'lh'].forEach(function (h) {
        var H = prep.hands[h]; if (!H) return;
        if (h === 'lh' && !grand && clef !== 'bass') return;
        if (h === 'rh' && clef === 'bass') return;
        var staff = grand ? (h === 'rh' ? 'treble' : 'bass') : (clef === 'bass' ? 'bass' : 'treble');
        var sy = staff === 'treble' ? y0 : (grand ? y1 : y0);
        var evs = H.events.filter(function (e) { return sysMeasures.indexOf(e.measure) >= 0; });
        drawHand(parts, evs, h, staff, sy, layout, keyAccOf, fingers, opts, beatsPer, stripH, grand);
      });
    });
    var height = systems.length * sysH;
    var svg = '<svg class="score' + (opts.cls ? ' ' + opts.cls : '') + '" viewBox="0 0 ' + W + ' ' + height + '" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="' + esc(song.title || 'music') + '" preserveAspectRatio="xMidYMin meet">' + parts.join('') + '</svg>';
    layout.height = height;
    return { svg: svg, layout: layout };
  };

  function yOf(step, staff, sy) { return sy + (TOP[staff] - step) * GAP / 2; }
  function head(x, y, hollow, whole) {
    if (whole) return '<ellipse class="hh" cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" rx="7.6" ry="4.8" stroke-width="2.4"/>';
    return '<ellipse class="' + (hollow ? 'hh' : 'hd') + '" cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" rx="6.6" ry="4.7" transform="rotate(-22 ' + x.toFixed(1) + ' ' + y.toFixed(1) + ')" stroke-width="' + (hollow ? 2.2 : 1) + '"/>';
  }
  function restGlyph(d) { return d >= 4 ? GL.rw : d >= 2 ? GL.rh : d >= 1 ? GL.rq : d >= 0.5 ? GL.re : GL.rs; }
  function drawHand(parts, evs, h, staff, sy, layout, keyAccOf, fingers, opts, beatsPer, stripH, grand) {
    var accState = {}, curMeasure = -1;
    var info = [];
    evs.forEach(function (e) {
      if (e.measure !== curMeasure) { accState = {}; curMeasure = e.measure; }
      var M = layout.measures[e.measure], x = M.xOf(e.inMeasure);
      layout.pos[h][e.i] = { x: x, sys: M.sys, measure: e.measure, w: Math.max(8, (M.w - 30) * e.d / beatsPer - 4) };
      var g = ['<g class="nt' + (e.rest ? ' rest' : '') + '" data-h="' + h + '" data-i="' + e.i + '">'];
      if (e.rest) {
        var ry = sy + GAP * 2 + GAP;
        if (e.d >= 4) ry = sy + GAP * 1 + 1; else if (e.d >= 2) ry = sy + GAP * 2 + 1;
        g.push(glyph(x, ry + (e.d >= 2 ? 0 : 0), restGlyph(e.d), GAP * 4));
        if ([3, 1.5, 0.75].indexOf(e.d) >= 0) g.push('<circle class="stf" cx="' + (x + 10) + '" cy="' + (sy + GAP * 1.5) + '" r="2"/>');
        g.push('</g>'); parts.push(g.join('')); info.push(null); return;
      }
      var names = Array.isArray(e.n) ? e.n : [e.n];
      var heads = [];
      names.forEach(function (nm) {
        var sp = T.spell(nm), y = yOf(sp.step, staff, sy);
        // ledger lines
        var topS = TOP[staff], botS = topS - 8;
        for (var s = topS + 2; s <= sp.step; s += 2) g.push(line(x - 11, yOf(s, staff, sy), x + 11, yOf(s, staff, sy), 1.5));
        for (var s2 = botS - 2; s2 >= sp.step; s2 -= 2) g.push(line(x - 11, yOf(s2, staff, sy), x + 11, yOf(s2, staff, sy), 1.5));
        // accidental against the key signature and earlier notes in the measure
        var stepKey = sp.letter + sp.oct, want = sp.acc, cur = accState[stepKey] != null ? accState[stepKey] : (keyAccOf[sp.letter] || 0);
        if (want !== cur && !e.cont) { g.push(glyph(x - 15, y + 4, want === 1 ? GL.sharp : want === -1 ? GL.flat : GL.natural, GAP * 2.4)); accState[stepKey] = want; }
        heads.push({ y: y, step: sp.step });
        g.push(head(x, y, e.d >= 2, e.d >= 4));
        if ([3, 1.5, 0.75].indexOf(e.d) >= 0) { var dy = sp.step % 2 === 0 ? -GAP / 2 : 0; g.push('<circle class="stf" cx="' + (x + 11) + '" cy="' + (y + dy) + '" r="2"/>'); }
      });
      var ys = heads.map(function (q) { return q.y; }), hi = Math.min.apply(null, ys), lo = Math.max.apply(null, ys);
      var avgStep = heads.reduce(function (a, q) { return a + q.step; }, 0) / heads.length;
      var up = avgStep < MID[staff];
      var st = null;
      if (e.d < 4) { st = { x: up ? x + 5.8 : x - 5.8, y1: up ? lo : hi, y2: up ? hi - 34 : lo + 34, up: up }; }
      if (e.stac) g.push('<circle class="stf" cx="' + x + '" cy="' + (up ? lo + 10 : hi - 10) + '" r="2.2"/>');
      if (h === 'rh' && fingers[e.i] && !e.cont) g.push(txt(x, Math.min(hi, sy) - (up ? 40 : 10) < sy - 30 ? Math.min(hi - 40, sy - 6) : Math.min(hi, sy) - 8, fingers[e.i], 12, 'fg'));
      g.push('</g>');
      parts.push(g.join(''));
      info.push({ e: e, x: x, st: st, heads: heads });
      // replay strip cell
      if (opts.strip !== false && !e.cont) {
        var cy = h === 'rh' || !grand ? sy - 12 - stripH : sy + 4 * GAP + 30;
        parts.push('<rect class="sc" data-h="' + h + '" data-i="' + e.i + '" x="' + (x - 6).toFixed(1) + '" y="' + cy.toFixed(1) + '" width="' + layout.pos[h][e.i].w.toFixed(1) + '" height="' + (stripH - 4) + '" rx="3"/>');
      }
    });
    // beams (eighths/sixteenths inside one beat; 6/8: inside a dotted quarter), stems, flags
    var groupLen = beatsPer === 3 && false ? 1.5 : 1;
    var groups = [], cur = [];
    info.forEach(function (it) {
      if (!it || !it.st || it.e.d >= 1) { if (cur.length > 1) groups.push(cur); cur = []; return; }
      var gi = it.e.measure * 100 + Math.floor(it.e.inMeasure / groupLen + 1e-6);
      if (cur.length && cur[0].gi === gi) cur.push(it); else { if (cur.length > 1) groups.push(cur); cur = [it]; }
      it.gi = gi;
    });
    if (cur.length > 1) groups.push(cur);
    var beamed = {};
    groups.forEach(function (gr) {
      var upVotes = gr.filter(function (it) { return it.st.up; }).length, up = upVotes * 2 >= gr.length;
      gr.forEach(function (it) { it.st.up = up; it.st.x = up ? it.x + 5.8 : it.x - 5.8; it.st.y1 = up ? Math.max.apply(null, it.heads.map(function (q) { return q.y; })) : Math.min.apply(null, it.heads.map(function (q) { return q.y; })); });
      var ends = gr.map(function (it) { return up ? Math.min.apply(null, it.heads.map(function (q) { return q.y; })) - 32 : Math.max.apply(null, it.heads.map(function (q) { return q.y; })) + 32; });
      var yb = up ? Math.min.apply(null, ends) : Math.max.apply(null, ends);
      gr.forEach(function (it) { it.st.y2 = yb; beamed[it.e.i] = true; });
      var x1 = gr[0].st.x, x2 = gr[gr.length - 1].st.x, bw = 5;
      parts.push('<rect class="stf" x="' + (x1 - 0.7).toFixed(1) + '" y="' + (up ? yb : yb - bw).toFixed(1) + '" width="' + (x2 - x1 + 1.4).toFixed(1) + '" height="' + bw + '"/>');
      for (var k = 0; k < gr.length; k++) if (gr[k].e.d <= 0.25) {
        var a = gr[k].st.x, b = gr[k + 1] && gr[k + 1].e.d <= 0.25 ? gr[k + 1].st.x : (k > 0 ? a - 9 : a + 9);
        if (k > 0 && gr[k - 1].e.d <= 0.25 && !(gr[k + 1] && gr[k + 1].e.d <= 0.25)) continue;
        parts.push('<rect class="stf" x="' + Math.min(a, b).toFixed(1) + '" y="' + (up ? yb + 8 : yb - 13).toFixed(1) + '" width="' + Math.abs(b - a).toFixed(1) + '" height="' + bw + '"/>');
      }
    });
    info.forEach(function (it) {
      if (!it || !it.st) return;
      var s = it.st, e = it.e;
      parts.push('<g class="nt" data-h="' + h + '" data-i="' + e.i + '">' + line(s.x, s.y1, s.x, s.y2, 1.6) + (!beamed[e.i] && e.d < 1 ? flag(s, e.d) : '') + '</g>');
    });
    // ties
    for (var k = 1; k < info.length; k++) {
      var a = info[k - 1], b = info[k];
      if (!a || !b || !a.e.tie || !b.e.cont) continue;
      var y = a.heads[0].y, dir = a.st && a.st.up ? 1 : -1, xa = a.x + 6, xb = b.x - 6;
      if (b.x < a.x) xb = xa + 22;
      parts.push('<path class="tie" d="M' + xa.toFixed(1) + ' ' + (y + dir * 6).toFixed(1) + ' Q ' + ((xa + xb) / 2).toFixed(1) + ' ' + (y + dir * 15).toFixed(1) + ' ' + xb.toFixed(1) + ' ' + (y + dir * 6).toFixed(1) + '" fill="none" stroke-width="1.6"/>');
    }
  }
  function flag(s, d) {
    var dir = s.up ? 1 : -1, fx = s.x, fy = s.y2;
    var one = function (oy) { return '<path class="stf" d="M' + fx + ' ' + (fy + oy) + ' c 2 ' + dir * 11 + ' 14 ' + dir * 13 + ' 9 ' + dir * 28 + ' c 2.5 ' + (-dir) * 12 + ' -5 ' + (-dir) * 16 + ' -9 ' + (-dir) * 19 + 'z"/>'; };
    return one(0) + (d <= 0.25 ? one(dir * 9) : '');
  }

  /** mark notes with a state class: ok, early, late, wrong, missed, cur, next, hint */
  N.mark = function (root, h, i, cls, on) {
    if (!root) return;
    var sel = '.nt[data-h="' + h + '"][data-i="' + i + '"], .sc[data-h="' + h + '"][data-i="' + i + '"]';
    Array.prototype.forEach.call(root.querySelectorAll(sel), function (el) { if (on === false) el.classList.remove(cls); else el.classList.add(cls); });
  };
  N.clearMarks = function (root, list) {
    if (!root) return;
    (list || ['ok', 'early', 'late', 'wrong', 'missed', 'cur', 'next', 'hint', 'abit']).forEach(function (c) { Array.prototype.forEach.call(root.querySelectorAll('.' + c), function (el) { if (el.classList.contains('nt') || el.classList.contains('sc') || el.classList.contains('mhl')) el.classList.remove(c); }); });
  };
})();

/* 32-grade.js */
/* Music Quest v2 — grading (pure functions, also loaded by the Node tests):
   song preparation, alignment of what he played against the score, kind and specific feedback,
   and the microphone note tracker (YIN pitch + energy onsets) used for recorder or one piano line. */
(function (root) {
  'use strict';
  var G = {};
  function T() { return root.MQ.theory; }
  function D() { return root.MQ.dsp; }
  function mf(m) { return 440 * Math.pow(2, (m - 69) / 12); }
  function median(a) { if (!a.length) return 0; var s = a.slice().sort(function (x, y) { return x - y; }); var k = Math.floor(s.length / 2); return s.length % 2 ? s[k] : (s[k - 1] + s[k]) / 2; }
  G.median = median;

  // ---------- song preparation ----------
  /** events with beat positions per hand; ties make the next same-pitch note a continuation (no new key press) */
  G.prepare = function (song) {
    var t = T(), beatsPer = t.tsBeats(song.ts || '4/4'), pickup = +song.pickup || 0, hands = {};
    ['rh', 'lh'].forEach(function (h) {
      var str = song[h]; if (!str) return;
      var ev = t.parse(str), out = [], beat = 0, meas = 0, mStart = 0;
      ev.forEach(function (e, i) {
        var inM = beat - mStart + (meas === 0 && pickup ? beatsPer - pickup : 0);
        out.push({ hand: h, i: i, n: e.n, m: e.m, d: e.d, start: beat, measure: meas, inMeasure: inM, rest: e.m == null, tie: !!e.tie, stac: !!e.stac, code: e.code, chord: Array.isArray(e.m) });
        beat += e.d;
        if (e.bar) { meas++; mStart = beat; }
      });
      for (var k = 1; k < out.length; k++) if (out[k - 1].tie && !out[k].rest && JSON.stringify(out[k - 1].m) === JSON.stringify(out[k].m)) out[k].cont = true;
      hands[h] = { events: out, beats: beat, measures: meas + 1 };
    });
    var nM = Math.max(hands.rh ? hands.rh.measures : 0, hands.lh ? hands.lh.measures : 0);
    var total = Math.max(hands.rh ? hands.rh.beats : 0, hands.lh ? hands.lh.beats : 0);
    var ms = []; for (var m = 0; m < nM; m++) ms.push(m === 0 ? 0 : (pickup || beatsPer) + (m - 1) * beatsPer);
    return { song: song, beatsPer: beatsPer, pickup: pickup, hands: hands, nMeasures: nM, totalBeats: total, measureStart: ms };
  };
  /** the notes to grade, in time order (one item per key for chords; the mic grades single notes only) */
  G.expected = function (prep, o) {
    o = o || {};
    var out = [];
    (o.hands || ['rh', 'lh']).forEach(function (h) {
      var H = prep.hands[h]; if (!H) return;
      var prevRest = null;
      H.events.forEach(function (e) {
        var inRange = o.fromMeasure == null || (e.measure >= o.fromMeasure && e.measure <= o.toMeasure);
        if (e.rest) { prevRest = inRange ? e : null; return; }
        if (e.cont || !inRange) { prevRest = null; return; }
        var ms = Array.isArray(e.m) ? e.m : [e.m];
        if (o.mono && ms.length > 1) { prevRest = null; return; }
        ms.forEach(function (mm, ci) {
          out.push({ hand: h, i: e.i, ci: ci, m: mm, name: Array.isArray(e.n) ? e.n[ci] : e.n, beat: e.start, measure: e.measure, inMeasure: e.inMeasure, d: e.d,
            afterRest: prevRest ? { beats: prevRest.d, inMeasure: prevRest.inMeasure, measure: prevRest.measure } : null });
        });
        prevRest = null;
      });
    });
    out.sort(function (a, b) { return a.beat - b.beat || a.m - b.m; });
    return out;
  };

  // ---------- alignment (Needleman-Wunsch with a time window) ----------
  G.align = function (exp, played, o) {
    o = o || {};
    var W = o.window || 0.45, octOk = !!o.octaveOk, n = exp.length, M = played.length, NEG = -1e9, GE = -0.5, GP = -0.45;
    var S = new Float64Array((n + 1) * (M + 1)), B = new Uint8Array((n + 1) * (M + 1));
    function ix(i, j) { return i * (M + 1) + j; }
    var i, j;
    for (i = 1; i <= n; i++) { S[ix(i, 0)] = S[ix(i - 1, 0)] + GE; B[ix(i, 0)] = 2; }
    for (j = 1; j <= M; j++) { S[ix(0, j)] = S[ix(0, j - 1)] + GP; B[ix(0, j)] = 3; }
    for (i = 1; i <= n; i++) for (j = 1; j <= M; j++) {
      var e = exp[i - 1], p = played[j - 1], dt = p.t - e.t, best = NEG, bb = 0, s = NEG, ad = Math.abs(dt);
      if (ad <= W) {
        if (p.m === e.m) s = 2 - ad / W;
        else if (octOk && (p.m - e.m) % 12 === 0) s = 1.4 - ad / W;
        else if (ad <= W * 0.8) s = 0.3;
        if (s > NEG) { best = S[ix(i - 1, j - 1)] + s; bb = 1; }
      }
      var up = S[ix(i - 1, j)] + GE; if (up > best) { best = up; bb = 2; }
      var left = S[ix(i, j - 1)] + GP; if (left > best) { best = left; bb = 3; }
      S[ix(i, j)] = best; B[ix(i, j)] = bb;
    }
    var pairs = new Array(n), extra = [];
    i = n; j = M;
    while (i > 0 || j > 0) {
      var b = B[ix(i, j)];
      if (b === 1) { pairs[i - 1] = played[j - 1]; i--; j--; }
      else if (b === 2) { pairs[i - 1] = null; i--; }
      else { extra.push(played[j - 1]); j--; }
    }
    return { pairs: pairs, extra: extra.reverse() };
  };

  // ---------- grading ----------
  /**
   * grade(prep, played, o) — played: [{t: seconds after beat 0, m: midi}].
   * o: {bpm (quarter beats per minute, already scaled), hands, mono (mic: single notes, octave slips forgiven),
   *     transpose (instrument sounds above written: soprano recorder 12), stopAt (seconds), fromMeasure, toMeasure, beatOffset}
   */
  G.grade = function (prep, played, o) {
    o = o || {};
    var spb = 60 / (o.bpm || 90);
    var exp = G.expected(prep, { hands: o.hands, mono: o.mono, fromMeasure: o.fromMeasure, toMeasure: o.toMeasure });
    exp.forEach(function (e) { e.t = (e.beat - (o.beatOffset || 0)) * spb; });
    var until = o.stopAt != null ? o.stopAt : Infinity;
    var graded = exp.filter(function (e) { return e.t <= until + 0.25; });
    var P = (played || []).map(function (p) { return { t: p.t, m: p.m - (o.transpose || 0) }; }).sort(function (a, b) { return a.t - b.t; });
    var W = Math.min(0.6, Math.max(0.3, 0.6 * spb));
    var al = G.align(graded, P, { window: W, octaveOk: !!o.mono });
    var same = function (a, b) { return a === b || (o.mono && (a - b) % 12 === 0); };
    var dts = [];
    al.pairs.forEach(function (p, k) { if (p && same(p.m, graded[k].m)) dts.push(p.t - graded[k].t); });
    var off = dts.length >= 3 ? median(dts) : 0;
    var lim = o.mono ? [-0.06, 0.3] : [-0.05, 0.12];
    off = Math.max(lim[0], Math.min(lim[1], off));
    var results = graded.map(function (e, k) {
      var p = al.pairs[k];
      if (!p) return { e: e, status: 'missed' };
      if (!same(p.m, e.m)) return { e: e, status: 'wrong', played: p.m, dt: p.t - e.t - off };
      var dt = p.t - e.t - off, ad = Math.abs(dt);
      var st = ad <= 0.12 ? 'ok' : ad <= 0.22 ? (dt < 0 ? 'abitEarly' : 'abitLate') : (dt < 0 ? 'early' : 'late');
      return { e: e, status: st, dt: dt, pt: p.t - off };
    });
    var total = results.length || 1;
    var right = results.filter(function (r) { return r.status !== 'missed' && r.status !== 'wrong'; });
    var onTime = right.filter(function (r) { return r.status === 'ok' || r.status === 'abitEarly' || r.status === 'abitLate'; });
    // steady beat: compare the time between his notes with the time between the written notes
    var devs = [], seq = right.filter(function (r) { return r.e.ci === 0; });
    for (var q = 1; q < seq.length; q++) {
      var et = seq[q].e.t - seq[q - 1].e.t, pt = seq[q].pt - seq[q - 1].pt;
      if (et >= 0.25 && seq[q].e.hand === seq[q - 1].e.hand) devs.push(Math.abs(pt / et - 1));
    }
    var steady = devs.length ? Math.round(100 * devs.reduce(function (a, d) { return a + Math.max(0, 1 - d / 0.5); }, 0) / devs.length) : null;
    // drift: are his notes getting later (dragging) or earlier (rushing) through the piece?
    var drift = 0;
    if (right.length >= 6) {
      var xs = right.map(function (r) { return r.e.t; }), ys = right.map(function (r) { return r.dt; });
      var mx = xs.reduce(function (a, b) { return a + b; }, 0) / xs.length, my = ys.reduce(function (a, b) { return a + b; }, 0) / ys.length, num = 0, den = 0;
      for (var z = 0; z < xs.length; z++) { num += (xs[z] - mx) * (ys[z] - my); den += (xs[z] - mx) * (xs[z] - mx); }
      if (den > 0) drift = (num / den) * (xs[xs.length - 1] - xs[0]);
    }
    var notesPct = Math.round(100 * right.length / total), timePct = right.length ? Math.round(100 * onTime.length / right.length) : 0;
    var score = Math.round(0.7 * notesPct + 0.3 * timePct);
    var clean = right.length === results.length; // 3 stars = every note right and a score of 90+
    var stars = score >= 90 && clean ? 3 : score >= 75 ? 2 : score >= 50 ? 1 : 0;
    var lastMeasure = graded.length ? graded[graded.length - 1].measure : 0;
    return { results: results, extra: al.extra, notesPct: notesPct, timePct: timePct, steady: steady, drift: drift, score: score, stars: stars, offset: off,
      total: results.length, right: right.length, stopped: until < Infinity && graded.length < exp.length, lastMeasure: lastMeasure, allMeasures: exp.length ? exp[exp.length - 1].measure : 0 };
  };
  /** wait mode: every expected note must be found; first-try accuracy decides the stars */
  G.gradeWait = function (log) {
    var total = log.length || 1, first = log.filter(function (x) { return x.tries === 0; }).length;
    var pct = Math.round(100 * first / total);
    return { waitMode: true, results: log.map(function (x) { return { e: x.e, status: x.tries === 0 ? 'ok' : 'wrong', played: x.firstWrong, tries: x.tries }; }), notesPct: pct, score: pct, stars: pct >= 90 ? 3 : pct >= 75 ? 2 : pct >= 50 ? 1 : 0, total: log.length, right: first, steady: null, timePct: null };
  };

  // ---------- words ----------
  function pretty(name) { return String(name).replace(/-?\d+$/, '').replace('#', '♯').replace(/([A-G])b/, '$1♭'); }
  G.pretty = pretty;
  G.spellIn = function (m, song) { var k = T().key(song && song.key); return T().name(m, k.acc < 0); };
  /** "a step up", "a skip down", "a half step up", "one octave higher" … from the played note to the written one */
  G.howToFix = function (expName, playedMidi, song) {
    var t = T(), ex = t.spell(expName), pn = G.spellIn(playedMidi, song), pl = t.spell(pn);
    var dm = ex.midi - playedMidi;
    if (dm % 12 === 0 && dm !== 0) return dm > 0 ? 'the same note, one octave higher' : 'the same note, one octave lower';
    var ds = ex.step - pl.step, up = dm > 0;
    var ad = Math.abs(ds);
    if (ad === 0) return up ? 'a half step up' : 'a half step down';
    var words = { 1: 'a step', 2: 'a skip', 3: 'a 4th', 4: 'a 5th', 5: 'a 6th', 6: 'a 7th', 7: 'an octave' };
    return (words[ad] || 'a jump') + (up ? ' up' : ' down');
  };
  function beatWord(inM) {
    var whole = Math.floor(inM + 1e-6), frac = inM - whole;
    if (frac < 0.01) return 'beat ' + (whole + 1);
    if (Math.abs(frac - 0.5) < 0.01) return 'the + after ' + (whole + 1);
    return 'beat ' + (whole + 1);
  }
  G.beatWord = beatWord;
  function restCount(r) {
    var a = r.inMeasure, b = r.inMeasure + r.beats, beats = [];
    for (var x = Math.ceil(a - 1e-6); x < b - 1e-6; x++) beats.push(x + 1);
    if (!beats.length) return 'count “+”';
    if (beats.length === 1) return 'count ' + beats[0];
    return 'count ' + beats[0] + '-' + beats[beats.length - 1];
  }
  G.restCount = restCount;
  /** up to 3 kind, specific lines: one good thing first, then the most useful fixes */
  /** the printed measure number: with a pickup (anacrusis) the first full measure is 1 and the pickup is 0 */
  G.mnum = function (prep, m) { return prep.pickup ? m : m + 1; };
  G.feedback = function (prep, g) {
    var song = prep.song, out = [], res = g.results, M = function (m) { return G.mnum(prep, m); };
    var MW = function (m) { return prep.pickup && m === 0 ? 'The pickup' : 'Measure ' + M(m); };
    if (!res.length) return [{ kind: 'info', text: 'No notes to check here.' }];
    // the good thing
    var perMeasure = {};
    res.forEach(function (r) { var k = r.e.measure; perMeasure[k] = perMeasure[k] || { ok: 0, bad: 0 }; if (r.status === 'ok' || r.status === 'abitEarly' || r.status === 'abitLate') perMeasure[k].ok++; else perMeasure[k].bad++; });
    var ms = Object.keys(perMeasure).map(Number).sort(function (a, b) { return a - b; });
    var bestRun = [0, -1], run = null;
    ms.forEach(function (m) { if (!perMeasure[m].bad && perMeasure[m].ok) { if (!run || run[1] !== m - 1) run = [m, m]; else run[1] = m; if (run[1] - run[0] > bestRun[1] - bestRun[0]) bestRun = run.slice(); } else run = null; });
    var wrongs = res.filter(function (r) { return r.status === 'wrong'; }), misses = res.filter(function (r) { return r.status === 'missed'; });
    if (!wrongs.length && !misses.length) out.push({ kind: 'good', text: g.waitMode ? 'You found every note!' : 'Every note was right!' });
    else if (bestRun[1] - bestRun[0] >= 1) out.push({ kind: 'good', text: 'Measures ' + Math.max(1, M(bestRun[0])) + '–' + M(bestRun[1]) + ' were perfect!' });
    else out.push({ kind: 'good', text: 'You played ' + g.right + ' of ' + g.total + ' notes right.' });
    var fixes = [];
    // wrong notes: the first one, named exactly
    if (wrongs.length) {
      var w = wrongs[0];
      if (g.waitMode) fixes.push({ kind: 'note', measure: w.e.measure, text: MW(w.e.measure) + ': ' + pretty(w.e.name) + ' was tricky (' + G.howToFix(w.e.name, w.played, song) + ' from ' + pretty(G.spellIn(w.played, song)) + ').' });
      else fixes.push({ kind: 'note', measure: w.e.measure, text: MW(w.e.measure) + ': you played ' + pretty(G.spellIn(w.played, song)) + ' — it\'s ' + pretty(w.e.name) + ' (' + G.howToFix(w.e.name, w.played, song) + ').' });
    }
    if (!g.waitMode) {
      // a rest that was rushed
      var rushed = res.filter(function (r) { return r.e.afterRest && (r.status === 'early' || (r.dt != null && r.dt < -0.15)); })[0];
      if (rushed) fixes.push({ kind: 'rest', measure: rushed.e.afterRest.measure, text: 'You rushed the rest in ' + MW(rushed.e.afterRest.measure).toLowerCase() + ': ' + restCount(rushed.e.afterRest) + ' before playing.' });
      if (misses.length) { var mi = misses[0]; fixes.push({ kind: 'miss', measure: mi.e.measure, text: MW(mi.e.measure) + ': the ' + pretty(mi.e.name) + ' on ' + beatWord(mi.e.inMeasure) + ' was missing.' }); }
      // timing clusters
      var early = {}, late = {};
      res.forEach(function (r) { if (r.status === 'early' && !r.e.afterRest) early[r.e.measure] = (early[r.e.measure] || 0) + 1; if (r.status === 'late') late[r.e.measure] = (late[r.e.measure] || 0) + 1; });
      var em = Object.keys(early).filter(function (k) { return early[k] >= 1; }).map(Number).sort(function (a, b) { return early[b] - early[a] || a - b; })[0];
      var lm = Object.keys(late).filter(function (k) { return late[k] >= 1; }).map(Number).sort(function (a, b) { return late[b] - late[a] || a - b; })[0];
      if (lm != null) { var lr = res.filter(function (r) { return r.status === 'late' && r.e.measure === lm; })[0]; fixes.push({ kind: 'late', measure: lm, text: MW(lm) + ': the ' + pretty(lr.e.name) + ' came late. Keep counting.' }); }
      if (em != null) { var er = res.filter(function (r) { return r.status === 'early' && r.e.measure === em; })[0]; fixes.push({ kind: 'early', measure: em, text: MW(em) + ': the ' + pretty(er.e.name) + ' came early. Wait for ' + beatWord(er.e.inMeasure) + '.' }); }
    } else if (misses.length) fixes.push({ kind: 'miss', measure: misses[0].e.measure, text: MW(misses[0].e.measure) + ': look again at the ' + pretty(misses[0].e.name) + '.' });
    out = out.concat(fixes.slice(0, 2));
    if (out.length < 3 && g.steady != null) {
      var s = g.steady;
      out.push({ kind: 'steady', text: s >= 85 ? 'Steady beat ' + s + '% — great!' : s >= 65 ? 'Steady beat ' + s + '% — good. Count along.' : 'Steady beat ' + s + '%: play with the click.' });
    }
    if (out.length < 3 && Math.abs(g.drift) > 0.35) out.push({ kind: 'drift', text: g.drift > 0 ? 'You slowed down near the end.' : 'You sped up near the end.' });
    if (g.stopped && out.length < 3) out.push({ kind: 'info', text: 'We checked up to measure ' + M(g.lastMeasure) + '.' });
    return out.slice(0, 3);
  };

  // ---------- the microphone note tracker ----------
  /**
   * trackNotes(samples, sampleRate, {minMidi, maxMidi}) -> [{t, m, dur}] (t = seconds from the first sample).
   * Pitch: YIN on short frames. Onsets: silence -> sound, a clear pitch change, or a new attack (energy jump) on the same pitch.
   */
  G.trackNotes = function (x, sr, o) {
    o = o || {};
    var minM = o.minMidi != null ? o.minMidi : 55, maxM = o.maxMidi != null ? o.maxMidi : 98;
    if (mf(minM) < 190 && sr > 30000) { var y = new Float32Array(Math.floor(x.length / 2)); for (var a = 0; a < y.length; a++) y[a] = 0.5 * (x[2 * a] + x[2 * a + 1]); x = y; sr = sr / 2; }
    var minF = mf(minM - 1.5), maxF = mf(maxM + 1.5);
    var W = Math.pow(2, Math.ceil(Math.log(Math.max(512, 2.2 * sr / minF)) / Math.LN2));
    var H = Math.max(64, Math.round(sr * 0.008));
    var fr = [];
    for (var s = 0; s + W <= x.length; s += H) {
      var e2 = 0; for (var q = s + W - H; q < s + W; q++) e2 += x[q] * x[q];
      var env = Math.sqrt(e2 / H);
      fr.push({ t: (s + W - H) / sr, env: env, s: s });
    }
    if (!fr.length) return [];
    var envs = fr.map(function (f) { return f.env; }).sort(function (p, r) { return p - r; });
    var floor = envs[Math.floor(envs.length * 0.1)] || 0, peak = envs[Math.floor(envs.length * 0.98)] || 0;
    var gate = Math.max(0.004, floor * 4, peak * 0.04);
    var dsp = D();
    fr.forEach(function (f) {
      f.db = 20 * Math.log10(f.env + 1e-9);
      if (f.env < gate) return;
      var r = dsp.yin(x.subarray(f.s, f.s + W), sr, { threshold: 0.15, minF: minF, maxF: maxF });
      if (r && r.prob >= 0.6) { var m = dsp.freqToMidi(r.freq); if (m >= minM - 1.5 && m <= maxM + 1.5) f.m = m; }
    });
    var notes = [], cur = null, lastOn = -1e9, change = 0;
    function close(k) { if (!cur) return; var tEnd = fr[k] ? fr[k].t : fr[fr.length - 1].t; var body = cur.ms.length > 4 ? cur.ms.slice(2) : cur.ms; if (tEnd - cur.t >= 0.045 && body.length) notes.push({ t: cur.t, m: Math.round(median(body)), dur: tEnd - cur.t }); cur = null; }
    for (var k = 0; k < fr.length; k++) {
      var f = fr[k];
      if (f.m == null) { if (cur && (f.env < gate || ++cur.gap > 3)) close(k); continue; }
      var mn = Infinity; for (var b = Math.max(0, k - 6); b < k; b++) mn = Math.min(mn, fr[b].db);
      var attack = f.db - mn >= 6 && k - lastOn >= 6;
      if (!cur) { cur = { t: f.t, ms: [f.m], gap: 0 }; lastOn = k; change = 0; continue; }
      cur.gap = 0;
      var ref = median(cur.ms.slice(-4));
      if (attack && cur.ms.length >= 3) { close(k); cur = { t: f.t, ms: [f.m], gap: 0 }; lastOn = k; change = 0; continue; }
      if (Math.abs(f.m - ref) >= 0.8) {
        change++;
        if (change >= 3) { var k0 = k - 2; var keep = cur.ms.slice(0, Math.max(1, cur.ms.length - 2)); cur.ms = keep; close(k0); cur = { t: fr[k0].t, ms: [fr[k0].m, fr[k0 + 1].m, f.m].filter(function (v) { return v != null; }), gap: 0 }; lastOn = k0; change = 0; }
        continue;
      }
      change = 0; cur.ms.push(f.m);
    }
    close(fr.length);
    return notes;
  };

  if (root && root.MQ) root.MQ.grade = G;
  if (typeof module === 'object' && module.exports) module.exports = G;
})(typeof window !== 'undefined' ? window : globalThis);

/* 33-player.js */
/* Music Quest v2 — Play Songs (graded): song list, get ready, play with a count-in, wait mode, loop a measure,
   results with stars, kind feedback and a colored replay strip. Input: USB piano (Web MIDI), microphone, or screen keys. */
(function () {
  'use strict';
  var MQ = window.MQ, T = MQ.theory, N = MQ.notation, A = MQ.audio, G = MQ.grade, V = MQ.v2, h = MQ.h;
  var PL = (MQ.player = { overrides: {}, last: null });

  // ---------- microphone recorder (raw samples with audio-clock times, for the note tracker) ----------
  var REC = (MQ.micrec = { on: false, chunks: [], t0: 0, sr: 48000 });
  var proc = null, sink = null, procSrc = null;
  REC.start = function () {
    var ctx = A.ctx(); if (!ctx || !MQ.mic.on || !MQ.mic.source) return false;
    REC.chunks = []; REC.sr = ctx.sampleRate; REC.on = true; REC.t0 = null;
    if (!proc) {
      proc = ctx.createScriptProcessor(2048, 1, 1);
      sink = ctx.createGain(); sink.gain.value = 0;
      proc.onaudioprocess = function (ev) {
        if (!REC.on) return;
        var d = ev.inputBuffer.getChannelData(0), end = ctx.currentTime;
        if (REC.t0 == null) REC.t0 = end - d.length / REC.sr;
        REC.chunks.push(new Float32Array(d));
      };
      proc.connect(sink); sink.connect(ctx.destination);
    }
    if (procSrc !== MQ.mic.source) { try { if (procSrc) procSrc.disconnect(proc); } catch (e) {} MQ.mic.source.connect(proc); procSrc = MQ.mic.source; } // the mic may have been restarted
    return true;
  };
  /** the samples so far (recording continues) */
  REC.peek = function () {
    var n = REC.chunks.reduce(function (a, c) { return a + c.length; }, 0), x = new Float32Array(n), o = 0;
    REC.chunks.forEach(function (c) { x.set(c, o); o += c.length; });
    return { samples: x, sr: REC.sr, t0: REC.t0 };
  };
  REC.stop = function () {
    REC.on = false;
    var n = REC.chunks.reduce(function (a, c) { return a + c.length; }, 0), x = new Float32Array(n), o = 0;
    REC.chunks.forEach(function (c) { x.set(c, o); o += c.length; });
    REC.chunks = [];
    return { samples: x, sr: REC.sr, t0: REC.t0 };
  };

  // ---------- input choice ----------
  PL.input = function (inst) {
    var ov = PL.overrides.input;
    if (ov) return ov;
    if (inst === 'recorder') return 'mic';
    if (MQ.midi.inputs && MQ.midi.inputs.length) return 'midi';
    return MQ.mic.supported() ? 'mic' : 'screen';
  };
  PL.inputLabel = function (i) { return { midi: '🎹 USB piano', mic: '🎤 Microphone', screen: '⌨ Screen keys' }[i]; };
  // ---------- the step ladder ----------
  function monoOk(song, hand) { var p = G.prepare(song), H = p.hands[hand]; if (!H) return false; var notes = H.events.filter(function (e) { return !e.rest && !e.cont; }); var single = notes.filter(function (e) { return !e.chord; }); return notes.length && single.length / notes.length >= 0.6; }
  PL.steps = function (song, input) {
    if ((song.instrument || 'piano') === 'recorder') return [{ id: 'listen', label: 'Listen' }, { id: 'slow', hands: ['rh'], speed: 0.6, label: 'Play it slowly' }, { id: 'full', hands: ['rh'], speed: 1, label: 'Full tempo' }];
    var hasLH = !!song.lh, both = hasLH && input !== 'mic';
    var s = [{ id: 'listen', label: 'Listen' }, { id: 'rh60', hands: ['rh'], speed: 0.6, label: 'Right hand, slow' }];
    if (hasLH && (input !== 'mic' || monoOk(song, 'lh'))) s.push({ id: 'lh60', hands: ['lh'], speed: 0.6, label: 'Left hand, slow' });
    if (both) s.push({ id: 'ht60', hands: ['rh', 'lh'], speed: 0.6, label: 'Hands together, slow' });
    s.push({ id: 'full', hands: both ? ['rh', 'lh'] : ['rh'], speed: 1, label: both ? 'Full tempo, hands together' : 'Full tempo' });
    return s;
  };
  PL.stepNow = function (song, input) {
    var st = (MQ.P.songs2[song.id] || {}).steps || {}, steps = PL.steps(song, input);
    for (var i = 0; i < steps.length; i++) { var x = st[steps[i].id]; if (!(steps[i].id === 'listen' ? x : x >= 2)) return { i: i, step: steps[i], steps: steps }; }
    return { i: steps.length - 1, step: steps[steps.length - 1], steps: steps, done: true };
  };
  function settingsFor(song) {
    var input = PL.input(song.instrument), sn = PL.stepNow(song, input), st = sn.step.id === 'listen' ? (sn.steps[1] || sn.step) : sn.step;
    var o = PL.overrides[song.id] || {};
    return { input: input, step: sn.step, stepIndex: sn.i, steps: sn.steps, hands: o.hands || st.hands || ['rh'], speed: o.speed || st.speed || 1, mode: o.mode || 'play', done: sn.done };
  }
  PL.settingsFor = settingsFor;
  function bpmOf(song, speed) { return Math.round((song.bpm || 90) * (speed || 1)); }
  function perSystem() { return window.innerWidth < 700 ? 2 : 4; }
  function scoreW() { return window.innerWidth < 700 ? 540 : 1000; } // phones: 2 measures on a narrower page, so notes stay big

  // ---------- Play Songs door ----------
  MQ.screens.songs2 = function (p) {
    var inst = p.inst || MQ.P.settings.inst || 'piano';
    var list = V.byInstrument(inst);
    var party = MQ.lessons2 && MQ.lessons2.partySong();
    if (party && inst === 'piano') list.sort(function (a, b) { return (b.id === party.id) - (a.id === party.id); });
    if (!list.length) return { el: h('div.card.center', [h('p.say', 'No songs yet.')]), title: 'Play Songs' };
    var idx = MQ.clamp(p.idx != null ? p.idx : 0, 0, list.length - 1), song = list[idx];
    var st = MQ.P.songs2[song.id] || {}, best = st.bestStars || 0;
    var belt = inst === 'recorder' ? V.beltForSong(song.id) : null;
    var prev = N.score(song, { width: scoreW(), perSystem: perSystem(), maxSystems: 1, strip: false, fingers: false });
    var el = h('div.card.center.songcard', [
      h('div.chip', (idx + 1) + ' of ' + list.length + (party && song.id === party.id ? ' · 🎄 party piece' : '') + (belt ? ' · 🥋 ' + belt.name + ' test' : '')),
      h('h1.title', song.title),
      h('p.meta', [(song.composer || 'Traditional') + ' · ', V.stars(best, 26)]),
      inst === 'recorder' ? h('div.beltrow', MQ.recorder.BELTS.filter(function (b) { return MQ.P.recorder.belts[b.id]; }).map(function (b) { return h('span.beltchip2', { style: 'background:' + (b.color || '#ccc') + ';color:' + (b.ink || '#1f1a12') }, b.name); }).concat(MQ.recorder.BELTS.some(function (b) { return MQ.P.recorder.belts[b.id]; }) ? [] : [h('span.meta', 'Pass a belt test song to earn a belt.')])) : null,
      MQ.svg(prev.svg, 'scorewrap preview'),
      h('div.actions.nav', [
        h('button.btn.arrow', { 'aria-label': 'Previous song', onclick: function () { MQ.go('songs2', { inst: inst, idx: (idx - 1 + list.length) % list.length }, { replace: true }); } }, '◀'),
        h('button.btn.primary.big', { onclick: function () { MQ.audio.sfx('select'); MQ.go('song2', { id: song.id }); } }, '▶ Play this song'),
        h('button.btn.arrow', { 'aria-label': 'Next song', onclick: function () { MQ.go('songs2', { inst: inst, idx: (idx + 1) % list.length }, { replace: true }); } }, '▶'),
      ]),
      h('div.actions', [h('button.btn.toggle', { onclick: function () { MQ.P.settings.inst = inst === 'piano' ? 'recorder' : 'piano'; MQ.save(); MQ.go('songs2', { inst: MQ.P.settings.inst }, { replace: true }); } }, inst === 'piano' ? '🎹 Piano  ·  switch to 🪈' : '🪈 Recorder  ·  switch to 🎹')]),
    ]);
    return { el: el, title: 'Play Songs', bg: 'music_room', music: null, learning: false };
  };

  // ---------- get ready ----------
  MQ.screens.song2 = function (p) {
    var song = V.song(p.id); if (!song) return MQ.screens.songs2({});
    var S = settingsFor(song), sc = N.score(song, { width: scoreW(), perSystem: perSystem() });
    var stepTxt = 'Step ' + (S.stepIndex + 1) + ' of ' + S.steps.length + ': ' + S.step.label + (S.step.id !== 'listen' ? ' · ♩=' + bpmOf(song, S.speed) : '');
    var wrap = MQ.svg(sc.svg, 'scorewrap'); wrap.__layout = sc.layout;
    var listening = null;
    if (p.watch) { // v2.3 Play · Watch: the app plays the song with a moving cursor (earns nothing, counts no time)
      var wbtn = h('button.btn.primary.big', { 'data-key': 'watch', onclick: function () { MQ.audio.sfx('tap'); if (listening) { listening.stop(); listening = null; wbtn.textContent = '▶ Watch it play'; return; } wbtn.textContent = '■ Stop'; listening = PL.listen(song, wrap, Object.assign({}, S, { step: S.steps[0] || S.step }), function () { listening = null; wbtn.textContent = '▶ Watch again'; }); } }, '▶ Watch it play');
      var wel = h('div.card.songready.watch', [h('div.songhead', [h('h1.title', song.title), h('div.chip.step', 'Watch · the song plays itself')]), wrap, h('div.actions', [wbtn])]);
      return { el: wel, title: 'Play · Watch', bg: 'music_room', music: null, learning: false, watch: true, cleanup: function () { if (listening) listening.stop(); } };
    }
    var charts = null;
    if (song.instrument === 'recorder') {
      var seen = {}; G.prepare(song).hands.rh.events.forEach(function (e) { if (!e.rest) seen[e.n] = 1; });
      charts = h('div.charts.mini', Object.keys(seen).sort(function (a, b) { return T.midi(a) - T.midi(b); }).slice(0, 6).map(function (n) { return MQ.svg(N.recorder(n, MQ.recorder.system(), { maxH: 110, label: MQ.recorder.label(n) }), 'chart'); }));
    }
    var heard = !!((MQ.P.songs2[song.id] || {}).steps || {}).listen;
    var startBtn = h('button.btn.primary.big', { onclick: function () {
      MQ.audio.sfx('select');
      if (heard || S.mode === 'wait') { PL.start(song, S); return; }
      startBtn.disabled = true; startBtn.textContent = '🔊 Listen first…';
      listening = PL.listen(song, wrap, S, function () { listening = null; var s2 = V.songState(song.id); s2.steps.listen = 1; MQ.save(); heard = true; startBtn.disabled = false; PL.start(song, settingsFor(song)); });
    } }, S.mode === 'wait' ? '▶ Start (wait mode)' : '▶ Start');
    var el = h('div.card.songready', [
      h('div.songhead', [h('h1.title', song.title), h('div.chip.step', stepTxt + ' · ' + PL.inputLabel(S.input) + (S.mode !== 'play' ? ' · ' + (S.mode === 'wait' ? 'Wait mode' : 'Loop') : ''))]),
      charts, wrap,
      h('div.actions', [
        h('button.btn', { onclick: function () { MQ.audio.sfx('tap'); if (listening) { listening.stop(); listening = null; return; } listening = PL.listen(song, wrap, S, function () { listening = null; var s2 = V.songState(song.id); if (!s2.steps.listen) { s2.steps.listen = 1; MQ.save(); if (S.step.id === 'listen') MQ.refresh(); } }); } }, '🔊 Listen'),
        startBtn,
        h('button.btn', { onclick: function () { PL.changeSheet(song); } }, '⚙ Options'),
      ]),
    ]);
    return { el: el, title: 'Play Songs', bg: 'music_room', music: null, learning: true, practice: true, cleanup: function () { if (listening) listening.stop(); } };
  };
  /** play the song (selected hands at the chosen speed) with a moving cursor */
  PL.listen = function (song, wrap, S, done) {
    var prep = G.prepare(song), bpm = bpmOf(song, S.step.id === 'listen' ? 1 : S.speed), spb = 60 / bpm, svg = wrap.querySelector('svg');
    var t0 = A.now() + 0.25, seqs = [], lastSys = -1, lay = wrap.__layout;
    ['rh', 'lh'].forEach(function (hd) {
      var H = prep.hands[hd]; if (!H) return;
      var ev = H.events.map(function (e) { return { m: e.rest || e.cont ? null : e.m, d: e.d, stac: e.stac, v: hd === 'lh' ? 0.5 : 0.75 }; });
      seqs.push(A.seq(ev, { bpm: bpm, when: t0, inst: song.instrument === 'recorder' ? 'recorder' : 'piano', onNote: function (i) { N.clearMarks(svg, ['cur']); var e = H.events[i]; if (e) { N.mark(svg, hd, e.i, 'cur'); var pos = lay && lay.pos[hd][e.i]; if (pos && pos.sys !== lastSys && hd === 'rh') { lastSys = pos.sys; scrollSys(wrap, lay, pos.sys); } } } }));
    });
    var end = setTimeout(function () { N.clearMarks(svg, ['cur']); if (done) done(); }, (prep.totalBeats * spb + 0.6) * 1000);
    return { stop: function () { clearTimeout(end); seqs.forEach(function (s) { s.stop(); }); N.clearMarks(svg, ['cur']); } };
  };
  PL.scrollTo = function (wrap, e, hd) {
    var svg = wrap.querySelector('svg'); if (!svg || !svg.__layout) return;
  };
  PL.changeSheet = function (song) {
    var S = settingsFor(song), o = PL.overrides[song.id] = PL.overrides[song.id] || {};
    function row(label, opts, cur, set) {
      return h('div.optrow', [h('span.optl', label)].concat(opts.map(function (x) { return h('button.btn.opt' + (JSON.stringify(x[0]) === JSON.stringify(cur) ? '.on' : ''), { onclick: function () { set(x[0]); m.close(); MQ.refresh(); setTimeout(function () { PL.changeSheet(song); }, 0); } }, x[1]); })));
    }
    var hasLH = !!song.lh, isRec = song.instrument === 'recorder';
    var rows = [];
    if (!isRec && hasLH) rows.push(row('Hands', [[['rh'], 'Right'], [['lh'], 'Left']].concat(S.input !== 'mic' ? [[['rh', 'lh'], 'Both']] : []), S.hands, function (v) { o.hands = v; }));
    rows.push(row('Speed', [[0.6, '60%'], [0.8, '80%'], [1, '100%']], S.speed, function (v) { o.speed = v; }));
    rows.push(row('Mode', [['play', 'Play'], ['wait', 'Wait mode'], ['loop', 'Loop a measure']], S.mode, function (v) { o.mode = v; }));
    if (!isRec) rows.push(row('Listen with', [['midi', 'USB piano'], ['mic', 'Microphone'], ['screen', 'Screen keys']], S.input, function (v) { PL.overrides.input = v; if (v === 'midi') MQ.midi.init(); }));
    rows.push(h('div.actions', [h('button.btn', { onclick: function () { delete PL.overrides[song.id]; delete PL.overrides.input; m.close(); MQ.refresh(); } }, 'Use the steps'), h('button.btn.primary', { onclick: function () { m.close(); } }, 'Done')]));
    var m = MQ.modal(h('div.changesheet', [h('h2.title', 'Change')].concat(rows)), { wide: true });
  };

  // ---------- play (timed) ----------
  PL.start = function (song, S) {
    if (S.step.id === 'listen') S = Object.assign({}, S, { step: S.steps[1] || S.step, hands: (S.steps[1] || {}).hands || ['rh'], speed: (S.steps[1] || {}).speed || 0.6 });
    var go = function () { MQ.go(S.mode === 'wait' ? 'songWait2' : S.mode === 'loop' ? 'songLoop2' : 'songPlay2', { id: song.id, s: S }); };
    if (S.input === 'mic' && !MQ.mic.on) {
      MQ.mic.start().then(function (ok) { if (ok) { MQ.P.settings.mic = true; MQ.wallet.secret('mic_hello'); go(); } else { MQ.toast('No microphone: using screen keys.'); PL.overrides.input = 'screen'; MQ.refresh(); } });
      return;
    }
    if (S.input === 'midi') MQ.midi.init();
    go();
  };
  function midiRange(prep, hands) {
    var lo = 127, hi = 0;
    hands.forEach(function (hd) { var H = prep.hands[hd]; if (!H) return; H.events.forEach(function (e) { if (e.rest) return; (Array.isArray(e.m) ? e.m : [e.m]).forEach(function (m) { lo = Math.min(lo, m); hi = Math.max(hi, m); }); }); });
    return [lo, hi];
  }
  MQ.screens.songPlay2 = function (p) {
    var song = V.song(p.id), S = p.s, prep = G.prepare(song), bpm = bpmOf(song, S.speed), spb = 60 / bpm;
    var sc = N.score(song, { width: scoreW(), perSystem: perSystem() }), wrap = MQ.svg(sc.svg, 'scorewrap playing'), svg = wrap.querySelector('svg');
    var count = h('div.countin', '');
    var piano = null, played = [], alive = true, timers = [], offs = [];
    var isRec = song.instrument === 'recorder', mono = S.input === 'mic';
    var countBeats = prep.beatsPer + (prep.pickup ? prep.beatsPer - prep.pickup : 0);
    var ctx = A.ctx();
    var t0 = A.now() + 0.5 + countBeats * spb; // beat 0 of the song (audio clock)
    var sess = PL.session = { song: song, s: S, t0: t0, spb: spb, bpm: bpm, played: played, prep: prep, input: S.input };
    for (var c = 0; c < countBeats; c++) {
      (function (k) {
        var when = t0 - (countBeats - k) * spb;
        A.hit(k % prep.beatsPer === 0 ? 'tick' : 'tock', when, 0.9);
        timers.push(setTimeout(function () { if (!alive) return; count.textContent = String((k % prep.beatsPer) + 1); count.classList.add('show'); }, Math.max(0, (when - A.now()) * 1000)));
      })(c);
    }
    timers.push(setTimeout(function () { if (alive) { count.textContent = ''; count.classList.remove('show'); } }, Math.max(0, (t0 - A.now()) * 1000)));
    // soft click during play helps the steady beat (not with the mic: it would hear the click)
    if (!mono) { var nb = Math.ceil(prep.totalBeats); for (var b = 0; b < nb; b++) A.hit('tock', t0 + b * spb, 0.25); }
    // capture
    if (S.input === 'mic') { MQ.micrec.start(); sess.mic = true; }
    if (S.input === 'screen') {
      var rg = midiRange(prep, S.hands), lo = Math.max(36, rg[0] - 2), hi = Math.min(96, rg[1] + 2); while (T.isBlack(lo)) lo--; while (T.isBlack(hi)) hi++;
      piano = MQ.piano({ from: lo, to: hi });
    }
    var exp = G.expected(prep, { hands: S.hands, mono: mono });
    offs.push(MQ.input.on(function (ev) {
      if (!alive) return;
      if (ev.type === 'note' && (ev.src === 'midi' || ev.src === 'screen' || ev.src === 'keyboard' || ev.src === 'test')) {
        var t = ev.t - t0; played.push({ t: t, m: ev.midi });
        var near = null; exp.forEach(function (e) { var et = e.beat * spb; if (Math.abs(et - t) < 0.35 && (!near || Math.abs(et - t) < Math.abs(near.beat * spb - t))) near = e; });
        if (near) N.mark(svg, near.hand, near.i, near.m === ev.midi ? 'ok' : 'wrong');
      }
      if (ev.type === 'micnote' && mono) {
        var t2 = ev.t - t0, m2 = ev.midi - (isRec ? 12 : 0);
        exp.forEach(function (e) { if (Math.abs(e.beat * spb - t2) < 0.3 && (e.m - m2) % 12 === 0) N.mark(svg, e.hand, e.i, 'ok'); });
      }
    }));
    // cursor
    var raf = null, lastSys = -1;
    function tick() {
      if (!alive) return;
      var beat = (A.now() - t0) / spb;
      if (beat >= 0) {
        N.clearMarks(svg, ['cur']);
        S.hands.forEach(function (hd) { var H = prep.hands[hd]; if (!H) return; for (var i = 0; i < H.events.length; i++) { var e = H.events[i]; if (e.start <= beat && beat < e.start + e.d) { N.mark(svg, hd, e.i, 'cur'); var pos = sc.layout.pos[hd][e.i]; if (pos && pos.sys !== lastSys) { lastSys = pos.sys; scrollSys(wrap, sc.layout, pos.sys); } break; } } });
      }
      raf = requestAnimationFrame(tick);
    }
    raf = requestAnimationFrame(tick);
    var endAt = t0 + prep.totalBeats * spb + 0.9;
    timers.push(setTimeout(function () { finish(false); }, Math.max(0, (endAt - A.now()) * 1000)));
    function finish(stopped) {
      if (!alive) return; alive = false;
      cancelAnimationFrame(raf); timers.forEach(clearTimeout); offs.forEach(function (f) { f(); });
      var stopAt = stopped ? A.now() - t0 : null;
      var notes = played;
      if (sess.mic) {
        var rec = MQ.micrec.stop(), rg2 = midiRange(prep, S.hands), tr = isRec ? 12 : 0;
        var tracked = G.trackNotes(rec.samples, rec.sr, { minMidi: rg2[0] + tr - 2, maxMidi: rg2[1] + tr + 2 });
        notes = tracked.map(function (n) { return { t: rec.t0 + n.t - t0, m: n.m }; });
        sess.tracked = notes;
      }
      var g = G.grade(prep, notes, { bpm: bpm, hands: S.hands, mono: mono, transpose: isRec ? 12 : 0, stopAt: stopAt });
      PL.finishRun(song, S, g, notes);
    }
    var stop = h('button.btn.primary.big', { onclick: function () { finish(true); } }, '■ Stop');
    var el = h('div.card.songplaying', [h('div.songhead', [h('h1.title', song.title), h('div.chip.step', S.step.label + ' · ♩=' + bpm)]), count, wrap, piano ? piano.el : null, h('div.actions', [stop])]);
    return { el: el, title: 'Play Songs', bg: 'music_room', music: null, learning: true, practice: true, graded: true, cleanup: function () { if (alive) { alive = false; cancelAnimationFrame(raf); timers.forEach(clearTimeout); offs.forEach(function (f) { f(); }); if (sess.mic) MQ.micrec.stop(); } if (piano) piano.destroy(); } };
  };
  function scrollSys(wrap, layout, sys) {
    var svg = wrap.querySelector('svg'); if (!svg) return;
    var scale = svg.getBoundingClientRect().height / layout.height; if (!isFinite(scale) || !scale) return;
    var y = layout.systems[sys].top * scale;
    try { wrap.scrollTo({ top: Math.max(0, y - 8), behavior: 'smooth' }); } catch (e) { wrap.scrollTop = y; }
  }
  PL.scrollSys = scrollSys;

  // ---------- results + rewards (once per new best) ----------
  PL.finishRun = function (song, S, g, notes) {
    var prep = G.prepare(song), fb = G.feedback(prep, g);
    var st = V.songState(song.id), stepId = S.step.id === 'listen' ? 'rh60' : S.step.id;
    var custom = !!PL.overrides[song.id] || S.mode !== 'play';
    st.runs = (st.runs || 0) + 1; st.last = new Date().toISOString();
    var payNotes = [];
    var isFull = S.speed >= 1 && (S.hands.length === 2 || !song.lh || S.input === 'mic' || song.instrument === 'recorder');
    if (!custom || isFull) {
      var prevStep = st.steps[stepId] || 0;
      if (g.stars > prevStep) st.steps[stepId] = g.stars;
      if (g.stars >= 2 && !custom && stepId !== 'full') { var r1 = V.earnOnce('song:' + song.id + ':' + stepId, 1, song.title + ': ' + S.step.label); if (r1.paid) payNotes.push('+' + r1.paid + ' ♪'); }
      if (isFull && g.stars > 0) {
        if (g.stars > (st.bestStars || 0)) st.bestStars = g.stars;
        if (g.score > (st.best || 0)) st.best = g.score;
        for (var k = 1; k <= g.stars; k++) { var r = V.earnOnce('song:' + song.id + ':stars' + k, k === 3 ? 2 : 1, song.title + ': ' + k + ' star' + (k > 1 ? 's' : '')); if (r.paid) payNotes.push('+' + r.paid + ' ♪'); }
        var rr = V.gemcoinsOnce('song:' + song.id + ':full', 10, song.title); if (rr) payNotes.push('+' + V.plural(rr, 'gemcoin'));
        if (g.stars >= 2 && stepId === 'full') st.steps.full = Math.max(st.steps.full || 0, g.stars);
        var belt = V.beltForSong(song.id);
        if (belt && g.stars >= 2 && !MQ.P.recorder.belts[belt.id]) { MQ.P.recorder.belts[belt.id] = new Date().toISOString(); MQ.wallet.registerBelt(belt); var rb = V.earnOnce('belt:' + belt.id, 3, 'Recorder ' + belt.name); if (rb.paid) payNotes.push('🥋 ' + belt.name); if (belt.id === 'white') MQ.wallet.secret('belt_white'); }
      }
    }
    MQ.save();
    if (MQ.sync) MQ.sync.summary();
    PL.last = { song: song, s: S, grade: g, feedback: fb, notes: notes, pay: payNotes };
    MQ.go('songResult2', { id: song.id }, { replace: true });
  };
  PL.simpleFeedback = function (fb) { var good = fb.filter(function (f) { return f.kind === 'good'; })[0], fix = fb.filter(function (f) { return f.kind !== 'good'; })[0]; return [good, fix].filter(Boolean); };
  MQ.screens.songResult2 = function (p) {
    var L = PL.last; if (!L || L.song.id !== p.id) return MQ.screens.song2({ id: p.id });
    var song = L.song, g = L.grade, S = L.s;
    var sc = N.score(song, { width: scoreW(), perSystem: perSystem() }), wrap = MQ.svg(sc.svg, 'scorewrap graded'), svg = wrap.querySelector('svg');
    g.results.forEach(function (r) { var cls = r.status === 'abitEarly' || r.status === 'abitLate' ? 'ok' : r.status; N.mark(svg, r.e.hand, r.e.i, cls); });
    var fixMeasure = null; L.feedback.forEach(function (f) { if (fixMeasure == null && f.measure != null) fixMeasure = f.measure; });
    var sn = PL.stepNow(song, S.input);
    var passed = g.stars >= 2;
    var acts = [h('button.btn' + (passed ? '' : '.primary.big'), { onclick: function () { MQ.go('song2', { id: song.id }, { replace: true }); setTimeout(function () { PL.start(song, S); }, 0); } }, '↻ Try again')];
    if (fixMeasure != null && !g.waitMode) acts.push(h('button.btn', { onclick: function () { var S2 = Object.assign({}, S, { mode: 'loop', loopFrom: fixMeasure, loopTo: fixMeasure }); MQ.go('songLoop2', { id: song.id, s: S2 }, { replace: true }); } }, '🔁 Loop measure ' + G.mnum(G.prepare(song), fixMeasure)));
    if (passed) acts.push(h('button.btn.primary.big', { onclick: function () { MQ.go('song2', { id: song.id }, { replace: true }); } }, sn.done ? '✔ Done' : '▶ Next step'));
    var el = h('div.card.songresult', [
      h('div.stars', [V.stars(g.stars, 64)]),
      h('ul.fb', PL.simpleFeedback(L.feedback).map(function (f) { var ic = { good: 'star', note: 'target', rest: 'hush', miss: 'eye', late: 'timer', early: 'timer', steady: 'metronome', drift: 'bulb', info: 'bulb' }[f.kind] || 'note'; return h('li.fb-' + f.kind, [MQ.ico(ic, 'lead'), f.text]); })),
      L.pay.length ? h('div.reward', L.pay.map(function (x) { return h('span.rw', x); })) : null,
      wrap,
      h('div.legend', [h('span.lg.ok', 'right'), h('span.lg.late', 'timing'), h('span.lg.wrong', 'wrong'), h('span.lg.missed', 'missed')]),
      h('div.actions', acts),
    ]);
    return { el: el, title: song.title, bg: 'music_room', music: g.stars >= 2 ? 'victory' : null, learning: false };
  };

  // ---------- wait mode: the app waits for the right note ----------
  MQ.screens.songWait2 = function (p) {
    var song = V.song(p.id), S = p.s, prep = G.prepare(song), isRec = song.instrument === 'recorder', mono = S.input === 'mic';
    var sc = N.score(song, { width: scoreW(), perSystem: perSystem() }), wrap = MQ.svg(sc.svg, 'scorewrap playing'), svg = wrap.querySelector('svg');
    var exp = G.expected(prep, { hands: S.hands, mono: mono });
    // group chord notes that sound together
    var groups = []; exp.forEach(function (e) { var g = groups[groups.length - 1]; if (g && g.beat === e.beat) g.notes.push(e); else groups.push({ beat: e.beat, notes: [e] }); });
    var gi = 0, got = {}, log = [], tries = 0, firstWrong = null, piano = null, alive = true;
    var hint = h('p.say.hint', '');
    if (S.input === 'screen') { var rg = midiRange(prep, S.hands), lo = Math.max(36, rg[0] - 2), hi = Math.min(96, rg[1] + 2); while (T.isBlack(lo)) lo--; while (T.isBlack(hi)) hi++; piano = MQ.piano({ from: lo, to: hi }); }
    function show() { N.clearMarks(svg, ['next']); var g = groups[gi]; if (!g) return; g.notes.forEach(function (e) { N.mark(svg, e.hand, e.i, 'next'); }); var pos = sc.layout.pos[g.notes[0].hand][g.notes[0].i]; if (pos) scrollSys(wrap, sc.layout, pos.sys); }
    var off = MQ.input.on(function (ev) {
      if (!alive) return;
      var m = ev.type === 'note' ? ev.midi : ev.type === 'micnote' && mono ? ev.midi - (isRec ? 12 : 0) : null;
      if (m == null) return;
      var g = groups[gi]; if (!g) return;
      var hit = g.notes.filter(function (e) { return !got[e.hand + e.i + ':' + e.ci] && (e.m === m || (mono && (e.m - m) % 12 === 0)); })[0];
      if (hit) {
        got[hit.hand + hit.i + ':' + hit.ci] = 1;
        if (g.notes.every(function (e) { return got[e.hand + e.i + ':' + e.ci]; })) {
          g.notes.forEach(function (e) { N.mark(svg, e.hand, e.i, tries ? 'late' : 'ok'); log.push({ e: e, tries: tries, firstWrong: firstWrong }); });
          gi++; tries = 0; firstWrong = null; hint.textContent = '';
          if (gi >= groups.length) { done(); return; }
          show();
        }
      } else {
        tries++; if (firstWrong == null) firstWrong = m;
        g.notes.forEach(function (e) { N.mark(svg, e.hand, e.i, 'wrong'); setTimeout(function () { N.mark(svg, e.hand, e.i, 'wrong', false); }, 400); });
        if (tries >= 2) { var e0 = g.notes[0]; hint.textContent = 'Find ' + G.pretty(e0.name) + ': ' + G.howToFix(e0.name, m, song) + ' from your note.'; }
      }
    });
    function done() { alive = false; off(); var g = G.gradeWait(log); PL.finishRun(song, S, g, []); }
    show();
    var el = h('div.card.songplaying', [h('div.songhead', [h('h1.title', song.title), h('div.chip.step', 'Wait mode: play the glowing note')]), hint, wrap, piano ? piano.el : null, h('div.actions', [h('button.btn.primary.big', { onclick: function () { if (log.length) done(); else MQ.back(); } }, '■ Finish')])]);
    return { el: el, title: 'Play Songs', bg: 'music_room', music: null, learning: true, practice: true, graded: true, cleanup: function () { alive = false; off(); if (piano) piano.destroy(); } };
  };

  // ---------- loop a measure ----------
  MQ.screens.songLoop2 = function (p) {
    var song = V.song(p.id), S = p.s, prep = G.prepare(song), mono = S.input === 'mic', isRec = song.instrument === 'recorder';
    var from = S.loopFrom != null ? S.loopFrom : 0, to = S.loopTo != null ? S.loopTo : from;
    var sub = { title: song.title, key: song.key, ts: song.ts, rh: null, lh: null };
    var sc = N.score(song, { width: window.innerWidth < 700 ? 540 : 760, perSystem: Math.max(1, to - from + 1), fromMeasure: from, toMeasure: to }), wrap = MQ.svg(sc.svg, 'scorewrap playing loopone'), svg = wrap.querySelector('svg');
    var bpm = bpmOf(song, Math.min(S.speed, 0.8)), spb = 60 / bpm, mBeats = 0, startBeat = prep.measureStart[from];
    if (from === 0 && prep.pickup && to < 1 && prep.nMeasures > 1) to = 1; // a pickup is looped with the measure after it
    for (var mm = from; mm <= to; mm++) mBeats += (mm === 0 && prep.pickup) ? prep.pickup : prep.beatsPer;
    var beads = h('div.beads.big', [0, 1, 2].map(function () { return h('span.bead'); }));
    var mn = G.mnum(prep, from); var msg = h('p.say', 'Play measure ' + mn + ' again and again.');
    var alive = true, played = [], pass = 0, clean = 0, timers = [], piano = null;
    if (S.input === 'screen') { var rg = midiRange(prep, S.hands), lo = Math.max(36, rg[0] - 2), hi = Math.min(96, rg[1] + 2); while (T.isBlack(lo)) lo--; while (T.isBlack(hi)) hi++; piano = MQ.piano({ from: lo, to: hi }); }
    var count = prep.beatsPer, t0 = A.now() + 0.5 + count * spb;
    for (var c = 0; c < count; c++) A.hit(c === 0 ? 'tick' : 'tock', t0 - (count - c) * spb, 0.9);
    var passes = 8; for (var b = 0; b < passes * mBeats; b++) A.hit(b % prep.beatsPer === 0 ? 'tick' : 'tock', t0 + b * spb, mono ? 0 : 0.35);
    if (mono) MQ.micrec.start();
    var off = MQ.input.on(function (ev) { if (alive && ev.type === 'note') played.push({ t: ev.t - t0, m: ev.midi }); });
    function gradePass(k) {
      if (!alive) return;
      var a = k * mBeats * spb, bnd = (k + 1) * mBeats * spb, notes;
      if (mono) {
        var rec = MQ.micrec.peek(), rg = midiRange(prep, S.hands), tr = isRec ? 12 : 0;
        var s0 = Math.max(0, Math.floor((t0 + a - 0.3 - rec.t0) * rec.sr)), s1 = Math.min(rec.samples.length, Math.floor((t0 + bnd + 0.1 - rec.t0) * rec.sr));
        var startCtx = rec.t0 + s0 / rec.sr;
        notes = s1 > s0 ? G.trackNotes(rec.samples.subarray(s0, s1), rec.sr, { minMidi: rg[0] + tr - 2, maxMidi: rg[1] + tr + 2 }).map(function (n) { return { t: startCtx + n.t - t0 - a + startBeat * spb, m: n.m }; }) : [];
      } else notes = played.filter(function (x) { return x.t >= a - 0.25 && x.t < bnd - 0.25; }).map(function (x) { return { t: x.t - a + startBeat * spb, m: x.m }; });
      var g = G.grade(prep, notes, { bpm: bpm, hands: S.hands, mono: mono, transpose: isRec ? 12 : 0, fromMeasure: from, toMeasure: to });
      pass++;
      if (g.stars >= 3 || (g.notesPct === 100 && g.timePct >= 80)) clean++; else clean = 0;
      Array.prototype.forEach.call(beads.children, function (bd, i) { bd.className = 'bead' + (i < clean ? ' on' : ''); });
      msg.textContent = clean >= 3 ? '3 clean in a row!' : g.notesPct === 100 ? 'Clean! Again.' : 'Again, nice and slow.';
      if (clean >= 3) { alive = false; off(); V.earnOnce('loop:' + song.id + ':m' + mn, 1, song.title + ': measure ' + mn + ' clean'); setTimeout(function () { MQ.go('song2', { id: song.id }, { replace: true }); }, 1400); }
    }
    for (var k = 0; k < passes; k++) (function (k) { timers.push(setTimeout(function () { gradePass(k); }, Math.max(0, (t0 + (k + 1) * mBeats * spb + 0.3 - A.now()) * 1000))); })(k);
    var el = h('div.card.songplaying', [h('div.songhead', [h('h1.title', 'Measure ' + mn), h('div.chip.step', '3 clean in a row · ♩=' + bpm)]), msg, beads, wrap, piano ? piano.el : null, h('div.actions', [h('button.btn.primary.big', { onclick: function () { MQ.go('song2', { id: song.id }, { replace: true }); } }, '■ Stop')])]);
    return { el: el, title: 'Play Songs', bg: 'music_room', music: null, learning: true, practice: true, graded: true, cleanup: function () { alive = false; off(); timers.forEach(clearTimeout); if (mono) MQ.micrec.stop(); if (piano) piano.destroy(); } };
  };
})();

/* 34-learn.js */
/* Music Quest v2 — Learn: Read & Count. Units in Faber order and words, each with:
   quick check -> Learn (short, visual, with sound) -> Try with me -> Check (5 clear questions, 4 to pass, one "why")
   -> memory checks at +1/+3/+7 days -> Mastered -> a grown-up confirms with the PIN.
   No farming: a unit pays once when it is passed (then it is graduated and locked); memory checks pay once each. */
(function () {
  'use strict';
  var MQ = window.MQ, T = MQ.theory, N = MQ.notation, A = MQ.audio, V = MQ.v2, h = MQ.h;
  var LN = (MQ.learn = {});
  var pick = MQ.pick, shuffle = MQ.shuffle, R = MQ.rand;

  // ---------- helpers ----------
  function staff(o) { return N.staff(Object.assign({ maxH: 170 }, o)); }
  function one(n, clef, o) { return staff(Object.assign({ clef: clef || 'treble', notes: n + ':w', width: 170 }, o || {})); }
  function play(ms, bpm, inst) { return A.seq(ms.map(function (m) { return { m: m, d: 1 }; }), { bpm: bpm || 90, inst: inst }).done; }
  function playStr(s, bpm, o) { return A.seq(T.events(T.parse(s)), Object.assign({ bpm: bpm || 96 }, o || {})).done; }
  function q(prompt, answer, choices, o) { var x = { prompt: prompt, answer: String(answer), choices: choices.map(function (c) { return typeof c === 'object' ? c : { label: String(c), value: String(c) }; }) }; for (var k in o) x[k] = o[k]; return x; }
  function letters(right, n) { var L = ['C', 'D', 'E', 'F', 'G', 'A', 'B']; return shuffle([right].concat(shuffle(L.filter(function (l) { return l !== right; })).slice(0, (n || 3) - 1))); }
  function keys(o) { return N.keys(Object.assign({ maxH: 150 }, o)); }
  function pretty(n) { return MQ.grade.pretty(n); }
  var GUIDE = { C4: 'Middle C', G4: 'Treble G', F3: 'Bass F', C5: 'High C', C3: 'Low C' };
  var IV = { 2: '2nd', 3: '3rd', 4: '4th', 5: '5th', 6: '6th', 8: 'octave' };
  function intervalPair(n) { // two treble notes n steps apart (n = interval number)
    var lo = 30 + R(5), hiStep = lo + n - 1, up = Math.random() < 0.6;
    var a = T.stepName(up ? lo : hiStep), b = T.stepName(up ? hiStep : lo);
    return { a: a, b: b, up: up };
  }
  function pd(name) { return pretty(name); }

  // ---------- the units ----------
  // each: id, lane ('read'|'count'), title (Faber words), ican, learn: [{say, svg(), sound()}], gen(mode) -> question, why: [question]
  var U = [];
  function unit(o) { U.push(o); return o; }
  LN.UNITS = U;

  unit({ id: 'staff', lane: 'read', title: 'The staff', ican: 'I can find lines and spaces.',
    learn: [
      { say: 'The staff has 5 lines and 4 spaces.', svg: function () { return staff({ clef: 'none', notes: [], width: 360 }); } },
      { say: 'We count the lines from the bottom: 1 to 5.', svg: function () { return staff({ clef: 'none', lines: 5, notes: [{ n: 'E4', m: 64, d: 4, slot: 0, label: '1' }, { n: 'G4', m: 67, d: 4, slot: 2, label: '2' }, { n: 'B4', m: 71, d: 4, slot: 4, label: '3' }, { n: 'D5', m: 74, d: 4, slot: 6, label: '4' }, { n: 'F5', m: 77, d: 4, slot: 8, label: '5' }], labels: true, width: 360 }); } },
      { say: 'A line note has a line through its middle.', svg: function () { return staff({ clef: 'treble', notes: 'G4:w A4:w', width: 260 }); } },
    ],
    gen: function () {
      var t = R(3);
      if (t === 0) { var n = pick(['E4', 'F4', 'G4', 'A4', 'B4', 'C5', 'D5', 'E5', 'F5']), line = T.spell(n).step % 2 === 0; return q('Is this note on a line or a space?', line ? 'line' : 'space', [{ label: 'Line', value: 'line' }, { label: 'Space', value: 'space' }], { visual: function () { return one(n); }, id: 'staff:ls:' + n, reason: line ? 'A line goes through the middle of the note.' : 'The note sits between two lines.' }); }
      if (t === 1) { var L = 1 + R(5), nm = T.stepName(30 + (L - 1) * 2); return q('Which line is this note on?', 'line ' + L, shuffle(['line ' + L].concat(shuffle([1, 2, 3, 4, 5].filter(function (x) { return x !== L; })).slice(0, 2).map(function (x) { return 'line ' + x; }))), { visual: function () { return one(nm); }, id: 'staff:line:' + L, reason: 'Count up from the bottom line: that is line ' + L + '.' }); }
      return q('How many lines does a staff have?', '5', ['4', '5', '6'], { visual: function () { return staff({ clef: 'none', notes: [], width: 300 }); }, id: 'staff:count', reason: 'Five lines (and four spaces).' });
    },
    why: [q('Why is this note on a space?', 'gap', [{ label: 'It sits between two lines', value: 'gap' }, { label: 'It is very high', value: 'high' }, { label: 'It is a black note', value: 'black' }], { visual: function () { return one('A4'); }, reason: 'Space notes sit in the gap between two lines.' })] });

  unit({ id: 'clefs', lane: 'read', title: 'Treble and bass clef', ican: 'I can tell the treble clef from the bass clef.',
    learn: [
      { say: 'The treble clef is for high notes, usually the right hand.', svg: function () { return staff({ clef: 'treble', notes: [], width: 260 }); }, sound: function () { return play([72, 76, 79]); } },
      { say: 'The bass clef is for low notes, usually the left hand.', svg: function () { return staff({ clef: 'bass', notes: [], width: 260 }); }, sound: function () { return play([43, 48, 52]); } },
    ],
    gen: function () {
      var t = R(3);
      if (t === 0) { var tr = Math.random() < 0.5; return q('Which clef is this?', tr ? 'treble' : 'bass', [{ label: 'Treble clef', value: 'treble' }, { label: 'Bass clef', value: 'bass' }], { visual: function () { return staff({ clef: tr ? 'treble' : 'bass', notes: [], width: 220 }); }, id: 'clefs:which:' + tr, reason: tr ? 'The treble clef curls like a G.' : 'The bass clef has two dots.' }); }
      if (t === 1) return q('Which hand usually plays the bass clef?', 'left', [{ label: '🫲 Left hand', value: 'left' }, { label: '🫱 Right hand', value: 'right' }], { id: 'clefs:hand', reason: 'Bass clef notes are low, so the left hand plays them.' });
      var hi = Math.random() < 0.5; return q('Did you hear high or low notes?', hi ? 'high' : 'low', [{ label: '⬆ High (treble)', value: 'high' }, { label: '⬇ Low (bass)', value: 'low' }], { sound: function () { return play(hi ? [76, 79, 84] : [40, 43, 48]); }, id: 'clefs:hear', reason: hi ? 'Those notes were high: treble clef.' : 'Those notes were low: bass clef.' });
    },
    why: [q('Why is the treble clef also called the G clef?', 'g', [{ label: 'It curls around the G line', value: 'g' }, { label: 'G is the first letter', value: 'first' }, { label: 'It looks like a 6', value: 'six' }], { visual: function () { return one('G4'); }, reason: 'Its curl wraps around line 2, the G line.' })] });

  unit({ id: 'grand', lane: 'read', title: 'The grand staff', ican: 'I can read the grand staff.',
    learn: [
      { say: 'A brace joins the treble and bass staffs.', svg: function () { return staff({ clef: 'grand', notes: [], width: 260 }); } },
      { say: 'Middle C sits between them on its own little line.', svg: function () { return staff({ clef: 'grand', notes: [{ n: 'C4', m: 60, d: 4, staff: 'treble' }], width: 240 }); }, sound: function () { return play([60]); } },
    ],
    gen: function () {
      var t = R(3);
      if (t === 0) return q('What joins the two staffs?', 'brace', [{ label: 'A brace', value: 'brace' }, { label: 'A bar line', value: 'bar' }, { label: 'A clef', value: 'clef' }], { visual: function () { return staff({ clef: 'grand', notes: [], width: 220 }); }, id: 'grand:brace', reason: 'The curly brace joins the grand staff.' });
      if (t === 1) { var n = pick(['C3', 'E3', 'G3', 'E4', 'G4', 'B4', 'D5']), lh = T.spell(n).step < 28; return q('Which hand plays this note?', lh ? 'left' : 'right', [{ label: '🫲 Left hand', value: 'left' }, { label: '🫱 Right hand', value: 'right' }], { visual: function () { return staff({ clef: 'grand', notes: [{ n: n, m: T.midi(n), d: 4 }], width: 200 }); }, id: 'grand:hand:' + n, reason: lh ? 'It is on the bass staff: left hand.' : 'It is on the treble staff: right hand.' }); }
      return q('Where is Middle C?', 'between', [{ label: 'Between the staffs', value: 'between' }, { label: 'On the top line', value: 'top' }, { label: 'In the bass clef dots', value: 'dots' }], { id: 'grand:c', reason: 'Middle C sits between the two staffs.' });
    },
    why: [q('Why does Middle C need a little line?', 'between', [{ label: 'It sits between the staffs', value: 'between' }, { label: 'It is the loudest note', value: 'loud' }, { label: 'It is a black key', value: 'black' }], { reason: 'It is outside both staffs, so it gets its own ledger line.' })] });

  function guideQ(set, uid) {
    var n = pick(set), name = GUIDE[n], others = shuffle(set.filter(function (x) { return x !== n; })).slice(0, 2);
    return q('Which guide note is this?', name, shuffle([name].concat(others.map(function (o) { return GUIDE[o]; }))), { visual: function () { return staff({ clef: 'grand', notes: [{ n: n, m: T.midi(n), d: 4 }], width: 200 }); }, sound: function () { return play([T.midi(n)]); }, id: uid + ':' + n,
      reason: { C4: 'Middle C sits on its own line between the staffs.', G4: 'Treble G is on line 2, where the clef curls.', F3: 'Bass F is on line 4, between the bass clef dots.', C5: 'High C is in the 3rd space of the treble staff.', C3: 'Low C is in the 2nd space of the bass staff.' }[n] });
  }
  unit({ id: 'guide1', lane: 'read', title: 'Guide notes: Middle C, Treble G, Bass F', ican: 'I can find Middle C, Treble G and Bass F.',
    learn: [
      { say: 'Treble G: the clef curls around line 2.', svg: function () { return one('G4'); }, sound: function () { return play([67]); } },
      { say: 'Bass F: the two dots hug line 4.', svg: function () { return one('F3', 'bass'); }, sound: function () { return play([53]); } },
      { say: 'Middle C sits between the staffs.', svg: function () { return staff({ clef: 'grand', notes: [{ n: 'C4', m: 60, d: 4 }], width: 200 }); }, sound: function () { return play([60]); } },
    ],
    gen: function () { return guideQ(['C4', 'G4', 'F3'], 'guide1'); },
    why: [q('How can you find Bass F fast?', 'dots', [{ label: 'Between the clef\'s two dots', value: 'dots' }, { label: 'On the bottom line', value: 'bottom' }, { label: 'Above Middle C', value: 'above' }], { visual: function () { return one('F3', 'bass'); }, reason: 'The bass clef dots sit on either side of the F line.' })] });

  unit({ id: 'guide2', lane: 'read', title: 'Guide notes: High C and Low C', ican: 'I can find High C and Low C.',
    learn: [
      { say: 'High C (treble C) is in the 3rd space.', svg: function () { return one('C5'); }, sound: function () { return play([72]); } },
      { say: 'Low C (bass C) is in the 2nd space.', svg: function () { return one('C3', 'bass'); }, sound: function () { return play([48]); } },
      { say: 'Each is an octave from Middle C.', svg: function () { return staff({ clef: 'grand', notes: [{ n: 'C3', m: 48, d: 2 }, { n: 'C4', m: 60, d: 2 }, { n: 'C5', m: 72, d: 2 }], width: 320 }); }, sound: function () { return play([48, 60, 72]); } },
    ],
    gen: function () { return guideQ(['C4', 'G4', 'F3', 'C5', 'C3'], 'guide2'); },
    why: [q('Why are they all called C?', 'oct', [{ label: 'They are octaves apart', value: 'oct' }, { label: 'They are all loud', value: 'loud' }, { label: 'They are on lines', value: 'lines' }], { sound: function () { return play([48, 60, 72]); }, reason: 'Same letter, 8 notes apart: an octave.' })] });

  function intQ(set, uid) {
    var n = pick(set), pr = intervalPair(n);
    return q('What interval is this?', IV[n], shuffle([IV[n]].concat(shuffle(set.filter(function (x) { return x !== n; })).slice(0, 2).map(function (x) { return IV[x]; }))), { visual: function () { return staff({ clef: 'treble', notes: pr.a + ':h ' + pr.b + ':h', width: 240 }); }, sound: function () { return play([T.midi(pr.a), T.midi(pr.b)], 80); }, id: uid + ':' + n,
      reason: n === 2 ? 'Line to space (or space to line): a 2nd, a step.' : n === 3 ? 'Line to line (or space to space): a 3rd, a skip.' : n === 4 ? 'Count the lines and spaces: 4 notes, a 4th.' : n === 5 ? 'Count 5 notes, both ends included: a 5th.' : n === 6 ? 'Count 6 notes: a 6th.' : 'Same letter, 8 notes apart: an octave.' });
  }
  unit({ id: 'steps', lane: 'read', title: 'Intervals: 2nds step, 3rds skip', ican: 'I can read steps (2nds) and skips (3rds).',
    learn: [
      { say: 'A 2nd is a step: line to space.', svg: function () { return staff({ clef: 'treble', notes: 'E4:h F4:h', width: 220 }); }, sound: function () { return play([64, 65]); } },
      { say: 'A 3rd is a skip: line to line.', svg: function () { return staff({ clef: 'treble', notes: 'E4:h G4:h', width: 220 }); }, sound: function () { return play([64, 67]); } },
    ],
    gen: function () {
      if (Math.random() < 0.3) { var pr = intervalPair(pick([2, 3])); var upq = pr.up; return q('Does the music go up or down?', upq ? 'up' : 'down', [{ label: '↗ Up', value: 'up' }, { label: '↘ Down', value: 'down' }], { visual: function () { return staff({ clef: 'treble', notes: pr.a + ':h ' + pr.b + ':h', width: 220 }); }, id: 'steps:dir', reason: upq ? 'The second note is higher on the staff.' : 'The second note is lower on the staff.' }); }
      return intQ([2, 3], 'steps');
    },
    why: [q('Why is line to the next space a 2nd?', 'next', [{ label: 'They are next-door notes', value: 'next' }, { label: 'Two notes are black', value: 'black' }, { label: 'It skips a line', value: 'skip' }], { reason: 'Line to the next space is one step: a 2nd.' })] });
  unit({ id: 'int45', lane: 'read', title: 'Intervals: 4ths and 5ths', ican: 'I can read 4ths and 5ths.',
    learn: [
      { say: 'A 4th: count 4 notes, line to space.', svg: function () { return staff({ clef: 'treble', notes: 'C4:h F4:h', width: 220 }); }, sound: function () { return play([60, 65]); } },
      { say: 'A 5th: count 5 notes, line to line.', svg: function () { return staff({ clef: 'treble', notes: 'E4:h B4:h', width: 220 }); }, sound: function () { return play([64, 71]); } },
    ],
    gen: function () { return intQ([2, 3, 4, 5], 'int45'); },
    why: [q('How do you count a 5th from G?', 'gabcd', [{ label: 'G A B C D: D is the 5th', value: 'gabcd' }, { label: 'Skip 5 lines', value: 'lines' }, { label: 'Count black keys', value: 'black' }], { reason: 'Count the first note as 1: G A B C D.' })] });
  unit({ id: 'int68', lane: 'read', title: 'Intervals: 6ths and the octave', ican: 'I can read 6ths and octaves.',
    learn: [
      { say: 'A 6th: count 6 notes.', svg: function () { return staff({ clef: 'treble', notes: 'E4:h C5:h', width: 220 }); }, sound: function () { return play([64, 72]); } },
      { say: 'An octave: the same letter, 8 notes up.', svg: function () { return staff({ clef: 'treble', notes: 'C4:h C5:h', width: 220 }); }, sound: function () { return play([60, 72]); } },
    ],
    gen: function () { return intQ([3, 4, 5, 6, 8], 'int68'); },
    why: [q('Why do both notes of an octave share a name?', 'same', [{ label: 'Same letter, 8 notes apart', value: 'same' }, { label: 'They are next to each other', value: 'next' }, { label: 'Both are sharps', value: 'sharp' }], { sound: function () { return play([60, 72]); }, reason: 'An octave is the same letter, 8 notes away.' })] });

  unit({ id: 'ledger', lane: 'read', title: 'Ledger lines', ican: 'I can read notes on ledger lines.',
    learn: [
      { say: 'Ledger lines are little extra lines.', svg: function () { return staff({ clef: 'treble', notes: 'A5:h C6:h', width: 220 }); }, sound: function () { return play([81, 84]); } },
      { say: 'Count up or down from the staff.', svg: function () { return staff({ clef: 'treble', notes: 'C4:h A3:h', width: 220 }); }, sound: function () { return play([60, 57]); } },
    ],
    gen: function () {
      var set = [['C6', 'treble'], ['A5', 'treble'], ['B5', 'treble'], ['C4', 'treble'], ['A3', 'treble'], ['B3', 'treble'], ['E4', 'bass'], ['D4', 'bass'], ['C4', 'bass'], ['E2', 'bass'], ['C2', 'bass']];
      var x = pick(set), n = x[0], L = n[0];
      return q('What note is this?', L, letters(L), { visual: function () { return one(n, x[1]); }, sound: function () { return play([T.midi(n)]); }, id: 'ledger:' + n + x[1], pianoAnswer: true, reason: pd(n) + ': count lines and spaces from the ' + (x[1] === 'treble' ? 'treble' : 'bass') + ' staff.' });
    },
    why: [q('Why do some notes need ledger lines?', 'out', [{ label: 'They are above or below the staff', value: 'out' }, { label: 'They are sharps', value: 'sharp' }, { label: 'They are long notes', value: 'long' }], { reason: 'Ledger lines stretch the staff for very high or low notes.' })] });

  unit({ id: 'accidentals', lane: 'read', title: 'Sharps, flats and naturals', ican: 'I can read ♯, ♭ and ♮.',
    learn: [
      { say: 'A sharp ♯ means one key higher.', svg: function () { return keys({ from: 60, to: 67, marks: { 65: '#f3d98f', 66: '#7fc77f' }, labels: { 65: 'F' } }); }, sound: function () { return play([65, 66]); } },
      { say: 'A flat ♭ means one key lower.', svg: function () { return keys({ from: 64, to: 72, marks: { 71: '#f3d98f', 70: '#7fc77f' }, labels: { 71: 'B' } }); }, sound: function () { return play([71, 70]); } },
      { say: 'A natural ♮ cancels the sharp or flat.', svg: function () { return staff({ clef: 'treble', notes: [{ n: 'F#4', m: 66, d: 2 }, { n: 'Fn4', m: 65, d: 2 }], width: 240 }); }, sound: function () { return play([66, 65]); } },
    ],
    gen: function () {
      var t = R(3);
      if (t === 0) { var s = pick([['♯', 'one key higher'], ['♭', 'one key lower'], ['♮', 'back to plain']]); return q('What does ' + s[0] + ' mean?', s[1], shuffle(['one key higher', 'one key lower', 'back to plain']), { id: 'acc:sign:' + s[0], reason: s[0] + ' means ' + s[1] + '.' }); }
      if (t === 1) { var n = pick(['F#4', 'C#4', 'Bb4', 'Eb4', 'G#4']), nm = pretty(n), L7 = ['C', 'D', 'E', 'F', 'G', 'A', 'B'], nb = L7[(L7.indexOf(n[0]) + 1) % 7]; return q('What note is this?', nm, shuffle([nm, pretty(n[0]), pretty(nb + n[1])]), { visual: function () { return one(n); }, sound: function () { return play([T.midi(n)]); }, id: 'acc:name:' + n, reason: 'The sign before the note makes it ' + nm + '.' }); }
      return q('How long does a sharp last?', 'measure', [{ label: 'To the end of the measure', value: 'measure' }, { label: 'One note only', value: 'one' }, { label: 'The whole song', value: 'song' }], { id: 'acc:last', reason: 'A sharp or flat lasts until the bar line.' });
    },
    why: [q('The 2nd F has no sign. Why is it F♯?', 'lasts', [{ label: 'The sharp lasts the measure', value: 'lasts' }, { label: 'All Fs are sharp', value: 'all' }, { label: 'It is a mistake', value: 'oops' }], { visual: function () { return staff({ clef: 'treble', notes: [{ n: 'F#4', m: 66, d: 1 }, { n: 'G4', m: 67, d: 1 }, { n: 'F#4', m: 66, d: 1, hideAcc: true }, { n: 'E4', m: 64, d: 1 }], width: 300 }); }, reason: 'A sharp keeps working until the bar line.' })] });

  unit({ id: 'halfwhole', lane: 'read', title: 'Half steps and whole steps', ican: 'I can find half steps and whole steps.',
    learn: [
      { say: 'A half step: the very next key.', svg: function () { return keys({ from: 60, to: 67, marks: { 64: '#7fc77f', 65: '#7fc77f' }, labels: { 64: 'E', 65: 'F' } }); }, sound: function () { return play([64, 65]); } },
      { say: 'A whole step: skip one key.', svg: function () { return keys({ from: 60, to: 67, marks: { 60: '#f3d98f', 62: '#f3d98f' }, labels: { 60: 'C', 62: 'D' } }); }, sound: function () { return play([60, 62]); } },
    ],
    gen: function () {
      var a = 60 + R(10), half = Math.random() < 0.5, b = a + (half ? 1 : 2), mk = {}; mk[a] = '#f3d98f'; mk[b] = '#f3d98f';
      return q('Half step or whole step?', half ? 'half' : 'whole', [{ label: 'Half step', value: 'half' }, { label: 'Whole step', value: 'whole' }], { visual: function () { return keys({ from: 59, to: 74, marks: mk }); }, sound: function () { return play([a, b]); }, id: 'hw:' + a + ':' + b, reason: half ? 'No key in between: a half step.' : 'One key in between: a whole step.' });
    },
    why: [q('Why is E to F a half step?', 'none', [{ label: 'No black key between them', value: 'none' }, { label: 'They are far apart', value: 'far' }, { label: 'F is a sharp', value: 'sharp' }], { visual: function () { return keys({ from: 60, to: 67, marks: { 64: '#f3d98f', 65: '#f3d98f' } }); }, reason: 'E and F touch: nothing between them.' })] });

  unit({ id: 'majorscale', lane: 'read', title: 'The major scale pattern', ican: 'I can build a major scale: W W H W W W H.',
    learn: [
      { say: 'Major scales use whole, whole, half, whole, whole, whole, half.', svg: function () { return staff({ clef: 'treble', notes: 'C4:q D4:q E4:q F4:q G4:q A4:q B4:q C5:q', labels: ['', 'W', 'W', 'H', 'W', 'W', 'W', 'H'], width: 420 }); }, sound: function () { return play(T.scale('C major'), 140); } },
      { say: 'G major needs F♯ to keep the pattern.', svg: function () { return staff({ clef: 'treble', notes: T.scaleNames('G major', 1, 4).map(function (n) { return n + ':q'; }).join(' '), width: 420 }); }, sound: function () { return play(T.scale('G major'), 140); } },
    ],
    gen: function () {
      var t = R(3);
      if (t === 0) return q('Where are the half steps in a major scale?', '3-4 and 7-8', shuffle(['3-4 and 7-8', '1-2 and 5-6', '2-3 and 6-7']), { id: 'ms:half', reason: 'Steps 3-4 and 7-8 are the half steps.' });
      if (t === 1) { var k = pick(['G major', 'D major', 'F major']), nm = T.scaleNames(k, 1, 4), sev = nm[k === 'F major' ? 3 : 6], lab = pretty(sev); return q('Which note is special in ' + T.key(k).label + '?', lab, shuffle([lab, pretty(sev.replace(/[#b]/, '')), pretty(k === 'F major' ? 'E4' : 'G4')]).filter(function (v, i, a) { return a.indexOf(v) === i; }), { id: 'ms:special:' + k, reason: T.key(k).label + ' uses ' + lab + ' to keep W W H W W W H.' }); }
      return q('Which pattern makes a major scale?', 'W W H W W W H', shuffle(['W W H W W W H', 'W H W W H W W', 'H W W W H W W']), { sound: function () { return play(T.scale('C major'), 140); }, id: 'ms:pattern', reason: 'Major: whole, whole, half, whole, whole, whole, half.' });
    },
    why: [q('Why does G major need F♯?', 'half', [{ label: 'So 7 to 8 is a half step', value: 'half' }, { label: 'F is too low', value: 'low' }, { label: 'To sound sad', value: 'sad' }], { reason: 'F♯ to G is a half step, like B to C in C major.' })] });

  function ksQ(set, uid) {
    var k = pick(set), others = shuffle(set.filter(function (x) { return x !== k; })).slice(0, 2);
    return q('Which key is this?', T.key(k).label, shuffle([k].concat(others)).map(function (x) { return T.key(x).label; }), { visual: function () { return staff({ clef: 'treble', key: k, notes: [], width: 260 }); }, id: uid + ':' + k,
      reason: T.key(k).acc === 0 ? (k.indexOf('minor') > 0 ? 'No sharps or flats: A minor (or C major).' : 'No sharps or flats: C major.') : T.key(k).acc > 0 ? T.key(k).acc + ' sharp' + (T.key(k).acc > 1 ? 's' : '') + ': ' + T.key(k).label + '. The last sharp is the 7th note.' : -T.key(k).acc + ' flat' + (T.key(k).acc < -1 ? 's' : '') + ': ' + T.key(k).label + '.' });
  }
  unit({ id: 'keysig', lane: 'read', title: 'Key signatures: C, G, F, D', ican: 'I can name the keys C, G, F and D major.',
    learn: [
      { say: 'G major has one sharp: F♯.', svg: function () { return staff({ clef: 'treble', key: 'G major', notes: [], width: 240 }); } },
      { say: 'F major has one flat: B♭.', svg: function () { return staff({ clef: 'treble', key: 'F major', notes: [], width: 240 }); } },
      { say: 'D major has two sharps: F♯ and C♯.', svg: function () { return staff({ clef: 'treble', key: 'D major', notes: [], width: 240 }); } },
    ],
    gen: function () {
      if (Math.random() < 0.3) { var k = pick(['G major', 'D major', 'F major']), n = Math.abs(T.key(k).acc); return q('How many ' + (T.key(k).acc > 0 ? 'sharps' : 'flats') + ' are in ' + T.key(k).label + '?', String(n), ['1', '2', '3'], { id: 'ks:count:' + k, reason: T.key(k).label + ' has ' + n + '.' }); }
      return ksQ(['C major', 'G major', 'F major', 'D major'], 'ks');
    },
    why: [q('A key with sharps: how do you name it?', 'up', [{ label: 'A half step above the last sharp', value: 'up' }, { label: 'The first sharp', value: 'first' }, { label: 'Count the lines', value: 'lines' }], { visual: function () { return staff({ clef: 'treble', key: 'D major', notes: [], width: 240 }); }, reason: 'Last sharp C♯, a half step up is D: D major.' })] });

  unit({ id: 'myscales', lane: 'read', title: 'My scales: A harmonic minor, D♭ and A♭ major', ican: 'I can read A harmonic minor, D♭ major and A♭ major.',
    learn: [
      { say: 'A harmonic minor raises the 7th: G♯.', svg: function () { return staff({ clef: 'treble', notes: T.scaleNames('A minor', 1, 4).map(function (n) { return n + ':q'; }).join(' '), width: 420 }); }, sound: function () { return play(T.scale('A minor', 1, 4), 140); } },
      { say: 'A♭ major has 4 flats.', svg: function () { return staff({ clef: 'treble', key: 'Ab major', notes: [], width: 260 }); }, sound: function () { return play(T.scale('Ab major', 1, 4), 140); } },
      { say: 'D♭ major has 5 flats.', svg: function () { return staff({ clef: 'treble', key: 'Db major', notes: [], width: 260 }); }, sound: function () { return play(T.scale('Db major', 1, 4), 140); } },
    ],
    gen: function () {
      var t = R(4);
      if (t === 0) return q('Which note is raised in A harmonic minor?', 'G♯', shuffle(['G♯', 'F♯', 'C♯']), { visual: function () { return staff({ clef: 'treble', notes: T.scaleNames('A minor', 1, 4).map(function (n) { return n + ':q'; }).join(' '), width: 420 }); }, sound: function () { return play(T.scale('A minor', 1, 4), 140); }, id: 'my:hm', reason: 'The 7th note, G, goes up to G♯.' });
      if (t === 1) return q('How many flats are in A♭ major?', '4', ['3', '4', '5'], { id: 'my:ab', reason: 'A♭ major: B♭ E♭ A♭ D♭, four flats.' });
      if (t === 2) return q('How many flats are in D♭ major?', '5', ['4', '5', '6'], { id: 'my:db', reason: 'D♭ major: B♭ E♭ A♭ D♭ G♭, five flats.' });
      return ksQ(['Ab major', 'Db major', 'F major'], 'my:ks');
    },
    why: [q('What makes A minor harmonic?', 'raised', [{ label: 'The 7th note is raised', value: 'raised' }, { label: 'It has no sharps', value: 'none' }, { label: 'It starts on C', value: 'c' }], { reason: 'Harmonic minor lifts the 7th: G becomes G♯.' })] });

  unit({ id: 'dynamics', lane: 'read', title: 'Dynamics: p, mp, mf, f, cresc., dim.', ican: 'I can read loud and soft signs.',
    learn: [
      { say: 'p is soft, f is loud.', svg: function () { return dynSvg(['p', 'f']); }, sound: function () { return playStr('C4:q E4:q G4:h', 100, { vel: 0.12 }).then(function () { return playStr('C4:q E4:q G4:h', 100, { vel: 1 }); }); } },
      { say: 'mp is medium soft, mf is medium loud.', svg: function () { return dynSvg(['mp', 'mf']); } },
      { say: 'Crescendo (cresc.) grows louder; diminuendo (dim.) gets softer.', svg: function () { return dynSvg(['cresc.', 'dim.']); } },
    ],
    gen: function () {
      var t = R(3);
      if (t === 0) { var d = pick([['mf', 'medium loud'], ['mp', 'medium soft'], ['p', 'soft'], ['f', 'loud']]); return q('What does ' + d[0] + ' mean?', d[1], shuffle([d[1]].concat(shuffle(['soft', 'loud', 'medium loud', 'medium soft'].filter(function (x) { return x !== d[1]; })).slice(0, 2))), { visual: function () { return dynSvg([d[0]]); }, id: 'dyn:' + d[0], reason: d[0] + ' means ' + d[1] + '.' }); }
      if (t === 1) return q('Which is softer?', 'p', [{ label: 'p', value: 'p' }, { label: 'mp', value: 'mp' }], { id: 'dyn:softer', reason: 'p (piano) is softer than mp (mezzo piano).' });
      var loud = Math.random() < 0.5; return q('Loud or soft?', loud ? 'f' : 'p', [{ label: 'f (loud)', value: 'f' }, { label: 'p (soft)', value: 'p' }], { sound: function () { return playStr('G4:q E4:q C4:h', 100, { vel: loud ? 1 : 0.1 }); }, id: 'dyn:hear', reason: loud ? 'That was loud: f.' : 'That was soft: p.' });
    },
    why: [q('What does cresc. ask you to do?', 'grow', [{ label: 'Get louder little by little', value: 'grow' }, { label: 'Play faster', value: 'fast' }, { label: 'Stop', value: 'stop' }], { visual: function () { return dynSvg(['cresc.']); }, reason: 'Crescendo: grow louder, bit by bit.' })] });
  function dynSvg(list) { var w = 120 * list.length; return '<svg viewBox="0 0 ' + w + ' 70" xmlns="http://www.w3.org/2000/svg" style="max-height:110px">' + list.map(function (d, i) { var x = 60 + i * 120; if (d === 'cresc.' || d === 'dim.') return '<path d="M' + (x - 45) + ' ' + (d === 'cresc.' ? 35 : 20) + ' L ' + (x + 45) + ' ' + (d === 'cresc.' ? 20 : 35) + ' M ' + (x - 45) + ' ' + (d === 'cresc.' ? 35 : 50) + ' L ' + (x + 45) + ' ' + (d === 'cresc.' ? 50 : 35) + '" stroke="#1b1a17" stroke-width="3" fill="none"/><text x="' + x + '" y="66" font-size="16" text-anchor="middle" font-style="italic">' + d + '</text>'; return '<text x="' + x + '" y="48" font-size="40" text-anchor="middle" font-family="Georgia,serif" font-style="italic" font-weight="700">' + d + '</text>'; }).join('') + '</svg>'; }

  unit({ id: 'articulation', lane: 'read', title: 'Staccato, legato, ties and slurs', ican: 'I can play staccato and legato and tell a tie from a slur.',
    learn: [
      { say: 'Staccato dots: short and crisp, detached.', svg: function () { return staff({ clef: 'treble', notes: 'C4:q! E4:q! G4:q! E4:q!', width: 300 }); }, sound: function () { return playStr('C4:q! E4:q! G4:q! E4:q!', 110); } },
      { say: 'A slur: connect different notes smoothly.', svg: function () { return staff({ clef: 'treble', notes: 'C4:q D4:q E4:q F4:q', arcs: [[0, 3, 'slur']], width: 300 }); }, sound: function () { return playStr('C4:q D4:q E4:q F4:q', 100); } },
      { say: 'A tie joins two of the same note: hold it.', svg: function () { return staff({ clef: 'treble', notes: 'G4:h G4:h', arcs: [[0, 1, 'tie']], width: 240 }); }, sound: function () { return A.seq([{ m: 67, d: 4 }], { bpm: 100 }).done; } },
    ],
    gen: function () {
      var t = R(3);
      if (t === 0) { var st = Math.random() < 0.5; return q('Staccato or legato?', st ? 'staccato' : 'legato', [{ label: 'Staccato (short)', value: 'staccato' }, { label: 'Legato (smooth)', value: 'legato' }], { sound: function () { return playStr(st ? 'E4:q! D4:q! C4:q! D4:q!' : 'E4:q D4:q C4:q D4:q', 100, { legato: !st }); }, id: 'art:hear', reason: st ? 'Short and bouncy: staccato.' : 'Smooth and connected: legato.' }); }
      if (t === 1) { var tie = Math.random() < 0.5; return q('Is this a tie or a slur?', tie ? 'tie' : 'slur', [{ label: 'Tie', value: 'tie' }, { label: 'Slur', value: 'slur' }], { visual: function () { return staff({ clef: 'treble', notes: tie ? 'A4:h A4:h' : 'A4:h C5:h', arcs: [[0, 1, tie ? 'tie' : 'slur']], width: 240 }); }, id: 'art:tie:' + tie, reason: tie ? 'Same note joined: a tie. Hold it.' : 'Different notes: a slur. Connect them.' }); }
      return q('What do staccato dots mean?', 'short', [{ label: 'Short and detached', value: 'short' }, { label: 'Hold longer', value: 'long' }, { label: 'Play louder', value: 'loud' }], { visual: function () { return staff({ clef: 'treble', notes: 'G4:q! G4:q! G4:h', width: 260 }); }, id: 'art:dots', reason: 'Staccato: crisp, short, bounce off the key.' });
    },
    why: [q('Why is this a tie, not a slur?', 'same', [{ label: 'It joins two of the same note', value: 'same' }, { label: 'It is shorter', value: 'short' }, { label: 'It has dots', value: 'dots' }], { visual: function () { return staff({ clef: 'treble', notes: 'E4:h E4:h', arcs: [[0, 1, 'tie']], width: 240 }); }, reason: 'A tie always joins the same pitch.' })] });

  unit({ id: 'tempo', lane: 'read', title: 'Tempo words: Allegro, Moderato, Andante', ican: 'I can read tempo words.',
    learn: [
      { say: 'Allegro: fast and lively.', sound: function () { return playStr('C4:q D4:q E4:q F4:q G4:h', 160); } },
      { say: 'Moderato: medium speed.', sound: function () { return playStr('C4:q D4:q E4:q F4:q G4:h', 108); } },
      { say: 'Andante: a walking speed.', sound: function () { return playStr('C4:q D4:q E4:q F4:q G4:h', 76); } },
    ],
    gen: function () {
      var t = R(2), w = pick([['Allegro', 'fast', 160], ['Moderato', 'medium', 108], ['Andante', 'walking', 72]]);
      if (t === 0) return q('What does ' + w[0] + ' mean?', w[1], shuffle(['fast', 'medium', 'walking']), { id: 'tempo:' + w[0], reason: w[0] + ' means ' + (w[1] === 'walking' ? 'at a walking speed' : w[1]) + '.' });
      return q('Which tempo word fits?', w[0], shuffle(['Allegro', 'Moderato', 'Andante']), { sound: function () { return playStr('E4:q D4:q C4:q D4:q E4:h', w[2]); }, id: 'tempo:hear', reason: 'That speed was ' + w[0] + '.' });
    },
    why: [q('Which tempo is between Andante and Allegro?', 'Moderato', ['Moderato', 'Allegro', 'Andante'], { reason: 'Moderato is the middle speed.' })] });

  unit({ id: 'fingering', lane: 'read', title: 'Fingering and thumb crossings', ican: 'I can use the right fingers and cross my thumb.',
    learn: [
      { say: 'Thumbs are 1, pinkies are 5, in both hands.', svg: function () { return keys({ from: 60, to: 67, fingers: { 60: 1, 62: 2, 64: 3, 65: 4, 67: 5 } }); } },
      { say: 'Right hand up: thumb tucks under after 3.', svg: function () { return keys({ from: 60, to: 72, fingers: { 60: 1, 62: 2, 64: 3, 65: 1, 67: 2, 69: 3, 71: 4, 72: 5 } }); }, sound: function () { return play(T.scale('C major'), 140); } },
      { say: 'Left hand up: finger 3 crosses over the thumb.', svg: function () { return keys({ from: 48, to: 60, fingers: { 48: 5, 50: 4, 52: 3, 53: 2, 55: 1, 57: 3, 59: 2, 60: 1 } }); }, sound: function () { return play(T.scale('C major', 1, 3), 140); } },
    ],
    gen: function () {
      var t = R(3);
      if (t === 0) { var f = 1 + R(5), nm = { 1: 'thumb', 2: 'pointer', 3: 'middle', 4: 'ring', 5: 'pinky' }; return q('Which finger is number ' + f + '?', nm[f], shuffle([nm[f]].concat(shuffle(['thumb', 'pointer', 'middle', 'ring', 'pinky'].filter(function (x) { return x !== nm[f]; })).slice(0, 2))), { id: 'fing:' + f, reason: 'Finger ' + f + ' is the ' + nm[f] + '.' }); }
      if (t === 1) { var rh = Math.random() < 0.5; return q('Which hand plays a thumb-under here?', rh ? 'right' : 'left', [{ label: '🫱 Right hand', value: 'right' }, { label: '🫲 Left hand', value: 'left' }], { visual: function () { return rh ? staff({ clef: 'treble', notes: 'C4:q D4:q E4:q F4:q G4:q', labels: ['1', '2', '3', '1', '2'], width: 340 }) : staff({ clef: 'bass', notes: 'G3:q F3:q E3:q D3:q C3:q', labels: ['1', '2', '3', '1', '2'], width: 340 }); }, id: 'fing:hand:' + rh, reason: rh ? 'Treble clef going up: the right thumb tucks under.' : 'Bass clef going down: the left thumb tucks under.' }); }
      return q('Left hand going up: which finger crosses over the thumb?', '3', ['2', '3', '5'], { visual: function () { return keys({ from: 48, to: 60, fingers: { 48: 5, 50: 4, 52: 3, 53: 2, 55: 1 } }); }, id: 'fing:lh3', reason: 'After the thumb, finger 3 crosses over.' });
    },
    why: [q('Why do we cross the thumb under?', 'smooth', [{ label: 'To keep going smoothly', value: 'smooth' }, { label: 'To play louder', value: 'loud' }, { label: 'To rest the hand', value: 'rest' }], { reason: 'Five fingers, eight notes: the thumb crossing keeps it smooth.' })] });

  unit({ id: 'octaves', lane: 'read', title: 'Watch the octaves', ican: 'I can read and jump octaves.',
    learn: [
      { say: 'An octave jump: same letter, 8 notes away.', svg: function () { return staff({ clef: 'grand', notes: [{ n: 'G2', m: 43, d: 2 }, { n: 'G3', m: 55, d: 2 }], width: 240 }); }, sound: function () { return play([43, 55, 43, 55], 110); } },
      { say: 'Look first: which C is it?', svg: function () { return staff({ clef: 'grand', notes: [{ n: 'C3', m: 48, d: 2 }, { n: 'C4', m: 60, d: 2 }, { n: 'C5', m: 72, d: 2 }], width: 300 }); }, sound: function () { return play([48, 60, 72]); } },
    ],
    gen: function () {
      var t = R(2);
      if (t === 0) { var n = pick(['C3', 'C4', 'C5']), name = GUIDE[n]; return q('Which C is this?', name, shuffle(['Low C', 'Middle C', 'High C']), { visual: function () { return staff({ clef: 'grand', notes: [{ n: n, m: T.midi(n), d: 4 }], width: 200 }); }, sound: function () { return play([T.midi(n)]); }, id: 'oct:c:' + n, reason: { C3: 'Low C: 2nd space of the bass staff.', C4: 'Middle C: between the staffs.', C5: 'High C: 3rd space of the treble staff.' }[n] }); }
      var a = pick(['G3', 'F3', 'D4', 'A3']), b = T.name(T.midi(a) + 12), opts = [b, T.name(T.midi(a) + 7), T.name(T.midi(a) + 5)];
      return q('Which note is an octave higher?', b, shuffle(opts).map(function (x) { return { label: '', value: x, svg: one(x, T.midi(x) < 60 ? 'bass' : 'treble', { maxH: 110 }) }; }), { visual: function () { return one(a, T.midi(a) < 60 ? 'bass' : 'treble'); }, id: 'oct:up:' + a, reason: 'Same letter, 8 notes up: ' + pretty(b) + '.' });
    },
    why: [q('Why look before an octave jump?', 'land', [{ label: 'To land on the right key', value: 'land' }, { label: 'To play louder', value: 'loud' }, { label: 'To change the tempo', value: 'tempo' }], { reason: 'Look, stretch, then jump: land on the right note.' })] });

  function chordName(k, roman) { var t = T.key(k).tonic, sc = T.scaleNames(k, 1, 3); var r = roman === 'I' ? sc[0] : roman === 'IV' ? sc[3] : sc[4]; return pretty(r) + (roman === 'V7' ? '7' : ''); }
  unit({ id: 'chords', lane: 'read', title: 'Chords: I, IV and V7 in C, G and F', ican: 'I can play I, IV and V7 in C, G and F.',
    learn: [
      { say: 'I is the home chord: C E G in C.', svg: function () { return staff({ clef: 'treble', notes: 'C4+E4+G4:w', width: 200 }); }, sound: function () { return A.seq([{ m: [60, 64, 67], d: 2 }], { bpm: 80 }).done; } },
      { say: 'IV is built on note 4: F A C.', svg: function () { return staff({ clef: 'treble', notes: 'C4+F4+A4:w', width: 200 }); }, sound: function () { return A.seq([{ m: [60, 65, 69], d: 2 }], { bpm: 80 }).done; } },
      { say: 'V7 wants to go home to I.', svg: function () { return staff({ clef: 'treble', notes: 'B3+F4+G4:h C4+E4+G4:h', width: 260 }); }, sound: function () { return A.seq([{ m: [59, 65, 67], d: 2 }, { m: [60, 64, 67], d: 2 }], { bpm: 80 }).done; } },
    ],
    gen: function () {
      var t = R(3), k = pick(['C major', 'G major', 'F major']), rn = pick(['I', 'IV', 'V7']);
      if (t === 0) return q('In ' + T.key(k).label + ', the ' + rn + ' chord is…', chordName(k, rn), shuffle(['I', 'IV', 'V7'].map(function (r) { return chordName(k, r); })), { id: 'ch:' + k + rn, reason: 'In ' + T.key(k).label + ', ' + rn + ' is ' + chordName(k, rn) + '.' });
      if (t === 1) { var P = T.primary('C major'), pickc = pick(['I', 'IV', 'V7']); return q('C chord, then which chord?', pickc, ['I', 'IV', 'V7'], { sound: function () { return A.seq([{ m: P.I, d: 2 }, { m: P[pickc], d: 2 }], { bpm: 80 }).done; }, id: 'ch:hear', reason: { I: 'It stayed home: I.', IV: 'It moved up to IV.', V7: 'It wanted to go home: V7.' }[pickc] }); }
      var roots = { I: 'C4+E4+G4', IV: 'C4+F4+A4', V7: 'B3+F4+G4' }; return q('Which chord is this (key of C)?', rn, ['I', 'IV', 'V7'], { visual: function () { return staff({ clef: 'treble', notes: roots[rn] + ':w', width: 200 }); }, id: 'ch:read:' + rn, reason: rn + ' in C is ' + chordName('C major', rn) + '.' });
    },
    why: [q('Why is V7 called "seven"?', 'seventh', [{ label: 'It has a 7th above its root', value: 'seventh' }, { label: 'It has 7 notes', value: 'notes' }, { label: 'It is chord number 7', value: 'num' }], { reason: 'G7 adds F, a 7th above G.' })] });

  // ---------- Count lane: rhythm units (the clear rhythm flow lives in 35-rhythm.js) ----------
  function beatsQ(code, uid) { var d = T.durOf(code); var names = { q: 'quarter note', h: 'half note', w: 'whole note', 'h.': 'dotted half note', 'q.': 'dotted quarter note', e: 'eighth note' }; return q('How many beats does a ' + names[code] + ' get?', String(d), shuffle([String(d)].concat(shuffle(['1', '2', '3', '4', '½', '1½'].filter(function (x) { return x !== String(d) && x !== (d === 0.5 ? '½' : d === 1.5 ? '1½' : ''); })).slice(0, 2))).map(function (x) { return x === '0.5' ? '½' : x === '1.5' ? '1½' : x; }), { visual: function () { return staff({ clef: 'none', lines: 1, notes: [{ n: 'B4', m: 71, d: d, slot: 0 }], padTop: 4, padBottom: 2, maxH: 120, endBar: false, stemsUp: true, width: 160 }); }, id: uid + ':' + code, reason: 'A ' + names[code] + ' gets ' + (d === 0.5 ? '½' : d === 1.5 ? '1½' : d) + ' beat' + (d === 1 ? '' : 's') + '.' }); }
  function fixBeats(x) { x.answer = x.answer === '0.5' ? '½' : x.answer === '1.5' ? '1½' : x.answer; return x; }
  function restQ(code) { var d = T.durOf(code); var nm = { q: 'quarter rest', h: 'half rest', w: 'whole rest', e: 'eighth rest' }[code]; return fixBeats(q('How many beats does this rest get?', String(d), shuffle(['½', '1', '2', '4'].filter(function (x) { return x !== (d === 0.5 ? '½' : String(d)); }).slice(0, 2).concat([d === 0.5 ? '½' : String(d)])), { visual: function () { return staff({ clef: 'none', lines: 5, notes: [{ n: null, m: null, d: d }], padTop: 3, padBottom: 2, maxH: 130, endBar: false, width: 160 }); }, id: 'rest:' + code, reason: 'A ' + nm + ' is ' + (d === 0.5 ? 'half a beat' : d + ' beat' + (d > 1 ? 's' : '')) + ' of silence.' })); }
  function rUnit(o) { o.lane = 'count'; return unit(o); }
  rUnit({ id: 'beat', title: 'Steady beat and quarter notes', ican: 'I can keep a steady beat.', rhythm: { pats: ['q q q q', 'q q h'], ts: '4/4' },
    gen: function () { return Math.random() < 0.5 ? beatsQ('q', 'beat') : LN.hearQ(['q q q q', 'q q h', 'h h'], 'beat'); },
    why: [q('Why count while you play?', 'even', [{ label: 'To keep the beat even', value: 'even' }, { label: 'To play louder', value: 'loud' }, { label: 'To finish faster', value: 'fast' }], { reason: 'Counting keeps every beat the same length.' })] });
  rUnit({ id: 'longnotes', title: 'Half notes and whole notes', ican: 'I can hold half and whole notes.', rhythm: { pats: ['h h', 'w', 'q q h', 'h q q'], ts: '4/4' },
    gen: function () { var t = R(3); return t === 0 ? beatsQ('h', 'long') : t === 1 ? beatsQ('w', 'long') : LN.hearQ(['h h', 'w', 'q q h', 'h q q'], 'long'); },
    why: [q('A whole note: when do you let go?', 'after4', [{ label: 'After counting 1-2-3-4', value: 'after4' }, { label: 'Right away', value: 'now' }, { label: 'After 2 beats', value: 'two' }], { reason: 'Hold it for all 4 beats.' })] });
  rUnit({ id: 'rests', title: 'Rests: count them!', ican: 'I can count rests properly.', rhythm: { pats: ['q q r q', 'q r q r', 'h r q', 'q q h', 'r q q q'], ts: '4/4' },
    gen: function () { var t = R(3); return t === 0 ? restQ(pick(['q', 'h', 'w'])) : t === 1 ? LN.hearQ(['q q r q', 'q r q q', 'h r q'], 'rests') : q('Which beat is silent?', 'Beat 3', ['Beat 2', 'Beat 3', 'Beat 4'], { visual: function () { return LN.rhythmSvg('q q r q', '4/4'); }, id: 'rests:which', reason: 'The rest is on beat 3: count it silently.' }); },
    why: [q('What do you do on a rest?', 'count', [{ label: 'Count it silently', value: 'count' }, { label: 'Skip it', value: 'skip' }, { label: 'Play softly', value: 'soft' }], { reason: 'Rests are beats too: count them.' })] });
  rUnit({ id: 'threefour', title: 'Dotted half notes and 3/4 time', ican: 'I can count in 3/4.', rhythm: { pats: ['h q', 'q q q', 'h.', 'q h'], ts: '3/4' },
    gen: function () { var t = R(3); return t === 0 ? beatsQ('h.', 'tf') : t === 1 ? q('How many beats are in one 3/4 measure?', '3', ['2', '3', '4'], { visual: function () { return LN.rhythmSvg('h q', '3/4'); }, id: 'tf:beats', reason: 'The top number says 3 beats.' }) : LN.hearQ(['h q', 'q q q', 'h.'], 'tf', '3/4'); },
    why: [q('Why is a dotted half 3 beats?', 'dot', [{ label: 'The dot adds half: 2 + 1', value: 'dot' }, { label: 'It has 3 lines', value: 'lines' }, { label: 'It is in 3/4', value: 'ts' }], { reason: 'A dot adds half the value: 2 + 1 = 3.' })] });
  rUnit({ id: 'eighths', title: 'Eighth notes: 1 + 2 +', ican: 'I can count eighth notes: 1 + 2 +.', rhythm: { pats: ['q q e e q', 'e e q e e q', 'e e e e q q', 'q e e q q'], ts: '4/4' },
    gen: function () { var t = R(3); return t === 0 ? q('How many eighth notes fit in one beat?', '2', ['1', '2', '4'], { id: 'e8:count', reason: 'Two eighths: "1 +".' }) : t === 1 ? LN.hearQ(['q q e e q', 'e e q q q', 'q e e q q'], 'e8') : q('How do we count two eighth notes?', '1 +', ['1 2', '1 +', '1 + 2'], { visual: function () { return LN.rhythmSvg('e e q q q', '4/4'); }, id: 'e8:words', reason: 'Two eighths share a beat: "1 +".' }); },
    why: [q('Why are eighth notes faster?', 'half', [{ label: 'Each is half a beat', value: 'half' }, { label: 'They are higher', value: 'high' }, { label: 'They are louder', value: 'loud' }], { reason: 'Two eighths fit into one beat.' })] });
  rUnit({ id: 'twofour', title: '2/4 time', ican: 'I can count in 2/4.', rhythm: { pats: ['q q', 'h', 'e e q', 'q e e'], ts: '2/4' },
    gen: function () { return Math.random() < 0.5 ? q('How many beats are in one 2/4 measure?', '2', ['2', '3', '4'], { visual: function () { return LN.rhythmSvg('q q', '2/4'); }, id: 'tw:beats', reason: 'The top number says 2 beats.' }) : LN.hearQ(['q q', 'h', 'e e q'], 'tw', '2/4'); },
    why: [q('What does the top number of 2/4 tell you?', 'beats', [{ label: 'Beats in each measure', value: 'beats' }, { label: 'How loud to play', value: 'loud' }, { label: 'Which hand plays', value: 'hand' }], { reason: 'Top number: beats per measure.' })] });
  rUnit({ id: 'dottedq', title: 'Dotted quarter and eighth', ican: 'I can play dotted quarter + eighth.', rhythm: { pats: ['q. e q q', 'q q q. e', 'q. e h'], ts: '4/4' },
    gen: function () { return Math.random() < 0.5 ? fixBeats(beatsQ('q.', 'dq')) : LN.hearQ(['q. e q q', 'q q q q', 'q. e h'], 'dq'); },
    why: [q('How do you count a dotted quarter + eighth?', 'w', [{ label: '"1 - + 2" then "+"', value: 'w' }, { label: '"1 2 3"', value: 'x' }, { label: '"1 + 2 +" fast', value: 'y' }], { reason: 'Hold through "1 +", the eighth comes on the "+" of 2.' })] });
  rUnit({ id: 'eighthrest', title: 'Eighth rests', ican: 'I can count eighth rests.', rhythm: { pats: ['e re q q q', 'q e re q q', 're e q h'], ts: '4/4' },
    gen: function () { return Math.random() < 0.5 ? restQ('e') : LN.hearQ(['q e re q q', 'q q q q', 'e re q q q'], 'er'); },
    why: [q('How long is an eighth rest?', 'half', [{ label: 'Half a beat', value: 'half' }, { label: 'One beat', value: 'one' }, { label: 'Two beats', value: 'two' }], { reason: 'Same as an eighth note: half a beat.' })] });
  rUnit({ id: 'ties', title: 'Ties: hold across the bar', ican: 'I can count tied notes.', rhythm: { pats: ['q q h', 'h q q'], ts: '4/4' },
    gen: function () { var a = pick([['h', 'q', 3], ['q', 'q', 2], ['h', 'h', 4]]); return q('How many beats do these tied notes get?', String(a[2]), ['2', '3', '4'], { visual: function () { return staff({ clef: 'treble', notes: 'G4:' + a[0] + ' G4:' + a[1], arcs: [[0, 1, 'tie']], width: 220 }); }, id: 'tie:' + a.join(''), reason: 'Add them up: ' + T.durOf(a[0]) + ' + ' + T.durOf(a[1]) + ' = ' + a[2] + '.' }); },
    why: [q('Do you play the second tied note again?', 'no', [{ label: 'No, just keep holding', value: 'no' }, { label: 'Yes, play it again', value: 'yes' }], { reason: 'A tie means hold: do not play it again.' })] });

  // ---------- names: "Read 3 · Guide notes" ----------
  var SHORT = { staff: 'The staff', clefs: 'Treble and bass clef', grand: 'The grand staff', guide1: 'Guide notes', guide2: 'High C and Low C', steps: '2nds and 3rds',
    int45: '4ths and 5ths', int68: '6ths and octaves', ledger: 'Ledger lines', accidentals: 'Sharps, flats, naturals', halfwhole: 'Half and whole steps',
    majorscale: 'Major scale pattern', keysig: 'Key signatures', myscales: 'My scales', dynamics: 'Dynamics', articulation: 'Staccato, legato, ties',
    tempo: 'Tempo words', fingering: 'Fingering', octaves: 'Octave jumps', chords: 'I, IV and V7', beat: 'Steady beat', longnotes: 'Half and whole notes',
    rests: 'Rests', threefour: '3/4 time', eighths: 'Eighth notes', twofour: '2/4 time', dottedq: 'Dotted quarter', eighthrest: 'Eighth rests', ties: 'Ties' };
  LN.label = function (u) { var lane = LN.lane(u.lane); return (u.lane === 'read' ? 'Read ' : 'Count ') + (lane.indexOf(u) + 1) + ' · ' + (SHORT[u.id] || u.title); };
  LN.STEP_WORD = { quick: 'Start', learn: 'Learn it', try: 'Try with me', check: 'Check', mem: 'Memory check', review: 'Review', locked: 'Done' };

  // ---------- state ----------
  LN.unit = function (id) { for (var i = 0; i < U.length; i++) if (U[i].id === id) return U[i]; return null; };
  LN.lane = function (lane) { return U.filter(function (u) { return u.lane === lane; }); };
  LN.st = function (id) { var u = MQ.P.learn.units[id]; return u || {}; };
  function stw(id) { var u = MQ.P.learn.units[id]; if (!u) u = MQ.P.learn.units[id] = {}; return u; }
  LN.stw = stw;
  var MEM = [['d1', 1], ['d3', 3], ['d7', 7]];
  LN.MEM = MEM;
  // n LOCAL days after a stored time: an ISO timestamp is UTC (in a Pacific evening its date part is already tomorrow),
  // so take the local day of that moment; a plain "YYYY-MM-DD" is already a local day
  function localDay(iso) { var s = String(iso || ''); if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return MQ.parseDay(s); var t = new Date(s); return isNaN(t.getTime()) ? MQ.parseDay(s.slice(0, 10)) : new Date(t.getFullYear(), t.getMonth(), t.getDate()); }
  function addDays(iso, n) { var d = localDay(iso); d.setDate(d.getDate() + n); return MQ.today(d); }
  LN.memDue = function (id) {
    var s = LN.st(id); if (!s.graduated || s.mastered) return null;
    var mem = s.mem || {};
    for (var i = 0; i < MEM.length; i++) {
      var k = MEM[i][0]; if (mem[k] && mem[k].done) continue;
      var due = (mem[k] && mem[k].due) || addDays(s.graduated, MEM[i][1]);
      return { stage: k, due: due, ready: due <= MQ.today() };
    }
    return null;
  };
  LN.status = function (id) {
    var s = LN.st(id);
    if (s.confirmed) return 'confirmed';
    if (s.mastered) return 'mastered';
    if (s.graduated) return 'graduated';
    if (s.quick || s.learned || s.tried || (s.check && s.check.tries)) return 'learning';
    return 'new';
  };
  /** the next step for a unit: quick | learn | try | check | mem | locked | done */
  LN.next = function (id) {
    var s = LN.st(id), md = LN.memDue(id);
    if (s.graduated) { if (md && md.ready) return 'mem'; if (s.review || MQ.who.loaded === 'grownup') return 'review'; return 'locked'; }
    if (!s.quick) return 'quick';
    if (s.quick.score === 3) return 'check';
    if (!s.learned) return 'learn';
    if (!s.tried) return 'try';
    return 'check';
  };
  /** what to do next in Learn: due memory checks first, then the first unit not graduated (Read lane, then Count) */
  LN.nextOverall = function () {
    for (var i = 0; i < U.length; i++) { var md = LN.memDue(U[i].id); if (md && md.ready) return { unit: U[i], step: 'mem', stage: md.stage }; }
    var order = LN.order();
    for (var j = 0; j < order.length; j++) { var u = order[j]; if (!LN.st(u.id).graduated) return { unit: u, step: LN.next(u.id) }; }
    return null;
  };
  /** interleave the two lanes so rhythm comes early (Faber teaches reading and counting together) */
  LN.order = function () {
    var r = LN.lane('read'), c = LN.lane('count'), out = [];
    var pat = [r, r, c, r, c, r, r, c, r, c, r, r, c, r, c, r, r, c, r, c, r, r, c, r, c, r, r, c, r, r];
    var ri = 0, ci = 0;
    pat.forEach(function (lane) { if (lane === r && ri < r.length) out.push(r[ri++]); else if (lane === c && ci < c.length) out.push(c[ci++]); });
    while (ri < r.length) out.push(r[ri++]); while (ci < c.length) out.push(c[ci++]);
    return out;
  };
  LN.counts = function () { var o = { graduated: 0, mastered: 0, confirmed: 0, learning: 0 }; U.forEach(function (u) { var s = LN.status(u.id); if (s === 'graduated') o.graduated++; else if (s === 'mastered') { o.mastered++; } else if (s === 'confirmed') { o.confirmed++; } else if (s === 'learning') o.learning++; }); o.passed = o.graduated + o.mastered + o.confirmed; return o; };

  // ---------- making question sets ----------
  LN.questions = function (u, n, withWhy) {
    var out = [], seen = {}, guard = 0;
    while (out.length < n && guard++ < 60) {
      var x = u.gen();
      var sig = x.id || x.prompt;
      if (seen[sig] && guard < 40) continue;
      seen[sig] = 1; out.push(x);
    }
    if (withWhy && u.why && u.why.length) out.splice(Math.min(3, out.length), 0, Object.assign({ why: true, id: u.id + ':why' }, pick(u.why)));
    if (u.lane === 'count' && withWhy) out.splice(1, 0, LN.tapQ(u));
    return out.slice(0, withWhy ? 5 : n);
  };

  // ---------- the Learn door ----------
  MQ.screens.learn = function (p) {
    var order = LN.order(), nx = LN.nextOverall();
    var idx = p.idx != null ? MQ.clamp(p.idx, 0, order.length - 1) : (nx ? order.indexOf(nx.unit) : 0);
    if (idx < 0) idx = 0;
    var u = order[idx], st = LN.status(u.id), s = LN.st(u.id), step = LN.next(u.id), md = LN.memDue(u.id);
    var badge = { new: 'New', learning: 'Learning', graduated: 'Graduated 🎓', mastered: 'Mastered ⭐', confirmed: 'Confirmed ✔' }[st];
    var dots = ['quick', 'learn', 'try', 'check', 'd1', 'd3', 'd7'].map(function (k) {
      var done = k === 'quick' ? !!s.quick : k === 'learn' ? !!(s.learned || (s.quick && s.quick.score === 3)) : k === 'try' ? !!(s.tried || (s.quick && s.quick.score === 3)) : k === 'check' ? !!s.graduated : !!(s.mem && s.mem[k] && s.mem[k].done);
      return h('span.ldot' + (done ? '.done' : ''), { title: k }, { quick: 'Q', learn: 'L', try: 'T', check: '✔', d1: '1', d3: '3', d7: '7' }[k]);
    });
    var label = { quick: '▶ Start', learn: '▶ Learn it', try: '▶ Try with me', check: '▶ Check', mem: '▶ Memory check', review: '↻ Review (no tokens)', locked: md ? 'Next memory check: ' + md.due.slice(5) : (st === 'mastered' ? 'Mastered!' : 'Done') }[step];
    var el = h('div.card.center.learncard', [
      h('div.chip', (u.lane === 'read' ? '📖 ' : '🥁 ') + LN.label(u).split(' · ')[0] + ' · ' + badge),
      h('h1.title', u.title),
      h('p.say', u.ican),
      h('div.ldots', dots),
      h('div.actions.nav', [
        h('button.btn.arrow', { 'aria-label': 'Previous unit', disabled: idx === 0, onclick: function () { MQ.go('learn', { idx: idx - 1 }, { replace: true }); } }, '◀'),
        h('button.btn.primary.big', { disabled: step === 'locked', onclick: function () { MQ.audio.sfx('select'); LN.open(u.id, step); } }, label),
        h('button.btn.arrow', { 'aria-label': 'Next unit', disabled: idx === order.length - 1, onclick: function () { MQ.go('learn', { idx: idx + 1 }, { replace: true }); } }, '▶'),
      ]),
      st === 'mastered' && MQ.who.loaded === 'kid' ? h('div.actions', [h('button.btn', { onclick: function () { MQ.parent.askPin('A grown-up confirms this unit?').then(function (ok) { if (!ok) return; var w = stw(u.id); w.confirmed = new Date().toISOString(); MQ.save(); V.earnOnce('unit:' + u.id + ':confirmed', 1, 'Confirmed: ' + u.title); MQ.refresh(); }); } }, '👏 Grown-up: confirm')]) : null,
    ]);
    return { el: el, title: 'Learn: Read & Count', bg: u.lane === 'read' ? 'temple_of_dawn' : 'hillhaven', music: 'field', learning: false };
  };
  LN.open = function (id, step) {
    if (step === 'learn') MQ.go('unitLearn', { id: id });
    else if (step === 'locked') return;
    else MQ.go('unitQs', { id: id, mode: step });
  };

  // ---------- Learn slides (rhythm units use the rhythm flow) ----------
  MQ.screens.unitLearn = function (p) {
    var u = LN.unit(p.id);
    if (u.lane === 'count') return MQ.screens.rhythmFlow({ id: u.id, mode: 'learn' });
    var k = p.k || 0, sl = u.learn[k];
    var vis = sl.svg ? MQ.svg(sl.svg(), 'visual') : h('div.visual.big-emoji', '🎵');
    var last = k >= u.learn.length - 1;
    var el = h('div.card.center.lesson', [
      h('div.chip', u.title + ' · ' + (k + 1) + ' of ' + u.learn.length),
      h('p.say.big', sl.say), vis,
      h('div.actions', [
        sl.sound ? h('button.btn', { onclick: function () { MQ.audio.sfx('tap'); sl.sound(); } }, '🔊 Hear it') : null,
        h('button.btn.primary.big', { onclick: function () { if (!last) { MQ.go('unitLearn', { id: u.id, k: k + 1 }, { replace: true }); return; } var w = stw(u.id); w.learned = new Date().toISOString(); MQ.save(); MQ.go('unitQs', { id: u.id, mode: 'try' }, { replace: true }); } }, last ? 'Try with me ▶' : 'Next ▶'),
      ]),
    ]);
    if (sl.sound) setTimeout(function () { try { sl.sound(); } catch (e) {} }, 450);
    return { el: el, title: 'Learn', bg: 'temple_of_dawn', music: null, learning: true, repeat: !!LN.st(u.id).graduated, graded: true };
  };

  // ---------- questions: quick check, try with me, check, memory check, review ----------
  MQ.screens.unitQs = function (p) {
    var u = LN.unit(p.id), mode = p.mode;
    var n = mode === 'quick' ? 3 : mode === 'try' ? 3 : mode === 'check' ? 5 : 3;
    var qs = p.qs || LN.questions(u, n, mode === 'check');
    var i = p.i || 0, res = p.res || [];
    var x = qs[i];
    var host = h('div.qhost');
    var head = h('div.chip', u.title + ' · ' + { quick: 'Quick check', try: 'Try with me', check: 'Check', mem: 'Memory check', review: 'Review' }[mode] + ' · ' + (i + 1) + ' of ' + qs.length);
    var bar = h('div.dots', qs.map(function (_, k) { return h('span.dot' + (k < i ? (res[k] ? '.done' : '.miss') : k === i ? '.now' : '')); }));
    var el = h('div.card.center.lesson', [head, bar, host]);
    var repeat = mode === 'review' || (mode !== 'mem' && !!LN.st(u.id).graduated);
    function next(ok, misses) {
      var r2 = res.concat([ok]);
      if (i + 1 < qs.length) MQ.go('unitQs', { id: u.id, mode: mode, qs: qs, i: i + 1, res: r2 }, { replace: true });
      else LN.finish(u, mode, r2);
    }
    LN.ask(host, x, { mode: mode, unit: u, repeat: repeat, done: next });
    return { el: el, title: 'Learn', bg: u.lane === 'read' ? 'temple_of_dawn' : 'hillhaven', music: null, learning: true, repeat: repeat, graded: true };
  };
  /** one question: big prompt, picture, optional sound, big answers; after a miss show the reason */
  LN.ask = function (host, x, o) {
    LN._cur = x;
    if (x.kind === 'tap') return MQ.rhythm.tapQuestion(host, x, o);
    var answered = false, misses = 0;
    var prompt = h('p.q', x.prompt);
    var vis = x.visual ? MQ.svg(x.visual(), 'visual') : null;
    var reason = h('div.reason', { hidden: true });
    var grid = h('div.choices' + (x.choices.some(function (c) { return c.svg; }) ? '.pics' : '') + (x.choices.length > 3 ? '.four' : ''));
    var btns = x.choices.map(function (c) {
      var b = h('button.choice' + (c.label && c.label.length <= 3 ? '.big' : ''), { 'data-value': c.value, onclick: function () { choose(c, b); } }, [c.svg ? MQ.svg(c.svg, 'cpic') : null, c.label ? h('span.clabel', c.label) : null]);
      grid.appendChild(b); return b;
    });
    var acts = h('div.actions');
    if (x.sound) acts.appendChild(h('button.btn', { onclick: function () { MQ.audio.sfx('tap'); x.sound(); } }, '🔊 Hear it'));
    MQ.append(host, [x.why ? h('div.chip.why', '🤔 Why?') : null, prompt, vis, grid, reason, acts]);
    if (x.sound) setTimeout(function () { if (!answered) try { x.sound(); } catch (e) {} }, 400);
    function choose(c, b) {
      if (answered) return;
      var ok = String(c.value) === String(x.answer);
      if (ok) {
        answered = true; b.classList.add('right'); MQ.audio.sfx('correct');
        if (o.mode === 'check' && misses === 0 && !o.repeat) V.gemcoinsOnce('q:' + (x.id || x.prompt), 1, 'Right answer');
        if (o.mode === 'try' && misses > 0) { /* a fix after a miss: learning, no tokens */ }
        setTimeout(function () { o.done(misses === 0, misses); }, 650);
        return;
      }
      misses++; b.classList.add('wrong'); b.disabled = true; MQ.audio.sfx('wrong');
      reason.hidden = false; reason.innerHTML = '';
      MQ.append(reason, [h('b', 'Not quite. '), x.reason || '']);
      if (o.mode === 'try') { // Try with me: read the reason, then try again
        if (misses >= 2) { var right = btns.filter(function (bb) { return bb.getAttribute('data-value') === String(x.answer); })[0]; if (right) right.classList.add('reveal'); }
        return;
      }
      // quick check, check, memory check: the miss counts; read why, then go on
      answered = true;
      btns.forEach(function (bb) { bb.disabled = true; if (bb.getAttribute('data-value') === String(x.answer)) bb.classList.add('reveal'); });
      acts.innerHTML = '';
      acts.appendChild(h('button.btn.primary.big', { onclick: function () { o.done(false, misses); } }, 'Got it ▶'));
    }
  };
  /** end of a set: quick check -> learn or check; try -> check; check -> graduate (pays once); memory check -> next stage */
  LN.finish = function (u, mode, res) {
    var right = res.filter(Boolean).length, total = res.length, w = stw(u.id), now = new Date().toISOString();
    var out = { u: u, mode: mode, right: right, total: total, pay: [] };
    if (mode === 'quick') { w.quick = { at: now, score: right }; out.next = right === total ? 'check' : 'learn'; }
    else if (mode === 'try') { w.tried = now; out.next = 'check'; }
    else if (mode === 'check') {
      w.check = w.check || { tries: 0, best: 0 }; w.check.tries++; w.check.best = Math.max(w.check.best, right);
      out.passed = right >= 4;
      if (out.passed && !w.graduated) {
        w.graduated = now; w.mem = {};
        var r = V.earnOnce('unit:' + u.id + ':pass', 2, 'Learned: ' + u.title); if (r.paid) out.pay.push('+' + r.paid + ' ♪');
        var rr = V.gemcoinsOnce('unit:' + u.id + ':pass', 10, u.title); if (rr) out.pay.push('+' + V.plural(rr, 'gemcoin'));
        MQ.wallet.secret('first_lesson');
      }
      out.next = out.passed ? 'done' : (right >= 3 ? 'check' : 'learn');
    }
    else if (mode === 'mem') {
      var md = LN.memDue(u.id);
      if (md) {
        w.mem = w.mem || {};
        if (right >= 2) {
          w.mem[md.stage] = { due: md.due, done: now };
          var r2 = V.earnOnce('check:' + u.id + ':' + md.stage, 1, 'Memory check: ' + u.title); if (r2.paid) out.pay.push('+' + r2.paid + ' ♪');
          if (md.stage === 'd7') { w.mastered = now; var r3 = V.earnOnce('unit:' + u.id + ':mastered', 2, 'Mastered: ' + u.title); if (r3.paid) out.pay.push('+' + r3.paid + ' ♪ Mastered'); }
          out.passed = true;
        } else { w.mem[md.stage] = { due: addDays(now, 1) }; out.passed = false; }
      }
    }
    else if (mode === 'review') { out.passed = right >= 4; }
    MQ.save();
    if (MQ.sync) MQ.sync.summary();
    LN.lastResult = out;
    MQ.go('unitDone', { id: u.id }, { replace: true });
  };
  MQ.screens.unitDone = function (p) {
    var r = LN.lastResult; if (!r || r.u.id !== p.id) return MQ.screens.home();
    var u = r.u, title, say, primary;
    if (r.mode === 'quick') { title = r.right === r.total ? 'You know this!' : 'Let\'s learn it.'; say = r.right === r.total ? 'Ready for the Check?' : 'Short and easy, with sound.'; primary = r.right === r.total ? ['▶ Check', function () { MQ.go('unitQs', { id: u.id, mode: 'check' }, { replace: true }); }] : ['▶ Learn it', function () { MQ.go('unitLearn', { id: u.id }, { replace: true }); }]; }
    else if (r.mode === 'try') { title = 'Nice work!'; say = 'Now the Check: 4 of 5 to pass.'; primary = ['▶ Check', function () { MQ.go('unitQs', { id: u.id, mode: 'check' }, { replace: true }); }]; }
    else if (r.mode === 'check') { title = r.passed ? 'Graduated 🎓' : r.right + ' of 5'; say = r.passed ? 'Memory checks come back in 1, 3 and 7 days.' : (r.right >= 3 ? 'So close! Try the Check again.' : 'Let\'s look at it once more.'); primary = r.passed ? ['▶ Next', function () { var nx = LN.nextOverall(); if (nx) LN.open(nx.unit.id, nx.step); else MQ.go('learn', {}, { replace: true }); }] : r.right >= 3 ? ['▶ Check again', function () { MQ.go('unitQs', { id: u.id, mode: 'check' }, { replace: true }); }] : ['▶ Learn it', function () { MQ.go('unitLearn', { id: u.id }, { replace: true }); }]; }
    else if (r.mode === 'mem') { title = r.passed ? 'Remembered!' : 'Almost'; say = r.passed ? (LN.st(u.id).mastered ? 'Mastered ⭐ Ask a grown-up to confirm.' : 'See you at the next memory check.') : 'We will try again tomorrow.'; primary = ['🏠 Home', function () { MQ.home(); }]; }
    else { title = 'Review done'; say = 'Review is practice: no tokens.'; primary = ['🏠 Home', function () { MQ.home(); }]; }
    // v2.3: inside Today the drill ends after its check (pass or not); from Review, back to Review
    var secondary = ['🏠 Home', function () { MQ.home(); }];
    var ended = r.mode === 'check' || r.mode === 'mem' || r.mode === 'review';
    if (MQ.path && MQ.path.active() && ended) { primary = ['▶ Finish today', function () { MQ.path.stepDone(3, { unit: u.id, mode: r.mode, passed: !!r.passed }); }]; secondary = null; }
    else if (MQ.path && MQ.path.ctx === 'review' && ended) { primary = ['▶ Review', function () { MQ.go('reviewHub', {}, { replace: true }); }]; }
    else if (primary[0] === '🏠 Home') secondary = null;
    var el = h('div.card.center.done', [
      r.mode === 'check' || r.mode === 'mem' ? h('div.stars', [V.stars(r.passed ? (r.right >= 5 ? 3 : r.right >= 4 ? 2 : 1) : 0, 64)]) : null,
      h('h1.title', title), h('p.say', say),
      r.pay.length ? h('div.reward', r.pay.map(function (x) { return h('span.rw', x); })) : null,
      h('div.actions', [h('button.btn.primary.big', { 'data-key': 'next', onclick: primary[1] }, primary[0]), secondary ? h('button.btn', { 'data-key': 'home', onclick: secondary[1] }, secondary[0]) : null]),
    ]);
    return { el: el, title: 'Learn', bg: 'temple_of_dawn', music: r.passed ? 'victory' : null, learning: false };
  };
})();

/* 35-rhythm.js */
/* Music Quest v2 — the Rhythm lane: see one measure -> hear it -> count aloud with the beat lit up ("1 + 2 +")
   -> tap along on ONE big pad (space bar, a tap, or a clap into the mic) -> early / on time / late under each note
   -> "Which rhythm did you hear?". No drum kit. */
(function () {
  'use strict';
  var MQ = window.MQ, T = MQ.theory, A = MQ.audio, D = MQ.dsp, LN = MQ.learn, V = MQ.v2, h = MQ.h;
  var RH = (MQ.rhythm = {});
  var DUR = { w: 4, 'h.': 3, h: 2, 'q.': 1.5, q: 1, e: 0.5, s: 0.25, r: 1, re: 0.5, rh: 2, rw: 4 };
  /** 'q e e r h' -> [{code, d, rest, start}] */
  RH.parse = function (pat) {
    var t = 0;
    return String(pat).trim().split(/\s+/).map(function (c) { c = c.replace(/~$/, ''); var d = DUR[c] || 1, rest = c[0] === 'r'; var e = { code: c, d: d, rest: rest, start: t }; t += d; return e; });
  };
  RH.beats = function (ts) { return T.tsBeats(ts || '4/4'); };
  function countLabel(start) { var b = Math.floor(start + 1e-6), f = start - b; return Math.abs(f - 0.5) < 0.01 ? '+' : Math.abs(f) < 0.01 ? String(b + 1) : ''; }
  /** a clear one-measure picture: notes spaced by beat, count words under each note, the beat row under that */
  RH.svg = function (pat, ts, o) {
    o = o || {};
    var ev = RH.parse(pat), beats = RH.beats(ts), W = o.width || (window.innerWidth < 700 ? 430 : 620), x0 = 46, x1 = W - 20, bw = (x1 - x0) / beats, y = 62, parts = [];
    parts.push('<line x1="' + (x0 - 30) + '" y1="' + y + '" x2="' + x1 + '" y2="' + y + '" stroke="#4a4337" stroke-width="1.6"/>');
    parts.push('<line x1="' + x1 + '" y1="' + (y - 18) + '" x2="' + x1 + '" y2="' + (y + 18) + '" stroke="#1b1a17" stroke-width="2"/>');
    var tsp = String(ts || '4/4').split('/');
    parts.push('<text x="' + (x0 - 22) + '" y="' + (y - 4) + '" font-size="22" font-weight="800" text-anchor="middle" font-family="Georgia,serif">' + tsp[0] + '</text><text x="' + (x0 - 22) + '" y="' + (y + 18) + '" font-size="22" font-weight="800" text-anchor="middle" font-family="Georgia,serif">' + tsp[1] + '</text>');
    // beams for eighths inside one beat
    var groups = {}; ev.forEach(function (e, i) { if (!e.rest && e.d < 1) { var g = Math.floor(e.start + 1e-6); (groups[g] = groups[g] || []).push(i); } });
    var beamed = {}; Object.keys(groups).forEach(function (g) { var a = groups[g]; if (a.length > 1) { var xs = a.map(function (i) { return x0 + ev[i].start * bw + 16 + 6; }); parts.push('<rect x="' + xs[0] + '" y="' + (y - 40) + '" width="' + (xs[xs.length - 1] - xs[0] + 1.6) + '" height="6" fill="#1b1a17"/>'); a.forEach(function (i) { beamed[i] = 1; }); } });
    ev.forEach(function (e, i) {
      var x = x0 + e.start * bw + 16;
      var cls = 'rn' + (o.marks && o.marks[i] ? ' ' + o.marks[i] : '');
      parts.push('<g class="' + cls + '" data-i="' + i + '">');
      if (e.rest) {
        var g = e.d >= 4 ? '\uD834\uDD3B' : e.d >= 2 ? '\uD834\uDD3C' : e.d >= 1 ? '\uD834\uDD3D' : '\uD834\uDD3E';
        parts.push('<text class="rg" x="' + x + '" y="' + (y + (e.d >= 2 ? 2 : 12)) + '" font-size="40" text-anchor="middle" font-family="Noto Music, serif">' + g + '</text>');
      } else {
        var hollow = e.d >= 2;
        parts.push('<ellipse class="' + (hollow ? 'hh' : 'hd') + '" cx="' + x + '" cy="' + y + '" rx="8.4" ry="6" transform="rotate(-22 ' + x + ' ' + y + ')" stroke-width="' + (hollow ? 2.6 : 1) + '"/>');
        if (e.d < 4) parts.push('<line class="st" x1="' + (x + 7.4) + '" y1="' + y + '" x2="' + (x + 7.4) + '" y2="' + (y - 40) + '" stroke-width="2"/>');
        if (e.d < 1 && !beamed[i]) parts.push('<path class="stf" d="M' + (x + 7.4) + ' ' + (y - 40) + ' c 2 12 14 14 9 30 c 2 -12 -5 -16 -9 -20z"/>');
        if ([3, 1.5].indexOf(e.d) >= 0) parts.push('<circle class="stf" cx="' + (x + 15) + '" cy="' + (y - 2) + '" r="2.6"/>');
      }
      var lab = countLabel(e.start);
      parts.push('<text class="cw' + (e.rest ? ' restw' : '') + '" x="' + x + '" y="' + (y + 40) + '" font-size="22" font-weight="800" text-anchor="middle">' + (e.rest ? '(' + lab + ')' : lab) + '</text>');
      parts.push('<text class="fbk" x="' + x + '" y="' + (y + 96) + '" font-size="17" font-weight="800" text-anchor="middle"></text>');
      parts.push('</g>');
    });
    // the beat row: 1 + 2 + 3 + 4 +
    for (var k = 0; k < beats * 2; k++) {
      var xx = x0 + (k / 2) * bw + 16;
      parts.push('<text class="bt" data-k="' + k + '" x="' + xx + '" y="' + (y + 70) + '" font-size="' + (k % 2 ? 17 : 20) + '" font-weight="700" text-anchor="middle">' + (k % 2 ? '+' : String(k / 2 + 1)) + '</text>');
    }
    parts.push('<rect class="playhead" x="' + (x0 + 8) + '" y="' + (y - 50) + '" width="4" height="120" rx="2" style="transform:translateX(0px)"/>');
    return '<svg class="rsvg" data-bw="' + bw + '" viewBox="0 0 ' + W + ' ' + (o.feedback === false ? 140 : 170) + '" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="rhythm" style="max-height:' + (o.maxH || 200) + 'px">' + parts.join('') + '</svg>';
  };
  LN.rhythmSvg = function (pat, ts) { return RH.svg(pat, ts, { feedback: false, maxH: 130 }); };
  /** play the measure: drum-free woodblock sound for notes, soft clicks for beats; returns {t0, spb, done} */
  RH.play = function (pat, ts, bpm, o) {
    o = o || {};
    var ev = RH.parse(pat), beats = RH.beats(ts), spb = 60 / bpm, t0 = (o.when != null ? o.when : A.now() + 0.2);
    for (var b = 0; b < beats; b++) A.hit(b === 0 ? 'tick' : 'tock', t0 + b * spb, o.clickVel != null ? o.clickVel : 0.35);
    if (o.notes !== false) ev.forEach(function (e) { if (!e.rest) A.note(76, { when: t0 + e.start * spb, dur: Math.min(e.d * spb * 0.9, 0.9), inst: 'bell', vel: 0.7 }); });
    return { t0: t0, spb: spb, end: t0 + beats * spb, ev: ev };
  };
  /** light up the beat row and move the playhead from t0 for one measure */
  RH.animate = function (svgEl, ts, t0, spb, onEnd) {
    var beats = RH.beats(ts), bw = +svgEl.getAttribute('data-bw'), head = svgEl.querySelector('.playhead');
    var bts = svgEl.querySelectorAll('.bt'), raf, scale = 1;
    try { scale = svgEl.getBoundingClientRect().width / svgEl.viewBox.baseVal.width; } catch (e) {}
    function f() {
      var b = (A.now() - t0) / spb;
      if (b >= 0 && b < beats) {
        if (head) head.style.transform = 'translateX(' + (b * bw * scale) + 'px)';
        var k = Math.floor(b * 2);
        Array.prototype.forEach.call(bts, function (x) { x.classList.toggle('on', +x.getAttribute('data-k') === k); });
      }
      if (b >= beats) { Array.prototype.forEach.call(bts, function (x) { x.classList.remove('on'); }); if (head) head.style.transform = 'translateX(0px)'; if (onEnd) onEnd(); return; }
      raf = requestAnimationFrame(f);
    }
    raf = requestAnimationFrame(f);
    return function () { cancelAnimationFrame(raf); };
  };

  // ---------- clap into the mic: sudden loud sounds become taps ----------
  var clapOff = null, quiet = true, lastClap = 0;
  RH.clapMode = function (on) {
    if (clapOff) { clapOff(); clapOff = null; }
    if (!on) return Promise.resolve(false);
    return MQ.mic.start().then(function (ok) {
      if (!ok) return false;
      clapOff = MQ.on('miclevel', function (lvl) {
        var t = A.now();
        if (lvl > 0.12 && quiet && t - lastClap > 0.14) { lastClap = t; quiet = false; MQ.input.emit({ type: 'tap', src: 'clap', t: t - 0.03 }); }
        if (lvl < 0.05) quiet = true;
      });
      return true;
    });
  };

  // ---------- one tap try: count-in, tap, feedback under each note ----------
  /** returns a controller: start() -> Promise<{score, grades, pass}> */
  RH.tapTry = function (stage, pat, ts, bpm, opts) {
    opts = opts || {};
    var wrap = MQ.svg(RH.svg(pat, ts), 'visual rwrap'), svgEl = wrap.querySelector('svg');
    var count = h('div.countin', '');
    var pad = h('button.tapbig', { 'aria-label': 'Tap', type: 'button' }, [h('span.tapicon', '👏'), h('span.taplbl', 'TAP (or Space)')]);
    MQ.append(stage, [wrap, count, pad]);
    var taps = [], listening = false, off = null, stopAnim = null;
    function hit(t) { if (!listening) return; taps.push(t); pad.classList.add('hit'); setTimeout(function () { pad.classList.remove('hit'); }, 90); A.hit('wood', null, 0.5); }
    pad.addEventListener('pointerdown', function (e) { e.preventDefault(); hit(MQ.input.ctxTime(e)); });
    MQ.input.tapListeners++;
    off = MQ.input.on(function (ev) { if (ev.type === 'tap' && ev.src !== 'pad') hit(ev.t); });
    var ctl = {
      start: function () {
        return new Promise(function (resolve) {
          var beats = RH.beats(ts), spb = 60 / bpm, t0 = A.now() + 0.4 + beats * spb;
          taps = []; Array.prototype.forEach.call(svgEl.querySelectorAll('.rn'), function (g) { g.classList.remove('ok', 'early', 'late', 'missed'); g.querySelector('.fbk').textContent = ''; });
          for (var c = 0; c < beats; c++) (function (k) { var when = t0 - (beats - k) * spb; A.hit(k === 0 ? 'tick' : 'tock', when, 0.9); setTimeout(function () { count.textContent = String(k + 1); count.classList.add('show'); }, Math.max(0, (when - A.now()) * 1000)); })(c);
          setTimeout(function () { count.textContent = ''; count.classList.remove('show'); listening = true; }, Math.max(0, (t0 - A.now() - 0.15) * 1000));
          for (var b = 0; b < beats; b++) A.hit('tock', t0 + b * spb, 0.3);
          stopAnim = RH.animate(svgEl, ts, t0, spb);
          var ev = RH.parse(pat), lat = A.latency() + ((MQ.P && MQ.P.settings.latencyMs) || 0) / 1000;
          var expT = ev.filter(function (e) { return !e.rest; }).map(function (e) { return t0 + e.start * spb + lat; });
          RH._last = { expected: expT, t0: t0, spb: spb };
          setTimeout(function () {
            listening = false;
            var r = D.scoreTaps(expT, taps, { window: Math.min(0.3, spb * 0.45), perfect: 0.08, good: 0.15 });
            var notes = ev.map(function (e, i) { return { e: e, i: i }; }).filter(function (x) { return !x.e.rest; });
            r.grades.forEach(function (g, k) {
              var gEl = svgEl.querySelector('.rn[data-i="' + notes[k].i + '"]'), fb = gEl.querySelector('.fbk');
              var cls = g.grade === 'miss' ? 'missed' : g.grade === 'perfect' || g.grade === 'good' ? 'ok' : g.err < 0 ? 'early' : 'late';
              if (g.grade === 'ok' || ((g.grade === 'good') && Math.abs(g.err) > 0.12)) cls = g.err < 0 ? 'early' : 'late';
              gEl.classList.add(cls);
              fb.textContent = cls === 'ok' ? 'on time' : cls === 'missed' ? 'missed' : cls;
            });
            r.onTime = r.grades.filter(function (g) { return g.grade === 'perfect' || g.grade === 'good'; }).length;
            r.pass = r.miss <= (opts.maxMiss != null ? opts.maxMiss : 1) && r.score >= (opts.passAt || 0.7);
            RH._lastScore = r;
            resolve(r);
          }, Math.max(0, (t0 + beats * spb + 0.35 - A.now()) * 1000));
        });
      },
      hear: function () { var p = RH.play(pat, ts, bpm); RH.animate(svgEl, ts, p.t0, p.spb); return p; },
      svgEl: svgEl,
      destroy: function () { MQ.input.tapListeners = Math.max(0, MQ.input.tapListeners - 1); if (off) off(); if (stopAnim) stopAnim(); },
    };
    return ctl;
  };

  // ---------- questions used by the Count units ----------
  LN.hearQ = function (pats, uid, ts) {
    ts = ts || '4/4';
    var ans = MQ.pick(pats), opts = MQ.shuffle(pats.filter(function (x, i, a) { return a.indexOf(x) === i; })).slice(0, 3);
    if (opts.indexOf(ans) < 0) opts[0] = ans;
    return { prompt: 'Which rhythm did you hear?', answer: ans, choices: MQ.shuffle(opts).map(function (p) { return { label: '', value: p, svg: RH.svg(p, ts, { feedback: false, maxH: 110 }) }; }), sound: function () { return new Promise(function (res) { var p = RH.play(ans, ts, 84); setTimeout(res, (p.end - A.now()) * 1000); }); }, id: uid + ':hear:' + ans, reason: 'Listen for the quick "+" notes and the quiet rests.' };
  };
  LN.tapQ = function (u) { var r = u.rhythm || { pats: ['q q q q'], ts: '4/4' }; return { kind: 'tap', prompt: 'Tap this rhythm.', pat: MQ.pick(r.pats), ts: r.ts, bpm: 72, id: u.id + ':tap' }; };
  RH.tapQuestion = function (host, x, o) {
    var stage = h('div.stage');
    var line = h('p.q', x.prompt + ' Count along!');
    var reason = h('div.reason', { hidden: true });
    var acts = h('div.actions');
    MQ.append(host, [line, stage, reason, acts]);
    var bpm = x.bpm * (MQ.speed || 1);
    var ctl = RH.tapTry(stage, x.pat, x.ts, bpm, { passAt: 0.7 });
    var tries = 0;
    function go() {
      acts.innerHTML = '';
      ctl.start().then(function (r) {
        tries++;
        var txt = r.onTime + ' of ' + r.grades.length + ' on time.';
        if (r.pass) { MQ.audio.sfx('correct'); line.textContent = txt + ' Great!'; acts.appendChild(h('button.btn.primary.big', { onclick: function () { ctl.destroy(); o.done(tries === 1); } }, 'Next ▶')); return; }
        MQ.audio.sfx('wrong');
        reason.hidden = false; reason.textContent = txt + ' Count "1 + 2 +" out loud and tap with the words.';
        if (o.mode === 'try' || o.mode === 'learn') acts.appendChild(h('button.btn.primary.big', { onclick: go }, '↻ Try again'));
        else acts.appendChild(h('button.btn.primary.big', { onclick: function () { ctl.destroy(); o.done(false); } }, 'Got it ▶'));
        acts.appendChild(h('button.btn', { onclick: function () { ctl.hear(); } }, '🔊 Hear it'));
      });
    }
    acts.appendChild(h('button.btn', { onclick: function () { ctl.hear(); } }, '🔊 Hear it'));
    acts.appendChild(h('button.btn.primary.big', { onclick: go }, '▶ Start'));
  };

  // ---------- the guided rhythm flow (Learn step of a Count unit) ----------
  var STEPS = ['See and hear', 'Count with me', 'Tap it', 'Which one?'];
  MQ.screens.rhythmFlow = function (p) {
    var u = LN.unit(p.id), r = u.rhythm, k = p.k || 0, step = p.step || 0, pat = r.pats[k % r.pats.length], ts = r.ts, bpm = 76 * (MQ.speed || 1);
    var stage = h('div.stage'), say = h('p.say.big'), acts = h('div.actions');
    var dots = h('div.dots', STEPS.map(function (_, i) { return h('span.dot' + (i < step ? '.done' : i === step ? '.now' : '')); }));
    var el = h('div.card.center.lesson.rhythm', [h('div.chip', u.title + ' · ' + STEPS[step]), dots, say, stage, acts]);
    var cleanup = [];
    function next() { if (step < 3) MQ.go('rhythmFlow', { id: u.id, k: k, step: step + 1 }, { replace: true }); else { var w = LN.stw(u.id); w.learned = new Date().toISOString(); MQ.save(); MQ.go('unitQs', { id: u.id, mode: 'try' }, { replace: true }); } }
    if (step === 0) {
      say.textContent = 'Look at the notes. Then hear them.';
      var wrap = MQ.svg(RH.svg(pat, ts, { feedback: false }), 'visual rwrap'), svgEl = wrap.querySelector('svg'); stage.appendChild(wrap);
      var heard = false, nextBtn = h('button.btn.primary.big', { disabled: true, onclick: next }, 'Next ▶');
      acts.appendChild(h('button.btn', { onclick: function () { var pl = RH.play(pat, ts, bpm); cleanup.push(RH.animate(svgEl, ts, pl.t0, pl.spb, function () { heard = true; nextBtn.disabled = false; })); } }, '🔊 Hear it'));
      acts.appendChild(nextBtn);
      setTimeout(function () { var pl = RH.play(pat, ts, bpm); cleanup.push(RH.animate(svgEl, ts, pl.t0, pl.spb, function () { heard = true; nextBtn.disabled = false; })); }, 500);
    } else if (step === 1) {
      say.textContent = 'Say the counts out loud with me.';
      var wrap2 = MQ.svg(RH.svg(pat, ts, { feedback: false }), 'visual rwrap'), svg2 = wrap2.querySelector('svg'); stage.appendChild(wrap2);
      var count = h('div.countin', ''); stage.appendChild(count);
      var done2 = false, nb = h('button.btn.primary.big', { disabled: true, onclick: next }, 'Next ▶');
      var run = function () {
        var beats = RH.beats(ts), spb = 60 / bpm, t0 = A.now() + 0.4 + beats * spb;
        for (var c = 0; c < beats; c++) (function (i) { var when = t0 - (beats - i) * spb; A.hit(i === 0 ? 'tick' : 'tock', when, 0.9); setTimeout(function () { count.textContent = String(i + 1); count.classList.add('show'); }, Math.max(0, (when - A.now()) * 1000)); })(c);
        setTimeout(function () { count.textContent = ''; count.classList.remove('show'); }, Math.max(0, (t0 - A.now()) * 1000));
        RH.play(pat, ts, bpm, { when: t0, clickVel: 0.6 });
        cleanup.push(RH.animate(svg2, ts, t0, spb, function () { done2 = true; nb.disabled = false; }));
      };
      acts.appendChild(h('button.btn', { onclick: run }, '▶ Count with me'));
      acts.appendChild(nb);
      setTimeout(run, 500);
    } else if (step === 2) {
      say.textContent = 'Your turn: tap the rhythm. Count along!';
      var ctl = RH.tapTry(stage, pat, ts, bpm, { passAt: 0.65, maxMiss: 1 });
      cleanup.push(ctl.destroy);
      var clap = h('button.btn', { onclick: function () { var on = !clap.classList.contains('on'); RH.clapMode(on).then(function (ok) { clap.classList.toggle('on', on && ok); clap.textContent = on && ok ? '👏 Clap: on' : '👏 Clap mode'; }); } }, '👏 Clap mode');
      cleanup.push(function () { RH.clapMode(false); });
      var startBtn = h('button.btn.primary.big', { onclick: function () {
        startBtn.disabled = true;
        ctl.start().then(function (res) {
          startBtn.disabled = false;
          say.textContent = res.onTime + ' of ' + res.grades.length + ' on time.' + (res.pass ? ' Great!' : ' Try again.');
          MQ.audio.sfx(res.pass ? 'correct' : 'wrong');
          if (res.pass) { startBtn.textContent = 'Next ▶'; startBtn.onclick = next; } else startBtn.textContent = '↻ Try again';
        });
      } }, '▶ Start');
      acts.appendChild(h('button.btn', { onclick: function () { ctl.hear(); } }, '🔊 Hear it'));
      acts.appendChild(clap);
      acts.appendChild(startBtn);
    } else {
      var qx = LN.hearQ(r.pats, u.id, ts);
      LN.ask(stage, qx, { mode: 'try', unit: u, done: function () { next(); } });
    }
    return { el: el, title: 'Learn: Count', bg: 'hillhaven', music: null, learning: true, graded: true, cleanup: function () { cleanup.forEach(function (f) { try { f(); } catch (e) {} }); } };
  };
})();

/* 36-lessons2.js */
/* Music Quest v2 — My Lessons (with your teacher): this week from the lesson code, countdowns, the teacher's tips,
   Today's Practice Plan (5 short steps, ~15-20 min) and the Practice Coach for lesson pieces we can't show notes for. */
(function () {
  'use strict';
  var MQ = window.MQ, L = MQ.lessons, A = MQ.audio, V = MQ.v2, h = MQ.h;
  var L2 = (MQ.lessons2 = {});

  L2.data = function () { return L.load() || L.SAMPLE(); };
  L2.isSample = function () { return !L.load(); };
  /** "<Teacher>'s tip" (first name from the lesson code only) or "Teacher's tip" */
  L2.tipLabel = function (data) { var t = data && data.teacher; return t ? t + '\u2019s tip' : 'Teacher\u2019s tip'; };
  function dayDiff(iso, now) { var a = MQ.parseDay(MQ.today(now || new Date())), b = MQ.parseDay(iso); return Math.round((b - a) / 864e5); }
  L2.dayDiff = dayDiff;
  /** the next lesson date: nextLessons[] (today or later) first, else the weekly lesson day */
  L2.nextLesson = function (data, now) {
    now = now || new Date();
    var td = MQ.today(now), list = (data.nextLessons || []).filter(function (d) { return d >= td; }).sort();
    if (list.length) return { date: list[0], days: dayDiff(list[0], now) };
    var d = L.daysToLesson(data, now); if (d == null) return null;
    var x = new Date(now.getFullYear(), now.getMonth(), now.getDate() + d);
    return { date: MQ.today(x), days: d };
  };
  L2.party = function (data, now) {
    var pp = data.partyPiece; if (!pp) return null;
    var date = pp.date || (data.recital && data.recital.date) || null;
    return { title: pp.title, date: date, days: date ? dayDiff(date, now) : null, name: pp.name || (data.recital && data.recital.title) || 'Party', pieceId: pp.pieceId, songId: pp.songId };
  };
  /** the library song for the party piece (e.g. Carol of the Bells), if there is one */
  L2.partySong = function () {
    var data = L.load(); if (!data || !data.partyPiece) return null;
    var pp = data.partyPiece; return (pp.songId && V.song(pp.songId)) || V.matchTitle(pp.title) || null;
  };
  L2.songFor = function (piece) { if (!piece) return null; return (piece.songId && V.song(piece.songId)) || V.matchTitle(piece.title); };
  function whenText(days) { return days === 0 ? 'today' : days === 1 ? 'tomorrow' : 'in ' + days + ' days'; }
  function dateShort(iso) { var d = MQ.parseDay(iso); return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }); }
  L2.tips = function (data, piece) {
    var out = [];
    if (piece && piece.pieceNotes) out = out.concat(piece.pieceNotes);
    if (piece && piece.teacherNotes) out.push(piece.teacherNotes);
    return out.filter(Boolean);
  };

  // ---------- Today's Practice Plan ----------
  L2.buildPlan = function (data) {
    data = data || L2.data();
    var pieces = data.pieces || [], steps = [];
    // rotate day by day so every technique item and every piece gets its turn during the week
    var day = Math.floor(MQ.parseDay(MQ.today()).getTime() / 864e5), rot = function (a, k) { return a.length ? a[((day + (k || 0)) % a.length + a.length) % a.length] : null; };
    var tAll = data.technique || [], tech = tAll.length > 2 ? [rot(tAll, 0), rot(tAll, 1)] : tAll;
    var tipFor = function (p) { var t = L2.tips(data, p); return t[0] || data.teacherNotes || ''; };
    if (tech[0]) steps.push({ id: 'warm', kind: 'technique', title: 'Warm-up: ' + tech[0].name, say: (tech[0].hands === 'together' ? 'Hands together' : 'Hands separately') + ', slow and even.', min: 3, bpm: tech[0].targetTempo || 60, tip: tech[0].notes || '' });
    else steps.push({ id: 'warm', kind: 'technique', title: 'Warm-up: C major scale', say: 'Hands separately, slow and even.', min: 3, bpm: 60, tip: 'Thumb tucks under on F.' });
    if (tech[1]) steps.push({ id: 'tech2', kind: 'technique', title: tech[1].name, say: 'Slowly first. Then a little faster.', min: 3, bpm: tech[1].targetTempo || 60, tip: tech[1].notes || '' });
    else steps.push({ id: 'tech2', kind: 'rhythm', title: 'Count the rests', say: 'Clap and count a rhythm with rests.', min: 2, bpm: 72, tip: 'Rests are beats too.' });
    var party0 = data.partyPiece || {}, isParty = function (p) { return p.id === party0.pieceId || (party0.title && p.title.toLowerCase() === String(party0.title).toLowerCase()); };
    var learning = pieces.filter(function (p) { return (p.status === 'learning' || p.status === 'new') && !isParty(p); });
    var pA = rot(learning, 0) || pieces[0];
    if (pA) steps.push({ id: 'pieceA', kind: 'piece', pieceId: pA.id, title: pA.title + ': hands separately', say: 'Right hand, then left hand, slowly.', min: 4, bpm: pA.startTempo || Math.round((pA.targetTempo || 90) * 0.6), tip: tipFor(pA) });
    var spotList = pieces.filter(function (p) { return p !== pA && !isParty(p) && ((p.focusChunks && p.focusChunks.length) || (p.pieceNotes && p.pieceNotes.length)); });
    var withSpots = rot(spotList, 0) || pieces.filter(function (p) { return p !== pA && !isParty(p); })[0];
    if (withSpots) { var sp = withSpots.focusChunks && withSpots.focusChunks[0]; steps.push({ id: 'pieceB', kind: 'piece', pieceId: withSpots.id, title: withSpots.title + (sp ? ': measures ' + sp[0] + '–' + sp[1] : ': tricky spots'), say: sp ? 'Fix the tricky spot: 3 clean times.' : 'Find the tricky spot. Play it 3 times.', min: 4, bpm: withSpots.startTempo || 72, tip: tipFor(withSpots) }); }
    var party = L2.party(data), song = L2.partySong();
    var partyPiece = party ? pieces.filter(function (p) { return p.id === party.pieceId || (party.title && p.title.toLowerCase() === String(party.title).toLowerCase()); })[0] : null;
    if (party) steps.push({ id: 'party', kind: 'party', pieceId: partyPiece && partyPiece.id, songId: song && song.id, title: party.title + ': top to bottom', say: 'Play it all the way through. Keep going!', min: 3, bpm: (partyPiece && partyPiece.targetTempo) || (song && song.bpm) || 100, tip: partyPiece ? tipFor(partyPiece) : '' });
    else { var ready = pieces.filter(function (p) { return p.status === 'polishing' || p.status === 'ready'; })[0] || pieces[pieces.length - 1]; if (ready && steps.length < 5) steps.push({ id: 'perform', kind: 'piece', pieceId: ready.id, title: ready.title + ': top to bottom', say: 'Play it like a concert. Keep going!', min: 3, bpm: ready.targetTempo || 96, tip: tipFor(ready) }); }
    while (steps.length < 5) steps.push({ id: 'read' + steps.length, kind: 'learn', title: 'Note reading: one Learn unit', say: 'Do one short Learn unit.', min: 3, bpm: 72, tip: '' });
    return steps.slice(0, 5);
  };
  function planDay() { var d = MQ.today(), P = MQ.P.plan.days; if (!P[d]) P[d] = { steps: {} }; return P[d]; }
  L2.planDay = function () { return MQ.P.plan.days[MQ.today()] || { steps: {} }; };
  L2.planDone = function () { var d = L2.planDay(); return !!d.finished; };

  // ---------- My Lessons door ----------
  MQ.screens.lessons2 = function () {
    var data = L2.data(), sample = L2.isSample(), nl = L2.nextLesson(data), party = L2.party(data);
    var chips = [];
    if (nl) chips.push(h('div.cd', [h('b', 'Next lesson'), h('span', dateShort(nl.date) + ' · ' + whenText(nl.days))]));
    if (party && party.date) chips.push(h('div.cd.party', [h('b', '🎄 ' + party.name), h('span', dateShort(party.date) + ' · ' + whenText(party.days))]));
    var tip = data.teacherNotes || (data.pieces[0] && data.pieces[0].teacherNotes) || '';
    var pd = L2.planDay(), doneSteps = Object.keys(pd.steps || {}).length;
    var el = h('div.card.center.lessons2', [
      sample ? h('div.chip.sample', 'Sample week: a grown-up adds your lesson code') : (data.method ? h('div.chip', data.method) : null),
      h('h1.title', 'My Lessons'),
      h('div.countdowns', chips),
      tip ? h('div.tipcard', [h('b', L2.tipLabel(data) + ': '), tip]) : null,
      data.weeklyGoals && data.weeklyGoals.length ? h('ul.goals', data.weeklyGoals.slice(0, 3).map(function (g) { return h('li', g); })) : null,
      h('div.weekgrid', [
        h('div.weekcol', [h('b', 'Pieces')].concat(data.pieces.slice(0, 6).map(function (pc) { var party = data.partyPiece && (pc.id === data.partyPiece.pieceId || pc.title.toLowerCase() === String(data.partyPiece.title || '').toLowerCase()); return h('div.wrow', [h('span.wt', pc.title), h('span.st.' + pc.status, party ? 'party' : { new: 'new', learning: 'learning', polishing: 'polishing', ready: 'ready' }[pc.status] || 'learning')]); }))),
        (data.technique || []).length ? h('div.weekcol', [h('b', 'Technique')].concat(data.technique.slice(0, 5).map(function (t) { return h('div.wrow', [h('span.wt', t.name), t.targetTempo ? h('span.st', '♩=' + t.targetTempo) : null]); }))) : null,
      ]),
      h('div.actions', [
        h('button.btn.primary.big', { onclick: function () { MQ.go('plan'); } }, pd.finished ? '✔ Plan done today' : doneSteps ? '▶ Continue today\u2019s plan' : '▶ Today\u2019s practice plan'),
        h('button.btn', { onclick: function () { MQ.go('pieces2'); } }, '🎼 My pieces'),
        sample ? h('button.btn', { onclick: function () { MQ.parent.askPin('Add the lesson code').then(function (ok) { if (ok) MQ.go('parent', { tab: 'lessons' }); }); } }, '🔒 Add lesson code') : null,
      ]),
    ]);
    return { el: el, title: 'My Lessons', bg: 'music_room', music: null, learning: false };
  };
  // ---------- my pieces ----------
  MQ.screens.pieces2 = function (p) {
    var data = L2.data(), list = data.pieces, idx = MQ.clamp(p.idx || 0, 0, list.length - 1), pc = list[idx];
    var song = L2.songFor(pc), tips = L2.tips(data, pc);
    var st = { new: 'New', learning: 'Learning', polishing: 'Polishing', ready: 'Ready ✔' }[pc.status] || 'Learning';
    var el = h('div.card.center.piececard', [
      h('div.chip', (idx + 1) + ' of ' + list.length + ' · ' + st),
      h('h1.title', pc.title),
      h('p.meta', [pc.book ? pc.book + (pc.page ? ' p.' + pc.page : '') + ' · ' : '', pc.key + ' · ' + pc.timeSignature + ' · ♩=' + pc.targetTempo].join('')),
      tips.length ? h('div.tipcard', [h('b', L2.tipLabel(data) + ': '), tips[0]]) : null,
      h('div.actions.nav', [
        h('button.btn.arrow', { 'aria-label': 'Previous piece', onclick: function () { MQ.go('pieces2', { idx: (idx - 1 + list.length) % list.length }, { replace: true }); } }, '◀'),
        h('button.btn.primary.big', { onclick: function () { if (song) MQ.go('song2', { id: song.id }); else MQ.go('coach', { pieceId: pc.id }); } }, song ? '▶ Play with grading' : '▶ Practice Coach'),
        h('button.btn.arrow', { 'aria-label': 'Next piece', onclick: function () { MQ.go('pieces2', { idx: (idx + 1) % list.length }, { replace: true }); } }, '▶'),
      ]),
      song ? h('div.actions', [h('button.btn', { onclick: function () { MQ.go('coach', { pieceId: pc.id }); } }, '🧭 Practice Coach')]) : null,
    ]);
    return { el: el, title: 'My pieces', bg: 'music_room', music: null, learning: false };
  };

  // ---------- the plan ----------
  MQ.screens.plan = function () {
    var data = L2.data(), steps = L2.buildPlan(data), pd = L2.planDay();
    var next = steps.findIndex(function (s) { return !(pd.steps || {})[s.id]; });
    var mins = steps.reduce(function (a, s) { return a + s.min; }, 0);
    var el = h('div.card.center.plan', [
      h('h1.title', 'Today\u2019s Practice Plan'),
      h('p.say', steps.length + ' short steps, about ' + V.plural(mins, 'minute') + '.'),
      MQ.glist([{ title: '', rows: steps.map(function (s, i) { var d = (pd.steps || {})[s.id]; return { key: 'step' + (i + 1), icon: d ? '✔' : String(i + 1), label: s.title, badge: d ? 'done' : s.min + ' min', cls: d ? 'done' : i === next ? 'now' : '', onClick: function () { MQ.go('planStep', { i: i }); } }; }) }], { cls: 'planlist2' }),
      h('div.actions', [next >= 0 ? h('button.btn.primary.big', { onclick: function () { MQ.go('planStep', { i: next }); } }, '▶ Step ' + (next + 1)) : h('button.btn.primary.big', { onclick: function () { MQ.go('planDone'); } }, pd.finished ? '✔ Done today' : '✔ Finish')]),
    ]);
    return { el: el, title: 'My Lessons', bg: 'music_room', music: null, learning: false };
  };
  MQ.screens.planStep = function (p) {
    var data = L2.data(), steps = L2.buildPlan(data), i = MQ.clamp(p.i || 0, 0, steps.length - 1), s = steps[i];
    var bpm = s.bpm || 72, piece = s.pieceId ? data.pieces.filter(function (x) { return x.id === s.pieceId; })[0] : null;
    var beats = piece ? MQ.theory.tsBeats(piece.timeSignature) : 4;
    var met = A.metronome({ bpm: bpm, beats: beats, onChange: function (b) { bpmEl.textContent = '♩=' + b; } });
    var bpmEl = h('span.bpm', '♩=' + bpm);
    var timeEl = h('div.timer', s.min + ':00'), t0 = Date.now(), alive = true;
    var tick = setInterval(function () { if (!alive) return; var left = s.min * 60 - Math.floor((Date.now() - t0) / 1000); var a = Math.abs(left); timeEl.textContent = (left < 0 ? '+' : '') + Math.floor(a / 60) + ':' + ('0' + (a % 60)).slice(-2); timeEl.classList.toggle('over', left <= 0); }, 500);
    var metBtn = h('button.btn', { onclick: function () { if (met.running) { met.stop(); metBtn.textContent = '🥁 Click on'; } else { met.start(); metBtn.textContent = '■ Click off'; } } }, '🥁 Click on');
    var acts = h('div.actions');
    var tempoRow = h('div.tempo', [h('button.btn.arrow', { 'aria-label': 'Slower', onclick: function () { met.setBpm(met.bpm - 4); } }, '−'), bpmEl, h('button.btn.arrow', { 'aria-label': 'Faster', onclick: function () { met.setBpm(met.bpm + 4); } }, '+')]);
    var song = s.songId ? V.song(s.songId) : (piece ? L2.songFor(piece) : null);
    var tip = s.tip ? h('div.tipcard', [h('b', L2.tipLabel(data) + ': '), s.tip]) : null;
    function rate() {
      met.stop(); acts.innerHTML = ''; tempoRow.hidden = true;
      MQ.append(acts, [h('p.say', 'How did it go?')].concat([['😕', 1, 'Hard'], ['🙂', 2, 'OK'], ['😃', 3, 'Great']].map(function (r) {
        return h('button.btn.face', { 'aria-label': r[2], onclick: function () {
          var d = planDay(); d.steps[s.id] = { r: r[1], secs: Math.round((Date.now() - t0) / 1000) }; MQ.save();
          MQ.go(i + 1 < steps.length && !d.steps[steps[i + 1].id] ? 'planStep' : 'plan', { i: i + 1 }, { replace: true });
        } }, [h('span.facee', r[0]), h('span', r[2])]);
      })));
    }
    MQ.append(acts, [
      metBtn,
      song ? h('button.btn', { onclick: function () { met.stop(); MQ.go('song2', { id: song.id }); } }, '🎹 Play with grading') : s.kind === 'rhythm' ? h('button.btn', { onclick: function () { met.stop(); MQ.go('rhythmFlow', { id: 'rests', step: 0 }); } }, '🥁 Open rhythm') : (s.kind === 'learn' ? h('button.btn', { onclick: function () { met.stop(); var nx = MQ.learn.nextOverall(); if (nx) MQ.learn.open(nx.unit.id, nx.step); } }, '📖 Open Learn') : null),
      h('button.btn.primary.big', { onclick: rate }, '✔ Done'),
    ]);
    var el = h('div.card.center.planstep', [
      h('div.chip', 'Step ' + (i + 1) + ' of ' + steps.length),
      h('h1.title', s.title), h('p.say', s.say), tip,
      tempoRow,
      timeEl, acts,
    ]);
    return { el: el, title: 'Today\u2019s plan', bg: 'music_room', music: null, learning: true, practice: true, cleanup: function () { alive = false; clearInterval(tick); met.stop(); } };
  };
  MQ.screens.planDone = function () {
    var d = planDay(), first = !d.finished, pay = [];
    if (first) { d.finished = new Date().toISOString(); MQ.save(); var r = V.earnOnce('plan:' + MQ.today(), 2, 'Practice plan done'); if (r.paid) pay.push('+' + r.paid + ' ♪'); }
    var mins = MQ.sync ? MQ.sync.practiceMinutesToday() : 0;
    var el = h('div.card.center.done', [
      h('h1.title', ['Plan done! ', MQ.ico('party')]), h('p.say', V.plural(mins, 'practice minute') + ' today.'),
      pay.length ? h('div.reward', pay.map(function (x) { return h('span.rw', x); })) : null,
      h('div.actions', [
        d.signoff ? h('span.chip', '✔ A grown-up heard it') : h('button.btn', { onclick: function () { MQ.parent.askPin('Did you hear the practice?').then(function (ok) { if (!ok) return; d.signoff = new Date().toISOString(); MQ.save(); V.earnOnce('signoff:' + MQ.today(), 2, 'A grown-up heard the practice'); MQ.refresh(); }); } }, '👏 Grown-up: I heard it'),
        h('button.btn.primary.big', { onclick: function () { MQ.home(); } }, '🏠 Home'),
      ]),
    ]);
    return { el: el, title: 'My Lessons', bg: 'music_room', music: first ? 'victory' : null, learning: false };
  };

  // ---------- Practice Coach (no notes shown: the piece is in his book) ----------
  var COACH = ['Tips', 'Slow with the click', 'Record and listen', '3 clean times'];
  var coachStart = {};
  MQ.screens.coach = function (p) {
    var data = L2.data(), pc = data.pieces.filter(function (x) { return x.id === p.pieceId; })[0] || data.pieces[0], step = p.step || 0;
    var cs = MQ.P.coach[pc.id] = MQ.P.coach[pc.id] || {};
    var today = MQ.today(), body = h('div.stage'), acts = h('div.actions'), cleanup = [];
    var dots = h('div.dots', COACH.map(function (_, k) { return h('span.dot' + (k < step ? '.done' : k === step ? '.now' : '')); }));
    function next() { if (step < 3) MQ.go('coach', { pieceId: pc.id, step: step + 1, path: p.path, chunk: p.chunk }, { replace: true }); else if (p.path && MQ.path) MQ.path.stepDone(2, { pieceId: pc.id }); else MQ.home(); }
    var say = h('p.say');
    if (step === 0) {
      var tips = L2.tips(data, pc); if (!tips.length) tips = ['Slow practice first.', 'Count out loud.'];
      say.textContent = 'Read the tips. Tap each one you will do.';
      var checks = (cs.checks && cs.checks.d === today) ? cs.checks.on : {};
      body.appendChild(h('div.tiplist', [h('b', L2.tipLabel(data) + 's')].concat(tips.slice(0, 4).map(function (t, k) { var b = h('button.tipcheck' + (checks[k] ? '.on' : ''), { onclick: function () { checks[k] = !checks[k]; b.classList.toggle('on', !!checks[k]); cs.checks = { d: today, on: checks }; MQ.save(); } }, [h('span.box', '✔'), h('span', t)]); return b; }))));
      acts.appendChild(h('button.btn.primary.big', { onclick: next }, 'Next ▶'));
    } else if (step === 1) {
      var beats = MQ.theory.tsBeats(pc.timeSignature), bpm = pc.startTempo || 60;
      var row = h('div.countrow', Array.from({ length: Math.round(beats) }, function (_, k) { return h('span.cb', String(k + 1)); }));
      var met = A.metronome({ bpm: bpm, beats: Math.round(beats), onBeat: function (n) { Array.prototype.forEach.call(row.children, function (c, k) { c.classList.toggle('on', k === n % Math.round(beats)); }); }, onChange: function (b) { lab.textContent = '♩=' + b; slider.value = b; } });
      cleanup.push(function () { met.stop(); });
      var lab = h('span.bpm', '♩=' + bpm);
      var slider = h('input.slider', { type: 'range', min: String(Math.max(30, Math.round(pc.targetTempo * 0.4))), max: String(pc.targetTempo), value: String(bpm), 'aria-label': 'Tempo', oninput: function () { met.setBpm(+slider.value); } });
      say.textContent = 'Play with the click. Count out loud.';
      MQ.append(body, [h('div.tempo', [lab, slider]), row, h('p.meta', 'Goal: ♩=' + pc.targetTempo)]);
      var mb = h('button.btn', { onclick: function () { if (met.running) { met.stop(); mb.textContent = '🥁 Start click'; } else { met.start(); mb.textContent = '■ Stop click'; } } }, '🥁 Start click');
      MQ.append(acts, [mb, h('button.btn.primary.big', { onclick: next }, 'Next ▶')]);
    } else if (step === 2) {
      say.textContent = 'Record yourself, then listen like a teacher.';
      var rec = null, chunks = [], audio = h('audio', { controls: true, hidden: true });
      var rb = h('button.btn', { onclick: function () {
        if (rec && rec.state === 'recording') { rec.stop(); rb.textContent = '⏺ Record again'; return; }
        if (!window.MediaRecorder || !MQ.mic.supported()) { MQ.toast('Recording is not available here.'); return; }
        navigator.mediaDevices.getUserMedia({ audio: true }).then(function (stream) {
          chunks = []; rec = new MediaRecorder(stream);
          rec.ondataavailable = function (e) { if (e.data && e.data.size) chunks.push(e.data); };
          rec.onstop = function () { stream.getTracks().forEach(function (t) { t.stop(); }); var url = URL.createObjectURL(new Blob(chunks, { type: rec.mimeType || 'audio/webm' })); audio.src = url; audio.hidden = false; };
          rec.start(); rb.textContent = '■ Stop';
        }).catch(function () { MQ.toast('No microphone.'); });
      } }, '⏺ Record');
      cleanup.push(function () { try { if (rec && rec.state === 'recording') rec.stop(); } catch (e) {} });
      MQ.append(body, [audio, h('p.meta', 'Stays on this device. Nothing is uploaded.')]);
      MQ.append(acts, [rb, h('button.btn.primary.big', { onclick: next }, 'Next ▶')]);
    } else {
      say.textContent = 'Play it 3 times cleanly. Tap after each one.';
      var n = (cs.clean && cs.clean.d === today) ? cs.clean.n : 0;
      var boxes = h('div.beads.big', [0, 1, 2].map(function (k) { return h('span.bead' + (k < n ? '.on' : '')); }));
      body.appendChild(boxes);
      var cb = h('button.btn.primary.big', { onclick: function () {
        if (n >= 3) { next(); return; }
        n++; cs.clean = { d: today, n: n }; if (n >= 3) cs.last3 = today; MQ.save();
        Array.prototype.forEach.call(boxes.children, function (b, k) { b.classList.toggle('on', k < n); });
        MQ.audio.sfx(n >= 3 ? 'fanfare' : 'correct');
        cb.textContent = n >= 3 ? '✔ Done' : 'I played it cleanly ✔';
      } }, n >= 3 ? '✔ Done' : 'I played it cleanly ✔');
      acts.appendChild(cb);
    }
    if (!coachStart[pc.id] || step === 0 && !p.keepTimer) coachStart[pc.id] = coachStart[pc.id] && Date.now() - coachStart[pc.id] < 30 * 60000 ? coachStart[pc.id] : Date.now();
    var tEl = h('div.timer.small', '0:00');
    var tk = setInterval(function () { var s = Math.floor((Date.now() - coachStart[pc.id]) / 1000); tEl.textContent = '⏱ ' + Math.floor(s / 60) + ':' + ('0' + (s % 60)).slice(-2); }, 500);
    cleanup.push(function () { clearInterval(tk); });
    var el = h('div.card.center.coach', [h('div.chip', (p.path ? 'Step 2 of 3 · ' : '') + 'Practice Coach · ' + COACH[step]), h('h1.title', p.chunk || pc.title), dots, tEl, say, body, acts]);
    return { el: el, title: 'Practice Coach', bg: 'music_room', music: null, learning: true, practice: true, cleanup: function () { cleanup.forEach(function (f) { f(); }); } };
  };
})();

/* 37-home2.js */
/* Music Quest v2 — one simple Home: Continue + three doors (Learn: Read & Count · Play Songs · My Lessons).
   Every v1 activity lives under Grown-ups -> Extras ("Classic activities"). */
(function () {
  'use strict';
  var MQ = window.MQ, h = MQ.h, LN = MQ.learn, L2 = MQ.lessons2, V = MQ.v2, PL = MQ.player;
  MQ.screens.classicHome = MQ.screens.home; // the v1 home, kept for Extras

  // ---------- Gold Goldbeetle finds: a small corner toast, at most one per screen, never during a graded take ----------
  var findQ = [], shownOn = null;
  MQ.findQueue = findQ;
  function showFind() {
    var c = MQ.current(); if (!c || c.graded || !findQ.length || shownOn === c) return;
    shownOn = c; var s = findQ.shift();
    var t = h('div.findtoast', { role: 'status' }, [MQ.ico('spider', 'big'), h('span', [h('b', MQ.word('goldbeetle') + '! '), s.name + (MQ.who.earns() ? ' · +1 ♪' : '')])]);
    document.body.appendChild(t); MQ.audio.sfx('secret');
    setTimeout(function () { t.classList.add('show'); }, 10);
    setTimeout(function () { t.classList.remove('show'); setTimeout(function () { t.remove(); }, 300); }, 3200);
  }
  MQ.celebrateSecret = function (s) { findQ.push(s); setTimeout(showFind, 50); };
  MQ.on('screen', function () { setTimeout(showFind, 700); });

  /** what Continue does: a due memory check, then today's plan (with a real lesson code), then the song he was
      learning (if it is the latest thing he did), then the next Learn unit */
  MQ.v2Continue = function () {
    var nx = LN.nextOverall();
    if (nx && nx.step === 'mem') return { label: 'Memory check · ' + LN.label(nx.unit), icon: '🧠', go: function () { LN.open(nx.unit.id, 'mem'); } };
    if (MQ.lessons.load() && !L2.planDone()) {
      var steps = L2.buildPlan(), pd = L2.planDay(), done = steps.filter(function (s) { return (pd.steps || {})[s.id]; }).length;
      return { label: 'Today\u2019s practice plan · ' + (done ? 'step ' + (Math.min(done + 1, steps.length)) + ' of ' + steps.length : steps.length + ' steps'), icon: '🎹', go: function () { MQ.go('plan'); } };
    }
    var last = MQ.P.v2last;
    if (last && last.kind === 'song' && V.song(last.id)) {
      var s = V.song(last.id), sn = PL.stepNow(s, PL.input(s.instrument));
      if (!sn.done) return { label: s.title + ' · ' + sn.step.label, icon: '🎼', go: function () { MQ.go('song2', { id: s.id }); } };
    }
    if (nx) return { label: LN.label(nx.unit) + ' · ' + LN.STEP_WORD[nx.step], icon: nx.unit.lane === 'read' ? '📖' : '🥁', go: function () { LN.open(nx.unit.id, nx.step); } };
    return { label: 'Play Songs', icon: '🎼', go: function () { MQ.go('songs2'); } };
  };
  MQ.on('screen', function (c) { if (c && c.name === 'song2' && c.params && c.params.id && MQ.P) MQ.P.v2last = { kind: 'song', id: c.params.id }; else if (c && (c.name === 'unitQs' || c.name === 'unitLearn') && MQ.P) MQ.P.v2last = { kind: 'learn', id: c.params.id }; });

  MQ.screens.home = function () {
    if (!MQ.P.nickname) return MQ.screens.welcome();
    var t = MQ.v2Continue();
    var glimmer = h('img.home-glimmer', { src: MQ.art.portrait('glimmer'), alt: '' });
    var taps = 0; glimmer.addEventListener('click', function () { taps++; glimmer.classList.add('wiggle'); setTimeout(function () { glimmer.classList.remove('wiggle'); }, 400); if (taps >= 3) MQ.wallet.secret('tap_glimmer'); });
    var cnt = LN.counts();
    var el = h('div.home.home2', [
      h('div.home-hello', [glimmer, h('div', [h('h1.display.small', 'Music Quest'), h('p.say', 'Hi, ' + MQ.P.nickname + '! Ready to play?')])]),
      h('button.tile.primary.continue', { onclick: function () { MQ.audio.sfx('select'); t.go(); } }, [h('span.ticon', '▶'), h('span.tlabel', 'Continue'), h('span.tsub', t.icon + ' ' + t.label)]),
      h('div.doors', [
        h('button.tile.door', { onclick: function () { MQ.audio.sfx('select'); MQ.go('learn'); } }, [h('span.ticon', '📖'), h('span.tlabel', 'Learn'), h('span.tsub', 'Read & Count' + (cnt.passed ? ' · 🎓 ' + cnt.passed : ''))]),
        h('button.tile.door', { onclick: function () { MQ.audio.sfx('select'); MQ.go('songs2'); } }, [h('span.ticon', '🎼'), h('span.tlabel', 'Play Songs'), h('span.tsub', 'Graded, with stars')]),
        h('button.tile.door', { onclick: function () { MQ.audio.sfx('select'); MQ.go('lessons2'); } }, [h('span.ticon', '🎹'), h('span.tlabel', 'My Lessons'), h('span.tsub', 'With your teacher')]),
      ]),
    ]);
    return { el: el, title: 'Music Quest', bg: 'home', music: MQ.wallet.homeTrack || 'forest', learning: false };
  };

  // ---------- Grown-ups: Learn units (confirm mastered, unlock review) ----------
  MQ.learnTab = function (body) {
    body.appendChild(h('p', 'Units pay once when passed (4 of 5, no hints). Then they are graduated. Memory checks at +1, +3 and +7 days pay once each. Review unlocked here is practice only: no tokens.'));
    var tbl = h('div.unitlist');
    LN.order().forEach(function (u) {
      var st = LN.status(u.id), s = LN.st(u.id), md = LN.memDue(u.id);
      var row = h('div.unitrow', [h('span.un', (u.lane === 'read' ? '📖 ' : '🥁 ') + u.title), h('span.us', { new: '—', learning: 'learning', graduated: 'graduated 🎓' + (md ? ' · check ' + md.stage + ' ' + md.due.slice(5) : ''), mastered: 'mastered ⭐', confirmed: 'confirmed ✔' }[st])]);
      if (st === 'mastered') row.appendChild(h('button.btn.small', { onclick: function () { var w = LN.stw(u.id); w.confirmed = new Date().toISOString(); MQ.save(); V.earnOnce('unit:' + u.id + ':confirmed', 1, 'Confirmed: ' + u.title); MQ.refresh(); } }, 'Confirm'));
      if (s.graduated) row.appendChild(h('button.btn.small', { onclick: function () { var w = LN.stw(u.id); w.review = !w.review; MQ.save(); MQ.refresh(); } }, s.review ? 'Lock review' : 'Unlock review'));
      tbl.appendChild(row);
    });
    body.appendChild(tbl);
  };
  // ---------- Grown-ups: Extras (classic v1 activities) ----------
  MQ.extrasTab = function (body) {
    body.appendChild(h('p', 'Classic activities from version 1. They still work, and they pay once per lesson (no repeats).'));
    var items = [['classicHome', '🏠 Classic home'], ['path', '🗺 Classic music path'], ['myLessons', '🎹 Classic piano practice quest'], ['recorder', '🪈 Classic recorder belt lessons'], ['free', '🎶 Free practice, drums and My songs'], ['placementAsk', '🦉 Check my level']];
    body.appendChild(h('div.menu.extras', items.map(function (it) { return h('button.btn', { onclick: function () { MQ.go(it[0]); } }, it[1]); })));
  };
})();

/* 38-songs2.js */
// Music Quest v2 song library. Public-domain melodies; all arrangements original.
// Grammar: NOTE+OCT:dur (w h h. q q. e e. s), chords with +, rests r:w r:h r:q r:e, | = bar line, ~ tie, ! staccato.
window.MQ_SONGS2 = [
  {
    "id": "carol_bells",
    "title": "Carol of the Bells",
    "composer": "Mykola Leontovych (Ukrainian \"Shchedryk\")",
    "source": "Ostinato of \"Shchedryk\", Ukrainian folk chant set by Leontovych (1916; composer d. 1921) - public domain; arrangement original.",
    "level": 3,
    "instrument": "piano",
    "key": "G minor",
    "ts": "3/4",
    "bpm": 120,
    "pickup": 0,
    "rh": "Bb4:q A4:e Bb4:e G4:q | Bb4:q A4:e Bb4:e G4:q | Bb4:q A4:e Bb4:e G4:q | Bb4:q A4:e Bb4:e G4:q | Bb4:q A4:e Bb4:e G4:q | Bb4:q A4:e Bb4:e G4:q | Bb4:q A4:e Bb4:e G4:q | Bb4:q A4:e Bb4:e G4:q | D5:q C5:e D5:e Bb4:q | D5:q C5:e D5:e Bb4:q | D5:q C5:e D5:e Bb4:q | D5:q C5:e D5:e Bb4:q | Bb5:q A5:e Bb5:e G5:q | Bb5:q A5:e Bb5:e G5:q | Bb5:q A5:e Bb5:e G5:q | Bb5:q A5:e Bb5:e G5:q | Bb4:q A4:e Bb4:e G4:q | Bb4:q A4:e Bb4:e G4:q | Bb4:q A4:e Bb4:e G4:q | G4:h.",
    "lh": "G2+D3:h. | G2+D3:h. | G2+D3:h. | G2+D3:h. | G3:h. | F3:h. | Eb3:h. | D3:h. | G3:h. | F3:h. | Eb3:h. | D3:h. | G2+D3:h. | F2+C3:h. | Eb2+Bb2:h. | D2+A2:h. | G3:h. | F3:h. | D3:h. | G2+D3:h.",
    "rhFingers": "3 2 3 1 | 3 2 3 1 | 3 2 3 1 | 3 2 3 1 | 3 2 3 1 | 3 2 3 1 | 3 2 3 1 | 3 2 3 1 | 4 3 4 2 | 4 3 4 2 | 4 3 4 2 | 4 3 4 2 | 3 2 3 1 | 3 2 3 1 | 3 2 3 1 | 3 2 3 1 | 3 2 3 1 | 3 2 3 1 | 3 2 3 1 | 1",
    "tags": [
      "holiday"
    ]
  },
  {
    "id": "maple_leaf",
    "title": "Maple Leaf Rag (opening, simplified)",
    "composer": "Scott Joplin",
    "source": "Opening of the first strain of Joplin's Maple Leaf Rag (published 1899) - public domain; simplified arrangement original.",
    "level": 4,
    "instrument": "piano",
    "key": "C major",
    "ts": "2/4",
    "bpm": 80,
    "pickup": 0,
    "rh": "r:e C5:e G5:e C5:e | E5:e G5:q B4:e | G5:e B4:e D5:e G5:e~ | G5:h | r:e C5:e G5:e C5:e | E5:e G5:q B4:e | G5:e B4:e D5:e G5:e~ | G5:q r:e G5:e | r:e C5:e G5:e C5:e | E5:e G5:q B4:e | D5:e G5:e F5:e D5:e | C5:q r:q",
    "lh": "C3:q E3+G3:q | E3+G3:q C#3:q | D3:q F3+B3:q | G2:q F3+B3:q | C3:q E3+G3:q | E3+G3:q C#3:q | D3:q F3+B3:q | G2:q F3+B3:q | C3:q E3+G3:q | E3+G3:q C#3:q | D3:q F3+B3:q | C3+G3:q r:q",
    "tags": [
      "rag",
      "classic"
    ]
  },
  {
    "id": "pleyel_allegro",
    "title": "Allegro in C (after Pleyel's Menuett in C)",
    "composer": "Ignaz Pleyel",
    "source": "Melody = top voice of the first part (to Fine) of Pleyel's Menuett in C (Pleyel d. 1831; Mutopia PD edition) - public domain; LH original.",
    "level": 3,
    "instrument": "piano",
    "key": "C major",
    "ts": "3/4",
    "bpm": 112,
    "pickup": 0,
    "rh": "C5:q C5:q C5:q | C5:h B4:q | A4:q A4:q A4:q | A4:h G4:q | E5:q E5:q E5:q | E5:h F5:q | G5:q F5:q E5:q | E5:h D5:q | D5:q D5:q E5:q | E5:h F5:q | C5:q C5:q D5:q | D5:h E5:q | C5:q C5:q C5:q | C5:h D5:q | E5:h D5:q | C5:q r:q r:q",
    "lh": "C3:q E3:q C3:q | G2:q D3:q G2:q | F3:q A3:q F3:q | C3:q G3:q C3:q | C3:q C4:q B3:q | A3:q G3:q F3:q | E3:q F3:q F#3:q | G3:h G2:q | G2:q G3:q E3:q | A2:q C#3:q D3:q | F3:q A3:q D3:q | G2:h C3:q | C3:q C4:q B3:q | A3:q G3:q F3:q | C3:h G2:q | C3:q G2:q C2:q",
    "tags": [
      "classic"
    ]
  },
  {
    "id": "ode_to_joy",
    "title": "Ode to Joy",
    "composer": "Ludwig van Beethoven",
    "source": "Main theme of the finale of Beethoven's Symphony No. 9 (1824) - public domain; arrangement original.",
    "level": 2,
    "instrument": "piano",
    "key": "G major",
    "ts": "4/4",
    "bpm": 100,
    "pickup": 0,
    "rh": "B4:q B4:q C5:q D5:q | D5:q C5:q B4:q A4:q | G4:q G4:q A4:q B4:q | B4:q. A4:e A4:h | B4:q B4:q C5:q D5:q | D5:q C5:q B4:q A4:q | G4:q G4:q A4:q B4:q | A4:q. G4:e G4:h | A4:q A4:q B4:q G4:q | A4:q B4:e C5:e B4:q G4:q | A4:q B4:e C5:e B4:q A4:q | G4:q A4:q D4:h | B4:q B4:q C5:q D5:q | D5:q C5:q B4:q A4:q | G4:q G4:q A4:q B4:q | A4:q. G4:e G4:h",
    "lh": "G2+B2+D3:w | G2+B2+D3:h F#2+C3+D3:h | G2+B2+D3:w | G2+B2+D3:h F#2+C3+D3:h | G2+B2+D3:w | G2+B2+D3:h F#2+C3+D3:h | G2+B2+D3:w | F#2+C3+D3:h G2+B2+D3:h | F#2+C3+D3:h G2+B2+D3:h | F#2+C3+D3:h G2+B2+D3:h | F#2+C3+D3:h G2+B2+D3:h | G2+B2+D3:h D2+A2:h | G2+B2+D3:w | G2+B2+D3:h F#2+C3+D3:h | G2+B2+D3:w | F#2+C3+D3:h G2+B2+D3:h",
    "rhFingers": "3 3 4 5 | 5 4 3 2 | 1 1 2 3 | 3 2 2 | 3 3 4 5 | 5 4 3 2 | 1 1 2 3 | 2 1 1 | 2 2 3 1 | 2 3 4 3 1 | 2 3 4 3 2 | 1 2 1 | 3 3 4 5 | 5 4 3 2 | 1 1 2 3 | 2 1 1",
    "tags": [
      "classic"
    ]
  },
  {
    "id": "minuet_g",
    "title": "Minuet in G",
    "composer": "Christian Petzold (formerly attr. J. S. Bach)",
    "source": "Minuet in G, BWV Anh. 114, from the 1725 Notebook for Anna Magdalena Bach (Petzold d. 1733) - public domain; LH original.",
    "level": 3,
    "instrument": "piano",
    "key": "G major",
    "ts": "3/4",
    "bpm": 96,
    "pickup": 0,
    "rh": "D5:q G4:e A4:e B4:e C5:e | D5:q G4:q G4:q | E5:q C5:e D5:e E5:e F#5:e | G5:q G4:q G4:q | C5:q D5:e C5:e B4:e A4:e | B4:q C5:e B4:e A4:e G4:e | F#4:q G4:e A4:e B4:e G4:e | A4:h. | D5:q G4:e A4:e B4:e C5:e | D5:q G4:q G4:q | E5:q C5:e D5:e E5:e F#5:e | G5:q G4:q G4:q | C5:q D5:e C5:e B4:e A4:e | B4:q C5:e B4:e A4:e G4:e | A4:q B4:e A4:e G4:e F#4:e | G4:h.",
    "lh": "G2+D3:h. | B2:h. | C3+G3:h. | B2:h. | A2+E3:h. | G2+D3:h. | D3+A3:h. | D3:q F#3:q A3:q | G2+D3:h. | B2:h. | C3+G3:h. | B2:h. | C3+E3:h. | B2+D3:h. | D3+F#3:h. | G2+D3:h.",
    "tags": [
      "classic"
    ]
  },
  {
    "id": "musette",
    "title": "Musette in D",
    "composer": "Anonymous (Notebook for Anna Magdalena Bach)",
    "source": "Musette in D, BWV Anh. 126, from the 1725 Notebook for Anna Magdalena Bach - public domain; simplified, LH drone original.",
    "level": 4,
    "instrument": "piano",
    "key": "D major",
    "ts": "2/4",
    "bpm": 96,
    "pickup": 0,
    "rh": "A5:q G5:s F#5:s E5:s D5:s | A5:q G5:s F#5:s E5:s D5:s | F#4:s G4:s A4:e G4:e F#4:e | E4:e A4:e F#4:e D4:e | A5:q G5:s F#5:s E5:s D5:s | A5:q G5:s F#5:s E5:s D5:s | F#4:s G4:s A4:e G4:e F#4:e | E4:e A4:e D4:q | C#5:s D5:s E5:e C#5:s D5:s E5:e | A5:e E5:e E5:q | A5:e E5:e A5:e E5:e | D5:s C#5:s B4:s A4:s B4:e E4:e | E5:e D#5:e E4:e D5:e~ | D5:e C#5:e A5:e G#5:e | E5:e D#5:e E4:e D5:e~ | D5:e C#5:e A5:e G#5:e | E5:e D#5:e C#5:e D#5:e | E5:e G#4:e A4:e D5:e | C#5:s D5:s E5:e A4:e D4:e | C#5:s D5:s E5:e A4:q",
    "lh": "D2+A2:q D2+A2:q | D2+A2:q D2+A2:q | D2+A2:h | A2+E3:q D3:q | D2+A2:q D2+A2:q | D2+A2:q D2+A2:q | D2+A2:h | A2+E3:q D2+A2:q | A2+E3:q A2+E3:q | A2+E3:q A2+E3:q | A2+E3:q A2+E3:q | A2+E3:q E2+B2:q | E2+B2:q E2+B2:q | E2+B2:q E2+B2:q | E2+B2:q E2+B2:q | E2+B2:q E2+B2:q | E2+B2:q E2+B2:q | E2+B2:q D3:q | A2+E3:q D3:q | A2+E3:q A2:q",
    "tags": [
      "classic"
    ]
  },
  {
    "id": "jingle_bells",
    "title": "Jingle Bells (chorus)",
    "composer": "James Lord Pierpont",
    "source": "Chorus of \"Jingle Bells\" (Pierpont, 1857) - public domain; arrangement original.",
    "level": 2,
    "instrument": "piano",
    "key": "C major",
    "ts": "4/4",
    "bpm": 112,
    "pickup": 0,
    "rh": "E4:q E4:q E4:h | E4:q E4:q E4:h | E4:q G4:q C4:q. D4:e | E4:w | F4:q F4:q F4:q. F4:e | F4:q E4:q E4:q E4:e E4:e | E4:q D4:q D4:q E4:q | D4:h G4:h | E4:q E4:q E4:h | E4:q E4:q E4:h | E4:q G4:q C4:q. D4:e | E4:w | F4:q F4:q F4:q F4:q | F4:q E4:q E4:q E4:e E4:e | G4:q G4:q F4:q D4:q | C4:w",
    "lh": "C3+E3+G3:w | C3+E3+G3:w | C3+E3+G3:w | C3+E3+G3:w | C3+F3+A3:w | C3+E3+G3:w | C3+E3+G3:h B2+F3+G3:h | B2+F3+G3:w | C3+E3+G3:w | C3+E3+G3:w | C3+E3+G3:w | C3+E3+G3:w | C3+F3+A3:w | C3+E3+G3:w | B2+F3+G3:w | C3+E3+G3:w",
    "rhFingers": "3 3 3 | 3 3 3 | 3 5 1 2 | 3 | 4 4 4 4 | 4 3 3 3 3 | 3 2 2 3 | 2 5 | 3 3 3 | 3 3 3 | 3 5 1 2 | 3 | 4 4 4 4 | 4 3 3 3 3 | 5 5 4 2 | 1",
    "tags": [
      "holiday"
    ]
  },
  {
    "id": "lightly_row",
    "title": "Lightly Row",
    "composer": "Traditional (German)",
    "source": "German folk melody \"Haenschen klein\" (19th century), known in English as \"Lightly Row\" - public domain; arrangement original.",
    "level": 2,
    "instrument": "piano",
    "key": "C major",
    "ts": "4/4",
    "bpm": 100,
    "pickup": 0,
    "rh": "G4:q E4:q E4:h | F4:q D4:q D4:h | C4:q D4:q E4:q F4:q | G4:q G4:q G4:h | G4:q E4:q E4:h | F4:q D4:q D4:h | C4:q E4:q G4:q G4:q | C4:w | D4:q D4:q D4:q D4:q | D4:q E4:q F4:h | E4:q E4:q E4:q E4:q | E4:q F4:q G4:h | G4:q E4:q E4:h | F4:q D4:q D4:h | C4:q E4:q G4:q G4:q | C4:w",
    "lh": "C3+G3:w | B2+F3+G3:w | C3+G3:w | C3+G3:w | C3+G3:w | B2+F3+G3:w | C3+G3:h B2+F3+G3:h | C3+G3:w | B2+F3+G3:w | B2+F3+G3:w | C3+G3:w | C3+G3:h B2+F3+G3:h | C3+G3:w | B2+F3+G3:w | C3+G3:h B2+F3+G3:h | C3+G3:w",
    "rhFingers": "5 3 3 | 4 2 2 | 1 2 3 4 | 5 5 5 | 5 3 3 | 4 2 2 | 1 3 5 5 | 1 | 2 2 2 2 | 2 3 4 | 3 3 3 3 | 3 4 5 | 5 3 3 | 4 2 2 | 1 3 5 5 | 1",
    "tags": [
      "folk"
    ]
  },
  {
    "id": "au_clair",
    "title": "Au clair de la lune",
    "composer": "Traditional (French)",
    "source": "French folk song, printed from the 18th century - public domain; arrangement original.",
    "level": 2,
    "instrument": "piano",
    "key": "G major",
    "ts": "4/4",
    "bpm": 92,
    "pickup": 0,
    "rh": "G4:q G4:q G4:q A4:q | B4:h A4:h | G4:q B4:q A4:q A4:q | G4:w | G4:q G4:q G4:q A4:q | B4:h A4:h | G4:q B4:q A4:q A4:q | G4:w | A4:q A4:q A4:q A4:q | E4:h E4:h | A4:q G4:q F#4:q E4:q | D4:w | G4:q G4:q G4:q A4:q | B4:h A4:h | G4:q B4:q A4:q A4:q | G4:w",
    "lh": "G2+D3:w | G2+D3:h F#2+C3+D3:h | G2+D3:h F#2+C3+D3:h | G2+D3:w | G2+D3:w | G2+D3:h F#2+C3+D3:h | G2+D3:h F#2+C3+D3:h | G2+D3:w | F#2+C3+D3:w | G2+C3+E3:w | F#2+C3+D3:w | F#2+C3+D3:w | G2+D3:w | G2+D3:h F#2+C3+D3:h | G2+D3:h F#2+C3+D3:h | G2+D3:w",
    "rhFingers": "1 1 1 2 | 3 2 | 1 3 2 2 | 1 | 1 1 1 2 | 3 2 | 1 3 2 2 | 1 | 5 5 5 5 | 2 2 | 5 4 3 2 | 1 | 1 1 1 2 | 3 2 | 1 3 2 2 | 1",
    "tags": [
      "folk"
    ]
  },
  {
    "id": "fur_elise",
    "title": "Fur Elise (opening)",
    "composer": "Ludwig van Beethoven",
    "source": "Opening theme of Beethoven's Bagatelle in A minor WoO 59 \"Fur Elise\" (c. 1810, publ. 1867) - public domain; simplified.",
    "level": 4,
    "instrument": "piano",
    "key": "A minor",
    "ts": "3/4",
    "bpm": 100,
    "pickup": 1,
    "rh": "E5:e D#5:e | E5:e D#5:e E5:e B4:e D5:e C5:e | A4:q r:e C4:e E4:e A4:e | B4:q r:e E4:e G#4:e B4:e | C5:q r:e E4:e E5:e D#5:e | E5:e D#5:e E5:e B4:e D5:e C5:e | A4:q r:e C4:e E4:e A4:e | B4:q r:e E4:e C5:e B4:e | A4:q r:q E5:e D#5:e | E5:e D#5:e E5:e B4:e D5:e C5:e | A4:q r:e C4:e E4:e A4:e | B4:q r:e E4:e G#4:e B4:e | C5:q r:e E4:e E5:e D#5:e | E5:e D#5:e E5:e B4:e D5:e C5:e | A4:q r:e C4:e E4:e A4:e | B4:q r:e E4:e C5:e B4:e | A4:h",
    "lh": "r:q | r:h r:q | A2:e E3:e A3:e r:e r:q | E2:e E3:e G#3:e r:e r:q | A2:e E3:e A3:e r:e r:q | r:h r:q | A2:e E3:e A3:e r:e r:q | E2:e E3:e G#3:e r:e r:q | A2:e E3:e A3:e r:e r:q | r:h r:q | A2:e E3:e A3:e r:e r:q | E2:e E3:e G#3:e r:e r:q | A2:e E3:e A3:e r:e r:q | r:h r:q | A2:e E3:e A3:e r:e r:q | E2:e E3:e G#3:e r:e r:q | A2+E3:h",
    "tags": [
      "classic"
    ]
  },
  {
    "id": "saints",
    "title": "When the Saints Go Marching In",
    "composer": "Traditional (African-American spiritual)",
    "source": "Traditional spiritual, sung since the late 19th century - public domain; arrangement original.",
    "level": 2,
    "instrument": "piano",
    "key": "C major",
    "ts": "4/4",
    "bpm": 100,
    "pickup": 3,
    "rh": "C4:q E4:q F4:q | G4:w | r:q C4:q E4:q F4:q | G4:w | r:q C4:q E4:q F4:q | G4:h E4:h | C4:h E4:h | D4:w | r:q E4:q E4:q D4:q | C4:h. C4:q | E4:h G4:q G4:q | F4:h E4:q F4:q | G4:h E4:h | C4:h D4:h | C4:q",
    "lh": "r:h r:q | C3+E3+G3:w | C3+E3+G3:w | C3+E3+G3:w | C3+E3+G3:w | C3+E3+G3:w | C3+E3+G3:w | B2+F3+G3:w | C3+E3+G3:h B2+F3+G3:h | C3+E3+G3:w | C3+E3+G3:w | C3+F3+A3:w | C3+E3+G3:w | C3+E3+G3:h B2+F3+G3:h | C3+E3+G3:q",
    "rhFingers": "1 3 4 | 5 | 1 3 4 | 5 | 1 3 4 | 5 3 | 1 3 | 2 | 3 3 2 | 1 1 | 3 5 5 | 4 3 4 | 5 3 | 1 2 | 1",
    "tags": [
      "folk"
    ]
  },
  {
    "id": "yankee_doodle",
    "title": "Yankee Doodle",
    "composer": "Traditional (American)",
    "source": "Traditional 18th-century American song - public domain; arrangement original.",
    "level": 3,
    "instrument": "piano",
    "key": "C major",
    "ts": "4/4",
    "bpm": 112,
    "pickup": 0,
    "rh": "C5:q C5:q D5:q E5:q | C5:q E5:q D5:q G4:q | C5:q C5:q D5:q E5:q | C5:h B4:h | C5:q C5:q D5:q E5:q | F5:q E5:q D5:q C5:q | B4:q G4:q A4:q B4:q | C5:h C5:h | A4:q. B4:e A4:q G4:q | A4:q B4:q C5:h | G4:q. A4:e G4:q F4:q | E4:h G4:h | A4:q. B4:e A4:q G4:q | A4:q B4:q C5:q A4:q | G4:q C5:q B4:q D5:q | C5:h C5:h",
    "lh": "C3+E3+G3:w | C3+E3+G3:h B2+F3+G3:h | C3+E3+G3:w | C3+E3+G3:h B2+F3+G3:h | C3+E3+G3:w | C3+F3+A3:h C3+E3+G3:h | B2+F3+G3:w | C3+E3+G3:w | C3+F3+A3:w | C3+F3+A3:h C3+E3+G3:h | B2+F3+G3:w | C3+E3+G3:w | C3+F3+A3:w | C3+F3+A3:h C3+E3+G3:h | C3+E3+G3:h B2+F3+G3:h | C3+E3+G3:w",
    "tags": [
      "folk"
    ]
  },
  {
    "id": "twinkle_var",
    "title": "Twinkle, Twinkle - Theme and Two Variations",
    "composer": "Traditional (French \"Ah! vous dirai-je, maman\")",
    "source": "French folk melody (18th century) - public domain; variation 1 (eighth notes) and variation 2 (dotted rhythm) are original.",
    "level": 2,
    "instrument": "piano",
    "key": "C major",
    "ts": "4/4",
    "bpm": 92,
    "pickup": 0,
    "rh": "C4:q C4:q G4:q G4:q | A4:q A4:q G4:h | F4:q F4:q E4:q E4:q | D4:q D4:q C4:h | G4:q G4:q F4:q F4:q | E4:q E4:q D4:h | G4:q G4:q F4:q F4:q | E4:q E4:q D4:h | C4:q C4:q G4:q G4:q | A4:q A4:q G4:h | F4:q F4:q E4:q E4:q | D4:q D4:q C4:h | C4:e C4:e C4:e C4:e G4:e G4:e G4:e G4:e | A4:e A4:e A4:e A4:e G4:h | F4:e F4:e F4:e F4:e E4:e E4:e E4:e E4:e | D4:e D4:e D4:e D4:e C4:h | G4:e G4:e G4:e G4:e F4:e F4:e F4:e F4:e | E4:e E4:e E4:e E4:e D4:h | G4:e G4:e G4:e G4:e F4:e F4:e F4:e F4:e | E4:e E4:e E4:e E4:e D4:h | C4:e C4:e C4:e C4:e G4:e G4:e G4:e G4:e | A4:e A4:e A4:e A4:e G4:h | F4:e F4:e F4:e F4:e E4:e E4:e E4:e E4:e | D4:e D4:e D4:e D4:e C4:h | C4:q. C4:e G4:q. G4:e | A4:q. A4:e G4:h | F4:q. F4:e E4:q. E4:e | D4:q. D4:e C4:h | G4:q. G4:e F4:q. F4:e | E4:q. E4:e D4:h | G4:q. G4:e F4:q. F4:e | E4:q. E4:e D4:h | C4:q. C4:e G4:q. G4:e | A4:q. A4:e G4:h | F4:q. F4:e E4:q. E4:e | D4:q. D4:e C4:h",
    "lh": "C3+E3+G3:w | C3+F3+A3:h C3+E3+G3:h | C3+F3+A3:h C3+E3+G3:h | B2+F3+G3:h C3+E3+G3:h | C3+E3+G3:h B2+F3+G3:h | C3+E3+G3:h B2+F3+G3:h | C3+E3+G3:h B2+F3+G3:h | C3+E3+G3:h B2+F3+G3:h | C3+E3+G3:w | C3+F3+A3:h C3+E3+G3:h | C3+F3+A3:h C3+E3+G3:h | B2+F3+G3:h C3+E3+G3:h | C3+E3+G3:w | C3+F3+A3:h C3+E3+G3:h | C3+F3+A3:h C3+E3+G3:h | B2+F3+G3:h C3+E3+G3:h | C3+E3+G3:h B2+F3+G3:h | C3+E3+G3:h B2+F3+G3:h | C3+E3+G3:h B2+F3+G3:h | C3+E3+G3:h B2+F3+G3:h | C3+E3+G3:w | C3+F3+A3:h C3+E3+G3:h | C3+F3+A3:h C3+E3+G3:h | B2+F3+G3:h C3+E3+G3:h | C3+E3+G3:w | C3+F3+A3:h C3+E3+G3:h | C3+F3+A3:h C3+E3+G3:h | B2+F3+G3:h C3+E3+G3:h | C3+E3+G3:h B2+F3+G3:h | C3+E3+G3:h B2+F3+G3:h | C3+E3+G3:h B2+F3+G3:h | C3+E3+G3:h B2+F3+G3:h | C3+E3+G3:w | C3+F3+A3:h C3+E3+G3:h | C3+F3+A3:h C3+E3+G3:h | B2+F3+G3:h C3+E3+G3:h",
    "tags": [
      "folk"
    ]
  },
  {
    "id": "hot_cross_buns",
    "title": "Hot Cross Buns (recorder)",
    "composer": "Traditional (English)",
    "source": "English street cry, printed from the 18th century - public domain; uses only B, A, G.",
    "level": 1,
    "instrument": "recorder",
    "key": "G major",
    "ts": "4/4",
    "bpm": 88,
    "pickup": 0,
    "rh": "B4:q A4:q G4:h | B4:q A4:q G4:h | G4:e G4:e G4:e G4:e A4:e A4:e A4:e A4:e | B4:q A4:q G4:h",
    "tags": [
      "recorder"
    ]
  },
  {
    "id": "merrily",
    "title": "Merrily We Roll Along (recorder)",
    "composer": "Traditional (American)",
    "source": "Traditional 19th-century American tune (same melody as \"Mary Had a Little Lamb\") - public domain.",
    "level": 1,
    "instrument": "recorder",
    "key": "G major",
    "ts": "4/4",
    "bpm": 92,
    "pickup": 0,
    "rh": "B4:q A4:q G4:q A4:q | B4:q B4:q B4:h | A4:q A4:q A4:h | B4:q D5:q D5:h | B4:q A4:q G4:q A4:q | B4:q B4:q B4:q B4:q | A4:q A4:q B4:q A4:q | G4:w",
    "tags": [
      "recorder"
    ]
  },
  {
    "id": "au_clair_rec",
    "title": "Au clair de la lune (recorder)",
    "composer": "Traditional (French)",
    "source": "French folk song, printed from the 18th century - public domain.",
    "level": 2,
    "instrument": "recorder",
    "key": "G major",
    "ts": "4/4",
    "bpm": 88,
    "pickup": 0,
    "rh": "G4:q G4:q G4:q A4:q | B4:h A4:h | G4:q B4:q A4:q A4:q | G4:w | G4:q G4:q G4:q A4:q | B4:h A4:h | G4:q B4:q A4:q A4:q | G4:w | A4:q A4:q A4:q A4:q | E4:h E4:h | A4:q G4:q F#4:q E4:q | D4:w | G4:q G4:q G4:q A4:q | B4:h A4:h | G4:q B4:q A4:q A4:q | G4:w",
    "tags": [
      "recorder"
    ]
  },
  {
    "id": "lightly_row_rec",
    "title": "Lightly Row (recorder)",
    "composer": "Traditional (German)",
    "source": "German folk melody \"Haenschen klein\" - public domain.",
    "level": 2,
    "instrument": "recorder",
    "key": "G major",
    "ts": "4/4",
    "bpm": 96,
    "pickup": 0,
    "rh": "D5:q B4:q B4:h | C5:q A4:q A4:h | G4:q A4:q B4:q C5:q | D5:q D5:q D5:h | D5:q B4:q B4:h | C5:q A4:q A4:h | G4:q B4:q D5:q D5:q | G4:w | A4:q A4:q A4:q A4:q | A4:q B4:q C5:h | B4:q B4:q B4:q B4:q | B4:q C5:q D5:h | D5:q B4:q B4:h | C5:q A4:q A4:h | G4:q B4:q D5:q D5:q | G4:w",
    "tags": [
      "recorder"
    ]
  },
  {
    "id": "ode_to_joy_rec",
    "title": "Ode to Joy (recorder)",
    "composer": "Ludwig van Beethoven",
    "source": "Theme from the finale of Beethoven's Symphony No. 9 (1824) - public domain.",
    "level": 2,
    "instrument": "recorder",
    "key": "G major",
    "ts": "4/4",
    "bpm": 96,
    "pickup": 0,
    "rh": "B4:q B4:q C5:q D5:q | D5:q C5:q B4:q A4:q | G4:q G4:q A4:q B4:q | B4:q. A4:e A4:h | B4:q B4:q C5:q D5:q | D5:q C5:q B4:q A4:q | G4:q G4:q A4:q B4:q | A4:q. G4:e G4:h | A4:q A4:q B4:q G4:q | A4:q B4:e C5:e B4:q G4:q | A4:q B4:e C5:e B4:q A4:q | G4:q A4:q D4:h | B4:q B4:q C5:q D5:q | D5:q C5:q B4:q A4:q | G4:q G4:q A4:q B4:q | A4:q. G4:e G4:h",
    "tags": [
      "recorder"
    ]
  },
  {
    "id": "jingle_bells_rec",
    "title": "Jingle Bells (recorder)",
    "composer": "James Lord Pierpont",
    "source": "Chorus of \"Jingle Bells\" (Pierpont, 1857) - public domain.",
    "level": 2,
    "instrument": "recorder",
    "key": "G major",
    "ts": "4/4",
    "bpm": 104,
    "pickup": 0,
    "rh": "B4:q B4:q B4:h | B4:q B4:q B4:h | B4:q D5:q G4:q. A4:e | B4:w | C5:q C5:q C5:q. C5:e | C5:q B4:q B4:q B4:e B4:e | B4:q A4:q A4:q B4:q | A4:h D5:h | B4:q B4:q B4:h | B4:q B4:q B4:h | B4:q D5:q G4:q. A4:e | B4:w | C5:q C5:q C5:q C5:q | C5:q B4:q B4:q B4:e B4:e | D5:q D5:q C5:q A4:q | G4:w",
    "tags": [
      "recorder",
      "holiday"
    ]
  },
  {
    "id": "saints_rec",
    "title": "When the Saints Go Marching In (recorder)",
    "composer": "Traditional (African-American spiritual)",
    "source": "Traditional spiritual - public domain.",
    "level": 2,
    "instrument": "recorder",
    "key": "G major",
    "ts": "4/4",
    "bpm": 96,
    "pickup": 3,
    "rh": "G4:q B4:q C5:q | D5:w | r:q G4:q B4:q C5:q | D5:w | r:q G4:q B4:q C5:q | D5:h B4:h | G4:h B4:h | A4:w | r:q B4:q B4:q A4:q | G4:h. G4:q | B4:h D5:q D5:q | C5:h B4:q C5:q | D5:h B4:h | G4:h A4:h | G4:q",
    "tags": [
      "recorder"
    ]
  }
];

/* 39-simple.js */
/* Music Quest v2.1 "Simple & clear" — the family UI rules:
   Home = one big Continue (today's next step) + 3 doors (Learn · Play Songs · My Lessons) + More.
   One top bar everywhere: ← Back · title · ⏱ Today · wallet · ⚙ grown-ups. Everything else lives in More
   (a uniform list in labelled groups) or the Parent corner. Nothing is deleted: every screen keeps its route. */
(function () {
  'use strict';
  var MQ = window.MQ, h = MQ.h, V = MQ.v2, LN = MQ.learn, L2 = MQ.lessons2, PL = MQ.player;

  // ---------- one uniform list in labelled groups (counts as one control) ----------
  MQ.glist = function (groups, o) {
    o = o || {};
    return h('div.glist' + (o.cls ? '.' + o.cls : ''), groups.filter(function (g) { return g && g.rows && g.rows.length; }).map(function (g) {
      return h('section.ggroup', [g.title ? h('h2.gtitle', g.title) : null, h('div.grows', g.rows.map(function (r) {
        var kids = [h('span.gicon', r.icon || '▶'), h('span.gtext', [h('span.glabel', r.label), r.sub ? h('span.gsub', r.sub) : null]), r.badge != null ? (typeof r.badge === 'string' ? h('span.gbadge', r.badge) : h('span.gbadge', [r.badge])) : null];
        if (!r.onClick) return h('div.grow.static' + (r.cls ? '.' + r.cls : ''), kids);
        return h('button.grow' + (r.cls ? '.' + r.cls : ''), { 'data-key': r.key || '', onclick: function () { MQ.audio.sfx('select'); r.onClick(); } }, kids);
      }))]);
    }));
  };
  function go(name, params) { return function () { MQ.go(name, params || {}); }; }

  // ---------- the top bar (the same in every family app) ----------
  var GEAR = '<svg viewBox="0 0 24 24" width="28" height="28" aria-hidden="true"><path fill="#3e2716" d="M19.4 13a7.6 7.6 0 0 0 0-2l2.1-1.6-2-3.5-2.5 1a7.4 7.4 0 0 0-1.7-1l-.4-2.6h-4l-.4 2.6a7.4 7.4 0 0 0-1.7 1l-2.5-1-2 3.5L4.6 11a7.6 7.6 0 0 0 0 2l-2.1 1.6 2 3.5 2.5-1a7.4 7.4 0 0 0 1.7 1l.4 2.6h4l.4-2.6a7.4 7.4 0 0 0 1.7-1l2.5 1 2-3.5zM12 15.5A3.5 3.5 0 1 1 12 8.5a3.5 3.5 0 0 1 0 7z"/></svg>';
  var BACK = '<svg viewBox="0 0 24 24" width="28" height="28" aria-hidden="true"><path fill="none" stroke="#3e2716" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" d="M19 12H5M11 5l-7 7 7 7"/></svg>';
  MQ.topbar = function (spec) {
    var tb = MQ.$('#topbar'); tb.innerHTML = '';
    var isHome = spec.name === 'home' || spec.name === 'welcome';
    var back = h('button.tb-back', { 'aria-label': 'Back', title: 'Back', onclick: function () { MQ.audio && MQ.audio.sfx('back'); MQ.back(); } }, MQ.svg(BACK, 'tbsvg'));
    if (isHome) back.style.visibility = 'hidden';
    var title = h('div.tb-title', spec.title || 'Music Quest');
    var today = h('div.tb-today');
    var wallet = h('div.tb-wallet', { 'data-wallet': '1' });
    var gear = h('button.tb-gear', { 'aria-label': 'Grown-ups', title: 'Grown-ups', onclick: function () { MQ.audio && MQ.audio.sfx('tap'); MQ.parent.askPin().then(function (ok) { if (ok) MQ.go('parent'); }); } }, MQ.svg(GEAR, 'gearsvg'));
    if (spec.parent) gear.style.visibility = 'hidden';
    MQ.append(tb, [back, title, today, wallet, gear]);
    MQ.todayChip(today);
    if (MQ.wallet) MQ.wallet.mountCounter(wallet); // wallet 1.5: tokens only ("🎁 🪙 N"); the Grown-up / view-only badge
  };
  /** ⏱ Today chip: wallet 1.3 draws it when present; until then, today's practice minutes */
  var chip = null; // one chip for the whole session, re-attached to each new top bar (like the counter)
  MQ.todayChip = function (el) {
    var f = window.FamilyWallet;
    if (f && typeof f.mountTodayChip === 'function') {
      var skin = MQ.wallet.skin ? MQ.wallet.skin() : undefined;
      if (chip && chip.skin !== skin) { try { if (chip.api && chip.api.destroy) chip.api.destroy(); } catch (e) {} chip = null; }
      if (!chip) { var holder = h('span.tb-chip'); try { chip = { holder: holder, skin: skin, api: f.mountTodayChip(holder, { app: 'music', skin: skin, kidLabel: MQ.who.kidLabel(), onSwitch: function () { MQ.who.onChanged(); } }) }; } catch (e) { MQ.logError(e); chip = null; } }
      if (chip) { el.appendChild(chip.holder); return chip.api; }
    }
    var mins = MQ.sync ? MQ.sync.practiceMinutesToday() : 0;
    el.appendChild(h('button.tb-todaychip', { 'aria-label': 'Today: ' + mins + ' minutes', onclick: function () { MQ.go('today'); } }, [MQ.ico('timer'), mins + ' min']));
  };

  // ---------- Continue: today's practice plan first ----------
  function lessonWhen(days) { return days === 0 ? 'lesson today' : days === 1 ? 'lesson tomorrow' : 'lesson in ' + days + ' days'; }
  MQ.v21Continue = function () {
    var data = MQ.lessons.load();
    if (data && !L2.planDone()) {
      var steps = L2.buildPlan(data), pd = L2.planDay(), done = steps.filter(function (s) { return (pd.steps || {})[s.id]; }).length, nl = L2.nextLesson(data);
      return { kind: 'plan', label: 'Today\u2019s practice plan · ' + (done ? 'step ' + Math.min(done + 1, steps.length) + ' of ' + steps.length : steps.length + ' steps') + (nl ? ' · ' + lessonWhen(nl.days) : ''), icon: '🎹', go: function () { MQ.go('plan'); } };
    }
    var t = MQ.v2Continue();
    if (data && L2.planDone()) t.label = '✔ Plan done · ' + t.label;
    return t;
  };

  // ---------- Home ----------
  MQ.screens.home = function () {
    if (!MQ.P.nickname) return MQ.screens.welcome();
    var t = MQ.v21Continue();
    var glimmer = h('img.home-glimmer', { src: MQ.art.portrait('glimmer'), alt: '' });
    var taps = 0; glimmer.addEventListener('click', function () { taps++; glimmer.classList.add('wiggle'); setTimeout(function () { glimmer.classList.remove('wiggle'); }, 400); if (taps >= 3) MQ.wallet.secret('tap_glimmer'); });
    var el = h('div.home.home2.home21', [
      h('div.home-hello', [glimmer, h('div', [h('h1.display.small', 'Music Quest'), h('p.say', 'Hi, ' + MQ.P.nickname + '! Ready to play?')])]),
      h('button.tile.primary.continue', { 'data-key': 'continue', onclick: function () { MQ.audio.sfx('select'); t.go(); } }, [h('span.ticon', '▶'), h('span.tlabel', 'Continue'), h('span.tsub', t.icon + ' ' + t.label)]),
      h('div.doors', [
        h('button.tile.door', { 'data-key': 'learn', onclick: function () { MQ.audio.sfx('select'); MQ.go('learn'); } }, [h('span.ticon', '📖'), h('span.tlabel', 'Learn'), h('span.tsub', 'Read & Count')]),
        h('button.tile.door', { 'data-key': 'songs', onclick: function () { MQ.audio.sfx('select'); MQ.go('songs2'); } }, [h('span.ticon', '🎼'), h('span.tlabel', 'Play Songs'), h('span.tsub', 'Graded, with stars')]),
        h('button.tile.door', { 'data-key': 'lessons', onclick: function () { MQ.audio.sfx('select'); MQ.go('lessons2'); } }, [h('span.ticon', '🎹'), h('span.tlabel', 'My Lessons'), h('span.tsub', 'With your teacher')]),
      ]),
      h('button.btn.more', { 'data-key': 'more', onclick: function () { MQ.audio.sfx('select'); MQ.go('more'); } }, '⋯ More'),
    ]);
    return { el: el, title: 'Music Quest', bg: 'home', music: MQ.wallet.homeTrack || 'forest', learning: false };
  };

  // ---------- Today (the chip's screen) ----------
  MQ.screens.today = function () {
    var mins = MQ.sync ? MQ.sync.practiceMinutesToday() : 0, data = MQ.lessons.load(), pd = L2.planDay();
    var steps = data ? L2.buildPlan(data) : [], done = steps.filter(function (s) { return (pd.steps || {})[s.id]; }).length;
    var t = MQ.v21Continue();
    var f = window.FamilyWallet, panel = null;
    if (f && typeof f.mountTimeToday === 'function' && MQ.who.loaded === 'kid') { panel = h('div.timepanel'); try { f.mountTimeToday(panel, { app: 'music', skin: MQ.wallet.skin ? MQ.wallet.skin() : undefined }); } catch (e) { MQ.logError(e); panel = null; } }
    var el = h('div.card.center.today', [
      h('h1.title', ['⏱ ', 'Today']),
      panel,
      panel ? null : MQ.glist([{ title: '', rows: [
        { icon: '⏱', label: V.plural(mins, 'practice minute'), sub: tokenRule() },
        data ? { icon: '🎹', label: 'Practice plan: ' + done + ' of ' + steps.length + ' steps', sub: pd.finished ? 'Done today ✔' : 'Keep going!' } : null,
        { icon: '🎓', label: V.plural(LN.counts().passed, 'unit') + ' learned' },
      ].filter(Boolean) }]),
      h('div.actions', [h('button.btn.primary.big', { onclick: function () { t.go(); } }, '▶ Continue')]),
    ]);
    return { el: el, title: 'Today', bg: 'music_room', music: null, learning: false };
  };

  /** the family rule in words, from the wallet (the parent can change it) */
  function tokenRule() {
    if (MQ.who.loaded === 'grownup') return 'Your own minutes · no tokens';
    if (MQ.who.loaded === 'view') return 'View only';
    var f = window.FamilyWallet, t = {}; try { if (f && f.timeToday) t = f.timeToday() || {}; } catch (e) {}
    var s = 'Every ' + (t.perMinutes || 10) + ' minutes = 1 🪙 (up to ' + (t.dailyMax || 6) + ' a day).';
    if (t.missedRule) s += ' Under ' + (t.missedGoal || 20) + ' minutes in a day: −' + (t.missedTake || 2) + ' 🪙.';
    return s;
  }
  // ---------- More: everything else, in one uniform list ----------
  MQ.screens.more = function () {
    var midi = MQ.midi.status === 'on' && MQ.midi.inputs.length ? 'Connected: ' + MQ.midi.inputs[0] : 'Connect a USB piano or test the mic';
    var groups = [
      { title: 'Play more', rows: [
        { key: 'recorder', icon: '🥋', label: 'Recorder belts', sub: 'Belt lessons, white to black', onClick: go('recorder') },
        { key: 'free', icon: '🎶', label: 'Free play', sub: 'Piano keys and metronome', onClick: go('free') },
        { key: 'mysongs', icon: '🎵', label: 'My songs', sub: 'Songs you wrote', onClick: go('songs') },
        { key: 'compose', icon: '✏', label: 'Composer', sub: 'Write a new song', onClick: go('compose') },
        { key: 'reedpipe', icon: '🎶', label: 'Reedpipe', sub: '12-hole reedpipe trail', onClick: go('trail', { inst: 'reedpipe' }) },
        { key: 'ukulele', icon: '🎸', label: 'Ukulele', sub: 'First chords', onClick: go('trail', { inst: 'ukulele' }) },
      ] },
      { title: 'Classic activities', rows: [
        { key: 'path', icon: '🗺', label: 'Classic music path', sub: 'Levels and bosses', onClick: go('path') },
        { key: 'quest', icon: '🎹', label: 'Classic practice quest', sub: 'Daily piece quest', onClick: go('myLessons') },
        { key: 'placement', icon: '🦉', label: 'Check my level', onClick: go('placementAsk') },
        { key: 'classichome', icon: '🏠', label: 'Classic home', onClick: go('classicHome') },
      ] },
      { title: 'Piano, mic and sound', rows: [
        { key: 'setup', icon: '🔌', label: 'USB piano and microphone', sub: midi, onClick: go('settingsInst') },
        { key: 'sound', icon: '🔊', label: 'Sound and note names', onClick: go('settingsSound') },
        { key: 'look', icon: '✨', label: 'Look', sub: MQ.P.settings.look === 'grove' ? 'Starlit Grove' : 'Oldrealm', onClick: go('settings') },
      ] },
      { title: 'Treasure', rows: [
        { key: 'today', icon: '⏱', label: 'My time today', sub: tokenRule(), onClick: go('today') },
        { key: 'treasure', icon: '💎', label: 'Treasure room', sub: 'Tokens, items, finds', onClick: go('treasure') },
        { key: 'market', icon: '🛒', label: 'Market', onClick: go('market') },
      ] },
    ];
    var el = h('div.card.more', [h('h1.title', ['⋯ ', 'More']), MQ.glist(groups)]);
    return { el: el, title: 'More', bg: 'hillhaven', music: null, learning: false, list: true };
  };

  // ---------- Learn: the next step + all units in one list ----------
  var v20LearnCard = MQ.screens.learn;
  MQ.screens.learnUnit = function (p) { var order = LN.order(), i = p.id ? order.indexOf(LN.unit(p.id)) : (p.idx || 0); return v20LearnCard({ idx: Math.max(0, i) }); };
  MQ.screens.learn = function (p) {
    if (p && (p.idx != null || p.id)) return MQ.screens.learnUnit(p); // old route: one unit card
    var nx = LN.nextOverall();
    function row(u) {
      var st = LN.status(u.id), md = LN.memDue(u.id);
      var badge = md && md.ready ? '🧠 check' : { new: '', learning: '•', graduated: '🎓', mastered: '⭐', confirmed: '✔' }[st];
      var step = LN.next(u.id);
      // one tap starts the unit's next step; a finished unit opens its card (status, review, grown-up confirm)
      return { key: u.id, icon: u.lane === 'read' ? '📖' : '🥁', label: LN.label(u).split(' · ')[1], sub: LN.label(u).split(' · ')[0] + (step !== 'locked' ? ' · ' + LN.STEP_WORD[step] : ''), badge: badge || null, cls: nx && nx.unit === u ? 'now' : '', onClick: step === 'locked' ? go('learnUnit', { id: u.id }) : function () { LN.open(u.id, step); } };
    }
    var el = h('div.card.learnlist', [
      h('div.actions', [nx ? h('button.btn.primary.big', { onclick: function () { MQ.audio.sfx('select'); LN.open(nx.unit.id, nx.step); } }, '▶ ' + LN.label(nx.unit) + ' · ' + LN.STEP_WORD[nx.step]) : h('span.chip', 'Everything learned! 🎓')]),
      MQ.glist([{ title: '📖 Read', rows: LN.lane('read').map(row) }, { title: '🥁 Count', rows: LN.lane('count').map(row) }]),
    ]);
    return { el: el, title: 'Learn: Read & Count', bg: 'temple_of_dawn', music: 'field', learning: false, list: true };
  };

  // ---------- Play Songs: one list; a song screen with one clear Start ----------
  MQ.screens.songs2 = function () {
    var party = L2.partySong(), last = MQ.P.v2last && MQ.P.v2last.kind === 'song' ? V.song(MQ.P.v2last.id) : null, first = party || last || V.byInstrument('piano')[0];
    function row(s) {
      var st = MQ.P.songs2[s.id] || {}, belt = s.instrument === 'recorder' ? V.beltForSong(s.id) : null;
      return { key: s.id, icon: s.instrument === 'recorder' ? '🪈' : '🎹', label: s.title.replace(/ \(recorder\)$/i, ''), sub: belt ? belt.name + ' test' : (s.composer || 'Traditional').split('(')[0].trim(), badge: V.stars(st.bestStars || 0, 22), onClick: go('song2', { id: s.id }) };
    }
    var piano = V.byInstrument('piano').filter(function (s) { return !party || s.id !== party.id; }).sort(function (a, b) { return (a.level || 0) - (b.level || 0); });
    var el = h('div.card.songlist', [
      h('div.actions', [h('button.btn.primary.big', { onclick: function () { MQ.go('song2', { id: first.id }); } }, '▶ ' + first.title)]),
      MQ.glist([party ? { title: '🎄 Party piece', rows: [row(party)] } : null, { title: '🎹 Piano songs', rows: piano.map(row) }, { title: '🪈 Recorder songs', rows: V.byInstrument('recorder').map(row) }]),
    ]);
    return { el: el, title: 'Play Songs', bg: 'music_room', music: null, learning: false, list: true };
  };

  // ---------- My Lessons: today's plan + this week in one list ----------
  MQ.screens.lessons2 = function () {
    var data = L2.data(), sample = L2.isSample(), nl = L2.nextLesson(data), party = L2.party(data), pd = L2.planDay();
    var tip = data.teacherNotes || (data.pieces[0] && data.pieces[0].teacherNotes) || '';
    var isParty = function (pc) { return data.partyPiece && (pc.id === data.partyPiece.pieceId || pc.title.toLowerCase() === String(data.partyPiece.title || '').toLowerCase()); };
    var chips = [];
    if (nl) chips.push(h('div.cd', [h('b', 'Next lesson'), h('span', MQ.parseDay(nl.date).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }) + ' · ' + (nl.days === 0 ? 'today' : nl.days === 1 ? 'tomorrow' : 'in ' + nl.days + ' days'))]));
    if (party && party.date) chips.push(h('div.cd.party', [h('b', '🎄 ' + party.name), h('span', party.days === 0 ? 'today' : party.days === 1 ? 'tomorrow' : 'in ' + party.days + ' days')]));
    var groups = [
      { title: 'Pieces', rows: data.pieces.map(function (pc) { var song = L2.songFor(pc); return { key: pc.id, icon: song ? '🎼' : '🧭', label: pc.title, sub: song ? 'Play with grading' : 'Practice Coach', badge: isParty(pc) ? 'party' : pc.status, onClick: function () { if (song) MQ.go('song2', { id: song.id }); else MQ.go('coach', { pieceId: pc.id }); } }; }) },
      (data.technique || []).length ? { title: 'Technique', rows: data.technique.map(function (t) { return { key: t.id, icon: '🥁', label: t.name, badge: t.targetTempo ? '♩=' + t.targetTempo : null }; }) } : null,
      (data.weeklyGoals || []).length ? { title: 'Goals this week', rows: data.weeklyGoals.map(function (g) { return { icon: '🎯', label: g }; }) } : null,
    ];
    var el = h('div.card.lessons2', [
      sample ? h('div.chip.sample', 'Sample week: a grown-up adds the code (⚙)') : (data.method ? h('div.chip', data.method) : null),
      h('div.countdowns', chips),
      tip ? h('div.tipcard', [h('b', L2.tipLabel(data) + ': '), tip]) : null,
      h('div.actions', [h('button.btn.primary.big', { onclick: function () { MQ.go('plan'); } }, pd.finished ? '✔ Plan done · see it' : '▶ Today\u2019s practice plan')]),
      MQ.glist(groups),
    ]);
    return { el: el, title: 'My Lessons', bg: 'music_room', music: null, learning: false, list: true };
  };
})();

/* 40-path.js */
/* Music Quest v2.3 "One path" — his Home is Today · Review · Play and nothing else (family round 3).
   Today (15 min) = a short story beat, then 3 steps: (1) a technique warm-up (the scale from the lesson code),
   (2) one chunk of his assigned piece (Practice Coach), (3) one reading or rhythm drill (the next Learn step, up to
   and including its 4-of-5 check), then "Done for today" with the tokens earned.
   Review = reading/rhythm memory checks that are due (+1/+3/+7) and songs that are due. Play = graded songs with a
   Play / Watch toggle (Watch = the app plays it; earns nothing; play time counts only after Today is done).
   Tokens are the only reward (TOKENS_ONLY): shard/gemcoin/secret earning is switched off, his saved balances are never
   touched. Everything else is unreachable from his screens (the code stays, behind the flags below). */
(function () {
  'use strict';
  var MQ = window.MQ, h = MQ.h, V = MQ.v2, LN = MQ.learn, L2 = MQ.lessons2;
  var PATH = (MQ.path = {});

  // ---------- flags ----------
  MQ.flags = MQ.flags || {};
  MQ.flags.TOKENS_ONLY = true;     // tokens from learning time are the only reward (shards/gemcoins/secrets off; wallet 1.5 agrees)
  MQ.flags.KID_EXTRAS = false;     // classic path, bosses, reedpipe, ukulele, composer, free play, My songs, Extras, Treasure, Market
  // screens that are no longer reachable from his screens (a direct MQ.go lands on Home); tests may switch the flag
  var DROPPED = {
    more: 1, today: 1, learn: 1, learnUnit: 1, lessons2: 1, pieces2: 1, plan: 1, planStep: 1, planDone: 1,
    free: 1, songs: 1, songPlay: 1, compose: 1, trail: 1, path: 1, review: 1, treasure: 1, market: 1, classicHome: 1,
    lessonIntro: 1, lesson: 1, lessonDone: 1, boss: 1, bossRest: 1, bossWin: 1, bossIntro: 1, myLessons: 1, quest: 1,
    questDone: 1, placementAsk: 1, placement: 1, placementDone: 1,
  };
  var RECORDER = { recorder: 1, recLesson: 1, recBelt: 1 };
  PATH.DROPPED = Object.keys(DROPPED);
  PATH.recorderOn = function () { return !!(MQ.P && MQ.P.settings && MQ.P.settings.recorderSchool); };
  /** may this screen be opened? (grown-ups corner screens always; the Grown-up's placement only for the Grown-up) */
  PATH.allowed = function (name) {
    if (MQ.flags.KID_EXTRAS || window.MQ_TEST_EXTRAS) return true; // tests of the archived features only
    if (RECORDER[name]) return PATH.recorderOn();
    if (!DROPPED[name]) return true;
    return MQ.who && MQ.who.loaded === 'grownup' && /^placement/.test(name);
  };
  var go0 = MQ.go;
  MQ.go = function (name, params, opts) { if (!PATH.allowed(name)) { name = 'home'; params = {}; opts = { replace: true }; } return go0(name, params, opts); };

  // ---------- today's path state: its own field MQ.P.todayPath inside his save (musicQuest.v1 / the Grown-up's @gp copy).
  // NOTE: MQ.P.path is his classic path progress (lessons, levels, placement) and is never touched here.
  PATH.state = function () {
    var p = MQ.P.todayPath;
    if (!p || p.day !== MQ.today()) p = MQ.P.todayPath = { v: 1, day: MQ.today(), step: 0, done: false, at: null, steps: {} };
    return p;
  };
  PATH.doneToday = function () { var p = MQ.P && MQ.P.todayPath; return !!(p && p.day === MQ.today() && p.done); };
  PATH.MIN = 15;
  PATH.ctx = null; // 'today' | 'review' | 'play': where the current activity was started from
  PATH.active = function () { return PATH.ctx === 'today' && !PATH.doneToday(); };
  function save() { MQ.save(); }

  // the steps (from his lesson code; the sample week before a grown-up adds one)
  PATH.plan = function () {
    var data = L2.data(), steps = L2.buildPlan(data);
    var warm = steps.filter(function (s) { return s.id === 'warm'; })[0] || steps[0];
    var pieces = steps.filter(function (s) { return s.kind === 'piece' || s.kind === 'party'; });
    var chunk = pieces.filter(function (s) { return s.id === 'pieceB'; })[0] || pieces[0] || null;
    return { data: data, warm: warm, chunk: chunk, drill: PATH.drill() };
  };
  /** step 3: the next reading or rhythm step (memory checks live in Review); after every unit, a review round */
  PATH.drill = function () {
    var order = LN.order();
    for (var i = 0; i < order.length; i++) { var u = order[i]; if (!LN.st(u.id).graduated) return { unit: u, step: LN.next(u.id) }; }
    var due = order.filter(function (u) { var md = LN.memDue(u.id); return md && md.ready; })[0];
    if (due) return { unit: due, step: 'mem' };
    var by = order.slice().sort(function (a, b) { return String((LN.st(a.id).lastReview) || '') < String((LN.st(b.id).lastReview) || '') ? -1 : 1; });
    return by[0] ? { unit: by[0], step: 'review' } : null;
  };
  PATH.stepLabel = function () { var p = PATH.state(); return p.done ? 'Done ✓' : p.step > 0 ? 'Step ' + Math.min(p.step, 3) + ' of 3' : PATH.MIN + ' min'; };
  /** open the step he is on (or the story when nothing has started) */
  PATH.resume = function () {
    var p = PATH.state(); PATH.ctx = 'today';
    if (p.done) { MQ.go('pathDone'); return; }
    if (p.step <= 0) { MQ.go('pathStory'); return; }
    PATH.openStep(p.step);
  };
  PATH.openStep = function (k) {
    var pl = PATH.plan(); PATH.ctx = 'today';
    if (k === 1) MQ.go('pathWarm');
    else if (k === 2) {
      if (!pl.chunk || !pl.chunk.pieceId) { PATH.stepDone(2); return; }
      MQ.go('coach', { pieceId: pl.chunk.pieceId, path: 1, chunk: pl.chunk.title });
    } else {
      var d = pl.drill;
      if (!d) { PATH.finish(); return; }
      LN.open(d.unit.id, d.step === 'locked' ? 'review' : d.step);
    }
  };
  PATH.stepDone = function (k, extra) {
    var p = PATH.state();
    if (!p.steps[k]) p.steps[k] = Object.assign({ at: new Date().toISOString() }, extra || {});
    if (p.step <= k) p.step = k + 1;
    save();
    if (k >= 3) { PATH.finish(); return; }
    PATH.openStep(k + 1);
  };
  PATH.finish = function () {
    var p = PATH.state();
    if (!p.done) { p.done = true; p.at = new Date().toISOString(); if (!p.steps[3]) p.steps[3] = { at: p.at }; p.step = 4; save(); }
    MQ.go('pathDone', {}, { replace: true });
  };

  // ---------- story beats (Oldrealm, in service of the path) ----------
  var BEATS = [
    'The Temple of Dawn hums a new tune. Warm up, polish your piece, then read the old notes.',
    'Veilwalker left a melody in the Mist Woods. Three steps today: warm-up, your piece, one reading drill.',
    'The Windmill Man needs a steady beat. Warm up your fingers, then help him keep time.',
    'Hillhaven\u2019s bell is quiet today. Your scale wakes it up, your piece makes it ring.',
    'Glimmer found a page of old music. Warm up, play your piece, and read it together.',
  ];
  function beatToday() { var d = Math.floor(MQ.parseDay(MQ.today()).getTime() / 864e5); return BEATS[((d % BEATS.length) + BEATS.length) % BEATS.length]; }
  function when(days) { return days === 0 ? 'today' : days === 1 ? 'tomorrow' : 'in ' + days + ' days'; }
  function lessonLine(data) {
    if (!data || L2.isSample()) return null;
    var nl = L2.nextLesson(data), party = L2.party(data), out = [];
    if (nl) out.push('Piano lesson ' + when(nl.days) + '.');
    if (party && party.date && party.days != null && party.days >= 0) out.push(party.name + ' ' + when(party.days) + '.');
    else if (data.recital && L.recitalText) { var rt = L.recitalText(data); if (rt) out.push(rt); }
    return out.length ? out.join(' ') : null;
  }

  // ---------- Home: exactly Today · Review · Play ----------
  function bigTile(key, icon, label, sub, onClick, primary) {
    return h('button.tile.pathtile' + (primary ? '.primary' : ''), { 'data-key': key, onclick: function () { MQ.audio.sfx('select'); onClick(); } }, [h('span.ticon', [MQ.ico(icon)]), h('span.tlabel', label), h('span.tsub', sub)]);
  }
  MQ.screens.home = function () {
    if (!MQ.P.nickname) return MQ.screens.welcome();
    PATH.ctx = null;
    var n = PATH.reviewItems().length, done = PATH.doneToday();
    var who = MQ.who.loaded === 'grownup' ? 'Grown-up' : MQ.P.nickname;
    var el = h('div.home.home23', [
      h('div.home-hello', [h('img.home-glimmer', { src: MQ.art.portrait('glimmer'), alt: '' }), h('div', [h('h1.display.small', 'Music Quest'), h('p.say', done ? 'Today is done, ' + who + '. Great work!' : 'Hi, ' + who + '! Ready to play?')])]),
      h('div.pathtiles', [
        bigTile('today', 'target', 'Today', PATH.stepLabel(), PATH.resume, !done),
        bigTile('review', 'loop', 'Review', n ? V.plural(n, 'thing') + ' to review' : 'All caught up', function () { MQ.go('reviewHub'); }),
        bigTile('play', 'piano', 'Play', 'Graded songs', function () { MQ.go('play'); }, done),
      ]),
    ]);
    return { el: el, title: 'Music Quest', bg: 'home', music: 'forest', learning: false };
  };

  // ---------- Today: story beat ----------
  MQ.screens.pathStory = function () {
    PATH.ctx = 'today';
    var pl = PATH.plan(), ll = lessonLine(pl.data);
    var steps = [['metronome', 'Warm-up', pl.warm ? pl.warm.title.replace(/^Warm-up: /, '') : 'Scale'], ['piano', 'Your piece', pl.chunk ? pl.chunk.title : 'Practice Coach'], ['book', pl.drill && pl.drill.unit.lane === 'count' ? 'Rhythm' : 'Reading', pl.drill ? pl.drill.unit.title : 'Review']];
    var el = h('div.card.center.pathstory', [
      h('div.chip', PATH.MIN + ' min · 3 steps'),
      MQ.say('glimmer', beatToday()),
      h('ol.pathsteps', steps.map(function (s, i) { return h('li', [h('span.pn', String(i + 1)), MQ.ico(s[0]), h('span.pl', [h('b', s[1]), h('span', s[2])])]); })),
      ll ? h('p.meta', ll) : null,
      h('div.actions', [h('button.btn.primary.big', { 'data-key': 'start', onclick: function () { MQ.audio.sfx('select'); var p = PATH.state(); if (p.step < 1) { p.step = 1; save(); } PATH.openStep(1); } }, '▶ Start')]),
    ]);
    return { el: el, title: 'Today', bg: 'temple_of_dawn', music: 'field', learning: false };
  };

  // ---------- Today step 1: technique warm-up (from the lesson code) ----------
  MQ.screens.pathWarm = function () {
    PATH.ctx = 'today';
    var pl = PATH.plan(), s = pl.warm || { title: 'Warm-up: C major scale', say: 'Hands separately, slow and even.', min: 3, bpm: 60, tip: '' };
    var A = MQ.audio, bpm = s.bpm || 60;
    var bpmEl = h('span.bpm', '♩=' + bpm);
    var met = A.metronome({ bpm: bpm, beats: 4, onChange: function (b) { bpmEl.textContent = '♩=' + b; } });
    var timeEl = h('div.timer', s.min + ':00'), t0 = Date.now(), alive = true;
    var tick = setInterval(function () { if (!alive) return; var left = s.min * 60 - Math.floor((Date.now() - t0) / 1000), a = Math.abs(left); timeEl.textContent = (left < 0 ? '+' : '') + Math.floor(a / 60) + ':' + ('0' + (a % 60)).slice(-2); timeEl.classList.toggle('over', left <= 0); }, 500);
    var acts = h('div.actions');
    var metBtn = h('button.btn', { 'data-key': 'click', onclick: function () { if (met.running) { met.stop(); metBtn.textContent = '🥁 Click on'; } else { met.start(); metBtn.textContent = '■ Click off'; } } }, '🥁 Click on');
    var tempoRow = h('div.tempo', [h('button.btn.arrow', { 'aria-label': 'Slower', onclick: function () { met.setBpm(met.bpm - 4); } }, '−'), bpmEl, h('button.btn.arrow', { 'aria-label': 'Faster', onclick: function () { met.setBpm(met.bpm + 4); } }, '+')]);
    function rate() {
      met.stop(); acts.innerHTML = ''; tempoRow.hidden = true;
      MQ.append(acts, [h('p.say', 'How did it go?')].concat([['😕', 1, 'Hard'], ['🙂', 2, 'OK'], ['😃', 3, 'Great']].map(function (r) {
        return h('button.btn.face', { 'aria-label': r[2], 'data-key': 'rate' + r[1], onclick: function () { PATH.stepDone(1, { r: r[1], secs: Math.round((Date.now() - t0) / 1000) }); } }, [h('span.facee', r[0]), h('span', r[2])]);
      })));
    }
    MQ.append(acts, [metBtn, h('button.btn.primary.big', { 'data-key': 'done', onclick: rate }, '✔ Done')]);
    var tip = s.tip ? h('div.tipcard', [h('b', L2.tipLabel(pl.data) + ': '), s.tip]) : null;
    var el = h('div.card.center.planstep.pathwarm', [h('div.chip', 'Step 1 of 3 · Warm-up'), h('h1.title', s.title.replace(/^Warm-up: /, '')), h('p.say', s.say), tip, tempoRow, timeEl, acts]);
    return { el: el, title: 'Today', bg: 'music_room', music: null, learning: true, practice: true, cleanup: function () { alive = false; clearInterval(tick); met.stop(); } };
  };

  // ---------- Today: done ----------
  MQ.screens.pathDone = function () {
    var gp = MQ.who.loaded !== 'kid', f = window.FamilyWallet, tok = 0;
    try { tok = f && f.timeToday ? (f.timeToday().tokens || 0) : 0; } catch (e) {}
    var next = h('div.nextup');
    if (!gp && f && typeof f.mountNextUp === 'function') { try { f.mountNextUp(next, { app: 'music', skin: MQ.wallet.skin() }); } catch (e) { MQ.logError(e); } }
    var el = h('div.card.center.done.pathdone', [
      h('h1.title', ['Done for today! ', MQ.ico('party')]),
      MQ.say('glimmer', 'The melody is safe. See you tomorrow, hero!'),
      h('div.tokline', gp ? [MQ.ico('timer'), ' Grown-up: your own minutes, no tokens'] : [MQ.ico('coin'), ' Tokens today: ' + tok]),
      next,
      h('div.actions', [h('button.btn.primary.big', { 'data-key': 'home', onclick: function () { MQ.home(); } }, '🏠 Home')]),
    ]);
    return { el: el, title: 'Today', bg: 'temple_of_dawn', music: 'victory', learning: false };
  };

  // ---------- Review: memory checks + songs that are due ----------
  var DAY = 864e5;
  /** songs he played that are due again: under 3 stars and not played for 3 days, or his assigned pieces not played for 2 */
  PATH.songsDue = function () {
    var out = [], seen = {}, today = MQ.parseDay(MQ.today()).getTime();
    function age(st) { var last = st && (st.last || st.lastPlayed || st.at); if (!last) return 99; var d = new Date(last); d = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); return Math.round((today - d) / DAY); }
    var data = L.load ? L.load() : null;
    if (data) (data.pieces || []).forEach(function (pc) { var s = L2.songFor(pc); if (s && (pc.status === 'learning' || pc.status === 'polishing') && age(MQ.P.songs2[s.id]) >= 2 && !seen[s.id]) { seen[s.id] = 1; out.push(s); } });
    Object.keys(MQ.P.songs2 || {}).forEach(function (id) { var st = MQ.P.songs2[id], s = V.song(id); if (!s || seen[id]) return; if (s.instrument === 'recorder' && !PATH.recorderOn()) return; if ((st.bestStars || 0) < 3 && (st.bestStars || 0) > 0 && age(st) >= 3) { seen[id] = 1; out.push(s); } });
    return out.slice(0, 3);
  };
  var L = MQ.lessons;
  PATH.reviewItems = function () {
    var items = [];
    LN.order().forEach(function (u) { var md = LN.memDue(u.id); if (md && md.ready && !LN.st(u.id).mastered) items.push({ kind: 'mem', unit: u, stage: md.stage }); });
    PATH.songsDue().forEach(function (s) { items.push({ kind: 'song', song: s }); });
    return items;
  };
  function openItem(it) { PATH.ctx = 'review'; if (it.kind === 'mem') LN.open(it.unit.id, 'mem'); else MQ.go('song2', { id: it.song.id }); }
  MQ.screens.reviewHub = function () {
    PATH.ctx = 'review';
    var items = PATH.reviewItems();
    if (!items.length) {
      var el0 = h('div.card.center.reviewhub.empty', [h('h1.title', ['All caught up ', MQ.ico('star')]), MQ.say('glimmer', 'Nothing to review right now. Memory checks come 1, 3 and 7 days later.'), h('div.actions', [h('button.btn.primary.big', { 'data-key': 'home', onclick: function () { MQ.home(); } }, '🏠 Home')])]);
      return { el: el0, title: 'Review', bg: 'temple_of_dawn', music: null, learning: false };
    }
    var rows = items.map(function (it, i) {
      return it.kind === 'mem'
        ? { key: 'rv' + i, icon: MQ.ico('book'), label: 'Memory check: ' + it.unit.title, sub: { d1: 'after 1 day', d3: 'after 3 days', d7: 'after 7 days' }[it.stage] || '', onClick: function () { openItem(it); } }
        : { key: 'rv' + i, icon: MQ.ico('score'), label: 'Song: ' + it.song.title, sub: 'Play it again', onClick: function () { openItem(it); } };
    });
    var el = h('div.card.reviewhub', [
      h('h1.title', 'Review'),
      h('div.actions', [h('button.btn.primary.big', { 'data-key': 'first', onclick: function () { openItem(items[0]); } }, '▶ ' + (items[0].kind === 'mem' ? 'Memory check' : items[0].song.title))]),
      MQ.glist([{ title: '', rows: rows }]),
    ]);
    return { el: el, title: 'Review', bg: 'temple_of_dawn', music: null, learning: false, list: true };
  };

  // ---------- Play: graded songs, Play / Watch ----------
  PATH.watch = false;
  MQ.screens.play = function (p) {
    PATH.ctx = 'play';
    if (p && p.watch != null) PATH.watch = !!p.watch;
    var watch = PATH.watch;
    var toggle = h('div.seg', { role: 'group', 'aria-label': 'Play or watch' }, [
      h('button.btn.segb' + (!watch ? '.on' : ''), { 'data-key': 'mode-play', 'aria-pressed': String(!watch), onclick: function () { PATH.watch = false; MQ.go('play', { watch: false }, { replace: true }); } }, [MQ.ico('piano'), ' Play']),
      h('button.btn.segb' + (watch ? '.on' : ''), { 'data-key': 'mode-watch', 'aria-pressed': String(watch), onclick: function () { PATH.watch = true; MQ.go('play', { watch: true }, { replace: true }); } }, [MQ.ico('eye'), ' Watch']),
    ]);
    function row(s) {
      var st = MQ.P.songs2[s.id] || {}, belt = s.instrument === 'recorder' && V.beltForSong ? V.beltForSong(s.id) : null;
      return { key: s.id, icon: MQ.ico(s.instrument === 'recorder' ? 'recorder' : 'piano'), label: s.title.replace(/ \(recorder\)$/i, ''), sub: belt ? belt.name + ' test' : (s.composer || 'Traditional').split('(')[0].trim(), badge: V.stars(st.bestStars || 0, 22), onClick: function () { MQ.go('song2', { id: s.id, watch: watch ? 1 : 0 }); } };
    }
    var piano = V.byInstrument('piano').slice().sort(function (a, b) { return (a.level || 0) - (b.level || 0); });
    var groups = [{ title: 'Piano songs', rows: piano.map(row) }];
    if (PATH.recorderOn()) {
      groups.push({ title: 'Recorder (school)', rows: [{ key: 'belts', icon: MQ.ico('belt'), label: 'Recorder belts', sub: 'Belt lessons, white to black', onClick: function () { MQ.go('recorder'); } }].concat(V.byInstrument('recorder').map(row)) });
    }
    var sayTxt = watch ? 'Watch: the song plays itself. Just listen.' : (PATH.doneToday() || MQ.who.loaded !== 'kid' ? 'Pick a song and play it!' : 'Play any time. Minutes count after Today is done.');
    var el = h('div.card.songlist.playhub', [toggle, h('p.say', sayTxt), MQ.glist(groups)]);
    return { el: el, title: watch ? 'Play · Watch' : 'Play', bg: 'music_room', music: null, learning: false, list: true };
  };
  // the old song list lands on Play
  MQ.screens.songs2 = function () { return MQ.screens.play({}); };

  // the tracker counts a screen only when it is learning: Watch never; songs from Play only after Today is done
  var SONG = { song2: 1, songPlay2: 1, songWait2: 1, songLoop2: 1, songResult2: 1 };
  PATH.counts = function (c) {
    if (!c) return false;
    if (c.watch) return false;
    if (SONG[c.name] && PATH.ctx === 'play' && !PATH.doneToday()) return false;
    return true;
  };

  // ---------- his tokens (the top bar's counter opens it): wallet 1.5's Treasure Wallet is tokens only ----------
  // tokens saved, today's plan, claim a reward from the parent's list, his tickets (PIN approval), the last token lines
  MQ.screens.tokens = function () {
    var box = h('div.fwbox'), f = window.FamilyWallet, r = null;
    if (f && typeof f.mountWallet === 'function') { try { r = f.mountWallet(box, { app: 'music', skin: MQ.wallet.skin(), imageFor: MQ.wallet.imageFor, pinCheck: MQ.wallet.pinCheck }); } catch (e) { MQ.logError(e); } }
    var el = h('div.card.tokenscard', [h('h1.title', ['My tokens ', MQ.ico('coin')]), box]);
    return { el: el, title: 'My tokens', bg: 'hillhaven', music: null, learning: false, cls: 'module', cleanup: function () { if (r && r.destroy) try { r.destroy(); } catch (e) {} } };
  };

  // ---------- grown-ups corner: settings and the recorder switch ----------
  MQ.settingsTab = function (body) {
    var on = PATH.recorderOn();
    MQ.append(body, [
      h('h2.title.small', 'Settings'),
      MQ.glist([{ title: '', rows: [
        { key: 'inst', icon: MQ.ico('usb'), label: 'USB piano and microphone', sub: MQ.midi.status === 'on' && MQ.midi.inputs.length ? 'Connected: ' + MQ.midi.inputs[0] : 'Connect a USB piano or test the mic', onClick: function () { MQ.go('settingsInst'); } },
        { key: 'sound', icon: MQ.ico('speaker'), label: 'Sound and note names', onClick: function () { MQ.go('settingsSound'); } },
        { key: 'look', icon: MQ.ico('sparkle'), label: 'Look', sub: MQ.P.settings.look === 'grove' ? 'Starlit Grove' : 'Oldrealm', onClick: function () { MQ.go('settings'); } },
      ] }]),
      h('div.optrow.recsw', [h('span.optl', 'Recorder (school)'), h('button.btn.opt' + (on ? '.on' : ''), { 'data-key': 'recorder-on', 'aria-pressed': String(on), onclick: function () { if (MQ.who.loaded === 'view') return; MQ.P.settings.recorderSchool = true; MQ.save(); MQ.refresh(); } }, 'On'), h('button.btn.opt' + (!on ? '.on' : ''), { 'data-key': 'recorder-off', 'aria-pressed': String(!on), onclick: function () { if (MQ.who.loaded === 'view') return; MQ.P.settings.recorderSchool = false; MQ.save(); MQ.refresh(); } }, 'Off')]),
      h('p.meta', 'Recorder belts and recorder songs show in Play only while this is on.'),
    ]);
  };
})();

/* 99-main.js */
/* Music Quest — boot. */
(function () {
  'use strict';
  var MQ = window.MQ;
  MQ.applyLook = function () {
    var grove = MQ.P.settings.look === 'grove';
    document.documentElement.setAttribute('data-look', grove ? 'grove' : 'oldrealm');
    try { if (window.Questkit) window.Questkit.use(grove ? 'grove' : 'oldrealm'); } catch (e) {}
  };
  MQ.boot = function () {
    MQ.P = MQ.load();
    if (MQ.v2) MQ.v2.ensure(MQ.P); // in memory only: saved with his next real action
    if (MQ.sync) MQ.sync.preBoot();
    if (MQ.keepSmall) MQ.keepSmall();
    MQ.applyLook();
    if (!MQ.storageOK || window.MQ_PREVIEW) { var b = document.getElementById('previewBanner'); if (b) b.hidden = false; }
    try { if (window.Questmusic && MQ.P.settings.music === false) window.Questmusic.setMusicVolume(0); } catch (e) {}
    MQ.wallet.start();
    MQ.wallet.applyEquipped();
    // hidden finds: a real MIDI piano
    MQ.input.on(function (ev) { if (ev.src === 'midi' && ev.type === 'note') MQ.wallet.secret('midi_hello'); });
    if (MQ.P.settings.midi !== false && MQ.midi.supported() && navigator.permissions && navigator.permissions.query) {
      navigator.permissions.query({ name: 'midi' }).then(function (r) { if (r.state === 'granted') MQ.midi.init(); }).catch(function () {});
    }
    window.addEventListener('resize', function () { var c = MQ.current(); if (c) MQ.setScene(c.bg || 'mosswood'); });
    MQ.who.boot();
    MQ.who.startScreen(); // his Home (or welcome); the Grown-up's placement on its first start
    MQ.openHash = function () { var hs = decodeURIComponent((location.hash || '').replace(/^#\/?/, '')).split('?')[0]; if (hs && hs !== 'home' && MQ.screens[hs] && MQ.P.nickname) MQ.go(hs, {}); };
    MQ.openHash(); window.addEventListener('hashchange', MQ.openHash);
    if (MQ.iconsStart) MQ.iconsStart();
    document.documentElement.classList.add('ready');
    MQ.booted = true;
    if (MQ.sync) MQ.sync.start(); // after the first render; never waits on the network
  };
  function start() { try { MQ.boot(); } catch (e) { MQ.logError(e); var s = document.getElementById('screen'); if (s) s.innerHTML = '<div class="card center"><p class="say">Something went wrong. Please reload.</p></div>'; } }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
  // service worker: only on http(s), never in previews or file://
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol) && !window.MQ_PREVIEW && !/[?&]nosw/.test(location.search)) {
    window.addEventListener('load', function () { navigator.serviceWorker.register('sw.js').catch(function () {}); });
  }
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

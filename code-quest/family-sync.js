/*!
 * family-sync.js 1.3.0 - Family Sync for Math Arena, Language Quest, Code Quest, Music Quest, Grammar & Spelling Quest,
 * Security Quest and the Family Hub.
 * Copy this file UNCHANGED into every app (same origin, same localStorage), like family-wallet.js. Vanilla JS, no deps.
 *
 * 1.3.3: syncNow() (and focus / online) asked for while a cycle runs now runs one more full cycle right after it,
 *   instead of answering with the running one, which may not pull at all (a 10-s loop cycle pulls once a minute). The
 *   grown-up's requests are applied after each pull (not on every loop cycle). Same data, same API.
 * 1.3.2 (with family-wallet.js 1.4.1): the grown-up player. Keys ending in "@gp" (the grown-up's copy of an app's keys)
 *   are local to the device: never pushed, never pulled, never merged into his progress. The player choice
 *   (familyApps.player.v1) and the grown-up's stats (familyApps.gpStats.v1) are local too. writeSummary() writes nothing
 *   while the grown-up plays. kidValue(key) reads his copy (the mirror on a grown-up device) for view-only screens.
 *   Kid tabs apply the grown-up's requests and the Crown set on every sync (an older tab stores those keys without
 *   applying them, so "the key changed" is not a reliable trigger). Each app tab reports its module versions in
 *   familyApps.appVersions.v1; newAppsReady() tells the Hub when every live app has 1.4.
 * 1.3.1: grown-up requests that an older tab would apply wrongly go on keys older tabs never read: token adjustments
 *   and excused days (familyApps.tokenRequests.v2; an older wallet counts only four apps' minutes, so it would cut a token
 *   deduction short or drop it) and shard adjustments for the newer apps (familyApps.walletAdjust.v2). Requests an older
 *   tab marked as failed (ok:false) are retried once by a tab that can apply them.
 * 1.3 (with family-wallet.js 1.4): six apps. grammar (/grammar-quest/) and security (/security-quest/) are built in
 *   (their summary and backup keys; each app still registers its own keys). The wallet merge keeps a shard total for any
 *   app, also one this laptop has not seen yet. The Hub's Crown set may name the new apps (rewards.v1.wallet
 *   appsInSetExtra / perAppExtra, which older tabs never read). A kid tab pulls from its own cursor for the keys it knows,
 *   so a tab that skips another app's keys (an older tab, or an app without that app's keys) cannot make it miss them.
 *
 * WHAT IT DOES
 *   A grown-up sets things up once in the Family Hub (/family/). His laptop connects once (the family link).
 *   Settings flow grown-up -> kid; progress flows kid -> grown-up, through the family's own backend (a Google Apps
 *   Script web app bound to a Sheet in the grown-up's account). Every key has ONE writer:
 *     settings keys: written only by grown-up devices;  progress keys: written only by the kid device.
 *   Parent actions on kid-owned data (shard/gem adjustments, ticket approvals) are REQUESTS that the kid device
 *   applies once, idempotent by id, through FamilyWallet.
 * 1.1: HE MAY USE SEVERAL LAPTOPS. Every connected kid laptop owns the kid keys. Each key remembers the cloud rev it is
 *   based on (baseRev); a newer cloud value is taken when this laptop did not change the key, and merged when both did:
 *   wallet = union of ledger events, tickets/inventory/requests = union, minutes = 3-way per day and app, an app's own
 *   progress = the higher score (the other copy is kept 30 days in familyApps.backup.<app>.v1 and listed in FS.log()).
 *
 * NOT CONNECTED = TODAY'S BEHAVIOUR: no network, no localStorage writes, status().state === 'off'.
 *
 * LOCAL KEYS (this file only)
 *   familyApps.sync.v1        { v:1, endpoint, familyId, secret, deviceId, role:'kid'|'grownup', connectedAt, lastRev }
 *   familyApps.sync.state.v1  bookkeeping: pushed hashes, applied revs, pending keys, retry timer
 *   familyApps.sync.mirror.v1 grown-up only: latest copy of the kid's family progress (Hub dashboard, offline first)
 *   familyApps.sync.backup.v1 kid only: the side that lost a first-connect merge
 *   familyApps.sync.lease.v1  tab lease when navigator.locks is missing
 *   familyApps.syncHealth.v1  kid laptops -> Hub (synced like progress): {v:2, devices:{id:{state, paused:''|'too-big', tooBig:[{key,size}], at}}}
 *   familyApps.backup.<app>.v1 kid laptops: the losing copy of an app's progress after a two-laptop conflict (30 days)
 *   familyApps.devices.v1     grown-up: names for his laptops and the ones removed from the Hub list
 *
 * PROTOCOL v1  POST text/plain (no CORS preflight) JSON {v:1, op, familyId, auth, device, ...} -> JSON {ok, ...}
 *   create {}                         first time only          ping {}  -> {ok, family}
 *   get {keys?, sinceRev?, role?, devices?} -> {rev, items:[{key, value, rev, updatedAt, device, role}], devices?}
 *   put {items:[{key, value}], claim?} -> {rev, revs:{key: rev}, refused:{key: reason}}
 *   pairCreate {secret} -> {code, expiresAt}       pairRedeem {code} -> {familyId, secret}
 *   auth = HKDF-SHA256(secret, 'auth'). The backend stores only a salted SHA-256 of it. The AI key is AES-GCM
 *   encrypted with HKDF-SHA256(secret, 'aes-gcm'), which never leaves the family's devices.
 */
(function (root, factory) {
  var FS = factory(root);
  if (typeof module === 'object' && module && module.exports) module.exports = FS;
  if (root && !root.FamilySync) root.FamilySync = FS;
})(typeof globalThis !== 'undefined' ? globalThis : typeof self !== 'undefined' ? self : this, function (root) {
  'use strict';
  function make() {
    var VERSION = '1.3.3';
    var K = {
      config: 'familyApps.sync.v1', state: 'familyApps.sync.state.v1', mirror: 'familyApps.sync.mirror.v1',
      backup: 'familyApps.sync.backup.v1', lease: 'familyApps.sync.lease.v1',
      rewards: 'familyApps.rewards.v1', pin: 'familyApps.pin.v1', aiKey: 'familyApps.anthropicKey.v1',
      walletAdjust: 'familyApps.walletAdjust.v1', ticketApprovals: 'familyApps.ticketApprovals.v1', look: 'familyApps.look.v1',
      wallet: 'familyApps.wallet.v1', walletTime: 'familyApps.walletTime.v1', tickets: 'familyApps.tickets.v1',
      inventory: 'familyApps.inventory.v1', requestsDone: 'familyApps.requestsDone.v1', skin: 'groveKit.skin',
      health: 'familyApps.syncHealth.v1', devices: 'familyApps.devices.v1',
      time: 'familyApps.time.v1', tokenOps: 'familyApps.tokens.v1', device: 'familyApps.device.v1', lease2: 'familyApps.timeLease.v1', tokenReq: 'familyApps.tokenRequests.v1',
      tokenReq2: 'familyApps.tokenRequests.v2', walletAdjust2: 'familyApps.walletAdjust.v2', // 1.3.1: read only by 1.3.1+ tabs
      player: 'familyApps.player.v1', gpStats: 'familyApps.gpStats.v1', appVersions: 'familyApps.appVersions.v1', // 1.3.2
    };
    var APPS = ['math', 'language', 'code', 'music', 'grammar', 'security'];
    var LEGACY_APPS = ['math', 'language', 'code', 'music']; // the apps family-sync 1.0-1.2 know
    function validApp(a) { return typeof a === 'string' && /^[a-z][a-z0-9-]{1,20}$/.test(a) && a !== 'family' && a !== 'tokens' && a !== 'gems'; }
    var LOOKS = { grove: 1 };
    var MAX_VALUE = 300000; // characters per key (the backend refuses more)
    var PIN_ITER = 120000;
    function summaryKey(app) { return 'familyApps.summary.' + app + '.v1'; }

    // ---------- environment (tests and the Hub preview swap these) ----------
    var env = { storage: undefined, transport: null, now: null, locks: undefined, wallet: undefined, win: undefined, crypto: null, channel: undefined, online: null, visible: null };
    function now() { return env.now ? env.now() : Date.now(); }
    function iso(t) { return new Date(t == null ? now() : t).toISOString(); }
    function win() { return env.win !== undefined ? env.win : (typeof root.addEventListener === 'function' ? root : null); }
    function store() {
      if (env.storage !== undefined) return env.storage;
      try { var s = root.localStorage; if (s) { s.getItem(K.config); return s; } } catch (e) {}
      return null;
    }
    function getRaw(k) { var s = store(); if (!s) return null; try { var v = s.getItem(k); return v == null ? null : String(v); } catch (e) { return null; } }
    function setRaw(k, v) { var s = store(); if (!s) return false; try { if (v == null) s.removeItem(k); else s.setItem(k, String(v)); return true; } catch (e) { return false; } }
    function parse(v) { if (v == null) return null; try { return JSON.parse(v); } catch (e) { return null; } }
    function readJSON(k) { return parse(getRaw(k)); }
    function writeJSON(k, o) { return setRaw(k, JSON.stringify(o)); }
    function each(a, f) { if (Array.isArray(a)) for (var i = 0; i < a.length; i++) f(a[i], i); }
    function keysOf(o) { return o ? Object.keys(o) : []; }
    function err(code, msg) { var e = new Error(msg || code); e.code = code; return e; }
    function seq(list, fn) { var p = Promise.resolve(); each(list, function (x) { p = p.then(function () { return fn(x); }); }); return p; }
    function hashStr(s) {
      if (s == null) return 'null';
      s = String(s);
      var h1 = 0x811c9dc5, h2 = 5381;
      for (var i = 0; i < s.length; i++) { var c = s.charCodeAt(i); h1 ^= c; h1 = Math.imul(h1, 0x01000193); h2 = (Math.imul(h2, 33) + c) | 0; }
      return (h1 >>> 0).toString(16) + '.' + (h2 >>> 0).toString(16) + '.' + s.length;
    }
    function timingSafeEq(a, b) { a = String(a); b = String(b); if (a.length !== b.length) return false; var d = 0; for (var i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; }
    function online() { if (env.online) return env.online(); return !(root.navigator && root.navigator.onLine === false); }
    function visible() { if (env.visible) return env.visible(); var d = root.document; return !d || d.visibilityState !== 'hidden'; }
    function later(fn, ms) { return setTimeout(fn, ms); }

    // ---------- bytes and crypto (WebCrypto) ----------
    function cryptoObj() { return env.crypto || root.crypto; }
    function subtle() { var c = cryptoObj(); return c && c.subtle; }
    function randomBytes(n) { var a = new Uint8Array(n); cryptoObj().getRandomValues(a); return a; }
    function utf8(s) { return new TextEncoder().encode(String(s)); }
    function b64u(bytes) { var s = ''; for (var i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
    function unb64u(str) { var s = String(str).replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; var bin = atob(s); var out = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i); return out; }
    function randomId(n) { var abc = 'abcdefghijkmnpqrstuvwxyz23456789', b = randomBytes(n), s = ''; for (var i = 0; i < n; i++) s += abc[b[i] % abc.length]; return s; }
    var keyCache = {}, authCache = {};
    function familyKeys(secret) {
      if (keyCache[secret]) return keyCache[secret];
      var S = subtle();
      if (!S) return Promise.reject(err('no-crypto', 'This browser cannot do secure sync.'));
      var p = S.importKey('raw', unb64u(secret), 'HKDF', false, ['deriveBits', 'deriveKey']).then(function (base) {
        var salt = utf8('familyApps.sync.v1');
        return Promise.all([
          S.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: salt, info: utf8('auth') }, base, 256),
          S.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: salt, info: utf8('aes-gcm') }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']),
        ]);
      }).then(function (r) { var o = { auth: b64u(new Uint8Array(r[0])), aes: r[1] }; authCache[secret] = o.auth; return o; });
      keyCache[secret] = p;
      p.catch(function () { delete keyCache[secret]; });
      return p;
    }
    function aesEncrypt(secret, familyId, key, plain) {
      return familyKeys(secret).then(function (fk) {
        var iv = randomBytes(12);
        return subtle().encrypt({ name: 'AES-GCM', iv: iv, additionalData: utf8(familyId + '|' + key) }, fk.aes, utf8(plain)).then(function (ct) {
          return 'fsenc1:' + b64u(iv) + '.' + b64u(new Uint8Array(ct));
        });
      });
    }
    function aesDecrypt(secret, familyId, key, value) {
      var m = /^fsenc1:([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]+)$/.exec(String(value || ''));
      if (!m) return Promise.reject(err('not-encrypted'));
      return familyKeys(secret).then(function (fk) {
        return subtle().decrypt({ name: 'AES-GCM', iv: unb64u(m[1]), additionalData: utf8(familyId + '|' + key) }, fk.aes, unb64u(m[2]));
      }).then(function (pt) { return new TextDecoder().decode(new Uint8Array(pt)); });
    }
    function pinHash(pin, salt, iter) {
      var S = subtle();
      return S.importKey('raw', utf8('familyApps.pin|' + pin), 'PBKDF2', false, ['deriveBits']).then(function (k) {
        return S.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: unb64u(salt), iterations: iter }, k, 256);
      }).then(function (b) { return b64u(new Uint8Array(b)); });
    }
    function makePinRecord(pin) {
      pin = String(pin == null ? '' : pin);
      if (!/^\d{4}$/.test(pin)) return Promise.reject(err('bad-pin', 'The PIN must be 4 digits.'));
      var salt = b64u(randomBytes(16));
      return pinHash(pin, salt, PIN_ITER).then(function (h) { return { v: 1, alg: 'PBKDF2-SHA256', iter: PIN_ITER, salt: salt, hash: h, digits: 4, updatedAt: iso() }; });
    }
    function pinRecord() { var r = readJSON(K.pin); return r && r.v === 1 && r.salt && r.hash && r.iter >= 1000 ? r : null; }
    function pinIsSet() { return !!pinRecord(); }
    function checkPin(pin) {
      var r = pinRecord();
      if (!r) return Promise.resolve(false);
      return pinHash(String(pin == null ? '' : pin), r.salt, r.iter).then(function (h) { return timingSafeEq(h, r.hash); }, function () { return false; });
    }

    // ---------- registry: who writes which key ----------
    var REG = {}, GROUPS = {}, thisApp = '';
    function group(id) { return GROUPS[id] || (GROUPS[id] = { settings: [], progress: [], localOnly: [], score: null }); }
    function rule(key, owner, grp, extra) {
      var old = REG[key];
      if (old) { var og = group(old.group); ['settings', 'progress', 'localOnly'].forEach(function (n) { var i = og[n].indexOf(key); if (i >= 0) og[n].splice(i, 1); }); }
      var r = { key: key, owner: owner, group: grp, codec: (extra && extra.codec) || 'raw', keepLocal: extra && Array.isArray(extra.keepLocal) ? extra.keepLocal.slice() : null };
      REG[key] = r;
      group(grp)[owner === 'grownup' ? 'settings' : owner === 'kid' ? 'progress' : 'localOnly'].push(key);
      return r;
    }
    function isFamilyKey(k) { return !!(REG[k] && REG[k].group.indexOf('family') === 0); }
    function isGpKey(k) { return /@gp$/.test(String(k || '')); } // 1.3.2: the grown-up player's copy of an app key: this device only
    function norm(x) { return typeof x === 'string' ? { key: x } : x && typeof x === 'object' && typeof x.key === 'string' ? x : null; }
    function register(app, spec) {
      app = String(app || '');
      if (!/^[a-z][a-z0-9-]{1,20}$/.test(app)) return false;
      spec = spec || {};
      each(spec.settings, function (x) { x = norm(x); if (x && !isFamilyKey(x.key) && !isGpKey(x.key)) rule(x.key, 'grownup', app, x); });
      each(spec.progress, function (x) { x = norm(x); if (x && !isFamilyKey(x.key) && !isGpKey(x.key)) rule(x.key, 'kid', app, x); });
      each(spec.localOnly, function (x) { x = norm(x); if (x && !isFamilyKey(x.key) && !isGpKey(x.key)) rule(x.key, 'local', app, x); });
      if (typeof spec.score === 'function') group(app).score = spec.score;
      if (!REG[summaryKey(app)]) rule(summaryKey(app), 'kid', 'family:summary');
      if (!REG['familyApps.backup.' + app + '.v1']) rule('familyApps.backup.' + app + '.v1', 'kid', 'family:backup');
      if (!thisApp && spec.current !== false) thisApp = app;
      return true;
    }
    [K.rewards, K.pin, K.walletAdjust, K.ticketApprovals, K.look, K.devices].forEach(function (k) { rule(k, 'grownup', 'family'); });
    rule(K.aiKey, 'grownup', 'family', { codec: 'aes' });
    [K.wallet, K.walletTime, K.tickets, K.inventory, K.requestsDone].forEach(function (k) { rule(k, 'kid', 'family'); });
    rule(K.health, 'kid', 'family:health');
    // 1.2 (family-wallet 1.3): learning seconds per device x day x app, and the token operations
    rule(K.time, 'kid', 'family');
    rule(K.tokenOps, 'kid', 'family');
    rule(K.tokenReq, 'grownup', 'family'); // token adjustments + excused days from the Hub (a key older tabs never read)
    rule(K.tokenReq2, 'grownup', 'family'); // 1.3.1: the same, from Hub 1.3 on (tabs before 1.3.1 never read it)
    rule(K.walletAdjust2, 'grownup', 'family'); // 1.3.1: shard adjustments for apps older wallets do not know
    rule(K.player, 'local', 'family:local'); // 1.3.2: who plays on this device
    rule(K.gpStats, 'local', 'family:local'); // 1.3.2: the grown-up player's own stats (this device only)
    rule(K.appVersions, 'kid', 'family'); // 1.3.2: module versions per laptop x app (the Hub unlocks the new apps' Crown option)
    rule(K.device, 'local', 'family:local');
    rule(K.lease2, 'local', 'family:local');
    APPS.forEach(function (a) { rule(summaryKey(a), 'kid', 'family:summary'); });
    // The four apps' own keys (same lists as INTEGRATION.md); an app's register() call can extend them.
    var BUILTIN = {
      math: { settings: [{ key: 'mathArena.v3.schoolSync.v1', keepLocal: ['done'] }],
        progress: ['mathArena.v3.data.v1', 'mathArena.v3.nickname', 'mathArena.v3.comebackStart', 'mathArena.v3.mockResults'],
        localOnly: ['mathArena.v3.active.v1', 'mathArena.v3.questTab', 'mathArena.v3.muted', 'mathArena.v3.keypad', 'mathArena.v3.migration', 'mathArena.v3.lastBackup', 'mathArena.v3.aiUsage', 'mathArena.v3.test'] },
      language: { progress: ['langQuest.state'], localOnly: ['langQuest.pin'] },
      code: { progress: ['codeQuest.progress.v1', 'codeQuest.settings.v1', 'codeQuest.secrets.v1', 'codeQuest.schema'], localOnly: ['codeQuest.parentPin.v1', 'codeQuest.usage.v1', 'familyApps.usage.v1'] },
      music: { settings: ['musicQuest.myLessons.v1'], progress: ['musicQuest.v1'] },
      // 1.3: the two new apps register their own keys (FamilySync.register('grammar', { progress: [...], ... }))
      grammar: { progress: [] },
      security: { progress: [] },
    };
    APPS.forEach(function (a) { var b = BUILTIN[a]; b.current = false; register(a, b); });
    thisApp = '';
    function ownerOf(k) { return isGpKey(k) ? 'local' : REG[k] ? REG[k].owner : null; }
    function keysOwnedBy(owner) { var out = []; for (var k in REG) if (REG[k].owner === owner) out.push(k); return out; }

    // ---------- config + state ----------
    var cfg = null, st = null;
    function validFamilyId(id) { return /^[A-Za-z0-9_-]{6,128}$/.test(String(id || '')); }
    function validSecret(s) { return /^[A-Za-z0-9_-]{22}$/.test(String(s || '')); }
    function validEndpoint(u) { return /^https:\/\/[^\s/]+\/\S*$/.test(String(u || '')) || /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?\/\S*$/.test(String(u || '')); }
    function familyIdFor(endpoint) { var m = /^https:\/\/script\.google\.com\/macros\/s\/(AKfy[A-Za-z0-9_-]{20,120})\/exec$/.exec(String(endpoint || '').trim()); return m ? m[1] : null; }
    function endpointFor(familyId) { return /^AKfy[A-Za-z0-9_-]{20,120}$/.test(String(familyId || '')) ? 'https://script.google.com/macros/s/' + familyId + '/exec' : null; }
    function loadConfig() {
      var c = readJSON(K.config);
      cfg = c && c.v === 1 && validFamilyId(c.familyId) && validSecret(c.secret) && c.deviceId && (c.role === 'kid' || c.role === 'grownup') && validEndpoint(c.endpoint) ? c : null;
      return cfg;
    }
    function saveConfig() { if (cfg) writeJSON(K.config, cfg); }
    function isConnected() { return !!loadConfig(); }
    function role() { return loadConfig() ? cfg.role : null; }
    function freshState() { return { v: 1, pushed: {}, applied: {}, pending: {}, base: {}, baseVals: {}, failCount: 0, nextRetryAt: 0, lastPullAt: 0, lastOkAt: 0, lastError: '', keysSig: '', paused: '', tooBig: {}, healthSig: '', fresh: null, log: [] }; }
    function loadState() { var s = readJSON(K.state); st = s && s.v === 1 ? s : freshState(); ['pushed', 'applied', 'pending', 'tooBig', 'base', 'baseVals'].forEach(function (n) { if (!st[n] || typeof st[n] !== 'object') st[n] = {}; }); if (!Array.isArray(st.log)) st.log = [];
      if (st.paused === 'not-writer') { st.paused = ''; st.lastError = ''; } // 1.0.x "replaced" laptops resume by themselves
      return st; }
    function saveState() { if (st && cfg) writeJSON(K.state, st); }
    function loadMirror() { var m = readJSON(K.mirror); return m && m.v === 1 ? m : { v: 1, items: {}, devices: [], at: '' }; }

    // ---------- transport (pluggable) ----------
    function httpTransport(endpoint, body, opts) {
      var f = root.fetch;
      if (!f) return Promise.reject(err('network', 'No network in this browser.'));
      var text = JSON.stringify(body), ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null, timer = null;
      var init = { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: text, credentials: 'omit', cache: 'no-store', redirect: 'follow' };
      if (ctrl) { init.signal = ctrl.signal; timer = setTimeout(function () { try { ctrl.abort(); } catch (e) {} }, opts.timeoutMs || 20000); }
      if (opts.keepalive) init.keepalive = true;
      var p;
      try { p = f.call(root, endpoint, init); } catch (e) {
        if (opts.keepalive && root.navigator && root.navigator.sendBeacon) { try { root.navigator.sendBeacon(endpoint, new Blob([text], { type: 'text/plain;charset=UTF-8' })); } catch (e2) {} return Promise.resolve({ ok: true, beacon: true }); }
        return Promise.reject(err('network', e && e.message));
      }
      return p.then(function (r) { return r.text(); }).then(function (t) {
        if (timer) clearTimeout(timer);
        try { return JSON.parse(t); } catch (e) { throw err('bad-response', 'The family backend sent something unexpected.'); }
      }, function (e) {
        if (timer) clearTimeout(timer);
        throw e && e.name === 'AbortError' ? err('timeout', 'The family backend did not answer in time.') : err('network', e && e.message);
      });
    }
    function transport() { return env.transport || httpTransport; }
    var appVersion = '';
    function deviceName() {
      var ua = (root.navigator && root.navigator.userAgent) || '';
      var os = /iPhone|iPad/.test(ua) ? 'iPhone/iPad' : /Macintosh|Mac OS X/.test(ua) ? 'Mac' : /Windows/.test(ua) ? 'Windows' : /Android/.test(ua) ? 'Android' : /CrOS/.test(ua) ? 'Chromebook' : /Linux/.test(ua) ? 'Linux' : 'Device';
      var br = /Edg\//.test(ua) ? 'Edge' : /Chrome\//.test(ua) ? 'Chrome' : /Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : 'Browser';
      return os + ' · ' + br;
    }
    function currentApp() {
      if (thisApp) return thisApp;
      var m = /\/(math-arena|language-quest|code-quest|music-quest|grammar-quest|security-quest|family)\//.exec((root.location && root.location.pathname) || '');
      return m ? { 'math-arena': 'math', 'language-quest': 'language', 'code-quest': 'code', 'music-quest': 'music', 'grammar-quest': 'grammar', 'security-quest': 'security', family: 'hub' }[m[1]] : '';
    }
    function bodyFor(op, payload, c) {
      var body = { v: 1, op: op };
      if (c) { body.familyId = c.familyId; body.device = { id: c.deviceId, role: c.role, name: deviceName(), app: currentApp(), ver: VERSION + (appVersion ? '/' + appVersion : '') }; }
      for (var k in payload || {}) body[k] = payload[k];
      return body;
    }
    function check(res) {
      if (!res || typeof res !== 'object') throw err('bad-response', 'The family backend sent something unexpected.');
      if (!res.ok) throw err(res.error || 'error', res.message || res.error || 'error');
      return res;
    }
    function call(op, payload, opts) {
      opts = opts || {};
      var c = opts.cfg || cfg, endpoint = opts.endpoint || (c && c.endpoint);
      if (!endpoint) return Promise.reject(err('no-endpoint', 'No family backend address yet.'));
      var body = bodyFor(op, payload, c);
      var a = c && op !== 'pairRedeem' && op !== 'ping' ? familyKeys(c.secret).then(function (fk) { body.auth = fk.auth; }) : Promise.resolve();
      return a.then(function () { return transport()(endpoint, body, { timeoutMs: opts.timeoutMs || 20000, keepalive: !!opts.keepalive }); }).then(check);
    }

    // ---------- status ----------
    var statusCbs = [], updateCbs = [], cur = { state: 'off' };
    function computeStatus(state) {
      if (!loadConfig()) return { connected: false, role: null, state: 'off', text: '', pending: 0 };
      if (!st) loadState();
      var pending = keysOf(st.pending).length, s = state || cur.state, big = keysOf(st.tooBig);
      // paused: a key is over the size cap and cannot be backed up (too-big)
      var why = st.paused || (big.length ? 'too-big' : '');
      if (st.paused || (big.length && (s === 'synced' || s === 'pending' || s === 'idle'))) s = 'paused';
      var text = { synced: '☁ synced', pending: '☁ saving…', syncing: '☁ syncing…', offline: '☁ offline · saved here', error: '☁ sync problem', paused: why === 'too-big' ? '☁ sync paused · too big' : '☁ sync paused', idle: '☁ connected' }[s] || '☁ connected';
      return { connected: true, role: cfg.role, state: s, text: text, pending: pending, lastSyncAt: st.lastOkAt ? iso(st.lastOkAt) : '', lastError: st.lastError || '', paused: why, deviceId: cfg.deviceId, familyId: cfg.familyId.slice(0, 6) + '…', tooBig: big };
    }
    function setStatus(state) {
      var prev = cur.state;
      cur = computeStatus(state);
      if (prev !== cur.state || state === 'synced') statusCbs.slice().forEach(function (cb) { try { cb(cur); } catch (e) {} });
      return cur;
    }
    function status() { return computeStatus(); }
    function onStatus(cb) { statusCbs.push(cb); return function () { var i = statusCbs.indexOf(cb); if (i >= 0) statusCbs.splice(i, 1); }; }
    function onUpdate(cb) { updateCbs.push(cb); return function () { var i = updateCbs.indexOf(cb); if (i >= 0) updateCbs.splice(i, 1); }; }
    var bc = null;
    function channel() {
      if (env.channel !== undefined) return env.channel;
      if (bc === null) { try { bc = typeof BroadcastChannel === 'function' ? new BroadcastChannel('familyApps.sync') : false; if (bc) bc.onmessage = function (e) { var d = e && e.data; if (d && d.type === 'update' && Array.isArray(d.keys)) dispatch(d.keys, 'tab', true); else if (d && d.type === 'status') setStatus(); }; } catch (e) { bc = false; } }
      return bc || null;
    }
    function dispatch(keys, source, fromTab) {
      if (!keys || !keys.length) return;
      var detail = { keys: keys.slice(), source: source || 'pull' };
      updateCbs.slice().forEach(function (cb) { try { cb(detail); } catch (e) {} });
      var w = win();
      if (w && typeof w.dispatchEvent === 'function' && typeof CustomEvent === 'function') { try { w.dispatchEvent(new CustomEvent('familysync:update', { detail: detail })); } catch (e) {} }
      if (!fromTab) { var ch = channel(); if (ch) { try { ch.postMessage({ type: 'update', keys: detail.keys, source: detail.source }); } catch (e) {} } }
    }

    // ---------- locks (navigator.locks, else a localStorage lease) ----------
    var tabId = 't' + Math.random().toString(36).slice(2, 10);
    function withLock(name, fn, opts) {
      var locks = env.locks !== undefined ? env.locks : root.navigator && root.navigator.locks;
      var ifAvail = !!(opts && opts.ifAvailable);
      if (locks && typeof locks.request === 'function') {
        return locks.request(name, { ifAvailable: ifAvail }, function (lock) { return lock ? fn() : { skipped: true }; });
      }
      var key = K.lease + ':' + name;
      var tryTake = function () {
        var l = readJSON(key), t = now();
        if (l && l.tab !== tabId && l.until > t) return false;
        writeJSON(key, { tab: tabId, until: t + 15000 });
        var back = readJSON(key);
        return !!(back && back.tab === tabId);
      };
      var release = function () { var l = readJSON(key); if (l && l.tab === tabId) setRaw(key, null); };
      var run = function () { return Promise.resolve().then(fn).then(function (v) { release(); return v; }, function (e) { release(); throw e; }); };
      if (tryTake()) return run();
      if (ifAvail) return Promise.resolve({ skipped: true });
      return new Promise(function (res) {
        var tries = 0;
        (function again() { if (tryTake() || ++tries > 40) res(run()); else later(again, 100); })();
      });
    }

    // ---------- codecs + merge helpers ----------
    function encodeOut(key, plain) {
      if (plain == null) return Promise.resolve(null);
      var r = REG[key];
      if (r && r.codec === 'aes') return aesEncrypt(cfg.secret, cfg.familyId, key, plain);
      return Promise.resolve(plain);
    }
    function decodeIn(key, value) {
      if (value == null) return Promise.resolve(null);
      var r = REG[key];
      if (r && r.codec === 'aes') return aesDecrypt(cfg.secret, cfg.familyId, key, value);
      return Promise.resolve(String(value));
    }
    function keepLocalMerge(remote, local, fields) {
      var R = parse(remote);
      if (!R || typeof R !== 'object' || Array.isArray(R)) return remote;
      var L = parse(local);
      each(fields, function (f) { if (L && typeof L === 'object' && Object.prototype.hasOwnProperty.call(L, f)) R[f] = L[f]; else delete R[f]; });
      return JSON.stringify(R);
    }
    function stripLocal(v, r) {
      if (v == null || !r || !r.keepLocal) return v;
      var o = parse(v);
      if (!o || typeof o !== 'object' || Array.isArray(o)) return v;
      each(r.keepLocal, function (f) { delete o[f]; });
      return JSON.stringify(o);
    }
    function familyScore(vals) {
      var s = 0, w = parse(vals[K.wallet]), t = parse(vals[K.walletTime]), tk = parse(vals[K.tickets]), inv = parse(vals[K.inventory]);
      if (w && w.totals) for (var a in w.totals) { var x = w.totals[a]; if (x && typeof x.earned === 'number') s += a === 'gems' ? x.earned : x.earned * 10; }
      if (t && t.days) for (var d in t.days) for (var b in t.days[d]) if (typeof t.days[d][b] === 'number') s += t.days[d][b] / 60000;
      if (Array.isArray(tk)) s += tk.length * 5;
      if (inv && Array.isArray(inv.owned)) s += inv.owned.length * 5;
      return s;
    }
    function score(grp, vals) {
      var g = GROUPS[grp];
      if (g && g.score) {
        try { var parsed = {}; for (var k in vals) parsed[k] = parse(vals[k]); var n = Number(g.score(parsed, vals)); if (isFinite(n)) return n; } catch (e) {}
      }
      if (grp === 'family') return familyScore(vals);
      // default: how much progress the data holds = items in lists + keys + small counters (timestamps ignored);
      // the text length only breaks ties. Apps should register their own score (INTEGRATION-1.1.md).
      var n = 0, len = 0;
      function walk(x, depth) {
        if (depth > 12 || x == null) return;
        if (typeof x === 'number') { if (isFinite(x) && x > 0 && x <= 100000) n += x; return; }
        if (typeof x === 'boolean') { if (x) n += 1; return; }
        if (Array.isArray(x)) { n += x.length; for (var i = 0; i < x.length && i < 5000; i++) walk(x[i], depth + 1); return; }
        if (typeof x === 'object') for (var k in x) { n += 1; walk(x[k], depth + 1); }
      }
      for (var k2 in vals) { len += String(vals[k2]).length; walk(parse(vals[k2]), 0); }
      return n + len / 1e7;
    }
    /** Decide a first-connect merge for one group. Pure: returns {use:'local'|'cloud'|'same'|'none', ...}. */
    function decideMerge(grp, keys, local, cloud) {
      var nl = 0, nc = 0, same = true;
      each(keys, function (k) { if (local[k] != null) nl++; if (cloud[k] != null) nc++; if ((local[k] == null ? null : local[k]) !== (cloud[k] == null ? null : cloud[k])) same = false; });
      if (!nl && !nc) return { use: 'none' };
      if (same) return { use: 'same' };
      if (!nc) return { use: 'local', reason: 'cloud-empty' };
      if (!nl) return { use: 'cloud', reason: 'local-empty' };
      var ls = score(grp, local), cs = score(grp, cloud);
      return ls >= cs ? { use: 'local', reason: 'more-progress', local: ls, cloud: cs } : { use: 'cloud', reason: 'more-progress', local: ls, cloud: cs };
    }

    // ---------- push / pull ----------
    function snapshot() {
      if (!cfg) return 0;
      var mine = keysOwnedBy(cfg.role === 'kid' ? 'kid' : 'grownup'), n = 0;
      for (var i = 0; i < mine.length; i++) {
        var k = mine[i], v = getRaw(k), h = hashStr(v);
        if (st.tooBig[k] && st.tooBig[k] !== h) delete st.tooBig[k]; // the too-big value was replaced (even by the last pushed one)
        if (st.pushed[k] === undefined && v == null) continue;
        if (st.pushed[k] !== h) { if (!st.pending[k]) { st.pending[k] = now(); n++; } }
        else if (st.pending[k]) delete st.pending[k];
      }
      return n;
    }
    // ---------- 1.1: several kid laptops — merges for keys two laptops changed ----------
    var MAXEV = 1000, BACKUP_DAYS = 30, BACKUP_MAX = 280000;
    function tms(x) { return typeof x === 'number' ? x : Date.parse(x || '') || 0; }
    function localDay(t) { var d = new Date(t); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
    function earnedSum(w) { var n = 0; if (w && w.totals) for (var a in w.totals) if (w.totals[a] && typeof w.totals[a].earned === 'number') n += w.totals[a].earned; return n; }
    /** familyApps.wallet.v1: union of ledger events by id. Start from the side with more earned and add the other side's
     *  missing events to its totals (FamilyWallet's rules: daily caps, once-a-day bonuses, one event per parent request). */
    function mergeWallet(Ls, Cs) {
      var a = parse(Ls), b = parse(Cs);
      if (!a || !Array.isArray(a.events)) return Cs;
      if (!b || !Array.isArray(b.events)) return Ls;
      var X = earnedSum(a) >= earnedSum(b) ? a : b, Y = X === a ? b : a;
      X.totals = X.totals || {};
      var s = X.settings || {}, capTime = s.dailyTimeCap != null ? s.dailyTimeCap : 6, capCb = s.comebackDailyCap != null ? s.comebackDailyCap : 3;
      var capOnce = s.onceDailyCap != null ? s.onceDailyCap : 6;
      var ids = {}, counts = {}, oldest = Infinity, more = false;
      var hadBank = (Array.isArray(a.bank) && a.bank.length) || (Array.isArray(b.bank) && b.bank.length);
      X.bank = Array.isArray(X.bank) ? X.bank : [];
      function ckey(e) {
        var day = localDay(tms(e.at));
        if (e.tag === 'parent' && e.ref) return 'pr|' + e.ref;
        if (e.tag === 'crownDay') return 'tf|' + day;
        if (e.tag === 'streak') return 'st|' + e.app + '|' + day;
        if (e.tag === 'migrate') return 'mg|' + e.app + '|' + e.kind;
        if (e.tag === 'time') return 'ti|' + e.app + '|' + day;
        if (e.tag === 'comeback') return 'cb|' + e.app + '|' + day;
        if (e.tag === 'once' || e.tag === 'onceBank') return 'on|' + e.app + '|' + day;
        return null;
      }
      var SUMS = { time: 1, comeback: 1, once: 1, onceBank: 1 };
      function count(e) {
        var k = ckey(e), amt = Math.max(0, Math.round(Number(e.amount) || 0));
        if (k) counts[k] = (counts[k] || 0) + (SUMS[e.tag] ? amt : 1);
        if (e.tag === 'onceBank' && e.ref) counts['ob|' + e.ref] = (counts['ob|' + e.ref] || 0) + amt;
      }
      each(X.events, function (e) { if (!e) return; if (e.id) ids[e.id] = 1; count(e); var t = tms(e.at); if (t < oldest) oldest = t; });
      var trimmed = X.events.length >= MAXEV, added = 0;
      // 1.3: an app total only Y has (X's wallet never counted that app, e.g. after a 1.2.0 merge or a newer app): start
      // from Y's total (it includes Y's trimmed history), plus X's own events of that app that Y has not seen.
      var fromY = {}, yIds = {}, yOldest = Infinity, yTrimmed = Y.events.length >= MAXEV;
      each(Y.events, function (e) { if (!e) return; if (e.id) yIds[e.id] = 1; var t = tms(e.at); if (t && t < yOldest) yOldest = t; });
      for (var yb in Y.totals || {}) {
        if (yb === 'gems' || X.totals[yb] || !validApp(yb) || !Y.totals[yb] || typeof Y.totals[yb] !== 'object') continue;
        var base = { earned: Math.max(0, Number(Y.totals[yb].earned) || 0), spent: Math.max(0, Number(Y.totals[yb].spent) || 0) };
        each(X.events, function (e) {
          if (!e || e.app !== yb || e.kind === 'gem' || e.kind === 'buy' || (e.id && yIds[e.id])) return;
          if (yTrimmed && tms(e.at) < yOldest) return; // Y may have counted it before trimming it
          var a = Math.round(Number(e.amount) || 0);
          if (a >= 0) base.earned += a; else base.spent += -a;
        });
        X.totals[yb] = base; fromY[yb] = 1; more = true;
      }
      Y.events.filter(function (e) { return e && e.id && !ids[e.id]; }).sort(function (p, q) { return tms(p.at) - tms(q.at); }).forEach(function (e) {
        if (trimmed && tms(e.at) < oldest) return; // may already be inside X's totals (X dropped it as old)
        var k = ckey(e), amt = Math.round(Number(e.amount) || 0), have = k ? counts[k] || 0 : 0;
        if (k && (e.tag === 'parent' || e.tag === 'crownDay' || e.tag === 'streak' || e.tag === 'migrate') && have >= 1) return;
        if (k && (e.tag === 'time' || e.tag === 'comeback') && amt > 0) { amt = Math.min(amt, Math.max(0, (e.tag === 'time' ? capTime : capCb) - have)); if (amt <= 0) return; }
        if (e.tag === 'onceBank' && e.ref && e.total != null) { amt = Math.min(amt, Math.max(0, e.total - (counts['ob|' + e.ref] || 0))); if (amt <= 0) return; }
        if ((e.tag === 'once' || e.tag === 'onceBank') && amt > 0) {
          // 1.2: the daily cap on new-learning shards holds across laptops; the excess is banked for later days
          var paidNow = Math.min(amt, Math.max(0, capOnce - have)), extra = amt - paidNow;
          if (extra > 0) X.bank.push({ bid: e.id + ':m', app: e.app, onceId: e.ref, want: e.want, total: extra, released: 0, label: String(e.reason || 'Lesson').slice(0, 80), at: e.at });
          amt = paidNow;
          if (amt <= 0) { more = true; return; }
        }
        var ev = {};
        for (var f in e) ev[f] = e[f];
        ev.amount = amt;
        var bucket = ev.kind === 'gem' || ev.kind === 'buy' ? 'gems' : ev.app;
        if (!fromY[bucket] && (bucket === 'gems' || APPS.indexOf(bucket) >= 0 || X.totals[bucket] || validApp(bucket))) { // 1.3: any app, also one not seen here yet
          var tt = X.totals[bucket] || (X.totals[bucket] = { earned: 0, spent: 0 });
          if (amt >= 0) tt.earned += amt; else tt.spent += -amt;
        }
        X.events.push(ev); ids[ev.id] = 1; count(ev); added++;
      });
      // growing ledger lines (correct answers, new correct answers): the bigger amount wins
      var yById = {};
      each(Y.events, function (e) { if (e && e.id) yById[e.id] = e; });
      each(X.events, function (e) {
        if (!e || !e.id || (e.tag !== 'correct' && e.tag !== 'gemOnce')) return;
        var o = yById[e.id], dlt = o ? Math.round(Number(o.amount) || 0) - Math.round(Number(e.amount) || 0) : 0;
        if (dlt > 0) { e.amount += dlt; if (tms(o.at) > tms(e.at)) e.at = o.at; var tr = X.totals.gems || (X.totals.gems = { earned: 0, spent: 0 }); tr.earned += dlt; added++; }
      });
      X.events.sort(function (p, q) { return tms(p.at) - tms(q.at); });
      if (X.events.length > MAXEV) X.events = X.events.slice(X.events.length - MAXEV);
      // 1.2 fields: once (union, earliest day), seenGem (union, latest day, 5,000 per app), daily (max), bank (union)
      if (Y.once && typeof Y.once === 'object') {
        X.once = X.once && typeof X.once === 'object' ? X.once : {};
        for (var oa in Y.once) { var xo = X.once[oa] || (X.once[oa] = {}), yo = Y.once[oa] || {}; for (var oi in yo) if (xo[oi] == null || yo[oi] < xo[oi]) { xo[oi] = yo[oi]; more = true; } }
      }
      if (Y.seenGem && typeof Y.seenGem === 'object') {
        X.seenGem = X.seenGem && typeof X.seenGem === 'object' ? X.seenGem : {};
        for (var sa in Y.seenGem) {
          var xs = X.seenGem[sa] || (X.seenGem[sa] = {}), ys = Y.seenGem[sa] || {};
          for (var si in ys) if (xs[si] == null || ys[si] > xs[si]) { xs[si] = ys[si]; more = true; }
          var sk = keysOf(xs);
          if (sk.length > 5000) { sk.sort(function (p, q) { return xs[p] - xs[q]; }); for (var z = 0; z < sk.length - 5000; z++) delete xs[sk[z]]; }
        }
      }
      if (Y.daily && typeof Y.daily === 'object') {
        X.daily = X.daily && typeof X.daily === 'object' ? X.daily : {};
        for (var dd in Y.daily) for (var da in Y.daily[dd] || {}) for (var df in Y.daily[dd][da] || {}) {
          var xd = (X.daily[dd] = X.daily[dd] || {}), xa = (xd[da] = xd[da] || {}), yv = Number(Y.daily[dd][da][df]) || 0;
          if (yv > (xa[df] || 0)) { xa[df] = yv; more = true; }
        }
      }
      var bankBy = {}, relSum = {}, paidOnce = {};
      each(X.bank, function (bk) { if (bk && bk.bid) bankBy[bk.bid] = bk; });
      each(Y.bank, function (bk) {
        if (!bk || !bk.bid) return;
        var o = bankBy[bk.bid];
        if (!o) { var c = {}; for (var f2 in bk) c[f2] = bk[f2]; bankBy[bk.bid] = c; more = true; }
        else { if ((bk.total || 0) > (o.total || 0)) { o.total = bk.total; more = true; } if ((bk.released || 0) > (o.released || 0)) { o.released = bk.released; more = true; } }
      });
      each(X.events, function (e) {
        if (!e) return;
        if (e.tag === 'onceBank' && e.ref) relSum[e.ref] = (relSum[e.ref] || 0) + (e.amount || 0);
        if (e.tag === 'once') paidOnce[e.app + '|' + e.ref] = (paidOnce[e.app + '|' + e.ref] || 0) + (e.amount || 0);
      });
      // per onceId: paid + banked never exceeds what that pass was worth (want); entries made on a laptop come first
      var usedOnce = {};
      X.bank = keysOf(bankBy).map(function (k) { return bankBy[k]; }).sort(function (p, q) {
        return (/:bank$/.test(q.bid) ? 1 : 0) - (/:bank$/.test(p.bid) ? 1 : 0) || tms(p.at) - tms(q.at);
      }).map(function (bk) {
        bk.released = Math.max(bk.released || 0, relSum[bk.bid] || 0);
        if (bk.want != null && bk.onceId != null) {
          var key = bk.app + '|' + bk.onceId, used = usedOnce[key] != null ? usedOnce[key] : paidOnce[key] || 0;
          var allowed = Math.max(0, bk.want - used);
          if ((bk.total || 0) > allowed) { bk.total = Math.max(bk.released || 0, allowed); more = true; }
          usedOnce[key] = used + (bk.total || 0);
        }
        return bk;
      }).filter(function (bk) { return (bk.total || 0) - (bk.released || 0) > 0; });
      if (!X.bank.length && !hadBank) delete X.bank;
      if (Y.migrated && typeof Y.migrated === 'object') {
        X.migrated = X.migrated || {};
        for (var app in Y.migrated) { var ym = Y.migrated[app] || {}, xm = X.migrated[app] || (X.migrated[app] = {}); for (var part in ym) if (ym[part] && !xm[part]) { xm[part] = ym[part]; more = true; } }
      }
      if (Y.settings && tms(Y.updatedAt) > tms(X.updatedAt) && JSON.stringify(Y.settings) !== JSON.stringify(X.settings)) { X.settings = Y.settings; more = true; }
      if (!added && !more) return X === a ? Ls : Cs; // nothing new from the other side
      X.updatedAt = iso(Math.max(tms(X.updatedAt), tms(Y.updatedAt)) || now());
      return JSON.stringify(X);
    }
    /** familyApps.tickets.v1: union by id; "used" wins. */
    function mergeTickets(Ls, Cs) {
      var a = parse(Ls), b = parse(Cs);
      if (!Array.isArray(a)) return Cs;
      if (!Array.isArray(b)) return Ls;
      var by = {};
      a.concat(b).forEach(function (t) { if (!t || !t.id) return; var o = by[t.id]; if (!o || (t.status === 'used' && o.status !== 'used')) by[t.id] = t; });
      return JSON.stringify(keysOf(by).map(function (k) { return by[k]; }).sort(function (p, q) { return tms(q.earnedAt) - tms(p.earnedAt); }).slice(0, 200));
    }
    /** familyApps.inventory.v1: owned = union; what is equipped and the goal come from the newer side. */
    function mergeInventory(Ls, Cs) {
      var a = parse(Ls), b = parse(Cs);
      if (!a || typeof a !== 'object') return Cs;
      if (!b || typeof b !== 'object') return Ls;
      var newer = tms(b.updatedAt) > tms(a.updatedAt) ? b : a, out = {};
      for (var k in newer) out[k] = newer[k];
      var owned = (Array.isArray(a.owned) ? a.owned : []).concat(Array.isArray(b.owned) ? b.owned : []);
      out.owned = owned.filter(function (x, i) { return owned.indexOf(x) === i; });
      out.updatedAt = iso(Math.max(tms(a.updatedAt), tms(b.updatedAt)) || now());
      return JSON.stringify(out);
    }
    /** familyApps.walletTime.v1: per (day, app) local + cloud - common base (3-way, so nothing is counted twice).
     *  Bs null = no shared history (a new laptop): the minutes add up. Bs unknown (undefined): the larger one is kept. */
    function mergeTime(Ls, Cs, Bs) {
      var a = parse(Ls), c = parse(Cs), b = Bs === undefined ? undefined : parse(Bs);
      if (!a || !a.days) return Cs;
      if (!c || !c.days) return Ls;
      var bd = b && b.days ? b.days : {}, out = {}, days = {};
      for (var f in a) if (f !== 'days') out[f] = a[f];
      out.days = {};
      for (var d in a.days) days[d] = 1;
      for (var d2 in c.days) days[d2] = 1;
      keysOf(days).forEach(function (d) {
        var A = a.days[d] || {}, C = c.days[d] || {}, B = bd[d] || {}, o = {}, apps = {};
        [A, C].forEach(function (x) { for (var k in x) if (k !== 'done' && typeof x[k] === 'number') apps[k] = 1; });
        var three = function (Av, Cv, Bv) { var av = Number(Av) || 0, cv = Number(Cv) || 0; if (b === undefined) return Math.max(av, cv); var bv = Math.min(Number(Bv) || 0, av, cv); return av + cv - bv; };
        for (var app in apps) o[app] = three(A[app], C[app], B[app]);
        if (A.rep || C.rep) { // 1.2: review minutes (no shards), same rule
          var AR = A.rep || {}, CR = C.rep || {}, BR = B.rep || {}, rk = {};
          for (var r1 in AR) rk[r1] = 1;
          for (var r2 in CR) rk[r2] = 1;
          o.rep = {};
          for (var ra in rk) o.rep[ra] = three(AR[ra], CR[ra], BR[ra]);
        }
        if (A.done || C.done) { o.done = {}; [A.done, C.done].forEach(function (x) { for (var k in x || {}) o.done[k] = x[k]; }); }
        out.days[d] = o;
      });
      var ks = keysOf(out.days).sort();
      while (ks.length > 70) delete out.days[ks.shift()];
      return JSON.stringify(out);
    }
    /** familyApps.requestsDone.v1: union; an entry that worked wins. */
    function mergeDone(Ls, Cs) {
      var a = parse(Ls), b = parse(Cs);
      if (!a || !a.done) return Cs;
      if (!b || !b.done) return Ls;
      var out = { v: 1, done: {}, updatedAt: iso(Math.max(tms(a.updatedAt), tms(b.updatedAt)) || now()) };
      for (var k in a.done) out.done[k] = a.done[k];
      for (var k2 in b.done) if (!out.done[k2] || (b.done[k2] && b.done[k2].ok && !out.done[k2].ok)) out.done[k2] = b.done[k2];
      return JSON.stringify(out);
    }
    function healthMap(o) {
      var m = {};
      if (!o || typeof o !== 'object') return m;
      if (o.v === 2 && o.devices && typeof o.devices === 'object') { for (var k in o.devices) m[k] = o.devices[k]; return m; }
      if (o.device) m[o.device] = o; // 1.0.1 shape: one device
      return m;
    }
    /** familyApps.syncHealth.v1 (v2): one entry per laptop; the newer entry for a laptop wins. */
    function mergeHealth(Ls, Cs) {
      var a = healthMap(parse(Ls)), b = healthMap(parse(Cs));
      for (var id in b) if (!a[id] || tms(b[id].at) > tms(a[id].at)) a[id] = b[id];
      return JSON.stringify({ v: 2, devices: a });
    }
    function backupKey(grp) { return 'familyApps.backup.' + grp + '.v1'; }
    function backupJSON(entries) {
      var cutoff = now() - BACKUP_DAYS * 86400000, out = { v: 1, entries: [] }, size = 40;
      entries.filter(function (e) { return e && tms(e.at) >= cutoff; }).sort(function (p, q) { return tms(q.at) - tms(p.at); }).forEach(function (e) {
        var len = JSON.stringify(e).length + 1;
        if (size + len <= BACKUP_MAX) { out.entries.push(e); size += len; }
      });
      return JSON.stringify(out);
    }
    /** familyApps.backup.<app>.v1: union of entries by id, newest first, 30 days, under the size cap. */
    function mergeBackup(Ls, Cs) {
      var by = {};
      [parse(Ls), parse(Cs)].forEach(function (o) { each(o && o.entries, function (e) { if (e && e.id) by[e.id] = e; }); });
      return backupJSON(keysOf(by).map(function (k) { return by[k]; }));
    }
    var APP_RANK = { math: 0, language: 1, code: 2, music: 3, grammar: 4, security: 5 }; // = the wallet's order (and the old 99+name order)
    function appOrder(a, b) { var ia = a in APP_RANK ? APP_RANK[a] : 99, ib = b in APP_RANK ? APP_RANK[b] : 99; return ia - ib || (a < b ? -1 : a > b ? 1 : 0); }
    /** familyApps.time.v1: each device grows only its own counters, so the merge is max per device x day x app (nothing
     *  doubles, nothing is lost); folded old days (one total per day) take the max and replace that day's device rows.
     *  The output is canonical (sorted keys), exactly like family-wallet.js writes it, so equal data = equal text. */
    function mergeTimeLog(Ls, Cs) {
      var a = parse(Ls), c = parse(Cs);
      if (!a || typeof a !== 'object') return Cs;
      if (!c || typeof c !== 'object') return Ls;
      var old = {}, dev = {};
      [a, c].forEach(function (o) { for (var d in o.old || {}) { var v = Math.round(Number(o.old[d]) || 0); if (v > (old[d] || 0)) old[d] = v; } });
      [a, c].forEach(function (o) {
        for (var id in o.devices || {}) {
          var src = o.devices[id];
          if (!src || typeof src !== 'object' || !src.days) continue;
          var dst = dev[id] || (dev[id] = { days: {}, at: '' });
          for (var day in src.days) {
            if (old[day] != null) continue;
            var sd = src.days[day] || {}, dd = dst.days[day] || (dst.days[day] = {});
            for (var app in sd) { var v = Math.round(Number(sd[app]) || 0); if (v > (dd[app] || 0)) dd[app] = v; }
          }
          if (src.at && String(src.at) > dst.at) dst.at = String(src.at);
        }
      });
      var out = { v: 1, devices: {}, old: {} };
      keysOf(dev).sort().forEach(function (id) {
        var days = {};
        keysOf(dev[id].days).sort().forEach(function (d) {
          var x = dev[id].days[d], o = {};
          keysOf(x).sort(appOrder).forEach(function (ap) { if (x[ap] > 0) o[ap] = x[ap]; });
          if (keysOf(o).length) days[d] = o;
        });
        var dvo = { days: days };
        if (dev[id].at) dvo.at = dev[id].at;
        out.devices[id] = dvo;
      });
      keysOf(old).sort().forEach(function (d) { if (old[d] > 0) out.old[d] = old[d]; });
      return JSON.stringify(out);
    }
    /** familyApps.tokens.v1: token operations are immutable and have fixed ids: union by id; start = the earliest. */
    function mergeTokenOps(Ls, Cs) {
      var a = parse(Ls), c = parse(Cs);
      if (!a || typeof a !== 'object') return Cs;
      if (!c || typeof c !== 'object') return Ls;
      var ops = {};
      [c, a].forEach(function (o) { for (var id in o.ops || {}) if (o.ops[id] && typeof o.ops[id] === 'object') ops[id] = o.ops[id]; });
      var starts = [a.start, c.start].filter(function (x) { return /^\d{4}-\d{2}-\d{2}$/.test(String(x || '')); }).sort();
      var out = { v: 1 };
      if (starts.length) out.start = starts[0];
      out.ops = {};
      keysOf(ops).sort().forEach(function (id) { out.ops[id] = ops[id]; });
      return JSON.stringify(out);
    }
    /** familyApps.appVersions.v1: one entry per laptop x app; the newer entry wins. */
    function mergeAppVersions(Ls, Cs) {
      var a = parse(Ls), c = parse(Cs);
      if (!a || typeof a !== 'object' || !a.devices) return Cs;
      if (!c || typeof c !== 'object' || !c.devices) return Ls;
      var out = { v: 1, devices: {} };
      [a, c].forEach(function (o) {
        for (var id in o.devices) {
          var src = o.devices[id];
          if (!src || typeof src !== 'object') continue;
          var dst = out.devices[id] || (out.devices[id] = {});
          for (var ap in src) { var e = src[ap]; if (e && typeof e === 'object' && (!dst[ap] || tms(e.at) > tms(dst[ap].at))) dst[ap] = e; }
        }
      });
      return JSON.stringify(out);
    }
    function mergerFor(k) {
      if (k === K.appVersions) return mergeAppVersions;
      if (k === K.time) return mergeTimeLog;
      if (k === K.tokenOps) return mergeTokenOps;
      if (k === K.wallet) return mergeWallet;
      if (k === K.tickets) return mergeTickets;
      if (k === K.inventory) return mergeInventory;
      if (k === K.walletTime) return mergeTime;
      if (k === K.requestsDone) return mergeDone;
      if (k === K.health) return mergeHealth;
      if (REG[k] && REG[k].group === 'family:backup') return mergeBackup;
      return null;
    }
    function setBase(k, v, rev) { st.pushed[k] = hashStr(v); st.base[k] = Number(rev) || 0; if (k === K.walletTime) st.baseVals[k] = v == null ? null : v; }
    function adopt(k, v, rev) { setRaw(k, v); setBase(k, v, rev); delete st.pending[k]; }
    function addTo(list, x) { if (list && list.indexOf(x) < 0) list.push(x); }
    /** Keep the losing copy of an app's progress: on this laptop (last 5) and in the family backup key (30 days). */
    function backupLoser(grp, vals, reason, side) {
      var items = {}, size = 0;
      for (var k in vals) if (vals[k] != null) { items[k] = vals[k]; size += String(vals[k]).length; }
      if (!size || !cfg) return false;
      var entry = { id: 'bk-' + now().toString(36) + '-' + randomId(4), at: iso(), device: cfg.deviceId, group: grp, reason: reason, side: side, items: items };
      var lb = readJSON(K.backup);
      if (!lb || !Array.isArray(lb.entries)) lb = { v: 1, entries: [] };
      lb.entries.push(entry); lb.entries = lb.entries.slice(-5); lb.at = iso();
      if (!writeJSON(K.backup, lb)) writeJSON(K.backup, { v: 1, at: iso(), entries: [entry] });
      var bkey = backupKey(grp);
      if (!REG[bkey]) rule(bkey, 'kid', 'family:backup');
      if (size > BACKUP_MAX) { note('backup', grp, 'the other copy is too big for the family backup; it is kept on this laptop only'); return true; }
      var cur = readJSON(bkey);
      setRaw(bkey, backupJSON((cur && Array.isArray(cur.entries) ? cur.entries : []).concat([entry])));
      st.pending[bkey] = now();
      return true;
    }
    /**
     * Kid keys another laptop changed (from a pull, a put conflict, or a first connect). Unchanged here: take the cloud
     * value. Changed on both: family keys merge (union rules above); an app's progress goes to the higher score (its
     * registered score function), and the other copy goes to the 30-day backup. Returns the keys whose value changed here.
     */
    function reconcileKid(items, source, ctx) {
      ctx = ctx || {};
      var changed = [], appItems = {}, summaries = [], decisions = {};
      each(items, function (it) {
        var k = it && it.key, r = REG[k];
        if (!r || r.owner !== 'kid') return;
        var rev = Number(it.rev) || 0, cloud = it.value == null ? null : String(it.value), local = getRaw(k);
        if (source === 'pull' && rev <= (st.base[k] || 0)) return;
        var mine = st.pushed[k] === undefined ? local != null : hashStr(local) !== st.pushed[k];
        if (k.indexOf('familyApps.summary.') === 0) { summaries.push({ k: k, local: local, cloud: cloud, rev: rev, mine: mine }); return; }
        if (!mine || local == null) {
          if (cloud !== local) {
            adopt(k, cloud, rev); changed.push(k);
            if (ctx.report && cloud != null) addTo(ctx.report.downloaded, r.group);
            if (r.group.indexOf('family') !== 0) armGuard(r.group, [k]);
          } else setBase(k, cloud, rev);
          return;
        }
        if (cloud == null) { st.base[k] = rev; st.pending[k] = now(); return; }
        if (cloud === local) { setBase(k, cloud, rev); delete st.pending[k]; return; }
        var fn = mergerFor(k);
        if (fn) {
          var m = fn(local, cloud, k === K.walletTime ? st.baseVals[k] : undefined);
          if (m === cloud) adopt(k, cloud, rev);
          else { setRaw(k, m); setBase(k, cloud, rev); st.pending[k] = now(); }
          if (m !== local) changed.push(k);
          if (ctx.report) addTo(ctx.report.merged, k);
          if (r.group !== 'family:backup' && k !== K.health) note('merge', k, 'combined with ' + (it.device && it.device === cfg.deviceId ? 'an older copy from this laptop' : 'another laptop'));
          return;
        }
        (appItems[r.group] = appItems[r.group] || []).push({ k: k, cloud: cloud, rev: rev, device: it.device });
      });
      keysOf(appItems).forEach(function (grp) {
        var list = appItems[grp], self = list.every(function (x) { return x.device && x.device === cfg.deviceId; });
        var L = {}, C = {};
        each(GROUPS[grp] ? GROUPS[grp].progress : [], function (k) { var v = getRaw(k); if (v != null) { L[k] = v; C[k] = v; } });
        list.forEach(function (x) { if (x.cloud == null) delete C[x.k]; else C[x.k] = x.cloud; });
        var ls = score(grp, L), cs = score(grp, C), win = ls >= cs ? 'local' : 'cloud', loser = {};
        decisions[grp] = win;
        list.forEach(function (x) { loser[x.k] = win === 'cloud' ? L[x.k] : x.cloud; });
        if (!self && backupLoser(grp, loser, source === 'connect' ? 'first-connect' : 'conflict', win === 'cloud' ? 'this-laptop' : 'other-laptop') && ctx.report) addTo(ctx.report.backups, grp);
        if (win === 'cloud') {
          list.forEach(function (x) { adopt(x.k, x.cloud, x.rev); changed.push(x.k); });
          armGuard(grp, list.map(function (x) { return x.k; }));
          if (ctx.report) addTo(ctx.report.downloaded, grp);
        } else {
          list.forEach(function (x) { setBase(x.k, x.cloud, x.rev); st.pending[x.k] = now(); });
          if (ctx.report) addTo(ctx.report.uploaded, grp);
        }
        if (!self) note('merge', grp, (win === 'cloud' ? 'kept the other laptop\u2019s progress' : 'kept this laptop\u2019s progress') + ' (' + Math.round(ls) + ' here vs ' + Math.round(cs) + ' there); the other copy is in the 30-day backup');
      });
      summaries.forEach(function (s) {
        var app = s.k.slice('familyApps.summary.'.length).replace(/\.v1$/, ''), useCloud;
        if (!s.mine || s.local == null) useCloud = true;
        else if (s.cloud == null) useCloud = false;
        else if (decisions[app]) useCloud = decisions[app] === 'cloud';
        else { var a = parse(s.local), c = parse(s.cloud); useCloud = tms(c && c.updatedAt) > tms(a && a.updatedAt); }
        if (useCloud) { if (s.cloud !== s.local) { adopt(s.k, s.cloud, s.rev); changed.push(s.k); } else setBase(s.k, s.cloud, s.rev); }
        else { setBase(s.k, s.cloud, s.rev); if (s.local !== s.cloud) st.pending[s.k] = now(); }
      });
      return changed;
    }

    // ---------- fresh-download guard: the first minute after his progress came from another laptop ----------
    var GUARD_MS = 60000;
    function note(kind, key, text) {
      if (!st) return;
      if (!Array.isArray(st.log)) st.log = [];
      st.log.push({ at: iso(), kind: kind, key: key, note: text });
      if (st.log.length > 20) st.log = st.log.slice(-20);
      try { if (root.console && root.console.info) root.console.info('[family-sync] ' + kind + ' ' + key + ': ' + text); } catch (e) {}
    }
    function groupScoreNow(grp) { var vals = {}; each(GROUPS[grp] ? GROUPS[grp].progress : [], function (k) { var v = getRaw(k); if (v != null) vals[k] = v; }); return score(grp, vals); }
    function armGuard(grp, keys) {
      if (!st || !keys.length || !GROUPS[grp] || grp.indexOf('family') === 0) return;
      if (!st.fresh || !st.fresh.groups) st.fresh = { at: now(), until: 0, groups: {} };
      var g = st.fresh.groups[grp] || (st.fresh.groups[grp] = { keys: {} });
      each(keys, function (k) { g.keys[k] = hashStr(getRaw(k)); if (g.stale) delete g.stale[k]; });
      g.score = groupScoreNow(grp); g.at = now(); g.until = now() + GUARD_MS;
      st.fresh.until = Math.max(st.fresh.until || 0, g.until);
    }
    /** Hold back a just-downloaded progress key if, within the first minute, it was overwritten with LESS progress than
     *  the downloaded copy (typically an app saving stale in-memory state). The overwrite goes to the backup, and the
     *  cloud copy is restored. */
    function guard() {
      var f = st && st.fresh;
      if (!f || !f.groups) return [];
      var t = now(), held = [];
      for (var grp in f.groups) {
        var g = f.groups[grp], until = g.until || f.until || 0;
        for (var k in g.keys) {
          if (g.stale && g.stale[k]) { delete st.pending[k]; held.push(k); continue; }
          if (t > until) { delete g.keys[k]; continue; }
          if (hashStr(getRaw(k)) === g.keys[k]) continue;
          var sc = groupScoreNow(grp);
          if (sc < g.score) {
            g.stale = g.stale || {}; g.stale[k] = 1; delete st.pending[k]; held.push(k);
            var lv = {}; lv[k] = getRaw(k);
            backupLoser(grp, lv, 'stale-save', 'this-laptop');
            note('guard', k, 'held back: less progress than the copy downloaded ' + Math.round((t - (g.at || f.at || t)) / 1000) + ' s ago (' + Math.round(sc) + ' < ' + Math.round(g.score) + '); the overwrite is in the backup');
          } else delete g.keys[k]; // real new progress on top of the download: let it go up
        }
        if (!keysOf(g.keys).length) delete f.groups[grp];
      }
      if (!keysOf(f.groups).length) st.fresh = null;
      return held;
    }
    function restoreHeld(keys) {
      if (!keys.length) return Promise.resolve([]);
      return call('get', { keys: keys }).then(function (res) {
        var back = [];
        each(res.items, function (it) {
          if (!it || it.value == null || keys.indexOf(it.key) < 0) return;
          var v = String(it.value);
          adopt(it.key, v, it.rev);
          if (st.fresh && st.fresh.groups) for (var grp in st.fresh.groups) { var g = st.fresh.groups[grp]; if (g.stale) delete g.stale[it.key]; if (g.keys[it.key]) g.keys[it.key] = hashStr(v); }
          back.push(it.key);
          note('guard', it.key, 'restored the cloud copy');
        });
        if (back.length) dispatch(back, 'guard');
        return back;
      });
    }
    function healthSig() { return (st.paused || '') + '|' + keysOf(st.tooBig).sort().join(','); }
    /** Kid laptop: its own entry in familyApps.syncHealth.v1 ({v:2, devices:{id: …}}). Written only on change. */
    function writeHealth() {
      if (!cfg || cfg.role !== 'kid' || !st) return false;
      var sig = healthSig();
      if (st.healthSig === sig) return false;
      var big = keysOf(st.tooBig).sort().map(function (k) { var v = getRaw(k); return { key: k, size: v == null ? 0 : v.length }; });
      var why = st.paused || (big.length ? 'too-big' : ''), m = healthMap(readJSON(K.health));
      m[cfg.deviceId] = { device: cfg.deviceId, at: iso(), state: why ? 'paused' : 'ok', paused: why, tooBig: big, ver: VERSION };
      setRaw(K.health, JSON.stringify({ v: 2, devices: m }));
      st.healthSig = sig;
      return true;
    }
    function buildItems(keys, keepalive) {
      return Promise.all(keys.map(function (k) {
        if (st.tooBig[k] && st.tooBig[k] === hashStr(getRaw(k))) return null;
        var v = getRaw(k);
        return encodeOut(k, v).then(function (ev) { return { key: k, value: ev, hash: hashStr(v), plain: v }; }, function () { return null; });
      })).then(function (items) {
        var batches = [[]], size = 0, limit = keepalive ? 60000 : 400000;
        each(items, function (it) {
          if (!it) return;
          var len = (it.value == null ? 0 : it.value.length) + it.key.length + 40;
          if (it.value != null && it.value.length > MAX_VALUE) { st.tooBig[it.key] = it.hash; delete st.pending[it.key]; return; }
          if (keepalive && len > limit) return;
          if (size + len > limit && batches[batches.length - 1].length) { batches.push([]); size = 0; }
          batches[batches.length - 1].push(it); size += len;
        });
        return batches;
      });
    }
    function itemOut(it) {
      var o = { key: it.key, value: it.value };
      if (cfg.role === 'kid') o.baseRev = st.base[it.key] || 0; // 1.1 servers check it; 1.0 servers ignore it
      return o;
    }
    /** Send this device's changed keys. Kid laptops send baseRev; a conflict is merged here and sent again (3 rounds). */
    function push(opts) {
      opts = opts || {};
      if (st.paused) return Promise.resolve(0);
      var rounds = 0, count = 0;
      function round() {
        var keys = keysOf(st.pending);
        if (!keys.length || rounds++ >= 3) return Promise.resolve(count);
        return buildItems(keys, false).then(function (batches) {
          var conflicts = [];
          return seq(batches, function (batch) {
            if (!batch.length) return;
            var payload = { items: batch.map(itemOut) };
            if (cfg.role === 'kid') payload.claim = true; // a 1.0 server keeps one kid writer: every 1.1 laptop claims it
            return call('put', payload, {}).then(function (res) {
              var refused = res.refused || {}, cf = res.conflicts || {};
              if (res.server) st.server = res.server;
              each(batch, function (it) {
                var why = refused[it.key];
                if (why) {
                  if (why === 'too-large') { st.tooBig[it.key] = it.hash; delete st.pending[it.key]; }
                  else if ((why === 'conflict' || why === 'stale') && cf[it.key]) conflicts.push({ key: it.key, value: cf[it.key].value, rev: cf[it.key].rev, device: cf[it.key].device });
                  else st.lastError = 'refused:' + why;
                  return;
                }
                st.pushed[it.key] = it.hash; count++;
                if (res.revs && typeof res.revs[it.key] === 'number') st.base[it.key] = res.revs[it.key];
                if (it.key === K.walletTime) st.baseVals[it.key] = it.plain;
                if (hashStr(getRaw(it.key)) === it.hash) delete st.pending[it.key];
              });
            });
          }).then(function () {
            if (!conflicts.length) return count;
            var ch = reconcileKid(conflicts, 'conflict');
            if (ch.length) dispatch(ch, 'pull');
            return round();
          });
        });
      }
      return round();
    }
    /** 1.3.2: the progress keys of the app in this tab (a grown-up device shows his run view-only from the mirror). */
    function viewKeys() {
      var g = thisApp && thisApp !== 'hub' && GROUPS[thisApp];
      return g ? g.progress.filter(function (k) { return !isGpKey(k); }).slice().sort() : [];
    }
    function dashboardKeys() {
      var out = [];
      for (var k in REG) if (REG[k].owner !== 'local' && REG[k].group !== 'family:backup' && (REG[k].group.indexOf('family') === 0 || REG[k].owner === 'grownup')) out.push(k);
      return out.sort();
    }
    /** 1.3: the keys this tab knows (an app without another app's keys, or an older tab, knows fewer). */
    function regSig() { var ks = []; for (var k in REG) if (REG[k].owner !== 'local') ks.push(k); return 'r' + hashStr(ks.sort().join(',')); }
    function setCursor(rs, rev) {
      if (!st.cursors || typeof st.cursors !== 'object') st.cursors = {};
      st.cursors[rs] = rev;
      var ks = keysOf(st.cursors);
      if (ks.length > 16) ks.sort(function (a, b) { return st.cursors[a] - st.cursors[b]; }).slice(0, ks.length - 16).forEach(function (x) { delete st.cursors[x]; });
    }
    function pull(opts) {
      opts = opts || {};
      var q = {}, sig, rs = '', since;
      if (cfg.role === 'kid') {
        sig = 'kid-1.1';
        // 1.3: the shared lastRev also moves on when another tab pulls, and that tab skips keys it does not know (an older
        // tab never knows the newer apps' keys). Read from this tab's own cursor for its set of keys, so none is missed.
        rs = regSig();
        var cur = st.cursors && typeof st.cursors === 'object' ? st.cursors[rs] : undefined;
        since = st.keysSig === sig && typeof cur === 'number' ? Math.min(cur, cfg.lastRev || 0) : 0;
      } else {
        // 1.3.2: an app tab on a grown-up device also pulls that app's progress keys into the mirror (his run, view-only)
        q.keys = dashboardKeys().concat(viewKeys()); q.devices = true; sig = hashStr(q.keys.join(','));
        rs = 'g' + sig;
        var gcur = st.cursors && typeof st.cursors === 'object' ? st.cursors[rs] : undefined;
        since = typeof gcur === 'number' ? Math.min(gcur, cfg.lastRev || 0) : st.keysSig === sig ? cfg.lastRev || 0 : 0;
      }
      if (since) { q.sinceRev = since; if (cfg.role === 'kid') q.exceptDevice = cfg.deviceId; }
      return call('get', q, { timeoutMs: opts.timeoutMs }).then(function (res) {
        if (res.server) st.server = res.server;
        if (since && typeof res.rev === 'number' && res.rev < since) { cfg.lastRev = 0; st.keysSig = ''; st.cursors = {}; return pull(opts); }
        return applyItems(res.items || [], 'pull', res.devices).then(function (changed) {
          if (typeof res.rev === 'number') { cfg.lastRev = res.rev; saveConfig(); if (rs) setCursor(rs, res.rev); }
          st.keysSig = sig; st.lastPullAt = now();
          return changed;
        });
      });
    }
    function applySetting(it) {
      return decodeIn(it.key, it.value).then(function (plain) {
        var r = REG[it.key], local = getRaw(it.key), next = plain;
        if (plain != null && r && r.keepLocal) next = keepLocalMerge(plain, local, r.keepLocal);
        st.applied[it.key] = { rev: it.rev || 0, hash: hashStr(stripLocal(next, r)) };
        if (cfg.role === 'grownup') { st.pushed[it.key] = hashStr(next); delete st.pending[it.key]; }
        if (next === local) return false;
        setRaw(it.key, next);
        if (it.key === K.look) { var lk = parse(next); if (lk && LOOKS[lk.skin] && getRaw(K.skin) !== lk.skin) setRaw(K.skin, lk.skin); }
        return true;
      }, function () { st.lastError = 'Could not unlock ' + it.key + ' (family link changed?)'; return false; });
    }
    function applyItems(items, source, devices) {
      var changed = [], kidItems = [], mir = cfg.role === 'grownup' ? loadMirror() : null, mirDirty = false;
      return seq(items, function (it) {
        if (!it || typeof it.key !== 'string') return;
        var o = ownerOf(it.key) || (it.role === 'grownup' ? 'grownup' : it.role === 'kid' ? 'kid' : 'local');
        if (o === 'local') return;
        if (cfg.role === 'kid') {
          if (o === 'grownup') return applySetting(it).then(function (ch) { if (ch) changed.push(it.key); });
          if (!REG[it.key]) return;
          // our own write: just learn its rev (unless this laptop's last push for it was lost)
          if (it.device === cfg.deviceId && hashStr(it.value == null ? null : String(it.value)) === st.pushed[it.key]) { st.base[it.key] = Math.max(st.base[it.key] || 0, Number(it.rev) || 0); return; }
          kidItems.push(it);
          return;
        }
        if (o === 'kid') { mir.items[it.key] = { value: it.value, rev: it.rev, updatedAt: it.updatedAt, device: it.device }; mirDirty = true; changed.push(it.key); return; }
        if (it.device === cfg.deviceId) { st.applied[it.key] = { rev: it.rev || 0, hash: hashStr(getRaw(it.key)) }; return; }
        if (st.pending[it.key]) return; // this grown-up device has a newer edit waiting to go up
        return applySetting(it).then(function (ch) { if (ch) changed.push(it.key); });
      }).then(function () {
        if (kidItems.length) changed = changed.concat(reconcileKid(kidItems, source));
        if (mir && (mirDirty || devices)) { if (devices) mir.devices = devices; mir.at = iso(); writeJSON(K.mirror, mir); if (devices && !mirDirty) changed.push('devices'); }
        if (changed.length) {
          dispatch(changed, source);
          if (cfg.role === 'kid' && (changed.indexOf(K.walletAdjust) >= 0 || changed.indexOf(K.ticketApprovals) >= 0 || changed.indexOf(K.tokenReq) >= 0 || changed.indexOf(K.tokenReq2) >= 0 || changed.indexOf(K.walletAdjust2) >= 0 || changed.indexOf(K.rewards) >= 0)) later(function () { applyParentRequests(); }, 0);
        }
        return changed;
      });
    }
    var driftChecked = false;
    function driftRepair() {
      driftChecked = true;
      var drifted = [];
      keysOwnedBy('grownup').forEach(function (k) { var a = st.applied[k]; if (a && a.hash && hashStr(stripLocal(getRaw(k), REG[k])) !== a.hash) drifted.push(k); });
      if (!drifted.length) return Promise.resolve([]);
      return call('get', { keys: drifted }, { timeoutMs: 3000 }).then(function (res) { return applyItems(res.items || [], 'repair'); });
    }

    // ---------- parent requests (kid device applies them once, by id) ----------
    function walletApi() { return env.wallet !== undefined ? env.wallet : root.FamilyWallet || null; }
    function applyWalletSettings(FW) {
      var rw = readJSON(K.rewards);
      if (!rw || !rw.wallet || typeof rw.wallet !== 'object' || !FW || !FW.settings || !FW.setSettings) return false;
      var W = rw.wallet, cur = FW.settings(), patch = {}, n = 0, known = Array.isArray(FW.APPS) ? FW.APPS : APPS;
      ['mode', 'costs', 'minutesPerShard', 'dailyTimeCap', 'comebackDailyCap', 'noRepeats', 'onceDailyCap'].forEach(function (f) {
        if (W[f] === undefined) return;
        if (JSON.stringify(W[f]) !== JSON.stringify(cur[f])) { patch[f] = W[f]; n++; }
      });
      // 1.3: the Crown set = appsInSet (the original four's part, the only part older tabs read) + appsInSetExtra (the
      // newer apps). A Hub older than 1.3 writes no appsInSetExtra: then the newer apps stay as this wallet has them.
      if (Array.isArray(W.appsInSet) || Array.isArray(W.appsInSetExtra)) {
        var curSet = Array.isArray(cur.appsInSet) ? cur.appsInSet : [];
        var legacyPart = Array.isArray(W.appsInSet) ? W.appsInSet : curSet.filter(function (a) { return LEGACY_APPS.indexOf(a) >= 0; });
        var extraPart = Array.isArray(W.appsInSetExtra) ? W.appsInSetExtra : curSet.filter(function (a) { return LEGACY_APPS.indexOf(a) < 0; });
        var all = legacyPart.concat(extraPart);
        var want = known.filter(function (a) { return all.indexOf(a) >= 0; }), have = known.filter(function (a) { return curSet.indexOf(a) >= 0; });
        if (want.length && want.join(',') !== have.join(',')) { patch.appsInSet = want; n++; }
      }
      // perApp (the original four) + perAppExtra (the newer apps); only real differences count (no settings churn)
      if ((W.perApp && typeof W.perApp === 'object') || (W.perAppExtra && typeof W.perAppExtra === 'object')) {
        var tgt = {}, k, diff = false;
        for (k in W.perApp || {}) if (known.indexOf(k) >= 0) tgt[k] = W.perApp[k];
        for (k in W.perAppExtra || {}) if (known.indexOf(k) >= 0) tgt[k] = W.perAppExtra[k];
        for (k in tgt) if (Math.round(Number(tgt[k])) !== Number(cur.perApp && cur.perApp[k])) diff = true;
        if (diff) { patch.perApp = tgt; n++; }
      }
      if (!n) return false;
      FW.setSettings(patch);
      return true;
    }
    /** Mark the ledger event FamilyWallet just wrote for a parent request with the request id ("rq:<id>"), so that if two
     *  laptops both apply it before they sync, the wallet merge keeps it once. */
    function tagRequestEvent(id, reason) {
      var w = readJSON(K.wallet);
      if (!w || !Array.isArray(w.events)) return false;
      for (var i = w.events.length - 1; i >= 0 && i >= w.events.length - 5; i--) {
        var e = w.events[i];
        if (e && e.tag === 'parent' && !e.ref && String(e.reason) === String(reason)) { e.ref = 'rq:' + id; return writeJSON(K.wallet, w); }
      }
      return false;
    }
    function applyParentRequests() {
      if (!loadConfig()) return Promise.resolve({ applied: 0 });
      var FW = walletApi();
      if (!FW) return Promise.resolve({ applied: 0, waiting: true });
      return withLock('familyApps.sync.requests', function () {
        var applied = 0;
        if (applyWalletSettings(FW)) applied++;
        if (cfg.role !== 'kid') return { applied: applied };
        var done = readJSON(K.requestsDone);
        if (!done || typeof done !== 'object' || !done.done) done = { v: 1, done: {} };
        var mark = function (id, kind, ok) { done.done[id] = { at: iso(), kind: kind, ok: ok }; done.updatedAt = iso(); writeJSON(K.requestsDone, done); };
        var adj = readJSON(K.walletAdjust), adj2 = readJSON(K.walletAdjust2), apr = readJSON(K.ticketApprovals);
        // 1.3: an older tab whose wallet does not know a newer app marks a shard adjustment for that app as failed
        // (ok:false) and nothing retried it. Retry it once in a tab whose wallet knows the app, unless the ledger already
        // holds an event for that request (the wallet merge keeps one event per request id anyway).
        var retryable = function (r, prev) {
          if (!prev || prev.ok !== false || prev.retried || typeof r.app !== 'string' || LEGACY_APPS.indexOf(r.app) >= 0 || !validApp(r.app)) return false;
          if (!FW.APP_INFO || !FW.APP_INFO[r.app]) return false;
          var wl = readJSON(K.wallet), ref = 'rq:' + r.id;
          return !(wl && Array.isArray(wl.events) && wl.events.some(function (e) { return e && e.ref === ref; }));
        };
        var adjList = [].concat(adj && Array.isArray(adj.requests) ? adj.requests : [], adj2 && Array.isArray(adj2.requests) ? adj2.requests.map(function (x) { return x && typeof x === 'object' ? Object.assign({ v2: true }, x) : x; }) : []);
        each(adjList, function (r) {
          if (!r || typeof r.id !== 'string') return;
          // 1.3.1: a v2 request names an app this wallet may not know yet: leave it for a tab whose wallet does
          if (r.v2 && !done.done[r.id] && (typeof r.app !== 'string' || !FW.APP_INFO || !FW.APP_INFO[r.app])) return;
          var retry = retryable(r, done.done[r.id]);
          if (done.done[r.id] && !retry) return;
          var amount = Math.round(Number(r.amount) || 0), reason = String(r.reason || 'From a grown-up').slice(0, 80);
          mark(r.id, 'adjust', null); // first, so a crash can never apply it twice
          if (retry) done.done[r.id].retried = VERSION;
          var ok = false;
          try {
            if (r.app === 'tokens') ok = typeof FW.adjustTokens === 'function' ? FW.adjustTokens(amount, reason, r.id) : false;
            else ok = r.app === 'gems' ? FW.adjustGems(amount, reason) : FW.adjust(r.app, amount, reason);
          } catch (e) {}
          if (ok && r.app !== 'tokens') tagRequestEvent(r.id, reason);
          done.done[r.id].ok = !!ok; writeJSON(K.requestsDone, done); applied++;
        });
        // 1.2: token requests (a key that only 1.2 tabs read, so an older tab can never mark one done without applying it);
        // each one is an operation with a fixed id in familyApps.tokens.v1, so it counts once on every laptop
        var treq = readJSON(K.tokenReq), treq2 = readJSON(K.tokenReq2);
        var tokList = [].concat(treq && Array.isArray(treq.requests) ? treq.requests : [], treq2 && Array.isArray(treq2.requests) ? treq2.requests : []);
        // 1.3.1: a token request an older tab could not apply (its wallet saw fewer minutes) is retried once; the token
        // operation has a fixed id (rq:<id> / excuse:<day>), so it can never count twice
        var tokRetry = function (r, prev) {
          if (!prev || prev.ok !== false || prev.retried) return false;
          var tk = readJSON(K.tokenOps), ops = (tk && tk.ops) || {};
          return r.kind === 'excuse' ? !ops['excuse:' + r.day] : !ops['rq:' + String(r.id).slice(0, 60)];
        };
        each(tokList, function (r) {
          if (!r || typeof r.id !== 'string') return;
          var tRetry = tokRetry(r, done.done[r.id]);
          if (done.done[r.id] && !tRetry) return;
          if (typeof FW.adjustTokens !== 'function') return; // a wallet older than 1.3: leave it for an updated tab
          var reason2 = String(r.reason || 'From a grown-up').slice(0, 80);
          mark(r.id, 'tokens:' + (r.kind === 'excuse' ? 'excuse' : 'adjust'), null);
          if (tRetry) done.done[r.id].retried = VERSION;
          var ok2 = false;
          try {
            if (r.kind === 'excuse') ok2 = typeof FW.excuseDay === 'function' ? FW.excuseDay(String(r.day || ''), reason2, r.id) : false;
            else ok2 = FW.adjustTokens(Math.round(Number(r.amount) || 0), reason2, r.id);
          } catch (e) {}
          done.done[r.id].ok = !!ok2; writeJSON(K.requestsDone, done); applied++;
        });
        each(apr && apr.approvals, function (r) {
          if (!r || typeof r.id !== 'string' || done.done[r.id]) return;
          mark(r.id, 'approve', null);
          var ok = false;
          try { ok = FW.markUsed(String(r.ticketId)); if (!ok) ok = (FW.tickets() || []).some(function (t) { return t.id === r.ticketId && t.status === 'used'; }); } catch (e) {}
          done.done[r.id].ok = !!ok; writeJSON(K.requestsDone, done); applied++;
        });
        var ids = keysOf(done.done);
        if (ids.length > 400) { ids.sort(function (a, b) { return String(done.done[a].at).localeCompare(String(done.done[b].at)); }).slice(0, ids.length - 400).forEach(function (id) { delete done.done[id]; }); writeJSON(K.requestsDone, done); }
        if (applied) { later(function () { cycle({ force: true }); }, 50); dispatch([K.requestsDone, K.wallet, K.tickets, K.tokenOps], 'requests'); }
        return { applied: applied };
      });
    }

    // ---------- the loop ----------
    var started = false, loopTimer = null, cycling = null, lastFocus = 0, listening = false;
    function backoff(n) { return Math.min(300000, 2000 * Math.pow(2, Math.min(n, 8))) + Math.floor(Math.random() * 1000); }
    var again = null, againOpts = null;
    function runAgain() { var oo = againOpts || { force: true }; againOpts = null; again = null; return cycle(oo); }
    function cycle(o) {
      o = o || {};
      if (!loadConfig()) { stopLoop(); return Promise.resolve(status()); }
      if (cycling) {
        // 1.3.3: a forced cycle (syncNow, focus, online, claim) asked for while one runs: run one more right after it
        if (o.force || o.focus || o.online || o.claim) {
          againOpts = againOpts || {};
          for (var f in o) if (o[f]) againOpts[f] = o[f];
          if (!again) again = cycling.then(runAgain, runAgain);
          return again;
        }
        return cycling;
      }
      cycling = withLock('familyApps.sync', function () {
        loadState();
        noteVersions(); // 1.3.2: this app tab's module versions (pushed in this same cycle when they change)
        snapshot();
        var held = guard();
        var t = now(), pend = keysOf(st.pending).length > 0;
        var pullDue = o.force || o.first || o.focus || (visible() && t - (st.lastPullAt || 0) >= 60000);
        var pushDue = (pend && !st.paused) || o.claim;
        if (!o.force && !o.focus && !o.online && t < (st.nextRetryAt || 0)) { saveState(); return setStatus(online() ? 'error' : 'offline'); }
        if (!pullDue && !pushDue && !held.length) { if (writeHealth()) later(function () { cycle({ force: true }); }, 50); saveState(); return setStatus(pend ? 'pending' : st.lastOkAt ? 'synced' : 'idle'); }
        if (!online()) { saveState(); return setStatus('offline'); }
        setStatus('syncing');
        var first = o.first && cfg.role === 'kid' && !driftChecked ? driftRepair().catch(function () {}) : Promise.resolve();
        return first.then(function () { return held.length ? restoreHeld(held) : null; })
          .then(function () { return pushDue ? push({ claim: o.claim }) : 0; })
          .then(function () { return pullDue ? pull({ timeoutMs: o.first ? 3000 : 20000 }) : null; })
          // 1.3.2: an older tab stores the grown-up's keys without applying them, so a kid tab applies the requests and
          // the Crown set after every pull (idempotent: done by id; settings only patch real differences)
          .then(function () { if (pullDue && cfg && cfg.role === 'kid' && !o.noRequests) return applyParentRequests().catch(function () {}); return null; })
          .then(function () {
            st.failCount = 0; st.nextRetryAt = 0; st.lastOkAt = now(); if (!st.paused && st.lastError && st.lastError.indexOf('refused') < 0) st.lastError = '';
            if (writeHealth()) later(function () { cycle({ force: true }); }, 50);
            saveState();
            return setStatus(keysOf(st.pending).length && !st.paused ? 'pending' : 'synced');
          }, function (e) {
            if (o.first && !o.retry && e && e.code === 'timeout') {
              // an Apps Script cold start can take longer than the 3 s first pull: keep "syncing…" and retry at once
              saveState(); later(function () { cycle({ force: true, retry: true }); }, 0);
              return setStatus('syncing');
            }
            st.failCount = (st.failCount || 0) + 1; st.nextRetryAt = now() + backoff(st.failCount);
            st.lastError = (e && (e.code || e.message)) || 'error';
            writeHealth();
            saveState();
            return setStatus(e && (e.code === 'network' || e.code === 'timeout') ? 'offline' : 'error');
          });
      }, { ifAvailable: true }).then(function (r) {
        cycling = null;
        if (r && r.skipped) { loadState(); return setStatus(keysOf(st.pending).length ? 'pending' : st.lastOkAt ? 'synced' : 'idle'); }
        var ch = channel(); if (ch) { try { ch.postMessage({ type: 'status' }); } catch (e) {} }
        return r;
      }, function (e) { cycling = null; return setStatus('error'); });
      return cycling;
    }
    function flush() {
      // page hidden / closing: send pending changes with keepalive (fire-and-forget; next start re-checks)
      if (!loadConfig()) return;
      loadState(); snapshot(); guard(); saveState();
      if (st.paused || !authCache[cfg.secret]) return;
      var keys = keysOf(st.pending).filter(function (k) { return !REG[k] || REG[k].codec === 'raw'; });
      if (!keys.length) return;
      var items = [], size = 0;
      each(keys, function (k) { var v = getRaw(k), len = (v == null ? 0 : v.length) + k.length + 40; if (v != null && v.length > MAX_VALUE) return; if (size + len <= 60000) { items.push(itemOut({ key: k, value: v })); size += len; } });
      if (!items.length) return;
      var body = bodyFor('put', cfg.role === 'kid' ? { items: items, claim: true } : { items: items }, cfg);
      body.auth = authCache[cfg.secret];
      try { var p = transport()(cfg.endpoint, body, { keepalive: true, timeoutMs: 10000 }); if (p && p.catch) p.catch(function () {}); } catch (e) {}
    }
    function attach() {
      if (listening) return;
      listening = true;
      var w = win();
      if (!w || typeof w.addEventListener !== 'function') return;
      w.addEventListener('storage', function (e) {
        if (e && e.key === K.config) { if (loadConfig()) { if (!loopTimer) startLoop(); } else stopLoop(); setStatus(); }
      });
      if (!started) return;
      var d = root.document;
      if (d && d.addEventListener) d.addEventListener('visibilitychange', function () { if (!cfg) return; if (d.visibilityState === 'hidden') flush(); else cycle({ focus: true }); });
      w.addEventListener('pagehide', function () { flush(); });
      w.addEventListener('focus', function () { if (now() - lastFocus > 5000) { lastFocus = now(); cycle({ focus: true }); } });
      w.addEventListener('online', function () { cycle({ online: true, force: true }); });
    }
    function startLoop() {
      if (loopTimer || !cfg) return;
      loadState();
      channel();
      loopTimer = setInterval(function () { cycle({}); }, 10000);
      later(function () { cycle({ first: true }).then(function () { if (cfg && cfg.role === 'kid') applyParentRequests(); }); }, startDelay);
    }
    function stopLoop() { if (loopTimer) { clearInterval(loopTimer); loopTimer = null; } }
    var startDelay = 300;
    /** Call once after the app's first render. Never blocks; does nothing (and writes nothing) when not connected. */
    function start(opts) {
      opts = opts || {};
      if (opts.app) thisApp = String(opts.app);
      if (opts.version) appVersion = String(opts.version).slice(0, 20);
      if (opts.delayMs != null) startDelay = opts.delayMs;
      if (started) return status();
      started = true;
      attach();
      if (loadConfig() && opts.loop !== false) startLoop();
      return status();
    }
    function syncNow() { return cycle({ force: true }); }

    // ---------- connect / create / pair ----------
    function newDeviceId() { var d = getRaw(K.device); return d && /^[A-Za-z0-9_-]{3,40}$/.test(d) ? d : 'd-' + randomId(12); } // 1.2: the same id the wallet already used for his learning time
    function parseJoin(s) {
      var m = /(?:^|[#&?])join=([A-Za-z0-9_-]{6,128})\.([A-Za-z0-9_-]{22})(?:\.([A-Za-z0-9_-]+))?/.exec(String(s || ''));
      if (!m) return null;
      var o = { familyId: m[1], secret: m[2], endpoint: endpointFor(m[1]) };
      if (m[3]) { try { var e = new TextDecoder().decode(unb64u(m[3])); if (validEndpoint(e)) o.endpoint = e; } catch (x) {} }
      return o.endpoint ? o : null;
    }
    function joinLink(base) {
      if (!loadConfig()) return '';
      var b = String(base || 'https://sina2jp.github.io/family/').split('#')[0];
      var link = b + '#join=' + cfg.familyId + '.' + cfg.secret;
      if (endpointFor(cfg.familyId) !== cfg.endpoint) link += '.' + b64u(utf8(cfg.endpoint));
      return link;
    }
    function begin(c) {
      cfg = c; saveConfig(); st = freshState(); saveState(); driftChecked = true;
    }
    /**
     * First connect of a kid laptop (the first one or an extra one): the same merge as a conflict, so the play on this
     * laptop and the play already in the family copy both survive. Keys only here go up; keys only in the cloud come
     * down; keys in both merge (family keys: union rules; app progress: the higher score wins, the other copy goes to
     * the 30-day backup).
     */
    function firstConnectKid() {
      var report = { uploaded: [], downloaded: [], merged: [], same: [], backups: [], settings: [] };
      var kidKeys = keysOwnedBy('kid'), r0 = 0;
      return call('get', { keys: kidKeys }).then(function (res) {
        if (res.server) st.server = res.server;
        var cloud = {}, items = [];
        each(res.items, function (it) { if (it && ownerOf(it.key) === 'kid') cloud[it.key] = it; });
        st.baseVals[K.walletTime] = null; // a new laptop shares no history with the family copy: its minutes add up
        kidKeys.forEach(function (k) {
          var L = getRaw(k), it = cloud[k];
          if (!it || it.value == null) { if (L != null) { st.pending[k] = now(); addTo(report.uploaded, REG[k].group); } return; }
          if (L != null && String(it.value) === L) { setBase(k, L, it.rev); addTo(report.same, REG[k].group); return; }
          items.push(it);
        });
        var changed = reconcileKid(items, 'connect', { report: report });
        r0 = typeof res.rev === 'number' ? res.rev : 0;
        snapshot(); saveState();
        if (changed.length) dispatch(changed, 'connect');
        return push({});
      }).then(function () {
        return call('get', { role: 'grownup' });
      }).then(function (res) {
        return applyItems(res.items || [], 'connect').then(function (ch) {
          report.settings = ch;
          cfg.lastRev = r0; saveConfig(); // the next pull also sees anything another laptop wrote meanwhile
          st.cursors = {}; setCursor(regSig(), r0); // 1.3
          st.keysSig = 'kid-1.1'; st.lastPullAt = now(); st.lastOkAt = now(); writeHealth(); saveState();
        });
      }).then(function () { return applyParentRequests(); }).then(function () { return report; });
    }
    /** Join this browser to the family (the join page or the Connect panel). A wrong secret is refused before anything is
     *  saved. Opening the link again on a laptop that is already in the family just syncs (nothing is merged twice). */
    function connect(o) {
      o = o || {};
      var r = o.role === 'grownup' ? 'grownup' : 'kid';
      var familyId = String(o.familyId || ''), secret = String(o.secret || ''), endpoint = o.endpoint || endpointFor(familyId);
      if (!validFamilyId(familyId) || !validSecret(secret)) return Promise.reject(err('bad-link', 'That family link is not complete. Copy it again, all of it.'));
      if (!validEndpoint(endpoint)) return Promise.reject(err('no-endpoint', 'That link does not say where the family data lives.'));
      var old = loadConfig();
      var again = !!(old && old.familyId === familyId && old.secret === secret && old.role === r);
      var c = again ? old : { v: 1, endpoint: endpoint, familyId: familyId, secret: secret, deviceId: (old && old.deviceId) || newDeviceId(), role: r, connectedAt: iso(), lastRev: 0 };
      return call('get', { keys: [K.pin] }, { cfg: c, timeoutMs: 20000 }).then(function () {
        if (again) {
          loadState();
          return cycle({ force: true }).then(function () { return { again: true, uploaded: [], downloaded: [], merged: [], same: [], backups: [], settings: [] }; });
        }
        begin(c);
        return r === 'kid' ? firstConnectKid() : pull().then(function (ch) { return { settings: ch }; });
      }).then(function (report) {
        setStatus('synced'); saveState();
        if (started) startLoop();
        dispatch(keysOwnedBy('grownup').concat(['familyApps.sync.v1']), 'connect');
        return report;
      });
    }
    function ping(endpoint) { return call('ping', {}, { endpoint: endpoint, cfg: null, timeoutMs: 20000 }); }
    /** Grown-up, first visit: create the family on a fresh backend. */
    function createFamily(o) {
      var endpoint = String((o && o.endpoint) || '').trim();
      if (!validEndpoint(endpoint)) return Promise.reject(err('bad-endpoint', 'Paste the web app address that ends with /exec.'));
      var familyId = familyIdFor(endpoint) || 'fam' + randomId(12);
      var c = { v: 1, endpoint: endpoint, familyId: familyId, secret: b64u(randomBytes(16)), deviceId: newDeviceId(), role: 'grownup', connectedAt: iso(), lastRev: 0 };
      return call('create', {}, { cfg: c, timeoutMs: 30000 }).then(function () {
        begin(c); setStatus('synced');
        if (started) startLoop();
        return { familyId: c.familyId };
      });
    }
    function pairCreate() {
      if (!loadConfig() || cfg.role !== 'grownup') return Promise.reject(err('not-grownup'));
      return call('pairCreate', { secret: cfg.secret });
    }
    function findEndpoint(opts) {
      if (opts && opts.endpoint) return Promise.resolve(opts.endpoint);
      var f = root.fetch, loc = root.location;
      if (!f || !loc) return Promise.resolve(null);
      return f.call(root, new URL('/family/endpoint.json', loc.href).href, { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) { return j && validEndpoint(j.endpoint) ? j.endpoint : null; }, function () { return null; });
    }
    function pairRedeem(code, opts) {
      code = String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
      if (code.length !== 6) return Promise.reject(err('bad-code', 'The code has 6 letters and numbers.'));
      return findEndpoint(opts).then(function (endpoint) {
        if (!endpoint) throw err('no-endpoint', 'Open the family link on this laptop instead (the code needs it).');
        return call('pairRedeem', { code: code }, { endpoint: endpoint, cfg: null }).then(function (res) {
          return connect({ familyId: res.familyId, secret: res.secret, endpoint: endpoint, role: 'kid' });
        });
      });
    }
    function disconnect() {
      stopLoop();
      [K.config, K.state, K.mirror].forEach(function (k) { setRaw(k, null); });
      cfg = null; st = null; setStatus('off');
      dispatch(['familyApps.sync.v1'], 'disconnect');
      return true;
    }

    // ---------- grown-up writes (the Hub) ----------
    function setSetting(key, value) {
      if (!loadConfig() || cfg.role !== 'grownup' || ownerOf(key) !== 'grownup') return false;
      var v = value == null ? null : typeof value === 'string' ? value : JSON.stringify(value);
      if (v != null && v.length > MAX_VALUE) return false;
      setRaw(key, v);
      if (key === K.look) { var lk = parse(v); if (lk && LOOKS[lk.skin]) setRaw(K.skin, lk.skin); }
      later(function () { cycle({ force: false }); }, 200);
      return true;
    }
    function request(kind, data) {
      if (!loadConfig() || cfg.role !== 'grownup') return null;
      var id = 'rq-' + now().toString(36) + '-' + randomId(6);
      if (kind === 'adjust') {
        // 1.3.1: shard adjustments for the newer apps go on a key older tabs never read (they would mark them failed)
        var ak = LEGACY_APPS.indexOf(String(data.app)) >= 0 || data.app === 'gems' || data.app === 'tokens' ? K.walletAdjust : K.walletAdjust2;
        if (data.app === 'tokens') return request('tokens', data);
        var a = readJSON(ak) || { v: 1, requests: [] };
        if (!Array.isArray(a.requests)) a.requests = [];
        a.requests.push({ id: id, app: String(data.app), amount: Math.round(Number(data.amount) || 0), reason: String(data.reason || 'From a grown-up').slice(0, 80), at: iso() });
        a.requests = a.requests.slice(-100); a.updatedAt = iso();
        return setSetting(ak, a) ? id : null;
      }
      if (kind === 'tokens' || kind === 'excuse') { // 1.2: give/take tokens, or excuse a day (no missed-day penalty)
        // 1.3.1: on tokenRequests.v2 (an older tab counts fewer minutes, so it could cut a deduction short or drop it)
        var tr = readJSON(K.tokenReq2) || { v: 1, requests: [] };
        if (!Array.isArray(tr.requests)) tr.requests = [];
        var tr1 = readJSON(K.tokenReq);
        var item = { id: id, kind: kind === 'excuse' ? 'excuse' : 'adjust', reason: String(data.reason || (kind === 'excuse' ? 'Excused by a grown-up' : 'From a grown-up')).slice(0, 80), at: iso() };
        if (kind === 'excuse') {
          if (!/^\d{4}-\d{2}-\d{2}$/.test(String(data.day || ''))) return null;
          if (tr.requests.concat(tr1 && Array.isArray(tr1.requests) ? tr1.requests : []).some(function (x) { return x && x.kind === 'excuse' && x.day === data.day; })) return 'dup';
          item.day = String(data.day);
        } else {
          item.amount = Math.round(Number(data.amount) || 0);
          if (!item.amount) return null;
        }
        tr.requests.push(item);
        tr.requests = tr.requests.slice(-200); tr.updatedAt = iso();
        return setSetting(K.tokenReq2, tr) ? id : null;
      }
      if (kind === 'approve') {
        var b = readJSON(K.ticketApprovals) || { v: 1, approvals: [] };
        if (!Array.isArray(b.approvals)) b.approvals = [];
        if (b.approvals.some(function (x) { return x.ticketId === data.ticketId; })) return 'dup';
        b.approvals.push({ id: id, ticketId: String(data.ticketId), at: iso() });
        b.approvals = b.approvals.slice(-200); b.updatedAt = iso();
        return setSetting(K.ticketApprovals, b) ? id : null;
      }
      return null;
    }
    function setPin(pin) { return makePinRecord(pin).then(function (rec) { return setSetting(K.pin, rec) ? rec : Promise.reject(err('not-grownup')); }); }
    function mirror() {
      var m = loadMirror(), out = { at: m.at, devices: m.devices || [], items: {} };
      for (var k in m.items) { var it = m.items[k]; out.items[k] = { raw: it.value, value: parse(it.value), rev: it.rev, updatedAt: it.updatedAt, device: it.device }; }
      return out;
    }
    function look() { var l = readJSON(K.look); return l && LOOKS[l.skin] ? l.skin : null; }

    // ---------- app helpers ----------
    function weekOf(t) { var d = new Date(t); var s = new Date(d.getFullYear(), d.getMonth(), d.getDate() - d.getDay()); return s.getFullYear() + '-' + ('0' + (s.getMonth() + 1)).slice(-2) + '-' + ('0' + s.getDate()).slice(-2); }
    function cleanObj(o, depth) {
      var out = {}, n = 0;
      for (var k in o || {}) {
        if (n >= 40 || !/^[A-Za-z][A-Za-z0-9_]{0,30}$/.test(k)) continue;
        var v = o[k];
        if (typeof v === 'number' && isFinite(v)) out[k] = Math.round(v * 100) / 100;
        else if (typeof v === 'boolean') out[k] = v;
        else if (typeof v === 'string') out[k] = v.replace(/[<>]/g, '').slice(0, 80);
        else if (v && typeof v === 'object' && !Array.isArray(v) && depth < 2) out[k] = cleanObj(v, depth + 1);
        else continue;
        n++;
      }
      return out;
    }
    /** 1.3.2: is the grown-up player on (or his run shown view-only)? Then nothing may count for him. */
    function grownupPlaying() { var FW = walletApi(); try { return !!(FW && FW.player && typeof FW.player.mode === 'function' && FW.player.mode() !== 'kid'); } catch (e) { return false; } }
    /** 1.3.2: this app tab's module versions, per laptop (familyApps.appVersions.v1; written only when they change). */
    function noteVersions() {
      if (!cfg || cfg.role !== 'kid') return false;
      var app = currentApp();
      if (!app || app === 'hub' || !validApp(app)) return false;
      var FW = walletApi(), fw = FW && FW.MODULE_VERSION ? String(FW.MODULE_VERSION).slice(0, 12) : '';
      var cur = readJSON(K.appVersions);
      if (!cur || typeof cur !== 'object' || !cur.devices || typeof cur.devices !== 'object') cur = { v: 1, devices: {} };
      var d = cur.devices[cfg.deviceId] || (cur.devices[cfg.deviceId] = {});
      var e = d[app];
      if (e && e.fw === fw && e.fs === VERSION) return false;
      d[app] = { fw: fw, fs: VERSION, at: iso() };
      return writeJSON(K.appVersions, cur);
    }
    function verAtLeast(v, min) {
      var a = String(v || '').split('.').map(Number), b = String(min).split('.').map(Number);
      for (var i = 0; i < 3; i++) { var x = a[i] || 0, y = b[i] || 0; if (!isFinite(x)) return false; if (x !== y) return x > y; }
      return true;
    }
    /**
     * 1.3.2, for the Hub: may the parent add the new apps to the Crown set? Ready when every kid laptop seen in the
     * last `days` (14) reports wallet >= 1.4 for every original app it used in that time (an app on an older wallet
     * counts a full set from the original four only). -> { ready, missing:[{ device, name, app, fw }] }
     */
    function newAppsReady(opts) {
      opts = opts || {};
      var days = opts.days || 14, cutoff = now() - days * 864e5, cutDay = localDay(cutoff);
      var grown = !!(loadConfig() && cfg.role === 'grownup');
      var get = function (k) { if (grown) { var it = loadMirror().items[k]; return it && it.value != null ? parse(it.value) : null; } return readJSON(k); };
      var av = get(K.appVersions) || {}, tl = get(K.time) || {}, devs = grown ? loadMirror().devices || [] : [];
      var names = {}, kids = {};
      each(devs, function (d) { if (d && d.role === 'kid') { names[d.id] = d.name || ''; if (tms(d.lastSeen) >= cutoff) kids[d.id] = 1; } });
      for (var id0 in (tl.devices || {})) { var dd = tl.devices[id0] && tl.devices[id0].days; for (var day0 in dd || {}) if (day0 >= cutDay) kids[id0] = 1; }
      var missing = [];
      for (var id in kids) {
        var used = {}, ds = (tl.devices && tl.devices[id] && tl.devices[id].days) || {};
        for (var day in ds) if (day >= cutDay) for (var ap in ds[day]) if (LEGACY_APPS.indexOf(ap) >= 0 && Number(ds[day][ap]) > 0) used[ap] = 1;
        var mine = (av.devices && av.devices[id]) || {};
        for (var a in used) { var e = mine[a]; if (!e || !verAtLeast(e.fw, '1.4.0')) missing.push({ device: id, name: names[id] || '', app: a, fw: e ? e.fw : null }); }
      }
      return { ready: missing.length === 0, missing: missing };
    }
    /** 1.3.2: his copy of a key, for view-only screens: the mirror on a grown-up device, else this device's value. */
    function kidValue(k) {
      if (loadConfig() && cfg.role === 'grownup') { var it = loadMirror().items[k]; return it && it.value != null ? String(it.value) : null; }
      return getRaw(k);
    }
    /** Kid device only: a small weekly summary for the grown-up's dashboard. Writes nothing when not connected. */
    function writeSummary(app, obj) {
      if (grownupPlaying()) return false; // 1.3.2: the grown-up player never writes his summary
      if (!loadConfig() || cfg.role !== 'kid' || !/^[a-z][a-z0-9-]{1,20}$/.test(String(app)) || !obj || typeof obj !== 'object') return false;
      var key = summaryKey(app);
      if (!REG[key]) rule(key, 'kid', 'family:summary');
      var t = now(), la = obj.lastActive != null ? Date.parse(obj.lastActive) || Number(obj.lastActive) : t;
      var out = { v: 1, app: String(app), weekOf: weekOf(t), lastActive: iso(isFinite(la) && la > 0 ? la : t), week: cleanObj(obj.week || {}, 1), total: cleanObj(obj.total || {}, 1) };
      var prev = readJSON(key);
      if (prev) { var a = JSON.stringify(prev.week) + JSON.stringify(prev.total) + prev.weekOf, b = JSON.stringify(out.week) + JSON.stringify(out.total) + out.weekOf; if (a === b && t - Date.parse(prev.lastActive || 0) < 300000) return true; }
      out.updatedAt = iso(t);
      var s = JSON.stringify(out);
      return s.length <= 8000 ? setRaw(key, s) : false;
    }
    function el(tag, css, text) { var e = root.document.createElement(tag); if (css) e.style.cssText = css; if (text != null) e.textContent = text; return e; }
    /** The tiny "☁ synced" dot for a Parent corner. Shows nothing when not connected. */
    function mountStatus(host, opts) {
      if (!host || !root.document) return { update: function () {}, destroy: function () {} };
      var dot = el('span', 'display:inline-flex;align-items:center;gap:4px;font:12px/1.2 system-ui,sans-serif;opacity:.85;white-space:nowrap');
      dot.className = 'fs-status';
      host.appendChild(dot);
      var color = { synced: '#2e7d32', pending: '#8a6d00', syncing: '#8a6d00', offline: '#6b6b6b', error: '#b3261e', paused: '#b3261e', idle: '#2e7d32' };
      function update() {
        var s = status();
        dot.style.display = s.connected ? 'inline-flex' : 'none';
        dot.textContent = s.text + (s.role === 'grownup' && opts && opts.showRole ? ' · grown-up' : '');
        dot.style.color = color[s.state] || 'inherit';
        dot.title = s.connected ? 'Family sync: ' + s.state + (s.lastSyncAt ? ' · last ' + new Date(s.lastSyncAt).toLocaleString() : '') + (s.lastError ? ' · ' + s.lastError : '') + (s.tooBig && s.tooBig.length ? ' · too big to sync: ' + s.tooBig.join(', ') : '') : '';
        dot.setAttribute('data-state', s.state);
      }
      update();
      var off = onStatus(update), iv = setInterval(update, 15000);
      return { update: update, destroy: function () { off(); clearInterval(iv); if (dot.parentNode) dot.parentNode.removeChild(dot); } };
    }
    /** Fallback Connect panel: type the 6-character code from the Family Hub. */
    function mountConnect(host, opts) {
      opts = opts || {};
      if (!host || !root.document) return { destroy: function () {} };
      var box = el('div', 'font:15px/1.4 system-ui,sans-serif;padding:12px;border:1px solid rgba(0,0,0,.15);border-radius:12px;max-width:420px');
      box.className = 'fs-connect';
      host.appendChild(box);
      function draw() {
        box.innerHTML = '';
        if (isConnected()) {
          box.appendChild(el('b', '', role() === 'kid' ? 'This laptop is connected to the family ✓' : 'This is a grown-up device (Family Hub) ✓'));
          box.appendChild(el('p', 'margin:6px 0 0;opacity:.8', 'Settings come from the Family Hub. ' + status().text));
          return;
        }
        box.appendChild(el('b', '', 'Connect this laptop to the family'));
        box.appendChild(el('p', 'margin:6px 0', 'Type the 6-character code shown in the grown-up\'s Family Hub.'));
        var row = el('div', 'display:flex;gap:8px');
        var inp = el('input', 'flex:1;font:600 20px/1 ui-monospace,monospace;letter-spacing:4px;text-transform:uppercase;padding:8px;border-radius:8px;border:1px solid rgba(0,0,0,.3)');
        inp.maxLength = 7; inp.autocomplete = 'off'; inp.setAttribute('aria-label', '6-character code'); inp.setAttribute('autocapitalize', 'characters');
        var btn = el('button', 'font:600 16px system-ui;padding:8px 14px;border-radius:8px;cursor:pointer', 'Connect');
        var msg = el('p', 'margin:6px 0 0;min-height:1.2em');
        btn.onclick = function () {
          btn.disabled = true; msg.textContent = 'Connecting…';
          pairRedeem(inp.value, opts).then(function () { msg.textContent = 'Connected ✓'; later(draw, 600); if (opts.onConnected) opts.onConnected(); }, function (e) { btn.disabled = false; msg.textContent = (e && e.code === 'bad-code') || (e && e.code === 'not-found') ? 'That code did not work. Check it, or ask for a new one.' : (e && e.message) || 'That did not work.'; });
        };
        row.appendChild(inp); row.appendChild(btn); box.appendChild(row); box.appendChild(msg);
      }
      draw();
      var off = onStatus(draw);
      return { update: draw, destroy: function () { off(); if (box.parentNode) box.parentNode.removeChild(box); } };
    }
    /** On a grown-up device the kid apps show this small banner. Shows nothing on his laptop or when not connected. */
    function mountPracticeBanner(host) {
      if (!host || !root.document || role() !== 'grownup') return { destroy: function () {} };
      var b = el('div', 'font:13px/1.3 system-ui,sans-serif;padding:4px 10px;border-radius:999px;background:rgba(255,240,200,.95);color:#4a3b00;display:inline-block', 'Your laptop: practice copy · his progress is not changed here');
      b.className = 'fs-practice';
      host.appendChild(b);
      return { destroy: function () { if (b.parentNode) b.parentNode.removeChild(b); } };
    }

    var FS = {
      VERSION: VERSION, KEYS: K, APPS: APPS.slice(), summaryKey: summaryKey,
      newAppsReady: newAppsReady, kidValue: kidValue, isGpKey: isGpKey, // 1.3.2
      configure: function (o) {
        o = o || {};
        ['storage', 'transport', 'now', 'locks', 'wallet', 'win', 'crypto', 'channel', 'online', 'visible'].forEach(function (k) { if (k in o) env[k === 'win' ? 'win' : k] = o[k]; });
        if (o.resetCache) { keyCache = {}; authCache = {}; }
        cfg = null; st = null;
        return FS;
      },
      register: register, start: start, stop: function () { stopLoop(); started = false; },
      isConnected: isConnected, role: role, status: status, onStatus: onStatus, onUpdate: onUpdate,
      pinIsSet: pinIsSet, checkPin: checkPin, makePinRecord: makePinRecord, setPin: setPin,
      writeSummary: writeSummary, applyParentRequests: applyParentRequests, syncNow: syncNow, flush: flush, look: look,
      mountStatus: mountStatus, mountConnect: mountConnect, mountPracticeBanner: mountPracticeBanner,
      connect: connect, createFamily: createFamily, ping: ping, pairCreate: pairCreate, pairRedeem: pairRedeem, disconnect: disconnect,
      parseJoin: parseJoin, joinLink: joinLink, endpointFor: endpointFor, familyIdFor: familyIdFor,
      setSetting: setSetting, request: request, mirror: mirror, dashboardKeys: dashboardKeys,
      log: function () { if (!loadConfig()) return []; if (!st) loadState(); return (st.log || []).slice(); },
      config: function () { if (!loadConfig()) return null; var c = {}; for (var k in cfg) if (k !== 'secret') c[k] = cfg[k]; return c; },
      rules: function () { var o = {}; for (var k in REG) o[k] = { owner: REG[k].owner, group: REG[k].group, codec: REG[k].codec, keepLocal: REG[k].keepLocal }; return o; },
      _t: { hashStr: hashStr, keepLocalMerge: keepLocalMerge, stripLocal: stripLocal, decideMerge: decideMerge, score: score, familyKeys: familyKeys, aesEncrypt: aesEncrypt, aesDecrypt: aesDecrypt, pinHash: pinHash, b64u: b64u, unb64u: unb64u, weekOf: weekOf, call: call, cycle: cycle, guard: function () { return guard(); }, mergeTimeLog: mergeTimeLog, mergeTokenOps: mergeTokenOps, GUARD_MS: GUARD_MS, mergeWallet: mergeWallet, mergeTickets: mergeTickets, mergeInventory: mergeInventory, mergeTime: mergeTime, mergeDone: mergeDone, mergeHealth: mergeHealth, mergeBackup: mergeBackup, state: function () { return st; } },
      __new: function () { return make(); },
    };
    return FS;
  }
  return make();
});

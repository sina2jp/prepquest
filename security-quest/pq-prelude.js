/* PrepQuest prelude (runs first). Keeps this site's saved data apart from anything else on the same address:
   every storage name gets its own prefix. Nothing here talks to a network. */
(function () {
  'use strict';
  var NS = 'pq:';
  function wrap(real) {
    function keys() { var out = []; try { for (var i = 0; i < real.length; i++) { var k = real.key(i); if (k && k.indexOf(NS) === 0) out.push(k.slice(NS.length)); } } catch (e) {} return out; }
    var api = {
      getItem: function (k) { return real.getItem(NS + k); },
      setItem: function (k, v) { real.setItem(NS + k, String(v)); },
      removeItem: function (k) { real.removeItem(NS + k); },
      clear: function () { keys().forEach(function (k) { real.removeItem(NS + k); }); },
      key: function (i) { var ks = keys(); return i >= 0 && i < ks.length ? ks[i] : null; },
    };
    var own = Object.prototype.hasOwnProperty, base = Object.prototype;
    function isApi(p) { return typeof p === 'string' && own.call(api, p); }
    if (typeof Proxy !== 'function') { Object.defineProperty(api, 'length', { configurable: true, get: function () { return keys().length; } }); return api; }
    // An empty target: every name is answered by the traps, so listing keys (Object.keys, for-in, JSON.stringify,
    // hasOwnProperty) works the way it does on the browser's own storage object.
    var proto = null; try { proto = Object.getPrototypeOf(real); } catch (e) {}
    var target = Object.create(proto || base);
    function stored(p) { if (typeof p !== 'string') return null; try { return real.getItem(NS + p); } catch (e) { return null; } }
    return new Proxy(target, {
      get: function (t, p) {
        if (isApi(p)) return api[p];
        if (p === 'length') return keys().length;
        if (p in base) return base[p];
        var v = stored(p); return v === null ? undefined : v;
      },
      set: function (t, p, v) { if (typeof p === 'string' && !isApi(p) && p !== 'length') real.setItem(NS + p, String(v)); return true; },
      deleteProperty: function (t, p) { if (typeof p === 'string') real.removeItem(NS + p); return true; },
      has: function (t, p) { return isApi(p) || p === 'length' || p in base || stored(p) !== null; },
      ownKeys: function () { var seen = {}, out = []; keys().forEach(function (k) { if (!own.call(seen, k)) { seen[k] = 1; out.push(k); } }); return out; },
      getOwnPropertyDescriptor: function (t, p) { var v = stored(p); return v === null ? undefined : { value: v, writable: true, enumerable: true, configurable: true }; },
      defineProperty: function (t, p, d) { if (typeof p !== 'string' || !d || d.configurable === false || !('value' in d)) return false; real.setItem(NS + p, String(d.value)); return true; },
    });
  }
  ['localStorage', 'sessionStorage'].forEach(function (name) {
    var real; try { real = window[name]; real.getItem('x'); } catch (e) { return; } // no storage (a sandbox): the quest already copes
    var mine = wrap(real);
    try { Object.defineProperty(window, name, { configurable: true, get: function () { return mine; } }); } catch (e) {}
  });
  // other tabs: pass on only this site's own changes, with their plain names
  window.addEventListener('storage', function (e) {
    if (e.__pq) return;
    e.stopImmediatePropagation();
    if (e.key !== null && String(e.key).indexOf(NS) !== 0) return;
    try { var ev = new StorageEvent('storage', { key: e.key === null ? null : e.key.slice(NS.length), oldValue: e.oldValue, newValue: e.newValue, url: e.url }); ev.__pq = true; window.dispatchEvent(ev); } catch (x) {}
  }, true);
  try {
    var idb = window.indexedDB;
    if (idb) {
      var open = idb.open.bind(idb), del = idb.deleteDatabase.bind(idb);
      idb.open = function (n, v) { return v === undefined ? open(NS + n) : open(NS + n, v); };
      idb.deleteDatabase = function (n) { return del(NS + n); };
    }
  } catch (e) {}
  try {
    var BC = window.BroadcastChannel;
    if (BC) { var W = function (n) { return new BC(NS + n); }; W.prototype = BC.prototype; window.BroadcastChannel = W; }
  } catch (e) {}
  try {
    var L = navigator.locks;
    if (L && L.request) { var req = L.request.bind(L); L.request = function (n) { var a = Array.prototype.slice.call(arguments); a[0] = NS + n; return req.apply(null, a); }; }
  } catch (e) {}
  // the daily plan lists only the quests this edition has open (a grown-up can change it later)
  try {
    var ls = window.localStorage, PLAN = 'familyApps.today.v1';
    if (ls && !ls.getItem(PLAN)) {
      var day = [{ app: 'grammar', minutes: 15 }, { app: 'music', minutes: 15 }], days = {};
      ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'].forEach(function (d) { days[d] = day; });
      ls.setItem(PLAN, JSON.stringify({ v: 1, days: days, updatedAt: new Date().toISOString() }));
    }
  } catch (e) {}
  window.PREPQUEST = { app: 'security', edition: 'public' };
})();

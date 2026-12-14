/*!
 * family-wallet.js 1.4 — the Family Wallet shared by Math Arena, Language Quest, Code Quest, Music Quest,
 * Grammar & Spelling Quest and Security Quest.
 * Copy this file unchanged into every app (same origin, same localStorage). No dependencies, no framework, no network.
 *
 * 1.5 TOKENS ONLY + THE TODAY PLAN (ship with family-sync.js 1.3.3, unchanged; data format unchanged)
 *   He sees tokens and the parent's rewards only: the module UI no longer shows shards, gemcoins, the Starcrest, the Market,
 *   cosmetics or Hero's Room. earn / finishUnit / beatBoss / comeback / secret / earnOnce / gemcoinsOnce / answer / buy /
 *   equip / setGoal / migrateApp / adjust(app) / adjustGemcoins stay callable and pay nothing (earnOnce still records the
 *   once id). Tokens: 1 per 10 active minutes over all apps, at most 6 a day (unchanged); no missed-day penalty on days
 *   from NO_MISSED_FROM (2026-12-06; earlier deductions stay). His saved treasures convert once per family into tokens
 *   (op 'convert:1.5': 2 unspent shards or 50 gemcoins = 1 token; owned cosmetics refunded at catalog price first; the
 *   Starcrest sets 1.3 already credited stay and are frozen). Today plan: familyApps.today.v1 (grown-up key),
 *   todayPlan(date), todayPlanSettings(), makeTodayPlan(prev, change), mountNextUp(el, { app }).
 *
 * 1.4.1 THE GROWN-UP PLAYER (ship with family-sync.js 1.3.2): a second player per app for the parent, apart from his run.
 *   player.current() / mode() ('kid' | 'grownup' | 'view'), player.set('grownup', { pin }) (the family PIN on his laptop;
 *   back to him is one tap; after 30 idle minutes his laptop returns to him by itself), player.key(k) -> k + '@gp',
 *   player.db(name), player.storage(names), player.stats(), player.reportMastery(app, m). On a grown-up device apps open
 *   as the grown-up and his run is view-only. Grown-up play earns nothing and never counts for him: earning calls do
 *   nothing, time and lessons go to familyApps.gpStats.v1 (this device only, never synced). UI: the today chip and the
 *   counter show the grown-up badge and minutes; mountPlayerSwitch(el, opts) is the PIN-gated switch.
 *
 * 1.4 SIX APPS (ship with family-sync.js 1.3; the data format is unchanged, so 1.3 data loads as is)
 *   Registry: grammar (Grammar & Spelling Quest, shard "Scroll", path ../grammar-quest/) and security (Security Quest,
 *     shard "Shield", path ../security-quest/) join math, language, code and music. LEGACY_APPS = the original four.
 *   Starcrest set: the default stays the original four. A set that includes a new app is also kept in
 *     settings.appsInSetExtra / settings.perAppExtra, which older wallets keep (they drop unknown ids from appsInSet and
 *     perApp on every write). splitSet(list) / splitPerApp(map) give the Hub's rewards.v1.wallet fields.
 *   Time: minutes and tokens count every app in familyApps.time.v1 (all six, and any later app), so all apps count toward
 *     the daily tokens. Days older than 63 are folded (before any older copy folds them at 70 with only four apps).
 *   Safety: a shard total that an older family-sync merge failed to carry (an app it did not know) is restored from the
 *     ledger (totals never go below what the ledger shows). setSettings writes nothing when nothing changes.
 *
 * 1.3 LEARNING TIME -> TOKENS (the reward currency; ship with family-sync.js 1.2)
 *   Time: startTracker(app, { isLearning }) counts seconds only while the tab is visible AND focused, there was real input
 *     in the last 60 s (key, pointer, touch; hosts call tracker.poke() for MIDI notes, mic activity, input inside iframes)
 *     and isLearning() is true. One tab per app counts (a lease); gaps (sleep, background) never count; midnight splits.
 *     familyApps.time.v1 = seconds per device x local day x app; each device grows only its own rows; totals = the sum.
 *   Tokens (computed, nothing to collect): day tokens = min(dailyMax, floor(day minutes / perMinutes)) (defaults 10, 6;
 *     dated rules from the Hub), +6 for every full Starcrest set in the shard balance, minus ticket prices (default 6),
 *     +/- grown-up adjustments, minus the missed-day rule (on by default: a past day under 20 minutes takes 2, never
 *     below 0, from the day after tokens start; a grown-up can excuse a day). Daily goal 60 min: 1 hour = 6 = 1 reward.
 *   timeToday() timeWeek(offset) timeDays(n) timeByDevice(from, to) tokens() tokenLedger() tokenSettings() priceFor(id)
 *   adjustTokens(n, reason, requestId) excuseDay(day, reason, requestId) makeTokenSettings(prev, change)
 *   UI: mountTodayChip(el, opts) mountTimeToday(el, opts) openTimeToday(opts)
 *
 * 1.2 ANTI-FARMING ("rewards only for new learning"; settings.noRepeats, on by default)
 *   earnOnce(app, onceId, shards, label) -> { paid, banked, reason: 'repeat' | 'cap' | 'guessing' | null }
 *     pays the first time (app, onceId) is ever earned (event id "once:<app>:<onceId>", plus wallet.once), at most
 *     settings.onceDailyCap (6) such shards per app per day; more is BANKED (wallet.bank) and released on later days.
 *   gemcoinsOnce(app, itemId, gemcoins, label) -> gemcoins paid: only the first correct answer on itemId within 30 days
 *     (wallet.seenGemcoin, at most 5,000 ids per app). Repeats pay 0 (counted in wallet.daily, not in the ledger).
 *   tickActive(app, ms, { repeat: true }) / startTracker(app, { isRepeat }): review minutes count, earn no shards.
 *   releaseBanked(app), policy(), daily(). The 1.1 calls (finishUnit, beatBoss, answer, earn, ...) are unchanged.
 *
 * LOAD IT
 *   <script src="family-wallet.js"></script>            -> window.FamilyWallet
 *   import './family-wallet.js'; const FW = globalThis.FamilyWallet;   (any bundler / ES module app)
 *   const FW = require('./family-wallet.js');            (Node tests)
 *
 * WHAT IT OWNS
 *   Shards: each app earns its own shard (math Wisdom, language Courage, code Power, music Song). A reward costs one full
 *   set: in 'balanced' mode perApp[app] shards (default 3) from EACH app in settings.appsInSet; in 'any' mode
 *   3 x (apps in the set) shards from any of them. Claiming spends the shards and adds a ticket to familyApps.tickets.v1;
 *   a grown-up approves it with the PIN (the host app checks the PIN).
 *   Gemcoins: one shared balance. Lifetime earned never goes down (ranks use it); spending only raises "spent".
 *   The Oldrealm Market (one shared, cosmetic-only catalog), the inventory, the goal, and the UI (mountable vanilla parts).
 *
 * EARNING (defaults; the parent can change most of them)
 *   time      1 shard per 10 active minutes in that app, at most 6 a day per app. Active = page visible, an
 *             interaction in the last 60 s, and a learning screen (the host says which screens; see startTracker).
 *   progress  finishUnit(app): +2 shards, +10 gemcoins. beatBoss(app): +3 shards, +25 gemcoins.
 *   effort    comeback(app): +1 (solved after a miss, or finished after Help), at most 3 a day per app;
 *             +1 at every 3-day streak in an app (automatic).
 *   secret    secret(app): +1 per Gold Goldbeetle.
 *   gemcoins    answer(app, correct, lessonId): +1 per correct answer, at most 20 per lesson; +50 "Starcrest Day" once a
 *             day when he earned shards in every app in the set that day (automatic).
 *   Anti-gaming: nothing counts while idle or hidden; 3+ wrong answers within 5 s (rapid guessing) pause shards and
 *   gemcoins for 60 s.
 *
 * STORAGE (localStorage, read-modify-write on every change; nothing is written at load)
 *   familyApps.wallet.v1    { version:1, settings:{ mode, appsInSet, perApp, anyCost, minutesPerShard, dailyTimeCap,
 *                             comebackDailyCap, costs:{ rewardId: sets }, points, gemcoins, ... },
 *                             totals:{ math:{earned,spent}, language:{…}, code:{…}, music:{…}, gemcoins:{earned,spent} },
 *                             events:[{ id, app, kind, amount, reason, at, tag?, ref? }] (newest 1000),
 *                             migrated:{ app: { gemcoins, tokens, owned } }, updatedAt }
 *                           kinds: time | progress | effort | secret | spend | adjust | gemcoin | buy. Balance = earned - spent;
 *                           the totals stay exact after old events are trimmed. Defaults are written on the first real write.
 *   familyApps.inventory.v1 { owned:[ids], equipped:{ background, buddy, glimmerColor, music, title, <app slots> }, goal, updatedAt }
 *   familyApps.rewards.v1   { version:1, enabled, tokensPerTicket, weeklyCap, rewards:[{ id, emoji, text }], updatedAt } (shape kept)
 *   familyApps.tickets.v1   [{ id, app, rewardId, rewardText, emoji, earnedAt, status:'earned'|'used', usedAt, cost? }] (newest 200)
 *   familyApps.walletTime.v1 { days:{ 'YYYY-MM-DD': { math: activeMs, …, done:{ app: 1 } } } } (last 70 days)
 *   The weekly ticket cap (rewards.weeklyCap) counts every app's tickets in the local Sun–Sat week.
 *
 * MAIN CALLS (all synchronous)
 *   balance() settings() setSettings(patch) appsInSet() isNew(app)
 *   earn(app, kind, n, reason, {tag}) finishUnit(app, reason) beatBoss(app, reason) comeback(app) secret(app)
 *   answer(app, correct, lessonId) tickActive(app, ms) startTracker(app, { isLearning }) -> { stop() }
 *   rewards() saveRewards({ enabled, weeklyCap, list }) canClaim(rewardId) claim(rewardId, app) tickets() markUsed(id)
 *   today() events({ app, limit }) weeklyReport(offset) lowest(skin) adjust(app, n, reason) adjustGemcoins(n, reason)
 *   migrateApp(app, { gemcoins, tokens, owned }) (once per app)
 *   catalog(app) registerItems(items) buy(id) equip(slot, id) setGoal(id) inventory() owns(id) affordable(app)
 *   goalProgress() weeklyItem() names(skin) itemName(item, skin) onChange(cb) registerApp(id, info)
 *   UI: mountWallet(el, opts) mountMarket(el, opts) mountParent(el, opts) mountGoal(el, opts) mountCounter(el, opts)
 *       applyEquipped(handlers)
 */

(function (root, factory) {
  var FW = factory(root);
  if (typeof module === 'object' && module && module.exports) module.exports = FW;
  if (root) root.FamilyWallet = FW;
})(typeof globalThis !== 'undefined' ? globalThis : typeof self !== 'undefined' ? self : this, function (root) {
  'use strict';
  // ===================================================================================================================
  // CORE: storage, the shared ledger (shards + gemcoins), earning rules, rewards, tickets, the market and the inventory.
  // ===================================================================================================================
  var VERSION = 1; // the data version of familyApps.wallet.v1
  var MODULE_VERSION = '1.5.0';
  var KEYS = {
    wallet: 'familyApps.wallet.v1',
    inventory: 'familyApps.inventory.v1',
    rewards: 'familyApps.rewards.v1',
    tickets: 'familyApps.tickets.v1',
    time: 'familyApps.walletTime.v1', // active minutes per app per local day (small; written while he learns)
    timeLog: 'familyApps.time.v1', // 1.3: seconds per device x local day x app (the source of minutes and tokens)
    tokens: 'familyApps.tokens.v1', // 1.3: token operations (ticket spends, grown-up adjustments, notes) + start day
    player: 'familyApps.player.v1', // 1.4.1: who plays on this device ('kid' | 'grownup'); this device only
    gpStats: 'familyApps.gpStats.v1', // 1.4.1: the grown-up player's own time and lessons; this device only
    today: 'familyApps.today.v1', // 1.5: the grown-up's daily plan (order + minutes per weekday); kid devices read it
  };
  var TOKENS_ONLY = true; // 1.5: tokens are the only currency he sees (shards, gemcoins and the Market pay nothing)
  var NO_MISSED_FROM = '2026-12-06'; // 1.5: no missed-day penalty on this day or later
  // The apps registry (generic over N apps). piece: 'triangle' (a Starcrest piece) or 'note' (the Reedpipe note).
  var APP_INFO = {
    math: { name: 'Math Arena', shard: 'Wisdom', color: '#d9a520', path: '../math-arena/', piece: 'triangle' },
    language: { name: 'Language Quest', shard: 'Courage', color: '#3fa34d', path: '../language-quest/', piece: 'triangle' },
    code: { name: 'Code Quest', shard: 'Power', color: '#d9534f', path: '../code-quest/', piece: 'triangle' },
    music: { name: 'Music Quest', shard: 'Song', color: '#3b7dd8', path: '../music-quest/', piece: 'note' },
    grammar: { name: 'Grammar & Spelling Quest', shard: 'Scroll', color: '#8a5cc7', path: '../grammar-quest/', piece: 'scroll' }, // 1.4
    security: { name: 'Security Quest', shard: 'Shield', color: '#2a9d8f', path: '../security-quest/', piece: 'shield' }, // 1.4
  };
  var APPS = Object.keys(APP_INFO);
  var LEGACY_APPS = ['math', 'language', 'code', 'music']; // the apps every older wallet knows (1.0-1.3)
  var PIECES = { triangle: 1, note: 1, scroll: 1, shield: 1 };
  var APP_ID_RE = /^[a-z][a-z0-9-]{1,20}$/;
  function isLegacy(a) {
    return LEGACY_APPS.indexOf(a) >= 0;
  }
  /** Any app id that may appear in shared data (registered or not), never 'gemcoins' / 'family' / 'tokens' / day fields. */
  function looksLikeApp(a) {
    return typeof a === 'string' && APP_ID_RE.test(a) && a !== 'gemcoins' && a !== 'family' && a !== 'tokens' && a !== 'done' && a !== 'rep' && a !== 'other';
  }
  var ANY_PER_APP = 3; // any mode: a full set costs 3 shards per app in the set
  /** Add another app to the registry (a future app); ids are short lowercase words. */
  function registerApp(id, info) {
    info = info || {};
    if (!APP_ID_RE.test(String(id)) || APP_INFO[id] || !looksLikeApp(String(id))) return false;
    APP_INFO[id] = { name: String(info.name || id), shard: String(info.shard || 'Shard'), color: info.color || '#888888', path: info.path || '../' + id + '/', piece: PIECES[info.piece] ? info.piece : 'triangle' };
    APPS.push(id);
    return true;
  }
  var MAX_EVENTS = 1000;
  var MAX_TICKETS = 200;
  var MAX_REWARDS = 8;
  var SHARD_KINDS = { time: 1, progress: 1, effort: 1, secret: 1 };
  var DEFAULT_SETTINGS = {
    mode: 'balanced', // 'balanced': perApp shards from EACH app in the set make one full set; 'any': anyCost shards from any of them
    appsInSet: ['math', 'language', 'code', 'music'],
    perApp: { math: 3, language: 3, code: 3, music: 3, grammar: 3, security: 3 },
    anyCost: 12, // always 3 x the number of apps in the set (derived)
    minutesPerShard: 10,
    dailyTimeCap: 6,
    comebackDailyCap: 3,
    costs: {}, // rewardId -> Starcrests (default 1)
    points: { unit: 2, boss: 3, comeback: 1, streak: 1, secret: 1 },
    gemcoins: { correct: 1, lessonCap: 20, unit: 10, boss: 25, starcrestDay: 50 },
    guessWindowMs: 5000, // 3+ wrong answers inside this window = rapid guessing
    guessCooldownMs: 60000, // ... then no shards or gemcoins for this long
    idleMs: 60000, // the tracker counts time only with an interaction in the last minute
    noRepeats: true, // 1.2: earnOnce / gemcoinsOnce / repeat minutes pay only for new learning
    onceDailyCap: 6, // 1.2: at most this many earnOnce shards per app per day; more is banked for later days
  };
  // PrepQuest: no built-in rewards. A grown-up adds 1 to 3 in the Grown-ups corner; until then the child sees
  // "No rewards yet. Ask a grown-up to add one."
  var DEFAULT_REWARDS = [];

  // ---------- environment (tests and hosts can swap storage and the clock) ----------
  var env = { storage: null, now: null, app: null, sync: null, checkPin: null };
  var memData = {};
  var memStore = {
    getItem: function (k) {
      return Object.prototype.hasOwnProperty.call(memData, k) ? memData[k] : null;
    },
    setItem: function (k, v) {
      memData[k] = String(v);
    },
    removeItem: function (k) {
      delete memData[k];
    },
  };
  function store() {
    if (env.storage) return env.storage;
    try {
      var s = root && root.localStorage;
      if (s) {
        s.getItem(KEYS.wallet); // throws in sandboxed frames (no write: loading never writes)
        return s;
      }
    } catch (e) {}
    return memStore;
  }
  function now() {
    return env.now ? env.now() : Date.now();
  }
  function iso(t) {
    return new Date(t).toISOString();
  }
  function timeOf(t) {
    return (typeof t === 'number' ? t : Date.parse(t || '')) || 0;
  }
  function pad(n) {
    return (n < 10 ? '0' : '') + n;
  }
  function dayKey(t) {
    var d = new Date(t);
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }
  function weekStart(t) {
    var d = new Date(t);
    return new Date(d.getFullYear(), d.getMonth(), d.getDate() - d.getDay()).getTime();
  }
  function addDays(t, n) {
    var d = new Date(t);
    return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n).getTime();
  }
  function readJSON(key) {
    try {
      var raw = store().getItem(key);
      return raw == null ? null : JSON.parse(raw);
    } catch (e) {
      return null;
    }
  }
  function writeJSON(key, value) {
    try {
      store().setItem(key, JSON.stringify(value));
      return true;
    } catch (e) {
      return false;
    }
  }
  function clone(v) {
    return JSON.parse(JSON.stringify(v));
  }
  function clampInt(v, lo, hi, d) {
    var n = Math.round(Number(v));
    return isFinite(n) ? Math.max(lo, Math.min(hi, n)) : d;
  }
  function isApp(a) {
    return APPS.indexOf(a) >= 0;
  }
  function uid(prefix) {
    return prefix + '-' + now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);
  }

  // ---------- change listeners (this tab and other tabs) ----------
  var listeners = [];
  var storageHooked = false;
  function emit(what) {
    for (var i = 0; i < listeners.length; i++) {
      try {
        listeners[i](what);
      } catch (e) {}
    }
  }
  function onChange(cb) {
    listeners.push(cb);
    if (!storageHooked && root && typeof root.addEventListener === 'function') {
      storageHooked = true;
      root.addEventListener('storage', function (e) {
        if (!e || e.key == null) return emit('all');
        for (var k in KEYS) if (KEYS[k] === e.key) return emit(k);
        return undefined;
      });
      // 1.3: family-sync writes in this tab too (a pull from another laptop): re-render at once (the chip, the wallet)
      root.addEventListener('familysync:update', function (e) {
        var keys = (e && e.detail && e.detail.keys) || [];
        for (var i = 0; i < keys.length; i++) for (var k in KEYS) if (KEYS[k] === keys[i]) return emit(k);
        return undefined;
      });
    }
    return function () {
      listeners = listeners.filter(function (f) {
        return f !== cb;
      });
    };
  }

  // ---------- settings ----------
  function normSettings(s) {
    s = s && typeof s === 'object' ? s : {};
    var d = DEFAULT_SETTINGS;
    var out = {};
    for (var k in s) out[k] = s[k]; // keep fields another app may add
    out.mode = s.mode === 'any' ? 'any' : 'balanced';
    // 1.4: the set = appsInSet + appsInSetExtra (older wallets drop the new apps from appsInSet but keep appsInSetExtra)
    var want = (Array.isArray(s.appsInSet) ? s.appsInSet : d.appsInSet).concat(Array.isArray(s.appsInSetExtra) ? s.appsInSetExtra : []);
    var set = APPS.filter(function (a) { return want.indexOf(a) >= 0; });
    out.appsInSet = set.length ? set : d.appsInSet.slice();
    out.appsInSetExtra = out.appsInSet.filter(function (a) { return !isLegacy(a); });
    out.perApp = {};
    out.perAppExtra = {};
    var px = s.perAppExtra && typeof s.perAppExtra === 'object' ? s.perAppExtra : {};
    for (var i = 0; i < APPS.length; i++) {
      var ap = APPS[i];
      var raw = !isLegacy(ap) && px[ap] != null ? px[ap] : s.perApp && s.perApp[ap];
      out.perApp[ap] = clampInt(raw, 0, 10, d.perApp[ap] == null ? 3 : d.perApp[ap]);
      if (!isLegacy(ap)) out.perAppExtra[ap] = out.perApp[ap];
    }
    out.anyCost = ANY_PER_APP * out.appsInSet.length;
    out.minutesPerShard = clampInt(s.minutesPerShard, 1, 60, d.minutesPerShard);
    out.dailyTimeCap = clampInt(s.dailyTimeCap, 0, 24, d.dailyTimeCap);
    out.comebackDailyCap = clampInt(s.comebackDailyCap, 0, 10, d.comebackDailyCap);
    out.costs = {};
    if (s.costs && typeof s.costs === 'object') for (var r in s.costs) out.costs[r] = clampInt(s.costs[r], 1, 5, 1);
    out.points = {};
    for (var p in d.points) out.points[p] = clampInt(s.points && s.points[p], 0, 10, d.points[p]);
    out.gemcoins = {};
    for (var q in d.gemcoins) out.gemcoins[q] = clampInt(s.gemcoins && s.gemcoins[q], 0, 1000, d.gemcoins[q]);
    out.guessWindowMs = clampInt(s.guessWindowMs, 1000, 60000, d.guessWindowMs);
    out.guessCooldownMs = clampInt(s.guessCooldownMs, 0, 600000, d.guessCooldownMs);
    out.idleMs = clampInt(s.idleMs, 10000, 600000, d.idleMs);
    out.noRepeats = s.noRepeats !== false;
    out.onceDailyCap = clampInt(s.onceDailyCap, 0, 50, d.onceDailyCap);
    return out;
  }

  // ---------- the wallet (familyApps.wallet.v1) ----------
  function freshTotals() {
    var t = {};
    for (var i = 0; i < APPS.length; i++) t[APPS[i]] = { earned: 0, spent: 0 };
    t.gemcoins = { earned: 0, spent: 0 };
    return t;
  }
  function normWallet(v) {
    v = v && typeof v === 'object' ? v : {};
    var w = {};
    for (var k in v) w[k] = v[k];
    w.version = VERSION;
    w.settings = normSettings(v.settings);
    var t = freshTotals();
    var src = v.totals && typeof v.totals === 'object' ? v.totals : {};
    for (var sk in src) if (src[sk] && typeof src[sk] === 'object' && !(sk in t)) t[sk] = {}; // an app this copy does not know yet
    for (var key in t) {
      var x = src[key] || {};
      t[key] = { earned: Math.max(0, Number(x.earned) || 0), spent: Math.max(0, Number(x.spent) || 0) };
    }
    w.events = Array.isArray(v.events) ? v.events.filter(function (e) { return e && typeof e === 'object'; }) : [];
    // 1.4: an older family-sync merge adds another laptop's events for an app it does not know without adding them to
    // that app's total. The ledger keeps those events, so a newer app's total never goes below what its ledger shows.
    var led = {};
    for (var li = 0; li < w.events.length; li++) {
      var le = w.events[li];
      if (le.kind === 'gemcoin' || le.kind === 'buy' || !looksLikeApp(le.app) || isLegacy(le.app)) continue;
      var lamt = Math.round(Number(le.amount) || 0);
      var lx = led[le.app] || (led[le.app] = { earned: 0, spent: 0 });
      if (lamt >= 0) lx.earned += lamt;
      else lx.spent += -lamt;
    }
    for (var la in led) {
      var lt = t[la] || (t[la] = { earned: 0, spent: 0 });
      if (led[la].earned > lt.earned) lt.earned = led[la].earned;
      if (led[la].spent > lt.spent) lt.spent = led[la].spent;
    }
    w.totals = t;
    w.migrated = v.migrated && typeof v.migrated === 'object' ? v.migrated : {};
    w.updatedAt = v.updatedAt || null;
    return w;
  }
  /** The wallet as stored (defaults filled in memory). Never writes. */
  function load() {
    return normWallet(readJSON(KEYS.wallet));
  }
  /** Read-modify-write. mutate(w) changes w in place and returns a result; returning false writes nothing. */
  function updateWallet(mutate) {
    var w = load();
    var res = mutate(w);
    if (res === false) return false;
    if (w.events.length > MAX_EVENTS) w.events = w.events.slice(w.events.length - MAX_EVENTS);
    w.updatedAt = iso(now());
    if (!writeJSON(KEYS.wallet, w)) return false;
    emit('wallet');
    return res === undefined ? true : res;
  }
  /** Append one event and apply it to the totals (the totals stay exact after old events are trimmed). */
  function addEvent(w, app, kind, amount, reason, tag, ref) {
    amount = Math.round(Number(amount) || 0);
    var ev = { id: uid(app || 'fw'), app: app, kind: kind, amount: amount, reason: String(reason || '').slice(0, 120), at: iso(now()) };
    if (tag) ev.tag = tag;
    if (ref != null) ev.ref = String(ref).slice(0, 80);
    applyTotals(w, ev, amount);
    w.events.push(ev);
    return ev;
  }
  function applyTotals(w, ev, amount) {
    if (ev.kind === 'gemcoin' || ev.kind === 'buy') {
      if (amount >= 0) w.totals.gemcoins.earned += amount;
      else w.totals.gemcoins.spent += -amount;
    } else if (isApp(ev.app)) {
      if (amount >= 0) w.totals[ev.app].earned += amount;
      else w.totals[ev.app].spent += -amount;
    }
  }
  function balanceOf(w) {
    var b = {};
    for (var i = 0; i < APPS.length; i++) {
      var t = w.totals[APPS[i]];
      b[APPS[i]] = Math.max(0, t.earned - t.spent);
    }
    b.gemcoins = Math.max(0, w.totals.gemcoins.earned - w.totals.gemcoins.spent);
    b.gemcoinsEarned = w.totals.gemcoins.earned; // lifetime: ranks use this, so spending never lowers a rank
    b.starcrests = starcrestsIn(b, w.settings);
    return b;
  }
  function setTotal(b, s) {
    var n = 0;
    for (var i = 0; i < s.appsInSet.length; i++) n += b[s.appsInSet[i]] || 0;
    return n;
  }
  function starcrestsIn(b, s) {
    if (s.mode === 'any') return Math.floor(setTotal(b, s) / s.anyCost);
    var n = Infinity;
    for (var i = 0; i < s.appsInSet.length; i++) {
      var per = s.perApp[s.appsInSet[i]];
      if (per > 0) n = Math.min(n, Math.floor((b[s.appsInSet[i]] || 0) / per));
    }
    return n === Infinity ? 0 : n;
  }
  function balance() {
    return balanceOf(load());
  }
  function settings() {
    return load().settings;
  }
  function setSettings(patch) {
    var same = false;
    var res = updateWallet(function (w) {
      var merged = {};
      for (var k in w.settings) merged[k] = w.settings[k];
      for (var p in patch || {}) merged[p] = patch[p];
      if (patch && patch.perApp) merged.perApp = Object.assign({}, w.settings.perApp, patch.perApp);
      if (patch && (patch.perApp || patch.perAppExtra)) {
        // 1.4: a per-app number for a new app also goes to perAppExtra (the copy older wallets keep)
        merged.perAppExtra = Object.assign({}, w.settings.perAppExtra, patch.perAppExtra || {});
        for (var pa in patch.perApp || {}) if (isApp(pa) && !isLegacy(pa)) merged.perAppExtra[pa] = patch.perApp[pa];
      }
      if (patch && Array.isArray(patch.appsInSet)) {
        // 1.4: appsInSet is the whole set (family-sync 1.3 adds the members an older Hub does not know about)
        merged.appsInSet = patch.appsInSet.concat(Array.isArray(patch.appsInSetExtra) ? patch.appsInSetExtra : []);
        merged.appsInSetExtra = merged.appsInSet.filter(function (a) { return isApp(a) && !isLegacy(a); });
      } else if (patch && Array.isArray(patch.appsInSetExtra)) {
        merged.appsInSet = w.settings.appsInSet.filter(isLegacy).concat(patch.appsInSetExtra);
        merged.appsInSetExtra = patch.appsInSetExtra.slice();
      }
      if (patch && patch.points) merged.points = Object.assign({}, w.settings.points, patch.points);
      if (patch && patch.gemcoins) merged.gemcoins = Object.assign({}, w.settings.gemcoins, patch.gemcoins);
      var next = normSettings(merged);
      // 1.4: nothing changed = nothing written (no wallet churn when a setting is applied again)
      if (JSON.stringify(next) === JSON.stringify(w.settings) && rawGet(KEYS.wallet) != null) {
        same = true;
        return false;
      }
      w.settings = next;
      return true;
    });
    return same ? true : res;
  }

  /** 1.4: the Hub's rewards.v1.wallet form of a set: { appsInSet: the original four's part, appsInSetExtra: the rest }. */
  function splitSet(list) {
    var all = APPS.filter(function (a) { return (list || []).indexOf(a) >= 0; });
    return { appsInSet: all.filter(isLegacy), appsInSetExtra: all.filter(function (a) { return !isLegacy(a); }) };
  }
  /** 1.4: { perApp: the original four, perAppExtra: the newer apps } (older wallets keep perAppExtra as it is). */
  function splitPerApp(map) {
    var out = { perApp: {}, perAppExtra: {} };
    for (var i = 0; i < APPS.length; i++) if (map && map[APPS[i]] != null) (isLegacy(APPS[i]) ? out.perApp : out.perAppExtra)[APPS[i]] = clampInt(map[APPS[i]], 0, 10, 3);
    return out;
  }

  // ---------- today / week helpers over the ledger ----------
  function eventsOn(w, app, day, pred) {
    var out = 0;
    for (var i = w.events.length - 1; i >= 0; i--) {
      var e = w.events[i];
      if (dayKey(timeOf(e.at)) !== day) {
        if (timeOf(e.at) < addDays(new Date(day.replace(/-/g, '/')).getTime(), -1)) break; // events are in time order
        continue;
      }
      if ((app == null || e.app === app) && pred(e)) out += e.amount;
    }
    return out;
  }
  function shardsToday(w, app, day) {
    return eventsOn(w, app, day, function (e) {
      return SHARD_KINDS[e.kind] && e.amount > 0;
    });
  }

  // ---------- anti-guessing (in memory, per page) ----------
  var wrongs = {};
  var guessUntil = {};
  function guessing(app) {
    return (guessUntil[app] || 0) > now();
  }

  // ---------- active time (familyApps.walletTime.v1 = { days: { 'YYYY-MM-DD': { math: ms, …, done: { math: 1 } } } }) ----------
  function readTime() {
    var v = readJSON(KEYS.time);
    return v && typeof v === 'object' && v.days && typeof v.days === 'object' ? v : { days: {} };
  }
  function writeTime(t) {
    var keys = Object.keys(t.days).sort();
    while (keys.length > 70) delete t.days[keys.shift()];
    writeJSON(KEYS.time, t);
    emit('time');
  }
  function todayMinutes(app, t) {
    var d = (t || readTime()).days[dayKey(now())] || {};
    return Math.floor((d[app] || 0) / 60000);
  }
  function markDay(app) {
    var t = readTime();
    var day = dayKey(now());
    var d = (t.days[day] = t.days[day] || {});
    d.done = d.done || {};
    if (!d.done[app]) {
      d.done[app] = 1;
      writeTime(t);
    }
  }
  function activeOn(t, app, day) {
    var d = t.days[day];
    return !!d && ((d[app] || 0) >= 60000 || !!(d.done && d.done[app]));
  }
  function streakOf(app) {
    var t = readTime();
    var n = 0;
    var day = now();
    while (activeOn(t, app, dayKey(day)) && n < 400) {
      n++;
      day = addDays(day, -1);
    }
    return n;
  }

  // ---------- earning ----------
  /**
   * Earn shards for one app. kind: 'time' | 'progress' | 'effort' | 'secret'. Caps: time shards per day, comebacks per day
   * (opts.tag 'comeback'); no time/progress/effort shards while rapid guessing. Returns { granted, why }.
   */
  function earn(app, kind, amount, reason, opts) {
    opts = opts || {};
    if (gpMode() !== 'kid') return { granted: 0, why: gpMode() === 'grownup' ? 'grownup' : 'view-only' }; // 1.4.1
    if (TOKENS_ONLY) return { granted: 0, why: 'tokens-only' }; // 1.5: no shards
    if (!isApp(app) || !SHARD_KINDS[kind]) return { granted: 0, why: 'invalid' };
    amount = Math.round(Number(amount) || 0);
    if (amount <= 0) return { granted: 0, why: 'invalid' };
    if (kind !== 'secret' && guessing(app)) return { granted: 0, why: 'guessing' };
    var granted = updateWallet(function (w) {
      var s = w.settings;
      var day = dayKey(now());
      var allow = amount;
      if (kind === 'time') {
        var had = eventsOn(w, app, day, function (e) { return e.kind === 'time'; });
        allow = Math.min(amount, Math.max(0, s.dailyTimeCap - had));
      } else if (opts.tag === 'comeback') {
        var cb = eventsOn(w, app, day, function (e) { return e.tag === 'comeback'; });
        allow = Math.min(amount, Math.max(0, s.comebackDailyCap - cb));
      }
      if (allow <= 0) return false;
      addEvent(w, app, kind, allow, reason, opts.tag, opts.ref);
      starcrestDayCheck(w, app, day);
      return allow;
    });
    if (!granted) return { granted: 0, why: 'cap' };
    if (kind !== 'time') markDay(app);
    streakCheck(app);
    noteStarcrests();
    return { granted: granted, why: 'ok' };
  }
  /** +50 gemcoins once a day when he earned shards in every app in the set today. */
  function starcrestDayCheck(w, app, day) {
    var set = w.settings.appsInSet;
    for (var i = 0; i < set.length; i++) if (shardsToday(w, set[i], day) <= 0) return;
    if (eventsOn(w, null, day, function (e) { return e.tag === 'starcrestDay'; }) > 0) return;
    if (w.settings.gemcoins.starcrestDay > 0) addEvent(w, app, 'gemcoin', w.settings.gemcoins.starcrestDay, 'Starcrest Day: shards in every app today', 'starcrestDay');
  }
  /** +1 effort shard at every 3-day streak milestone in an app (once a day). */
  function streakCheck(app) {
    var n = streakOf(app);
    if (n < 3 || n % 3 !== 0) return;
    var w = load();
    var day = dayKey(now());
    if (eventsOn(w, app, day, function (e) { return e.tag === 'streak'; }) > 0) return;
    var pts = w.settings.points.streak;
    if (pts > 0) {
      updateWallet(function (x) {
        if (eventsOn(x, app, day, function (e) { return e.tag === 'streak'; }) > 0) return false;
        addEvent(x, app, 'effort', pts, n + '-day streak', 'streak');
        starcrestDayCheck(x, app, day);
        return true;
      });
    }
  }
  /** Shared gemcoins (kind 'gemcoin'), from any app's earning moments. */
  function earnGemcoins(app, amount, reason, opts) {
    opts = opts || {};
    if (gpMode() !== 'kid') return 0; // 1.4.1
    if (TOKENS_ONLY) return 0; // 1.5: no gemcoins
    amount = Math.round(Number(amount) || 0);
    if (!isApp(app) || amount <= 0) return 0;
    if (!opts.always && guessing(app)) return 0;
    return updateWallet(function (w) {
      addEvent(w, app, 'gemcoin', amount, reason, opts.tag, opts.ref);
      return amount;
    }) || 0;
  }
  // ---------- 1.2: rewards only for new learning ----------
  function dayNum(t) { return Math.floor((t - new Date(t).getTimezoneOffset() * 60000) / 86400000); }
  function bumpDaily(w, day, app, field, n) {
    var dl = (w.daily = w.daily && typeof w.daily === 'object' ? w.daily : {});
    var d = (dl[day] = dl[day] || {});
    var a = (d[app] = d[app] || {});
    a[field] = (a[field] || 0) + n;
    var ks = Object.keys(dl).sort();
    while (ks.length > 70) delete dl[ks.shift()];
  }
  function onceToday(w, app, day) {
    return eventsOn(w, app, day, function (e) { return e.tag === 'once' || e.tag === 'onceBank'; });
  }
  function hasDueBank(w, app, day) {
    var b = Array.isArray(w.bank) ? w.bank : [];
    for (var i = 0; i < b.length; i++) if (b[i] && b[i].app === app && (b[i].total || 0) > (b[i].released || 0) && dayKey(timeOf(b[i].at)) < day) return true;
    return false;
  }
  /** Release shards banked on earlier days, oldest first, within today's cap. Each release has a fixed id. */
  function releaseBankIn(w, app) {
    var bank = Array.isArray(w.bank) ? w.bank : [];
    if (!bank.length) return 0;
    var day = dayKey(now());
    var room = Math.max(0, w.settings.onceDailyCap - onceToday(w, app, day));
    var got = 0;
    for (var i = 0; i < bank.length && room > 0; i++) {
      var b = bank[i];
      if (!b || b.app !== app || dayKey(timeOf(b.at)) >= day) continue;
      var left = (b.total || 0) - (b.released || 0);
      if (left <= 0) continue;
      var n = Math.min(left, room);
      b.released = (b.released || 0) + n;
      var ev = addEvent(w, app, 'progress', n, String(b.label || 'Lesson') + ' (banked shards released)', 'onceBank', b.bid);
      ev.id = b.bid + ':r' + b.released;
      ev.total = b.total;
      room -= n;
      got += n;
    }
    w.bank = bank.filter(function (x) { return x && (x.total || 0) - (x.released || 0) > 0; });
    if (got) bumpDaily(w, day, app, 'released', got);
    return got;
  }
  /** Release banked shards now if any are due (apps may call this at start; writes only when something is released). */
  function releaseBanked(app) {
    if (!isApp(app) || gpMode() !== 'kid' || TOKENS_ONLY) return 0;
    var w0 = load();
    if (!hasDueBank(w0, app, dayKey(now()))) return 0;
    var got = updateWallet(function (w) { var n = releaseBankIn(w, app); if (n) starcrestDayCheck(w, app, dayKey(now())); return n || false; });
    if (got) markDay(app);
    return got || 0;
  }
  /**
   * Pay shards for something he truly learned and passed, once: the first time (app, onceId) is ever earned, on any of
   * his laptops. At most settings.onceDailyCap such shards per app per day; more is banked and released on later days.
   * Returns { paid, banked, reason } (reason 'repeat' | 'cap' | 'guessing' | null).
   */
  function earnOnce(app, onceId, shards, label) {
    var res = { paid: 0, banked: 0, reason: null };
    if (gpMode() !== 'kid') { // 1.4.1: the grown-up player earns nothing; a new item counts in the grown-up's own stats
      if (gpMode() === 'grownup') gpCount(app, 'n');
      res.reason = gpMode() === 'grownup' ? 'grownup' : 'view-only';
      return res;
    }
    if (!isApp(app) || onceId == null || String(onceId) === '') { res.reason = 'invalid'; return res; }
    if (TOKENS_ONLY) { // 1.5: pays nothing; the once id is still recorded (repeat checks and wallet.once readers keep working)
      var oid = String(onceId).slice(0, 120);
      updateWallet(function (w) {
        var oo = (w.once = w.once && typeof w.once === 'object' ? w.once : {});
        var om = (oo[app] = oo[app] && typeof oo[app] === 'object' ? oo[app] : {});
        if (om[oid] != null) { res.reason = 'repeat'; return false; }
        om[oid] = dayNum(now());
        res.reason = 'tokens-only';
        return true;
      });
      return res;
    }
    var id = String(onceId).slice(0, 120);
    shards = Math.max(0, Math.min(20, Math.round(Number(shards) || 0)));
    if (!shards) { res.reason = 'invalid'; return res; }
    if (guessing(app)) { res.reason = 'guessing'; return res; }
    var day = dayKey(now());
    updateWallet(function (w) {
      releaseBankIn(w, app);
      var s = w.settings;
      var o = (w.once = w.once && typeof w.once === 'object' ? w.once : {});
      var m = (o[app] = o[app] && typeof o[app] === 'object' ? o[app] : {});
      if (s.noRepeats && m[id] != null) { bumpDaily(w, day, app, 'repeat', 1); res.reason = 'repeat'; return true; }
      var room = Math.max(0, s.onceDailyCap - onceToday(w, app, day));
      var pay = Math.min(shards, room);
      var bank = shards - pay;
      var base = 'once:' + app + ':' + id + (s.noRepeats ? '' : ':' + now().toString(36) + Math.random().toString(36).slice(2, 6));
      if (pay > 0) {
        var ev = addEvent(w, app, 'progress', pay, label || 'Learned something new', 'once', id);
        ev.id = base;
        ev.want = shards;
      }
      if (bank > 0) {
        w.bank = Array.isArray(w.bank) ? w.bank : [];
        w.bank.push({ bid: base + ':bank', app: app, onceId: id, want: shards, total: bank, released: 0, label: String(label || 'Lesson').slice(0, 80), at: iso(now()) });
        bumpDaily(w, day, app, 'banked', bank);
        res.reason = 'cap';
      }
      if (s.noRepeats) m[id] = dayNum(now());
      res.paid = pay;
      res.banked = bank;
      if (pay > 0) starcrestDayCheck(w, app, day);
      return true;
    });
    if (res.paid) {
      markDay(app);
      streakCheck(app);
    }
    return res;
  }
  /** Gemcoins only for the first correct answer on itemId within 30 days (per app; at most 5,000 ids remembered). */
  function gemcoinsOnce(app, itemId, gemcoins, label) {
    if (gpMode() !== 'kid' || TOKENS_ONLY) return 0; // 1.4.1 / 1.5
    if (!isApp(app) || itemId == null || String(itemId) === '') return 0;
    gemcoins = Math.max(0, Math.min(100, Math.round(Number(gemcoins) || 0)));
    if (!gemcoins || guessing(app)) return 0;
    var id = String(itemId).slice(0, 80);
    var dn = dayNum(now());
    var day = dayKey(now());
    var paid = 0;
    updateWallet(function (w) {
      var s = w.settings;
      var sr = (w.seenGemcoin = w.seenGemcoin && typeof w.seenGemcoin === 'object' ? w.seenGemcoin : {});
      var m = (sr[app] = sr[app] && typeof sr[app] === 'object' ? sr[app] : {});
      if (s.noRepeats && m[id] != null && dn - m[id] < 30) { bumpDaily(w, day, app, 'repeatGemcoins', 1); return true; }
      m[id] = dn;
      var keys = Object.keys(m);
      if (keys.length > 5000) {
        keys.sort(function (a, b) { return m[a] - m[b]; });
        for (var i = 0; i < keys.length - 5000; i++) delete m[keys[i]];
      }
      paid = gemcoins;
      for (var j = w.events.length - 1; j >= 0 && j >= w.events.length - 60; j--) {
        var e = w.events[j];
        if (e && e.tag === 'gemcoinOnce' && e.app === app && e.ref === day) {
          e.amount += gemcoins; // one growing ledger line per app per day keeps the ledger short
          e.at = iso(now());
          w.events.splice(j, 1);
          w.events.push(e);
          applyTotals(w, e, gemcoins);
          return true;
        }
      }
      addEvent(w, app, 'gemcoin', gemcoins, label || 'New correct answers', 'gemcoinOnce', day);
      return true;
    });
    return paid;
  }
  /** The parent's anti-farming settings, for UIs. */
  function policy() {
    var s = settings();
    return { noRepeats: s.noRepeats, onceDailyCap: s.onceDailyCap, gemcoinDays: 30, minutesPerShard: s.minutesPerShard, dailyTimeCap: s.dailyTimeCap, version: MODULE_VERSION };
  }
  /** Daily repeat / banked / released counters: { 'YYYY-MM-DD': { app: { repeat, repeatGemcoins, banked, released } } }. */
  function daily() {
    var w = load();
    return w.daily && typeof w.daily === 'object' ? clone(w.daily) : {};
  }
  /** Shards waiting in the bank, per app. */
  function bankedNow() {
    var w = load(), out = {};
    (Array.isArray(w.bank) ? w.bank : []).forEach(function (b) { if (b && isApp(b.app)) out[b.app] = (out[b.app] || 0) + Math.max(0, (b.total || 0) - (b.released || 0)); });
    return out;
  }
  /** Finished a unit of work (a quest, lesson, mission, build...): +2 shards and +10 gemcoins by default. */
  function finishUnit(app, reason, ref) {
    if (gpMode() !== 'kid') { if (gpMode() === 'grownup') gpCount(app, 'l'); return { granted: 0, why: gpMode() === 'grownup' ? 'grownup' : 'view-only' }; } // 1.4.1
    releaseBanked(app);
    var s = settings();
    var r = earn(app, 'progress', s.points.unit, reason || 'Finished a lesson', { tag: 'unit', ref: ref });
    if (r.granted) earnGemcoins(app, s.gemcoins.unit, reason || 'Finished a lesson', { tag: 'unit', ref: ref });
    return r;
  }
  /** Beat a boss, guardian or temple: +3 shards and +25 gemcoins by default. */
  function beatBoss(app, reason, ref) {
    if (gpMode() !== 'kid') { if (gpMode() === 'grownup') gpCount(app, 'l'); return { granted: 0, why: gpMode() === 'grownup' ? 'grownup' : 'view-only' }; } // 1.4.1
    releaseBanked(app);
    var s = settings();
    var r = earn(app, 'progress', s.points.boss, reason || 'Beat a boss', { tag: 'boss', ref: ref });
    if (r.granted) earnGemcoins(app, s.gemcoins.boss, reason || 'Beat a boss', { tag: 'boss', ref: ref });
    return r;
  }
  /** Solved after a miss, or finished after using Help: +1 effort shard, at most comebackDailyCap a day per app. */
  function comeback(app, reason) {
    return earn(app, 'effort', settings().points.comeback, reason || 'Kept going after a miss', { tag: 'comeback' });
  }
  /** A secret (a Gold Goldbeetle token): +1 shard. Never blocked. */
  function secret(app, reason) {
    return earn(app, 'secret', settings().points.secret, reason || 'Found a Gold Goldbeetle', { tag: 'secret' });
  }
  /**
   * Every answer goes through here: 3+ wrong answers within 5 s start a 60 s cool-down (no shards, no gemcoins);
   * a correct answer earns +1 gemcoin, at most 20 per lesson (lessonId names the lesson, quest or round).
   */
  function answer(app, correct, lessonId) {
    if (!isApp(app) || gpMode() !== 'kid') return 0; // 1.4.1: no gemcoins for the grown-up player
    var s = settings();
    var t = now();
    if (!correct) {
      var list = (wrongs[app] = (wrongs[app] || []).filter(function (x) { return t - x < s.guessWindowMs; }));
      list.push(t);
      if (list.length >= 3) {
        guessUntil[app] = t + s.guessCooldownMs;
        wrongs[app] = [];
      }
      return 0;
    }
    if (TOKENS_ONLY || guessing(app) || s.gemcoins.correct <= 0) return 0; // 1.5: wrong answers still pause time while guessing
    var ref = String(lessonId == null ? 'lesson' : lessonId);
    return updateWallet(function (w) {
      var cap = w.settings.gemcoins.lessonCap;
      for (var i = w.events.length - 1; i >= 0; i--) {
        var e = w.events[i];
        if (e.tag === 'correct' && e.app === app && e.ref === ref) {
          if (e.amount >= cap) return false;
          var add = Math.min(w.settings.gemcoins.correct, cap - e.amount);
          e.amount += add; // one growing ledger line per lesson keeps the ledger short
          e.at = iso(now());
          w.events.splice(i, 1);
          w.events.push(e);
          applyTotals(w, e, add);
          return add;
        }
      }
      addEvent(w, app, 'gemcoin', Math.min(w.settings.gemcoins.correct, cap), 'Correct answers', 'correct', ref);
      return Math.min(w.settings.gemcoins.correct, cap);
    }) || 0;
  }
  /** Add active learning time; every minutesPerShard minutes earn a time shard (dailyTimeCap a day). */
  function tickActive(app, ms, opts) {
    if (!isApp(app)) return 0;
    if (gpMode() !== 'kid') { // 1.4.1: the grown-up's time goes to the grown-up's own stats, never to his minutes or tokens
      if (gpMode() === 'grownup') gpTick(app, Math.min(Number(ms) || 0, 120000), opts && opts.at != null ? Number(opts.at) : now());
      return 0;
    }
    ms = Math.min(Number(ms) || 0, 120000); // one tick never adds more than two minutes (sleep / resume guard)
    if (ms <= 0 || guessing(app)) return 0;
    var at = opts && opts.at != null ? Number(opts.at) : now();
    addTime(app, ms, at); // 1.3: every learning second counts here (review too); minutes and tokens come from this log
    var t = readTime();
    var day = dayKey(at);
    var d = (t.days[day] = t.days[day] || {});
    var s = settings();
    d[app] = (d[app] || 0) + ms;
    // 1.2: review / graduated content: the minutes count (days[d][app]) but earn no shards (also kept in days[d].rep)
    if (opts && opts.repeat && s.noRepeats) { d.rep = d.rep && typeof d.rep === 'object' ? d.rep : {}; d.rep[app] = (d.rep[app] || 0) + ms; }
    writeTime(t);
    if (TOKENS_ONLY) return 0; // 1.5: minutes and tokens only (no time shards)
    var earnMs = d[app] - ((d.rep && d.rep[app]) || 0);
    var due = Math.min(s.dailyTimeCap, Math.floor(earnMs / (s.minutesPerShard * 60000)));
    if (day !== dayKey(now())) return 0; // the part of a tick before midnight: minutes only
    var w = load();
    if (hasDueBank(w, app, day)) { releaseBanked(app); w = load(); }
    var have = eventsOn(w, app, day, function (e) { return e.kind === 'time'; });
    var got = 0;
    if (due > have) got = earn(app, 'time', due - have, s.minutesPerShard + ' minutes of learning', { tag: 'time' }).granted;
    else if (d[app] >= 60000) streakCheck(app);
    return got;
  }
  /**
   * The activity tracker (1.3). Counts learning time only while the tab is visible and focused, there was real input in
   * the last 60 s and isLearning() is true. Hosts call poke() for activity the page cannot see (MIDI notes, mic activity,
   * input inside iframes). One tab per app counts (a short lease); a gap between ticks (sleep, a throttled or hidden tab)
   * never counts; a tick across midnight is split between the two days. Returns { tick, poke, stop }.
   */
  function startTracker(app, opts) {
    opts = opts || {};
    var doc = opts.document || (root && root.document);
    var target = opts.target || root;
    var every = opts.intervalMs || 5000;
    var tab = 't' + rid(10);
    var last = -Infinity; // no time counts before the first real input
    var lastTick = now();
    var poke = function () {
      last = now();
    };
    var evs = ['pointerdown', 'keydown', 'touchstart', 'wheel', 'input'];
    if (target && target.addEventListener) for (var i = 0; i < evs.length; i++) target.addEventListener(evs[i], poke, true);
    function visible() {
      return !doc || doc.visibilityState === undefined || doc.visibilityState === 'visible';
    }
    function focused() {
      if (typeof opts.hasFocus === 'function') return !!opts.hasFocus();
      try {
        return !doc || typeof doc.hasFocus !== 'function' || doc.hasFocus();
      } catch (e) {
        return true;
      }
    }
    var tick = function () {
      var t = now();
      var dt = t - lastTick;
      lastTick = t;
      var learning = typeof opts.isLearning === 'function' ? !!opts.isLearning() : true;
      var ok = dt > 0 && dt <= every * 2.5 && visible() && focused() && learning && t - last <= settings().idleMs;
      if (!ok) {
        dropLease(app, tab);
        return 0;
      }
      if (!takeLease(app, tab, t, every)) return 0;
      var rep = typeof opts.isRepeat === 'function' ? !!opts.isRepeat() : !!opts.repeat;
      var mid = new Date(new Date(t).getFullYear(), new Date(t).getMonth(), new Date(t).getDate()).getTime();
      if (t - dt < mid) {
        tickActive(app, mid - (t - dt), { repeat: rep, at: mid - 1 });
        return tickActive(app, t - mid, { repeat: rep, at: t });
      }
      return tickActive(app, dt, { repeat: rep, at: t });
    };
    var onVis = function () {
      if (!visible()) dropLease(app, tab);
      lastTick = now(); // the time spent hidden never counts
    };
    if (doc && doc.addEventListener) doc.addEventListener('visibilitychange', onVis);
    var id = (opts.setInterval || setInterval)(tick, every);
    return {
      tick: tick,
      poke: poke,
      tab: tab,
      stop: function () {
        (opts.clearInterval || clearInterval)(id);
        dropLease(app, tab);
        if (target && target.removeEventListener) for (var j = 0; j < evs.length; j++) target.removeEventListener(evs[j], poke, true);
        if (doc && doc.removeEventListener) doc.removeEventListener('visibilitychange', onVis);
      },
    };
  }
  function takeLease(app, tab, t, every) {
    var l = readJSON(LEASE_KEY);
    if (!l || typeof l !== 'object') l = {};
    var e = l[app];
    if (e && e.tab !== tab && Number(e.until) > t) return false;
    l[app] = { tab: tab, until: t + every * 3 };
    writeJSON(LEASE_KEY, l);
    return true;
  }
  function dropLease(app, tab) {
    var l = readJSON(LEASE_KEY);
    if (l && l[app] && l[app].tab === tab) {
      delete l[app];
      writeJSON(LEASE_KEY, l);
    }
  }

  // =================================================================================================================
  // 1.3: LEARNING TIME (per device) AND TOKENS
  //   familyApps.time.v1   { v:1, devices:{ <id>:{ days:{ 'YYYY-MM-DD':{ math:s, language:s, code:s, music:s } }, at } },
  //                          old:{ 'YYYY-MM-DD': s } }. Each device grows only its own counters (merge = max per device x
  //                          day x app); days older than 70 are folded into old (one total per day). Minutes per (day, app)
  //                          = the sum over devices, or the legacy walletTime figure if larger (a laptop still on 1.2).
  //   familyApps.tokens.v1 { v:1, start:'YYYY-MM-DD', ops:{ <id>:{ at, n, kind, why, ref? } } } (union by id; start = min)
  //   Settings (grown-up, familyApps.rewards.v1.tokens): { rules:[{ from, perMinutes, dailyMax }], ticketPrice,
  //                          prices:{ rewardId: n }, missed:[{ from, to, goalMin, take }], starcrestTokens, dailyGoalMinutes }.
  //                          Changes are dated, so past days keep the rule they had. No `missed` field = the default
  //                          rule (under 20 min takes 2) from the start; an empty list = off.
  // =================================================================================================================
  var TIME_KEY = 'familyApps.time.v1';
  var TOK_KEY = 'familyApps.tokens.v1';
  var DEV_KEY = 'familyApps.device.v1';
  var LEASE_KEY = 'familyApps.timeLease.v1';
  var SYNC_CFG = 'familyApps.sync.v1';
  var TIME_DAYS = 63; // 1.4: fold before older copies (70 days, four apps) can fold a day without the newer apps
  var EPOCH_DAY = '2000-01-01';
  var TOKEN_DEFAULTS = { perMinutes: 10, dailyMax: 6, ticketPrice: 6, goalMin: 20, take: 2, starcrestTokens: 6, dailyGoalMinutes: 60 };
  function defaultMissed() {
    return [{ from: EPOCH_DAY, to: null, goalMin: TOKEN_DEFAULTS.goalMin, take: TOKEN_DEFAULTS.take }];
  }
  function rawGet(k) {
    try {
      var v = store().getItem(k);
      return v == null ? null : String(v);
    } catch (e) {
      return null;
    }
  }
  function rid(n) {
    var abc = 'abcdefghijkmnpqrstuvwxyz23456789';
    var out = '';
    for (var i = 0; i < n; i++) out += abc[Math.floor(Math.random() * abc.length)];
    return out;
  }
  function isDay(d) {
    return /^\d{4}-\d{2}-\d{2}$/.test(String(d || ''));
  }
  function dayAdd(day, n) {
    var p = String(day).split('-');
    return dayKey(new Date(+p[0], +p[1] - 1, +p[2] + n, 12).getTime());
  }
  /** This device's id: the family-sync device id when connected, else a local one (made on the first time write). */
  function deviceId(create) {
    var c = readJSON(SYNC_CFG);
    if (c && typeof c.deviceId === 'string' && /^[A-Za-z0-9_-]{3,40}$/.test(c.deviceId)) return c.deviceId;
    var d = rawGet(DEV_KEY);
    if (d && /^[A-Za-z0-9_-]{3,40}$/.test(d)) return d;
    if (!create) return null;
    d = 'd-' + rid(12);
    try {
      store().setItem(DEV_KEY, d);
    } catch (e) {}
    return d;
  }
  function appOrder(a, b) {
    var ia = APPS.indexOf(a), ib = APPS.indexOf(b);
    return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) || (a < b ? -1 : a > b ? 1 : 0);
  }
  /** The canonical text form of the time log (sorted keys, no empty days): the same data gives the same text everywhere. */
  function canonTime(log) {
    var out = { v: 1, devices: {}, old: {} };
    Object.keys(log.devices || {}).sort().forEach(function (id) {
      var dv = log.devices[id] || {};
      var days = {};
      Object.keys(dv.days || {}).sort().forEach(function (d) {
        var x = dv.days[d] || {};
        var o = {};
        Object.keys(x).sort(appOrder).forEach(function (a) {
          var v = Math.round(Number(x[a]) || 0);
          if (v > 0) o[a] = v;
        });
        if (Object.keys(o).length) days[d] = o;
      });
      var dvo = { days: days };
      if (dv.at) dvo.at = String(dv.at);
      out.devices[id] = dvo;
    });
    Object.keys(log.old || {}).sort().forEach(function (d) {
      var v = Math.round(Number(log.old[d]) || 0);
      if (v > 0) out.old[d] = v;
    });
    return out;
  }
  function readTimeLog() {
    var v = readJSON(TIME_KEY);
    var log = { v: 1, devices: {}, old: {} };
    if (!v || typeof v !== 'object') return log;
    if (v.devices && typeof v.devices === 'object') {
      for (var id in v.devices) {
        var dv = v.devices[id];
        if (dv && typeof dv === 'object' && dv.days && typeof dv.days === 'object') log.devices[id] = { days: dv.days, at: dv.at };
      }
    }
    if (v.old && typeof v.old === 'object') for (var d in v.old) if (isDay(d) && Number(v.old[d]) > 0) log.old[d] = Math.round(Number(v.old[d]));
    return log;
  }
  /** Fold days older than 70 into one total per day (devices + the legacy figure, whichever is larger per app). */
  function foldOld(log, legacy, today) {
    var cut = dayAdd(today, -TIME_DAYS);
    var days = {};
    for (var id in log.devices) for (var d in log.devices[id].days) if (d < cut) days[d] = 1;
    for (var d2 in legacy.days || {}) if (isDay(d2) && d2 < cut) days[d2] = 1;
    for (var day in days) {
      if (log.old[day] != null) continue;
      var c = combinedDay(log, legacy, day);
      if (c.total > 0) log.old[day] = c.total;
    }
    for (var id2 in log.devices) for (var d3 in log.devices[id2].days) if (d3 < cut || log.old[d3] != null) delete log.devices[id2].days[d3];
  }
  /** One day's seconds per app over all devices (or the legacy walletTime figure if larger). */
  function combinedDay(log, legacy, day) {
    if (log.old[day] != null) return { apps: {}, total: log.old[day], folded: true };
    var out = {};
    var tot = 0;
    var lg = legacy && legacy.days && legacy.days[day];
    // 1.4: every app in the log counts (the six apps, and any later app an older copy of this file does not know yet)
    var list = APPS.slice();
    var extra = [];
    for (var id0 in log.devices) {
      var x0 = log.devices[id0].days[day];
      if (x0) for (var k0 in x0) if (list.indexOf(k0) < 0 && extra.indexOf(k0) < 0 && looksLikeApp(k0) && Number(x0[k0]) > 0) extra.push(k0);
    }
    if (lg) for (var k1 in lg) if (list.indexOf(k1) < 0 && extra.indexOf(k1) < 0 && looksLikeApp(k1) && Number(lg[k1]) > 0) extra.push(k1);
    list = list.concat(extra.sort());
    for (var i = 0; i < list.length; i++) {
      var a = list[i];
      var sum = 0;
      for (var id in log.devices) {
        var x = log.devices[id].days[day];
        if (x && Number(x[a]) > 0) sum += Number(x[a]);
      }
      var ls = lg && Number(lg[a]) > 0 ? Math.floor(Number(lg[a]) / 1000) : 0;
      out[a] = Math.max(sum, ls);
      tot += out[a];
    }
    return { apps: out, total: tot, folded: false };
  }
  /** Whole minutes per app that add up to floor(total seconds / 60) (largest remainder), so every table sums. */
  function splitMinutes(appsSec) {
    var tot = 0, out = {}, rest = [];
    var secs = {};
    var keys = APPS.slice();
    for (var a0 in appsSec || {}) {
      if (APPS.indexOf(a0) >= 0) continue;
      if (Number(appsSec[a0]) > 0) secs.other = (secs.other || 0) + Number(appsSec[a0]); // 1.4: a later app, not known here yet
    }
    if (secs.other) keys.push('other');
    for (var i = 0; i < keys.length; i++) {
      var sec = Math.max(0, Number(keys[i] === 'other' ? secs.other : appsSec[keys[i]]) || 0);
      tot += sec;
      out[keys[i]] = Math.floor(sec / 60);
      rest.push({ a: keys[i], r: sec % 60 });
    }
    var left = Math.floor(tot / 60);
    for (var j = 0; j < keys.length; j++) left -= out[keys[j]];
    rest.sort(function (x, y) { return y.r - x.r; });
    for (var k = 0; k < rest.length && left > 0; k++, left--) out[rest[k].a]++;
    return out;
  }
  var carry = {};
  var startChecked = false;
  /** Add learning time for this device (seconds; the sub-second rest is carried in memory). */
  function addTime(app, ms, at) {
    if (!isApp(app) || !(ms > 0)) return 0;
    var t = at == null ? now() : at;
    var day = dayKey(t);
    var ck = app + '|' + day;
    carry[ck] = (carry[ck] || 0) + ms;
    var sec = Math.floor(carry[ck] / 1000);
    if (sec <= 0) return 0;
    carry[ck] -= sec * 1000;
    var id = deviceId(true);
    var log = readTimeLog();
    var dv = log.devices[id] || (log.devices[id] = { days: {} });
    var d = dv.days[day] || (dv.days[day] = {});
    d[app] = (Number(d[app]) || 0) + sec;
    dv.at = iso(now());
    foldOld(log, readTime(), dayKey(now()));
    writeJSON(TIME_KEY, canonTime(log));
    if (!startChecked) {
      startChecked = true;
      ensureStart();
    }
    emit('time');
    return sec;
  }

  // ---------- token settings (from the grown-up's familyApps.rewards.v1.tokens) ----------
  function tokenSettings() {
    var r = readJSON(KEYS.rewards) || {};
    var t = r.tokens && typeof r.tokens === 'object' ? r.tokens : {};
    var rules = (Array.isArray(t.rules) ? t.rules : [])
      .filter(function (x) { return x && isDay(x.from); })
      .map(function (x) { return { from: x.from, perMinutes: clampInt(x.perMinutes, 1, 120, TOKEN_DEFAULTS.perMinutes), dailyMax: clampInt(x.dailyMax, 0, 50, TOKEN_DEFAULTS.dailyMax) }; })
      .sort(function (a, b) { return a.from < b.from ? -1 : a.from > b.from ? 1 : 0; });
    var missed = (Array.isArray(t.missed) ? t.missed : defaultMissed())
      .filter(function (x) { return x && isDay(x.from) && (x.to == null || isDay(x.to)); })
      .map(function (x) { return { from: x.from, to: x.to || null, goalMin: clampInt(x.goalMin, 1, 240, TOKEN_DEFAULTS.goalMin), take: clampInt(x.take, 1, 20, TOKEN_DEFAULTS.take) }; })
      .sort(function (a, b) { return a.from < b.from ? -1 : a.from > b.from ? 1 : 0; });
    var prices = {};
    if (t.prices && typeof t.prices === 'object') for (var k in t.prices) prices[String(k).slice(0, 40)] = clampInt(t.prices[k], 1, 100, TOKEN_DEFAULTS.ticketPrice);
    var ts = { configured: !!(r.tokens && typeof r.tokens === 'object'), rules: rules, missed: missed, prices: prices, ticketPrice: clampInt(t.ticketPrice, 1, 100, TOKEN_DEFAULTS.ticketPrice), starcrestTokens: clampInt(t.starcrestTokens, 0, 50, TOKEN_DEFAULTS.starcrestTokens), dailyGoalMinutes: clampInt(t.dailyGoalMinutes, 10, 600, TOKEN_DEFAULTS.dailyGoalMinutes) };
    var today = dayKey(now());
    var cur = ruleOn(ts, today);
    var mo = missedOn(ts, today);
    var next = missedOn(ts, dayAdd(today, 1));
    ts.perMinutes = cur.perMinutes;
    ts.dailyMax = cur.dailyMax;
    ts.missedRule = !!((mo && today < NO_MISSED_FROM) || (next && dayAdd(today, 1) < NO_MISSED_FROM)); // 1.5
    var mref = mo || next || missed[missed.length - 1] || { goalMin: TOKEN_DEFAULTS.goalMin, take: TOKEN_DEFAULTS.take };
    ts.goalMin = mref.goalMin;
    ts.take = mref.take;
    return ts;
  }
  function ruleOn(ts, day) {
    var r = { from: EPOCH_DAY, perMinutes: TOKEN_DEFAULTS.perMinutes, dailyMax: TOKEN_DEFAULTS.dailyMax };
    for (var i = 0; i < ts.rules.length; i++) if (ts.rules[i].from <= day) r = ts.rules[i];
    return r;
  }
  function missedOn(ts, day) {
    for (var i = ts.missed.length - 1; i >= 0; i--) {
      var m = ts.missed[i];
      if (m.from <= day && (m.to == null || day < m.to)) return m;
    }
    return null;
  }
  /**
   * The next familyApps.rewards.v1.tokens object for a change made today: { perMinutes, dailyMax, ticketPrice, prices,
   * missedRule (true/false), goalMin, take, starcrestTokens, dailyGoalMinutes }. Minutes-per-token and daily-max changes
   * start today; missed-day changes start tomorrow (turning it off spares today too).
   */
  function makeTokenSettings(prev, change, todayIn) {
    prev = prev && typeof prev === 'object' ? prev : {};
    change = change || {};
    var today = isDay(todayIn) ? todayIn : dayKey(now());
    var out = {};
    for (var k in prev) out[k] = prev[k];
    var rules = Array.isArray(prev.rules) ? prev.rules.filter(function (x) { return x && isDay(x.from); }).map(function (x) { return { from: x.from, perMinutes: x.perMinutes, dailyMax: x.dailyMax }; }) : [];
    var cur = ruleOn({ rules: rules }, today);
    var pm = change.perMinutes != null ? clampInt(change.perMinutes, 1, 120, cur.perMinutes) : cur.perMinutes;
    var dm = change.dailyMax != null ? clampInt(change.dailyMax, 0, 50, cur.dailyMax) : cur.dailyMax;
    if (pm !== cur.perMinutes || dm !== cur.dailyMax) {
      if (!rules.length) rules.push({ from: EPOCH_DAY, perMinutes: TOKEN_DEFAULTS.perMinutes, dailyMax: TOKEN_DEFAULTS.dailyMax });
      rules = rules.filter(function (x) { return x.from !== today; });
      rules.push({ from: today, perMinutes: pm, dailyMax: dm });
      rules.sort(function (a, b) { return a.from < b.from ? -1 : 1; });
    }
    out.rules = rules;
    var missed = (Array.isArray(prev.missed) ? prev.missed : defaultMissed()).filter(function (x) { return x && isDay(x.from); }).map(function (x) {
      return { from: x.from, to: x.to || null, goalMin: clampInt(x.goalMin, 1, 240, TOKEN_DEFAULTS.goalMin), take: clampInt(x.take, 1, 20, TOKEN_DEFAULTS.take) };
    });
    var open = null;
    for (var i = 0; i < missed.length; i++) if (missed[i].to == null) open = missed[i];
    var wantOn = change.missedRule != null ? !!change.missedRule : !!open;
    var goal = change.goalMin != null ? clampInt(change.goalMin, 1, 240, TOKEN_DEFAULTS.goalMin) : open ? open.goalMin : TOKEN_DEFAULTS.goalMin;
    var take = change.take != null ? clampInt(change.take, 1, 20, TOKEN_DEFAULTS.take) : open ? open.take : TOKEN_DEFAULTS.take;
    var tomorrow = dayAdd(today, 1);
    if (open && (!wantOn || goal !== open.goalMin || take !== open.take)) {
      if (open.from > today) missed = missed.filter(function (x) { return x !== open; }); // not started yet
      else open.to = wantOn ? tomorrow : today; // a change starts tomorrow; turning it off spares today too
      open = null;
    }
    if (wantOn && !open) missed.push({ from: tomorrow, to: null, goalMin: goal, take: take });
    out.missed = missed;
    if (change.starcrestTokens != null) out.starcrestTokens = clampInt(change.starcrestTokens, 0, 50, TOKEN_DEFAULTS.starcrestTokens);
    if (change.dailyGoalMinutes != null) out.dailyGoalMinutes = clampInt(change.dailyGoalMinutes, 10, 600, TOKEN_DEFAULTS.dailyGoalMinutes);
    if (change.ticketPrice != null) out.ticketPrice = clampInt(change.ticketPrice, 1, 100, TOKEN_DEFAULTS.ticketPrice);
    if (change.prices && typeof change.prices === 'object') {
      var pr = {};
      for (var p in change.prices) if (change.prices[p] != null) pr[String(p).slice(0, 40)] = clampInt(change.prices[p], 1, 100, TOKEN_DEFAULTS.ticketPrice);
      out.prices = pr;
    }
    out.updatedAt = iso(now());
    return out;
  }
  /**
   * A reward's price in tokens: its own price, else the ticket price (6). Until token settings exist (a wallet just
   * moved from 1.2), a reward's old Starcrest cost N counts as N x 6 (a full set's worth each); the Hub keeps those
   * as their own prices when it first saves token settings.
   */
  function priceFor(rewardId, ts) {
    ts = ts || tokenSettings();
    if (ts.prices[rewardId] != null) return ts.prices[rewardId];
    if (!ts.configured) {
      var c = settings().costs[rewardId];
      if (c != null) return Math.max(1, clampInt(c, 1, 5, 1) * (ts.starcrestTokens || ts.ticketPrice));
    }
    return ts.ticketPrice;
  }

  // ---------- token operations (familyApps.tokens.v1) ----------
  function readTokens() {
    var v = readJSON(TOK_KEY);
    var out = { v: 1, start: null, ops: {} };
    if (v && typeof v === 'object') {
      if (isDay(v.start)) out.start = v.start;
      if (v.ops && typeof v.ops === 'object') {
        for (var id in v.ops) {
          var o = v.ops[id];
          if (o && typeof o === 'object' && isFinite(Number(o.n))) out.ops[id] = o;
        }
      }
    }
    return out;
  }
  function canonTokens(tk) {
    var o = { v: 1 };
    if (tk.start) o.start = tk.start;
    o.ops = {};
    Object.keys(tk.ops || {}).sort().forEach(function (k) { o.ops[k] = tk.ops[k]; });
    return o;
  }
  function writeTokens(tk) {
    var ok = writeJSON(TOK_KEY, canonTokens(tk));
    if (ok) emit('tokens');
    return ok;
  }
  /** The first 1.3 write: tokens start today; full Starcrest sets already in the balance count as tokens (+ a note). */
  function ensureStart() {
    var tk = readTokens();
    if (tk.start) return tk;
    tk.start = dayKey(now());
    var T = balanceOf(load()).starcrests || 0;
    var per = tokenSettings().starcrestTokens;
    for (var k = 1; k <= T; k++) if (!tk.ops['tri:' + k]) tk.ops['tri:' + k] = { at: iso(now()), n: per, kind: 'starcrest', why: 'Full set #' + k };
    tk.ops['note:1.3'] = { at: iso(now()), n: 0, kind: 'note', why: T ? 'Tickets now cost tokens. Your ' + T + ' full ' + (T === 1 ? 'set is' : 'sets are') + ' worth ' + T * per + ' tokens.' : 'Tickets now cost tokens. Learning time earns tokens.' };
    writeTokens(tk);
    return tk;
  }
  /** Date the full sets in the balance (for the ledger and the day order). The bonus itself is always 3 x full sets. */
  function noteStarcrests() {
    var tk = readTokens();
    if (!tk.start) return;
    var T = balanceOf(load()).starcrests || 0;
    var ch = false;
    for (var k = 1; k <= T; k++) {
      if (!tk.ops['tri:' + k]) {
        tk.ops['tri:' + k] = { at: iso(now()), n: tokenSettings().starcrestTokens, kind: 'starcrest', why: 'Full set #' + k };
        ch = true;
      }
    }
    if (ch) writeTokens(tk);
  }
  /**
   * Everything about tokens, computed from the shared data (the same on every laptop and in the Hub):
   * { balance, raw, today:{ minutes, tokens, perMinutes, dailyMax, nextIn, capped }, start, starcrests, lines:[…] }.
   */
  function tokenState() {
    var t = now();
    var today = dayKey(t);
    maybeConvert(); // 1.5: the one-time conversion (writes only on a kid device with current data)
    var ts = tokenSettings();
    tokenSettingsCache = ts;
    var log = readTimeLog();
    var legacy = readTime();
    var tk = readTokens();
    var start = tk.start && tk.start <= today ? tk.start : today;
    var conv = conversionState(tk, load());
    var T = conv.tri; // 1.5: the Starcrest sets 1.3 credited, frozen at the conversion
    var opsBy = {};
    var excused = {};
    for (var id in tk.ops) {
      if (/^tri:\d+$/.test(id) || /^convert:/.test(id)) continue; // 1.5: the conversion is added once below
      var o = tk.ops[id];
      if (o.kind === 'excuse' || /^excuse:/.test(id)) {
        var xd = isDay(o.day) ? o.day : id.slice(7);
        if (isDay(xd)) excused[xd] = o;
        continue;
      }
      var od = dayKey(timeOf(o.at));
      if (od < start) od = start;
      if (od > today) od = today;
      (opsBy[od] = opsBy[od] || []).push({ id: id, o: o });
    }
    var triBy = {};
    for (var k = 1; k <= T; k++) {
      var op = tk.ops['tri:' + k];
      var td = op ? dayKey(timeOf(op.at)) : today;
      if (td < start) td = start;
      if (td > today) td = today;
      (triBy[td] = triBy[td] || []).push(k);
    }
    var convDay = dayKey(timeOf(conv.at));
    if (convDay < start) convDay = start;
    if (convDay > today) convDay = today;
    var bal = 0;
    var lines = [];
    var timeTokens = 0;
    var spent = 0;
    var todayInfo = null;
    var guardN = 0;
    for (var d = start; d <= today && guardN < 20000; d = dayAdd(d, 1), guardN++) {
      var c = combinedDay(log, legacy, d);
      var mins = Math.floor(c.total / 60);
      var r = ruleOn(ts, d);
      var tok = Math.min(r.dailyMax, Math.floor(mins / r.perMinutes));
      bal += tok;
      timeTokens += tok;
      if (mins > 0 || d === today) lines.push({ id: 'time:' + d, day: d, at: d + 'T23:59:59', kind: 'time', n: tok, minutes: mins, why: mins + ' min of learning' + (tok >= r.dailyMax && r.dailyMax > 0 ? ' (daily max)' : '') });
      (triBy[d] || []).forEach(function (kk) {
        bal += ts.starcrestTokens;
        lines.push({ id: 'tri:' + kk, day: d, at: (tk.ops['tri:' + kk] && tk.ops['tri:' + kk].at) || d + 'T12:00:00', kind: 'starcrest', n: ts.starcrestTokens, why: 'Full set #' + kk + ' (+' + ts.starcrestTokens + ')' });
      });
      if (d === convDay && (conv.done || conv.n > 0)) { // 1.5: one line for the one-time conversion
        bal += conv.n;
        lines.push({ id: conv.id, day: d, at: conv.at, kind: 'convert', n: conv.n, why: 'Old treasures converted \u2192 ' + conv.n + ' ' + (conv.n === 1 ? 'token' : 'tokens') });
      }
      (opsBy[d] || []).sort(function (x, y) { return timeOf(x.o.at) - timeOf(y.o.at); }).forEach(function (e) {
        var n = Math.round(Number(e.o.n) || 0);
        bal += n;
        if (n < 0 && e.o.kind === 'spend') spent += -n;
        lines.push({ id: e.id, day: d, at: e.o.at, kind: e.o.kind || 'adjust', n: n, why: String(e.o.why || ''), ref: e.o.ref || null });
      });
      var m = d > start && d < NO_MISSED_FROM ? missedOn(ts, d) : null; // the missed-day rule starts the day after tokens start; 1.5: none from NO_MISSED_FROM
      if (d === today) {
        var capped = r.dailyMax <= 0 || tok >= r.dailyMax;
        todayInfo = { day: d, minutes: mins, seconds: c.total, apps: c.apps, tokens: tok, perMinutes: r.perMinutes, dailyMax: r.dailyMax, capped: capped, nextIn: capped ? null : r.perMinutes - (mins % r.perMinutes), missedGoal: m ? m.goalMin : null, missedTake: m ? m.take : 0, atRisk: !!(m && mins < m.goalMin && !excused[d]) };
      } else if (m && mins < m.goalMin) {
        if (excused[d]) {
          lines.push({ id: 'excuse:' + d, day: d, at: d + 'T23:59:59.5', kind: 'excuse', n: 0, minutes: mins, why: 'Excused: ' + String(excused[d].why || 'a grown-up excused this day') });
        } else {
          var take = Math.min(m.take, Math.max(0, bal)); // never below 0
          bal -= take;
          lines.push({ id: 'missed:' + d, day: d, at: d + 'T23:59:59.5', kind: 'missed', n: -take, minutes: mins, why: 'Under ' + m.goalMin + ' min (' + mins + ' min)' + (take ? '' : ' \u00b7 nothing to take') });
        }
      }
    }
    lines.sort(function (x, y) { return x.day < y.day ? 1 : x.day > y.day ? -1 : timeOf(y.at) - timeOf(x.at); });
    return { balance: Math.max(0, bal), raw: bal, start: start, today: todayInfo, starcrests: T, starcrestTokens: T * ts.starcrestTokens, timeTokens: timeTokens, spent: spent, settings: ts, lines: lines, excused: excused, conversion: conv };
  }
  function tokens() {
    return tokenState();
  }
  function tokenLedger(opts) {
    opts = opts || {};
    var l = tokenState().lines;
    return opts.limit ? l.slice(0, opts.limit) : l;
  }
  /** Today: { day, apps:{ app: minutes }, seconds, minutes, tokens, perMinutes, dailyMax, nextIn, capped, balance, goal,
   *  tokensAtGoal, ticketPrice, missedRule, missedGoal, missedTake, atRisk (under the missed-day minimum today) }. */
  function timeToday() {
    var st = tokenState();
    var td = st.today;
    var apps = splitMinutes(td.apps);
    var ts = st.settings;
    return {
      day: td.day, apps: apps, seconds: td.apps, minutes: td.minutes, tokens: td.tokens, perMinutes: td.perMinutes, dailyMax: td.dailyMax, nextIn: td.nextIn, capped: td.capped, balance: st.balance,
      goal: planGoal(td.day, ts.dailyGoalMinutes), tokensAtGoal: Math.min(td.dailyMax, Math.floor(planGoal(td.day, ts.dailyGoalMinutes) / td.perMinutes)), ticketPrice: ts.ticketPrice,
      missedRule: ts.missedRule, missedGoal: td.missedGoal != null ? td.missedGoal : ts.goalMin, missedTake: td.missedTake || ts.take, atRisk: td.atRisk,
    };
  }
  /** Days from..to (inclusive, 'YYYY-MM-DD'): [{ day, apps:{ app: min }, minutes, tokens, missed, counted }]. */
  function timeRange(from, to, st) {
    st = st || tokenState();
    var ts = st.settings;
    var log = readTimeLog();
    var legacy = readTime();
    var byLine = {};
    var exc = {};
    st.lines.forEach(function (l) { if (l.kind === 'missed') byLine[l.day] = l.n; if (l.kind === 'excuse') exc[l.day] = true; });
    var out = [];
    for (var d = from, n = 0; d <= to && n < 400; d = dayAdd(d, 1), n++) {
      var c = combinedDay(log, legacy, d);
      var apps = splitMinutes(c.apps);
      var mins = Math.floor(c.total / 60);
      var r = ruleOn(ts, d);
      var counted = d >= st.start;
      out.push({ day: d, apps: apps, minutes: mins, tokens: counted ? Math.min(r.dailyMax, Math.floor(mins / r.perMinutes)) : 0, missed: byLine[d] || 0, excused: !!exc[d], counted: counted, folded: c.folded });
    }
    return out;
  }
  /** A week (Sun-Sat; 0 = this week, 1 = last week): { from, to, days:[…], minutes, tokens }. */
  function timeWeek(offset) {
    var from = dayKey(addDays(weekStart(now()), -7 * (offset || 0)));
    var days = timeRange(from, dayAdd(from, 6));
    var tot = 0;
    var tok = 0;
    days.forEach(function (d) { tot += d.minutes; tok += d.tokens; });
    return { from: from, to: dayAdd(from, 6), days: days, minutes: tot, tokens: tok };
  }
  /** The last n days, newest last. */
  function timeDays(n) {
    var today = dayKey(now());
    return timeRange(dayAdd(today, -((n || 7) - 1)), today);
  }
  /** Minutes per device for days from..to: { deviceId: { minutes, days:{ day: minutes }, at } } (+ 'other': legacy-only). */
  function timeByDevice(from, to) {
    var log = readTimeLog();
    var legacy = readTime();
    var out = {};
    var all = 0;
    var sumDev = 0;
    for (var d = from, n = 0; d <= to && n < 400; d = dayAdd(d, 1), n++) {
      var c = combinedDay(log, legacy, d);
      all += c.total;
      for (var id in log.devices) {
        var x = log.devices[id].days[d];
        if (!x) continue;
        var s = 0;
        for (var a in x) s += Number(x[a]) || 0;
        var o = out[id] || (out[id] = { seconds: 0, days: {}, at: log.devices[id].at || null });
        o.seconds += s;
        o.days[d] = Math.floor(s / 60);
        sumDev += s;
      }
    }
    for (var k in out) out[k].minutes = Math.floor(out[k].seconds / 60);
    if (all - sumDev >= 60) out.other = { seconds: all - sumDev, minutes: Math.floor((all - sumDev) / 60), days: {}, at: null };
    return out;
  }
  /** A grown-up excuses a day (sick, travel): that day's missed-day penalty does not apply. Hub request or PIN corner. */
  function excuseDay(day, reason, requestId) {
    if (!isDay(day) || day > dayKey(now())) return false;
    ensureStart();
    var tk = readTokens();
    var id = 'excuse:' + day;
    if (tk.ops[id]) return true;
    var op = { at: iso(now()), n: 0, kind: 'excuse', day: day, why: String(reason || 'Excused by a grown-up').trim().slice(0, 80) || 'Excused by a grown-up' };
    if (requestId) op.ref = 'rq:' + String(requestId).slice(0, 60);
    tk.ops[id] = op;
    return writeTokens(tk);
  }
  /** Grown-up adjustment of tokens (requestId makes it count once on every laptop). */
  function adjustTokens(amount, reason, requestId) {
    amount = Math.round(Number(amount) || 0);
    if (!amount || !String(reason || '').trim()) return false;
    var tk = ensureStart();
    tk = readTokens();
    var id = requestId ? 'rq:' + String(requestId).slice(0, 60) : 'adj:' + now().toString(36) + rid(4);
    if (tk.ops[id]) return true;
    if (amount < 0) {
      amount = -Math.min(-amount, Math.max(0, tokenState().raw));
      if (!amount) return false;
    }
    tk.ops[id] = { at: iso(now()), n: amount, kind: 'adjust', why: String(reason).slice(0, 80) };
    return writeTokens(tk);
  }

  // ---------- parent adjustments ----------
  function adjust(app, amount, reason) {
    if (app === 'tokens') return adjustTokens(amount, reason);
    if (TOKENS_ONLY) return false; // 1.5: shards are gone
    amount = Math.round(Number(amount) || 0);
    if (!isApp(app) || !amount || !String(reason || '').trim()) return false;
    return updateWallet(function (w) {
      if (amount < 0) amount = -Math.min(-amount, Math.max(0, w.totals[app].earned - w.totals[app].spent));
      if (!amount) return false;
      addEvent(w, app, 'adjust', amount, reason, 'parent');
      return true;
    });
  }
  function adjustGemcoins(amount, reason) {
    if (TOKENS_ONLY) return false; // 1.5: gemcoins are gone
    amount = Math.round(Number(amount) || 0);
    if (!amount || !String(reason || '').trim()) return false;
    return updateWallet(function (w) {
      if (amount < 0) amount = -Math.min(-amount, Math.max(0, w.totals.gemcoins.earned - w.totals.gemcoins.spent));
      if (!amount) return false;
      addEvent(w, 'family', 'gemcoin', amount, reason, 'parent');
      return true;
    });
  }

  // ---------- rewards (familyApps.rewards.v1; costs live in wallet.settings.costs) ----------
  function cleanRewards(list) {
    var out = [];
    var seen = {};
    for (var i = 0; i < (Array.isArray(list) ? list.length : 0); i++) {
      var r = list[i];
      if (!r || typeof r !== 'object') continue;
      var text = String(r.text || '').trim().slice(0, 80);
      if (!text) continue;
      var id = String(r.id || 'r' + (out.length + 1)).slice(0, 40);
      if (seen[id]) id = id + '-' + out.length;
      seen[id] = 1;
      out.push({ id: id, emoji: String(r.emoji || '🎁').slice(0, 8), text: text });
      if (out.length >= MAX_REWARDS) break;
    }
    return out;
  }
  /** The reward list with each reward's cost in Starcrests. Never writes. */
  function rewards() {
    var v = readJSON(KEYS.rewards) || {};
    var list = cleanRewards(v.rewards);
    if (!list.length) list = clone(DEFAULT_REWARDS);
    var costs = settings().costs;
    var ts = tokenSettings();
    return {
      enabled: v.enabled !== false,
      weeklyCap: clampInt(v.weeklyCap, 0, 14, 5),
      ticketPrice: ts.ticketPrice,
      list: list.map(function (r) {
        return { id: r.id, emoji: r.emoji, text: r.text, cost: clampInt(costs[r.id], 1, 5, 1), price: priceFor(r.id, ts) };
      }),
    };
  }
  /** Save the list (rewards.v1 keeps its shape; costs go to wallet.settings.costs so older code cannot drop them). */
  function saveRewards(next) {
    next = next || {};
    var old = readJSON(KEYS.rewards) || {};
    var list = cleanRewards(next.list || next.rewards);
    if (!list.length) list = clone(DEFAULT_REWARDS);
    var v = {};
    for (var k in old) v[k] = old[k];
    v.version = 1;
    v.enabled = next.enabled === undefined ? old.enabled !== false : next.enabled !== false;
    v.tokensPerTicket = clampInt(old.tokensPerTicket, 1, 10, 3);
    v.weeklyCap = clampInt(next.weeklyCap === undefined ? old.weeklyCap : next.weeklyCap, 0, 14, 5);
    v.rewards = list;
    v.updatedAt = iso(now());
    writeJSON(KEYS.rewards, v);
    emit('rewards');
    var costs = {};
    var src = next.list || next.rewards || [];
    for (var i = 0; i < src.length; i++) if (src[i] && src[i].id && src[i].cost != null) costs[String(src[i].id).slice(0, 40)] = clampInt(src[i].cost, 1, 5, 1);
    var cur = settings().costs;
    var same = JSON.stringify(cur) === JSON.stringify(costs);
    if (!same) setSettings({ costs: costs });
    var prices = null;
    for (var j = 0; j < src.length; j++) if (src[j] && src[j].id && src[j].price != null) (prices = prices || {})[String(src[j].id).slice(0, 40)] = clampInt(src[j].price, 1, 100, TOKEN_DEFAULTS.ticketPrice);
    if (prices || next.ticketPrice != null) {
      var rv = readJSON(KEYS.rewards) || {};
      rv.tokens = makeTokenSettings(rv.tokens, { prices: prices || undefined, ticketPrice: next.ticketPrice });
      writeJSON(KEYS.rewards, rv);
      emit('rewards');
    }
    return rewards();
  }

  // ---------- tickets (familyApps.tickets.v1, shared by the three apps) ----------
  function tickets() {
    var v = readJSON(KEYS.tickets);
    var list = Array.isArray(v) ? v.filter(function (t) { return t && typeof t === 'object'; }) : [];
    return list.sort(function (a, b) { return timeOf(b.earnedAt) - timeOf(a.earnedAt); });
  }
  function writeTickets(list) {
    var sorted = list.slice().sort(function (a, b) { return timeOf(b.earnedAt) - timeOf(a.earnedAt); }).slice(0, MAX_TICKETS);
    var ok = writeJSON(KEYS.tickets, sorted);
    if (ok) emit('tickets');
    return ok;
  }
  function markUsed(id) {
    var list = tickets();
    var hit = false;
    var next = list.map(function (t) {
      if (t.id !== id || t.status === 'used') return t;
      hit = true;
      var u = {};
      for (var k in t) u[k] = t[k];
      u.status = 'used';
      u.usedAt = iso(now());
      return u;
    });
    if (hit) writeTickets(next);
    return hit;
  }
  function ticketsThisWeek(list, t) {
    var from = weekStart(t);
    var to = addDays(from, 7);
    return list.filter(function (x) {
      var e = timeOf(x.earnedAt);
      return e >= from && e < to;
    }).length;
  }
  function needFor(rewardId, s) {
    var tri = clampInt(s.costs[rewardId], 1, 5, 1);
    if (s.mode === 'any') return { starcrests: tri, any: s.anyCost * tri, apps: s.appsInSet.slice() };
    var need = { starcrests: tri };
    for (var i = 0; i < s.appsInSet.length; i++) need[s.appsInSet[i]] = s.perApp[s.appsInSet[i]] * tri;
    return need;
  }
  function missingFor(need, b) {
    var miss = {};
    var short = false;
    if (need.any != null) {
      var have = 0;
      for (var j = 0; j < need.apps.length; j++) have += b[need.apps[j]] || 0;
      if (have < need.any) {
        miss.any = need.any - have;
        short = true;
      }
    } else {
      for (var a in need) {
        if (!isApp(a)) continue;
        if ((b[a] || 0) < need[a]) {
          miss[a] = need[a] - (b[a] || 0);
          short = true;
        }
      }
    }
    return short ? miss : null;
  }
  /** Can he claim this reward now? why: 'ok' | 'short' | 'cap' (weekly ticket cap) | 'off' | 'unknown'. 1.3: tokens. */
  function canClaim(rewardId) {
    if (gpMode() !== 'kid') return { ok: false, why: gpMode() === 'grownup' ? 'grownup' : 'view-only', need: { tokens: priceFor(rewardId) }, missing: {} }; // 1.4.1
    var r = rewards();
    var item = r.list.filter(function (x) { return x.id === rewardId; })[0];
    var price = item ? item.price : tokenSettings().ticketPrice;
    var need = { tokens: price };
    if (!r.enabled) return { ok: false, why: 'off', need: need, missing: {} };
    if (!item) return { ok: false, why: 'unknown', need: need, missing: {} };
    var have = tokenState().raw;
    if (have < price) return { ok: false, why: 'short', need: need, missing: { tokens: price - Math.max(0, have) }, have: Math.max(0, have) };
    if (ticketsThisWeek(tickets(), now()) >= r.weeklyCap) return { ok: false, why: 'cap', need: need, missing: {}, have: have };
    return { ok: true, why: 'ok', need: need, missing: {}, have: have };
  }
  /** Claim a reward: spends its price in tokens and adds a ticket (status 'earned'); a grown-up approves it with the PIN. */
  function claim(rewardId, app) {
    var c = canClaim(rewardId);
    if (!c.ok) return null;
    ensureStart();
    var reward = rewards().list.filter(function (x) { return x.id === rewardId; })[0];
    var t = now();
    app = isApp(app) ? app : isApp(env.app) ? env.app : 'family';
    var ticket = {
      id: app + '-' + t + '-' + Math.random().toString(36).slice(2, 7),
      app: app,
      rewardId: reward.id,
      rewardText: reward.text,
      emoji: reward.emoji,
      earnedAt: iso(t),
      status: 'earned',
      usedAt: null,
      cost: { tokens: reward.price },
    };
    if (tokenState().raw < reward.price) return null; // another tab spent first
    var tk = readTokens();
    var opId = 'spend:' + ticket.id;
    tk.ops[opId] = { at: iso(t), n: -reward.price, kind: 'spend', why: 'Reward: ' + reward.text, ref: ticket.id };
    if (!writeTokens(tk)) return null;
    if (!writeTickets([ticket].concat(tickets()))) {
      var back = readTokens();
      delete back.ops[opId]; // could not save the ticket: the tokens stay his
      writeTokens(back);
      return null;
    }
    return ticket;
  }

  // ---------- reports ----------
  function today() {
    var w = load();
    var t = readTime();
    var day = dayKey(now());
    var out = {};
    for (var i = 0; i < APPS.length; i++) {
      var a = APPS[i];
      out[a] = {
        minutes: todayMinutes(a, t),
        shards: shardsToday(w, a, day),
        gemcoins: eventsOn(w, a, day, function (e) { return e.kind === 'gemcoin' && e.amount > 0; }),
      };
    }
    return out;
  }
  function events(opts) {
    opts = opts || {};
    var list = load().events.slice().reverse();
    if (opts.app) list = list.filter(function (e) { return e.app === opts.app; });
    return list.slice(0, opts.limit || 50);
  }
  function weeklyReport(offset) {
    var from = addDays(weekStart(now()), -7 * (offset || 0));
    var to = addDays(from, 7);
    var w = load();
    var t = readTime();
    var tix = tickets();
    var out = { from: iso(from), to: iso(to), apps: {} };
    for (var i = 0; i < APPS.length; i++) out.apps[APPS[i]] = { minutes: 0, shards: 0, gemcoins: 0, tickets: 0 };
    for (var day in t.days) {
      var dt = new Date(day.replace(/-/g, '/')).getTime();
      if (dt < from || dt >= to) continue;
      for (var j = 0; j < APPS.length; j++) out.apps[APPS[j]].minutes += Math.floor((t.days[day][APPS[j]] || 0) / 60000);
    }
    for (var k = 0; k < w.events.length; k++) {
      var e = w.events[k];
      var at = timeOf(e.at);
      if (at < from || at >= to || !out.apps[e.app]) continue;
      if (SHARD_KINDS[e.kind] && e.amount > 0) out.apps[e.app].shards += e.amount;
      if (e.kind === 'gemcoin' && e.amount > 0) out.apps[e.app].gemcoins += e.amount;
    }
    for (var m = 0; m < tix.length; m++) {
      var x = tix[m];
      var et = timeOf(x.earnedAt);
      if (et >= from && et < to && out.apps[x.app]) out.apps[x.app].tickets++;
    }
    return out;
  }
  /** Has this app never earned anything (never opened since the wallet started)? */
  function isNew(app, w, t) {
    w = w || load();
    var tot = w.totals[app];
    if (tot && tot.earned > 0) return false;
    t = t || readTime();
    for (var d in t.days) if (t.days[d][app] || (t.days[d].done && t.days[d].done[app])) return false;
    return true;
  }
  /** A friendly hint for the app in the set furthest from the next full set: { app, text, isNew } (null when none). */
  function lowest(skin) {
    var w = load();
    var s = w.settings;
    var t = readTime();
    var nm = names(skin);
    for (var j = 0; j < s.appsInSet.length; j++) {
      var na = s.appsInSet[j];
      if (isNew(na, w, t)) return { app: na, text: 'New: ' + APP_INFO[na].name + '!', isNew: true };
    }
    if (s.mode === 'any') return null;
    var b = balanceOf(w);
    var best = null;
    for (var i = 0; i < s.appsInSet.length; i++) {
      var a = s.appsInSet[i];
      var per = s.perApp[a];
      if (!per) continue;
      var target = per * (b.starcrests + 1);
      var ratio = (b[a] || 0) / target;
      if ((b[a] || 0) >= target) continue;
      if (!best || ratio < best.ratio) best = { app: a, ratio: ratio };
    }
    return best ? { app: best.app, text: (nm.hint[best.app] || 'Do some ' + APP_INFO[best.app].name + ' next!'), isNew: false } : null;
  }

  // ---------- migration from each app's older local systems (once per app) ----------
  /**
   * opts: { gemcoins: unspent local gemcoins, tokens: waiting Goldbeetle tokens, owned: [catalog ids of items bought in the
   * app's old shop] }. Each part runs once per app (a flag per app in wallet.migrated); nothing is written when there is
   * nothing to move. Returns what moved.
   */
  function migrateApp(app, opts) {
    opts = opts || {};
    if (!isApp(app)) return null;
    if (gpMode() !== 'kid' || TOKENS_ONLY) return { gemcoins: 0, tokens: 0, owned: 0 }; // 1.4.1 / 1.5
    var moved = { gemcoins: 0, tokens: 0, owned: 0 };
    var gemcoins = Math.max(0, Math.round(Number(opts.gemcoins) || 0));
    var tokens = Math.max(0, Math.round(Number(opts.tokens) || 0));
    var w0 = load();
    var m0 = w0.migrated[app] || {};
    if ((gemcoins > 0 && !m0.gemcoins) || (tokens > 0 && !m0.tokens)) {
      updateWallet(function (w) {
        var m = (w.migrated[app] = Object.assign({}, w.migrated[app] || {}));
        if (gemcoins > 0 && !m.gemcoins) {
          addEvent(w, app, 'gemcoin', gemcoins, 'Gemcoins saved before the shared wallet', 'migrate');
          m.gemcoins = iso(now());
          moved.gemcoins = gemcoins;
        }
        if (tokens > 0 && !m.tokens) {
          addEvent(w, app, 'secret', tokens, 'Gold Goldbeetle tokens saved before the wallet', 'migrate');
          m.tokens = iso(now());
          moved.tokens = tokens;
        }
        return true;
      });
    }
    var owned = Array.isArray(opts.owned) ? opts.owned.filter(function (id) { return !!itemById(id); }) : [];
    if (owned.length && !m0.owned) {
      updateInventory(function (inv) {
        for (var i = 0; i < owned.length; i++) if (inv.owned.indexOf(owned[i]) < 0) {
          inv.owned.push(owned[i]);
          moved.owned++;
        }
        return true;
      });
      updateWallet(function (w) {
        w.migrated[app] = Object.assign({}, w.migrated[app] || {}, { owned: iso(now()) });
        return true;
      });
    }
    return moved;
  }
  function migrated(app) {
    return load().migrated[app] || {};
  }

  // ---------- the market: one shared catalog (cosmetic and creative only) ----------
  // Every item: { id, cat, price, emoji, image (a kit picture id or null), app (null = all apps), slot (equippables),
  // hue (Glimmer colors), name: { oldrealm, grove, classic } }. Nothing here changes learning: no hints, no skips, no time.
  var CATALOG = [
    {"id": "bg.mosswood", "cat": "background", "price": 40, "emoji": "🏞️", "image": "mosswood_16x9", "app": null, "slot": "background", "name": {"oldrealm": "Mosswood Forest", "grove": "Moss Hollow", "classic": "Green Forest"}, "portrait": "mosswood_9x16"},
    {"id": "bg.sunnymead_ranch", "cat": "background", "price": 60, "emoji": "🏞️", "image": "sunnymead_ranch_16x9", "app": null, "slot": "background", "name": {"oldrealm": "Sunnymead Ranch", "grove": "Meadow Farm", "classic": "Sunny Farm"}, "portrait": "sunnymead_ranch_9x16"},
    {"id": "bg.hillhaven", "cat": "background", "price": 80, "emoji": "🏞️", "image": "hillhaven_16x9", "app": null, "slot": "background", "name": {"oldrealm": "Hillhaven Village", "grove": "Lantern Village", "classic": "Hill Village"}, "portrait": "hillhaven_9x16"},
    {"id": "bg.mist_woods", "cat": "background", "price": 100, "emoji": "🏞️", "image": "mist_woods_16x9", "app": null, "slot": "background", "name": {"oldrealm": "Mist Woods", "grove": "Whisper Woods", "classic": "Deep Woods"}, "portrait": "mist_woods_9x16"},
    {"id": "bg.lake_lunaris", "cat": "background", "price": 120, "emoji": "🏞️", "image": "lake_lunaris_16x9", "app": null, "slot": "background", "name": {"oldrealm": "Lake Lunaris", "grove": "Mist Lake", "classic": "Blue Lake"}, "portrait": "lake_lunaris_9x16"},
    {"id": "bg.riverkins_domain", "cat": "background", "price": 150, "emoji": "🏞️", "image": "riverkins_domain_16x9", "app": null, "slot": "background", "name": {"oldrealm": "Riverkin's Domain", "grove": "Tide Halls", "classic": "Waterfall Hall"}, "portrait": "riverkins_domain_9x16"},
    {"id": "bg.stonekin_city", "cat": "background", "price": 150, "emoji": "🏞️", "image": "stonekin_city_16x9", "app": null, "slot": "background", "name": {"oldrealm": "Stonekin City", "grove": "Ember Peak", "classic": "Mountain Town"}, "portrait": "stonekin_city_9x16"},
    {"id": "bg.thorn_hall", "cat": "background", "price": 200, "emoji": "🏞️", "image": "thorn_hall_16x9", "app": null, "slot": "background", "name": {"oldrealm": "Thorn Hall", "grove": "Thorn Maze", "classic": "Leafy Temple"}, "portrait": "thorn_hall_9x16"},
    {"id": "bg.ember_hall", "cat": "background", "price": 220, "emoji": "🏞️", "image": "ember_hall_16x9", "app": null, "slot": "background", "name": {"oldrealm": "Ember Hall", "grove": "Ember Vault", "classic": "Lava Temple"}, "portrait": "ember_hall_9x16"},
    {"id": "bg.tide_hall", "cat": "background", "price": 240, "emoji": "🏞️", "image": "tide_hall_16x9", "app": null, "slot": "background", "name": {"oldrealm": "Tide Hall", "grove": "Tide Cave", "classic": "Wave Temple"}, "portrait": "tide_hall_9x16"},
    {"id": "bg.temple_of_dawn", "cat": "background", "price": 300, "emoji": "🏞️", "image": "temple_of_dawn_16x9", "app": null, "slot": "background", "name": {"oldrealm": "Temple of Dawn", "grove": "Starlit Hall", "classic": "Great Hall"}, "portrait": "temple_of_dawn_9x16"},
    {"id": "bg.moon_hall", "cat": "background", "price": 320, "emoji": "🏞️", "image": "moon_hall_16x9", "app": null, "slot": "background", "name": {"oldrealm": "Moon Hall", "grove": "Moon Crypt", "classic": "Night Temple"}, "portrait": "moon_hall_9x16"},
    {"id": "bg.sun_hall", "cat": "background", "price": 340, "emoji": "🏞️", "image": "sun_hall_16x9", "app": null, "slot": "background", "name": {"oldrealm": "Sun Hall", "grove": "Sun Dune", "classic": "Desert Temple"}, "portrait": "sun_hall_9x16"},
    {"id": "bg.nightbeast_castle", "cat": "background", "price": 600, "emoji": "🏞️", "image": "nightbeast_castle_16x9", "app": null, "slot": "background", "name": {"oldrealm": "Nightbeast's Castle", "grove": "Storm Keep", "classic": "Storm Castle"}, "portrait": "nightbeast_castle_9x16"},
    {"id": "buddy.fernlyn", "cat": "buddy", "price": 50, "emoji": "🌿", "image": "fernlyn_bust_happy", "app": null, "slot": "buddy", "name": {"oldrealm": "Fernlyn", "grove": "Fern Sprite", "classic": "Forest Friend"}},
    {"id": "buddy.cloverly", "cat": "buddy", "price": 80, "emoji": "🐴", "image": "cloverly_bust", "app": null, "slot": "buddy", "name": {"oldrealm": "Cloverly", "grove": "Meadow Friend", "classic": "Farm Friend"}},
    {"id": "buddy.boulderon", "cat": "buddy", "price": 150, "emoji": "🪨", "image": "boulderon_bust", "app": null, "slot": "buddy", "name": {"oldrealm": "Boulderon", "grove": "Stone Giant", "classic": "Mountain Friend"}},
    {"id": "buddy.marinelle", "cat": "buddy", "price": 150, "emoji": "🐟", "image": "marinelle_bust", "app": null, "slot": "buddy", "name": {"oldrealm": "Marinelle", "grove": "River Sprite", "classic": "Lake Friend"}},
    {"id": "buddy.vespera", "cat": "buddy", "price": 250, "emoji": "🛡️", "image": "vespera_bust", "app": null, "slot": "buddy", "name": {"oldrealm": "Vespera", "grove": "Shadow Keeper", "classic": "Brave Guard"}},
    {"id": "buddy.hootwise", "cat": "buddy", "price": 350, "emoji": "🦉", "image": "hootwise_greywing", "app": null, "slot": "buddy", "name": {"oldrealm": "Hootwise Greywing", "grove": "Wise Owl", "classic": "Wise Owl"}},
    {"id": "glimmer.blue", "cat": "glimmer", "price": 0, "emoji": "🔵", "image": null, "app": null, "slot": "glimmerColor", "name": {"oldrealm": "Glimmer: Blue Glow", "grove": "Glim: Blue Glow", "classic": "Blue Glow"}, "hue": 205, "free": true},
    {"id": "glimmer.pink", "cat": "glimmer", "price": 30, "emoji": "🩷", "image": null, "app": null, "slot": "glimmerColor", "name": {"oldrealm": "Glimmer: Pink Glow", "grove": "Glim: Pink Glow", "classic": "Pink Glow"}, "hue": 320},
    {"id": "glimmer.green", "cat": "glimmer", "price": 40, "emoji": "🟢", "image": null, "app": null, "slot": "glimmerColor", "name": {"oldrealm": "Glimmer: Green Glow", "grove": "Glim: Green Glow", "classic": "Green Glow"}, "hue": 125},
    {"id": "glimmer.teal", "cat": "glimmer", "price": 45, "emoji": "🩵", "image": null, "app": null, "slot": "glimmerColor", "name": {"oldrealm": "Glimmer: Sea Glow", "grove": "Glim: Sea Glow", "classic": "Sea Glow"}, "hue": 175},
    {"id": "glimmer.purple", "cat": "glimmer", "price": 50, "emoji": "🟣", "image": null, "app": null, "slot": "glimmerColor", "name": {"oldrealm": "Glimmer: Purple Glow", "grove": "Glim: Purple Glow", "classic": "Purple Glow"}, "hue": 275},
    {"id": "glimmer.gold", "cat": "glimmer", "price": 60, "emoji": "🟡", "image": null, "app": null, "slot": "glimmerColor", "name": {"oldrealm": "Glimmer: Gold Glow", "grove": "Glim: Gold Glow", "classic": "Gold Glow"}, "hue": 45},
    {"id": "glimmer.red", "cat": "glimmer", "price": 80, "emoji": "🔴", "image": null, "app": null, "slot": "glimmerColor", "name": {"oldrealm": "Glimmer: Ember Glow", "grove": "Glim: Ember Glow", "classic": "Ember Glow"}, "hue": 0},
    {"id": "trophy.bottle", "cat": "trophy", "price": 40, "emoji": "🍶", "image": "bottle", "app": null, "slot": null, "name": {"oldrealm": "Empty Bottle", "grove": "Glass Bottle", "classic": "Glass Bottle"}},
    {"id": "trophy.reedpipe_fairy", "cat": "trophy", "price": 60, "emoji": "🎶", "image": "reedpipe_fairy", "app": null, "slot": null, "name": {"oldrealm": "Fairy Reedpipe", "grove": "Little Flute", "classic": "Little Flute"}},
    {"id": "trophy.map", "cat": "trophy", "price": 70, "emoji": "🗺️", "image": "dungeon_map", "app": null, "slot": null, "name": {"oldrealm": "Dungeon Map", "grove": "Old Map", "classic": "Old Map"}},
    {"id": "trophy.compass", "cat": "trophy", "price": 70, "emoji": "🧭", "image": "compass", "app": null, "slot": null, "name": {"oldrealm": "Compass", "grove": "Star Compass", "classic": "Compass"}},
    {"id": "trophy.key_boss", "cat": "trophy", "price": 120, "emoji": "🗝️", "image": "key_boss", "app": null, "slot": null, "name": {"oldrealm": "Boss Key", "grove": "Big Key", "classic": "Big Key"}},
    {"id": "trophy.emerald", "cat": "trophy", "price": 180, "emoji": "💚", "image": "stone_mosswood_emerald", "app": null, "slot": null, "name": {"oldrealm": "Mosswood Emerald (replica)", "grove": "Green Star Stone", "classic": "Green Gem"}},
    {"id": "trophy.ruby", "cat": "trophy", "price": 180, "emoji": "❤️", "image": "stone_stonekin_ruby", "app": null, "slot": null, "name": {"oldrealm": "Stonekin Ruby (replica)", "grove": "Red Star Stone", "classic": "Red Gem"}},
    {"id": "trophy.sapphire", "cat": "trophy", "price": 180, "emoji": "💙", "image": "stone_riverkin_sapphire", "app": null, "slot": null, "name": {"oldrealm": "Riverkin Sapphire (replica)", "grove": "Blue Star Stone", "classic": "Blue Gem"}},
    {"id": "trophy.med_forest", "cat": "trophy", "price": 200, "emoji": "🏅", "image": "medallion_forest", "app": null, "slot": null, "name": {"oldrealm": "Forest Medallion (replica)", "grove": "Thorn Seal", "classic": "Leaf Medal"}},
    {"id": "trophy.med_fire", "cat": "trophy", "price": 220, "emoji": "🏅", "image": "medallion_fire", "app": null, "slot": null, "name": {"oldrealm": "Fire Medallion (replica)", "grove": "Ember Seal", "classic": "Flame Medal"}},
    {"id": "trophy.med_water", "cat": "trophy", "price": 240, "emoji": "🏅", "image": "medallion_water", "app": null, "slot": null, "name": {"oldrealm": "Water Medallion (replica)", "grove": "Tide Seal", "classic": "Wave Medal"}},
    {"id": "trophy.heart", "cat": "trophy", "price": 250, "emoji": "💗", "image": "heart_gem", "app": null, "slot": null, "name": {"oldrealm": "Heart Gem", "grove": "Heart Crystal", "classic": "Big Heart"}},
    {"id": "trophy.med_shadow", "cat": "trophy", "price": 280, "emoji": "🏅", "image": "medallion_shadow", "app": null, "slot": null, "name": {"oldrealm": "Shadow Medallion (replica)", "grove": "Moon Seal", "classic": "Night Medal"}},
    {"id": "trophy.med_spirit", "cat": "trophy", "price": 300, "emoji": "🏅", "image": "medallion_spirit", "app": null, "slot": null, "name": {"oldrealm": "Spirit Medallion (replica)", "grove": "Sun Seal", "classic": "Sun Medal"}},
    {"id": "trophy.med_light", "cat": "trophy", "price": 400, "emoji": "🏅", "image": "medallion_light", "app": null, "slot": null, "name": {"oldrealm": "Light Medallion (replica)", "grove": "Light Seal", "classic": "Light Medal"}},
    {"id": "trophy.reedpipe_time", "cat": "trophy", "price": 500, "emoji": "🎵", "image": "reedpipe_time", "app": null, "slot": null, "name": {"oldrealm": "Reedpipe of Dawn", "grove": "Silver Flute", "classic": "Silver Flute"}},
    {"id": "trophy.gold_gemcoin", "cat": "trophy", "price": 1000, "emoji": "🏆", "image": "gemcoin_gold", "app": null, "slot": null, "name": {"oldrealm": "Golden Gemcoin Statue", "grove": "Golden Gem Statue", "classic": "Golden Gem Statue"}},
    {"id": "music.forest", "cat": "music", "price": 50, "emoji": "🎵", "image": null, "app": null, "slot": "music", "name": {"oldrealm": "Forest Romp", "grove": "Forest Romp", "classic": "Forest Romp"}, "track": "forest"},
    {"id": "music.ranch", "cat": "music", "price": 60, "emoji": "🎵", "image": null, "app": null, "slot": "music", "name": {"oldrealm": "Meadow Fence Reel", "grove": "Meadow Fence Reel", "classic": "Meadow Fence Reel"}, "track": "ranch"},
    {"id": "music.village", "cat": "music", "price": 80, "emoji": "🎵", "image": null, "app": null, "slot": "music", "name": {"oldrealm": "Lantern Square Waltz", "grove": "Lantern Square Waltz", "classic": "Lantern Square Waltz"}, "track": "village"},
    {"id": "music.field", "cat": "music", "price": 90, "emoji": "🎵", "image": null, "app": null, "slot": "music", "name": {"oldrealm": "Open Field", "grove": "Open Field", "classic": "Open Field"}, "track": "field"},
    {"id": "music.water", "cat": "music", "price": 120, "emoji": "🎵", "image": null, "app": null, "slot": "music", "name": {"oldrealm": "Still Lake Halls", "grove": "Still Lake Halls", "classic": "Still Lake Halls"}, "track": "water"},
    {"id": "music.fire", "cat": "music", "price": 120, "emoji": "🎵", "image": null, "app": null, "slot": "music", "name": {"oldrealm": "Ember Forge", "grove": "Ember Forge", "classic": "Ember Forge"}, "track": "fire"},
    {"id": "music.spirit", "cat": "music", "price": 150, "emoji": "🎵", "image": null, "app": null, "slot": "music", "name": {"oldrealm": "Sandstone Mirage", "grove": "Sandstone Mirage", "classic": "Sandstone Mirage"}, "track": "spirit"},
    {"id": "music.shadow", "cat": "music", "price": 150, "emoji": "🎵", "image": null, "app": null, "slot": "music", "name": {"oldrealm": "Lantern in the Dark", "grove": "Lantern in the Dark", "classic": "Lantern in the Dark"}, "track": "shadow"},
    {"id": "music.victory", "cat": "music", "price": 200, "emoji": "🎵", "image": null, "app": null, "slot": "music", "name": {"oldrealm": "Bright Return", "grove": "Bright Return", "classic": "Bright Return"}, "track": "victory"},
    {"id": "music.boss", "cat": "music", "price": 250, "emoji": "🎵", "image": null, "app": null, "slot": "music", "name": {"oldrealm": "Guardian Clash", "grove": "Guardian Clash", "classic": "Guardian Clash"}, "track": "boss"},
    {"id": "title.mosswood_kid", "cat": "title", "price": 30, "emoji": "🏷️", "image": null, "app": null, "slot": "title", "name": {"oldrealm": "Mosswood Kid", "grove": "Moss Kid", "classic": "Rookie"}},
    {"id": "title.fairy_friend", "cat": "title", "price": 40, "emoji": "🏷️", "image": null, "app": null, "slot": "title", "name": {"oldrealm": "Fairy Friend", "grove": "Glim's Friend", "classic": "Helper Friend"}},
    {"id": "title.gemcoin_ranger", "cat": "title", "price": 50, "emoji": "🏷️", "image": null, "app": null, "slot": "title", "name": {"oldrealm": "Gemcoin Ranger", "grove": "Gem Ranger", "classic": "Gem Ranger"}},
    {"id": "title.puzzle_sage", "cat": "title", "price": 120, "emoji": "🏷️", "image": null, "app": null, "slot": "title", "name": {"oldrealm": "Puzzle Sage", "grove": "Puzzle Sage", "classic": "Puzzle Sage"}},
    {"id": "title.temple_explorer", "cat": "title", "price": 150, "emoji": "🏷️", "image": null, "app": null, "slot": "title", "name": {"oldrealm": "Temple Explorer", "grove": "Vault Explorer", "classic": "Explorer"}},
    {"id": "title.song_keeper", "cat": "title", "price": 200, "emoji": "🏷️", "image": null, "app": null, "slot": "title", "name": {"oldrealm": "Song Keeper", "grove": "Song Keeper", "classic": "Song Keeper"}},
    {"id": "title.hero_of_time", "cat": "title", "price": 500, "emoji": "🏷️", "image": null, "app": null, "slot": "title", "name": {"oldrealm": "Hero of The Trail", "grove": "Hero of the Grove", "classic": "Hero of the Day"}},
    {"id": "title.starcrest_keeper", "cat": "title", "price": 800, "emoji": "🏷️", "image": null, "app": null, "slot": "title", "name": {"oldrealm": "Keeper of the Starcrest", "grove": "Keeper of the Star Crown", "classic": "Grand Champion"}},
    {"id": "maker.heroes_stonekin", "cat": "maker", "price": 150, "emoji": "🦸", "image": "boulderon_bust", "app": "code", "slot": null, "name": {"oldrealm": "Stonekin Heroes pack", "grove": "Stone Heroes pack", "classic": "Mountain Heroes pack"}},
    {"id": "maker.enemies_forest", "cat": "maker", "price": 150, "emoji": "👾", "image": "elderwood_tree_face", "app": "code", "slot": null, "name": {"oldrealm": "Forest Critters pack", "grove": "Thorn Critters pack", "classic": "Forest Critters pack"}},
    {"id": "maker.world_lake", "cat": "maker", "price": 200, "emoji": "🌊", "image": "lake_lunaris_16x9", "app": "code", "slot": null, "name": {"oldrealm": "Lake Lunaris world", "grove": "Mist Lake world", "classic": "Lake world"}},
    {"id": "maker.world_fire", "cat": "maker", "price": 250, "emoji": "🌋", "image": "ember_hall_16x9", "app": "code", "slot": null, "name": {"oldrealm": "Ember Hall world", "grove": "Ember Vault world", "classic": "Lava world"}},
    {"id": "maker.boss_emberjaw", "cat": "maker", "price": 300, "emoji": "🐉", "image": "boss_king_emberjaw_battle", "app": "code", "slot": null, "name": {"oldrealm": "King Emberjaw boss", "grove": "Ember Shade boss", "classic": "Rock Dragon boss"}},
    {"id": "maker.boss_cinderwyrm", "cat": "maker", "price": 400, "emoji": "🔥", "image": "boss_cinderwyrm_battle", "app": "code", "slot": null, "name": {"oldrealm": "Cinderwyrm boss", "grove": "Ember Shade boss II", "classic": "Fire Dragon boss"}},
    {"id": "partner.fernlyn", "cat": "partner", "price": 120, "emoji": "🌿", "image": "fernlyn_bust_curious", "app": "language", "slot": null, "name": {"oldrealm": "Chat with Fernlyn in the forest", "grove": "Chat with the Fern Sprite", "classic": "Forest friend chat"}},
    {"id": "partner.cloverly", "cat": "partner", "price": 150, "emoji": "🐴", "image": "cloverly_bust", "app": "language", "slot": null, "name": {"oldrealm": "Chat with Cloverly at the ranch", "grove": "Chat with the Meadow Friend", "classic": "Farm friend chat"}},
    {"id": "partner.vespera", "cat": "partner", "price": 200, "emoji": "🛡️", "image": "vespera_bust", "app": "language", "slot": null, "name": {"oldrealm": "Chat with Vespera in Hillhaven", "grove": "Chat with the Shadow Keeper", "classic": "Village guard chat"}},
    {"id": "partner.marinelle", "cat": "partner", "price": 200, "emoji": "🐟", "image": "marinelle_bust", "app": "language", "slot": null, "name": {"oldrealm": "Chat with Marinelle at Riverkin's Domain", "grove": "Chat with the River Sprite", "classic": "Lake friend chat"}},
    {"id": "partner.boulderon", "cat": "partner", "price": 200, "emoji": "🪨", "image": "boulderon_bust", "app": "language", "slot": null, "name": {"oldrealm": "Chat with Boulderon on the mountain", "grove": "Chat with the Stone Giant", "classic": "Mountain friend chat"}},
    {"id": "partner.auralis", "cat": "partner", "price": 300, "emoji": "👑", "image": "auralis_bust", "app": "language", "slot": null, "name": {"oldrealm": "Chat with Princess Auralis at the castle", "grove": "Chat with the Star Princess", "classic": "Castle chat"}},
    {"id": "math.arena_forest", "cat": "arena", "price": 150, "emoji": "🌲", "image": "thorn_hall_16x9", "app": "math", "slot": "math.arena", "name": {"oldrealm": "Thorn Hall arena", "grove": "Thorn Maze arena", "classic": "Leafy arena"}},
    {"id": "math.arena_water", "cat": "arena", "price": 250, "emoji": "🌊", "image": "tide_hall_16x9", "app": "math", "slot": "math.arena", "name": {"oldrealm": "Tide Hall arena", "grove": "Tide Cave arena", "classic": "Wave arena"}},
    {"id": "math.arena_spirit", "cat": "arena", "price": 300, "emoji": "🏜️", "image": "sun_hall_16x9", "app": "math", "slot": "math.arena", "name": {"oldrealm": "Sun Hall arena", "grove": "Sun Dune arena", "classic": "Desert arena"}},
    {"id": "math.arena_castle", "cat": "arena", "price": 450, "emoji": "🏰", "image": "nightbeast_castle_16x9", "app": "math", "slot": "math.arena", "name": {"oldrealm": "Nightbeast's Castle arena", "grove": "Storm Keep arena", "classic": "Storm arena"}},
  ];
  var CATS = {
    background: { oldrealm: 'Home backgrounds', grove: 'Home backgrounds', classic: 'Backgrounds' },
    buddy: { oldrealm: 'Buddies', grove: 'Buddies', classic: 'Buddies' },
    glimmer: { oldrealm: 'Glimmer colors', grove: 'Glim colors', classic: 'Helper colors' },
    trophy: { oldrealm: "Hero's Room trophies", grove: 'Treehouse treasures', classic: 'Trophies' },
    music: { oldrealm: 'Music', grove: 'Music', classic: 'Music' },
    title: { oldrealm: 'Titles', grove: 'Titles', classic: 'Titles' },
    maker: { oldrealm: 'Maker packs', grove: 'Maker packs', classic: 'Maker packs' },
    partner: { oldrealm: 'Conversation partners', grove: 'Conversation partners', classic: 'Conversation partners' },
    arena: { oldrealm: 'Arena & guardian skins', grove: 'Arena skins', classic: 'Arena skins' },
    legacy: { oldrealm: 'Outfits', grove: 'Outfits', classic: 'Outfits' },
  };
  var COSMETIC_CATS = Object.keys(CATS);
  var registered = [];
  function allItems() {
    return CATALOG.concat(registered);
  }
  function itemById(id) {
    var list = allItems();
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  }
  /** An app adds its own older shop items (priced in shared gemcoins). Ids should start with the app id ("math."). */
  function registerItems(items) {
    for (var i = 0; i < (items || []).length; i++) {
      var it = items[i];
      if (!it || !it.id || itemById(it.id) || COSMETIC_CATS.indexOf(it.cat) < 0) continue;
      registered.push({
        id: String(it.id),
        cat: it.cat,
        price: clampInt(it.price, 0, 1000, 100),
        emoji: it.emoji || '🎁',
        image: it.image || null,
        app: isApp(it.app) ? it.app : null,
        slot: it.slot || null,
        hue: it.hue == null ? null : Number(it.hue),
        color: it.color || null,
        free: !!it.free,
        name: typeof it.name === 'string' ? { oldrealm: it.name, grove: it.plain || it.name, classic: it.plain || it.name } : it.name || {},
      });
    }
  }
  function weekIndex(t) {
    return Math.round((weekStart(t) - new Date(2026, 0, 4).getTime()) / (7 * 864e5)); // weeks since Sun Jan 4 2026
  }
  /** This week's new item: the same for every app (shared items only), rotating every Sunday. */
  function weeklyItem() {
    var pool = CATALOG.filter(function (it) { return !it.app && it.price >= 80; });
    if (!pool.length) return null;
    var n = weekIndex(now());
    return pool[((n % pool.length) + pool.length) % pool.length];
  }
  function catalog(app) {
    var wk = weeklyItem();
    return allItems()
      .filter(function (it) { return !it.app || it.app === app; })
      .map(function (it) {
        var o = {};
        for (var k in it) o[k] = it[k];
        o.weekly = !!wk && wk.id === it.id;
        return o;
      });
  }
  function itemName(item, skin) {
    if (!item) return '';
    var n = item.name || {};
    return n[skin] || n.oldrealm || item.id;
  }
  function catName(cat, skin) {
    var c = CATS[cat] || {};
    return c[skin] || c.oldrealm || cat;
  }

  // ---------- inventory (familyApps.inventory.v1) ----------
  var SLOTS = ['background', 'buddy', 'glimmerColor', 'music', 'title'];
  function normInventory(v) {
    v = v && typeof v === 'object' ? v : {};
    var out = {};
    for (var k in v) out[k] = v[k];
    out.owned = Array.isArray(v.owned) ? v.owned.filter(function (x) { return typeof x === 'string'; }) : [];
    var eq = v.equipped && typeof v.equipped === 'object' ? v.equipped : {};
    out.equipped = {};
    for (var e in eq) out.equipped[e] = typeof eq[e] === 'string' ? eq[e] : null;
    for (var i = 0; i < SLOTS.length; i++) if (!(SLOTS[i] in out.equipped)) out.equipped[SLOTS[i]] = null;
    out.goal = typeof v.goal === 'string' ? v.goal : null;
    out.updatedAt = v.updatedAt || null;
    return out;
  }
  function inventory() {
    return normInventory(readJSON(KEYS.inventory));
  }
  function updateInventory(mutate) {
    var inv = inventory();
    var res = mutate(inv);
    if (res === false) return false;
    inv.updatedAt = iso(now());
    if (!writeJSON(KEYS.inventory, inv)) return false;
    emit('inventory');
    return res === undefined ? true : res;
  }
  function owns(id) {
    var it = itemById(id);
    return !!it && (it.free || it.price === 0 || inventory().owned.indexOf(id) >= 0);
  }
  /** Buy an item with shared gemcoins. why: 'ok' | 'owned' | 'short' | 'unknown'. */
  function buy(id) {
    if (gpMode() !== 'kid') return { ok: false, why: gpMode() === 'grownup' ? 'grownup' : 'view-only' }; // 1.4.1: his gemcoins, his Market
    if (TOKENS_ONLY) return { ok: false, why: 'closed' }; // 1.5: the Market is closed
    var it = itemById(id);
    if (!it) return { ok: false, why: 'unknown' };
    if (owns(id)) return { ok: false, why: 'owned' };
    var paid = updateWallet(function (w) {
      if (balanceOf(w).gemcoins < it.price) return false;
      if (it.price > 0) addEvent(w, 'family', 'buy', -it.price, 'Bought: ' + itemName(it, 'oldrealm'), 'market', it.id);
      return true;
    });
    if (!paid) return { ok: false, why: 'short' };
    var ok = updateInventory(function (inv) {
      if (inv.owned.indexOf(id) < 0) inv.owned.push(id);
      if (inv.goal === id) inv.goal = null;
      return true;
    });
    if (!ok) {
      updateWallet(function (w) {
        addEvent(w, 'family', 'gemcoin', it.price, 'Refund: the item could not be saved', 'refund', it.id);
        return true;
      });
      return { ok: false, why: 'unknown' };
    }
    return { ok: true, why: 'ok' };
  }
  function equip(slot, id) {
    if (gpMode() !== 'kid' || TOKENS_ONLY) return false; // 1.4.1 / 1.5
    if (id != null) {
      var it = itemById(id);
      if (!it || it.slot !== slot || !owns(id)) return false;
    }
    return updateInventory(function (inv) {
      if (inv.equipped[slot] === (id || null)) return false;
      inv.equipped[slot] = id || null;
      return true;
    });
  }
  function setGoal(id) {
    if (gpMode() !== 'kid' || TOKENS_ONLY) return false; // 1.4.1 / 1.5
    if (id != null && (!itemById(id) || owns(id))) return false;
    return updateInventory(function (inv) {
      if (inv.goal === (id || null)) return false;
      inv.goal = id || null;
      return true;
    });
  }
  function equippedItems() {
    var eq = inventory().equipped;
    var out = {};
    for (var k in eq) out[k] = eq[k] ? itemById(eq[k]) : null;
    return out;
  }
  /** An unowned item he can afford now: the goal first, then this week's item, then the dearest affordable one. */
  function affordable(app) {
    var r = balance().gemcoins;
    var inv = inventory();
    var can = function (it) {
      return it && (!it.app || it.app === app) && !owns(it.id) && it.price > 0 && it.price <= r;
    };
    var goal = inv.goal ? itemById(inv.goal) : null;
    if (can(goal)) return goal;
    var wk = weeklyItem();
    if (can(wk)) return wk;
    var best = null;
    var list = allItems();
    for (var i = 0; i < list.length; i++) if (can(list[i]) && (!best || list[i].price > best.price)) best = list[i];
    return best;
  }
  function goalProgress() {
    var inv = inventory();
    var it = inv.goal ? itemById(inv.goal) : null;
    if (!it) return null;
    var have = Math.min(balance().gemcoins, it.price);
    return { item: it, have: have, price: it.price, pct: it.price ? Math.round((100 * have) / it.price) : 100 };
  }

  // ---------- words per look ----------
  var NAMES = {
    oldrealm: {
      starcrest: 'Starcrest', starcrests: 'Starcrests', shard: { math: 'Wisdom', language: 'Courage', code: 'Power', music: 'Song', grammar: 'Scroll', security: 'Shield' },
      gemcoin: 'gemcoin', gemcoins: 'gemcoins', market: 'Oldrealm Market', room: "Hero's Room", wallet: 'Treasure Wallet',
      secrets: 'House of Goldbeetle', goal: 'Saving for', claim: 'Claim a reward', ticket: 'Reward Ticket',
      showGrownUp: 'Show a grown-up!', affordable: 'You can afford',
      hint: { math: 'Earn some Wisdom in Math Arena next!', language: 'Earn some Courage in Language Quest next!', code: 'Earn some Power in Code Quest next!', music: 'Earn a Song in Music Quest next!', grammar: 'Earn a Scroll in Grammar & Spelling Quest next!', security: 'Earn a Shield in Security Quest next!' },
    },
    grove: {
      starcrest: 'Star Crown', starcrests: 'Star Crowns', shard: { math: 'Wisdom', language: 'Courage', code: 'Power', music: 'Song', grammar: 'Scroll', security: 'Shield' },
      gemcoin: 'gem', gemcoins: 'gems', market: 'Grove Market', room: 'Treehouse', wallet: 'Treasure Pouch',
      secrets: 'The Beetle Burrow', goal: 'Saving for', claim: 'Claim a reward', ticket: 'Reward Ticket',
      showGrownUp: 'Show a grown-up!', affordable: 'You can afford',
      hint: { math: 'Grow some Wisdom in Math Arena next!', language: 'Grow some Courage in Language Quest next!', code: 'Grow some Power in Code Quest next!', music: 'Grow a Song in Music Quest next!', grammar: 'Grow a Scroll in Grammar & Spelling Quest next!', security: 'Grow a Shield in Security Quest next!' },
    },
    classic: {
      starcrest: 'Trophy', starcrests: 'Trophies', shard: { math: 'Math', language: 'Language', code: 'Code', music: 'Music', grammar: 'Grammar', security: 'Security' },
      gemcoin: 'gem', gemcoins: 'gems', market: 'Market', room: 'Trophy Room', wallet: 'Treasure Wallet',
      secrets: 'The Star Vault', goal: 'Saving for', claim: 'Claim a reward', ticket: 'Reward Ticket',
      showGrownUp: 'Show a grown-up!', affordable: 'You can afford',
      hint: { math: 'Do some Math Arena next!', language: 'Do some Language Quest next!', code: 'Do some Code Quest next!', music: 'Do some Music Quest next!', grammar: 'Do some Grammar & Spelling Quest next!', security: 'Do some Security Quest next!' },
    },
  };
  function names(skin) {
    return NAMES[skin] || NAMES.oldrealm;
  }

  // =================================================================================================================
  // 1.5: THE ONE-TIME CONVERSION OF HIS SAVED TREASURES, AND THE TODAY PLAN
  // =================================================================================================================
  var CONVERT_ID = 'convert:1.5';
  var tokenSettingsCache = null;
  var convSeenAt = null; // when this page first looked (a sync pull after this makes the data current)
  var converting = false;
  /** What his saved treasures are worth: { n, shards, gemcoins, refund, tri }. n = floor((25 x shards + gemcoins + refund) / 50).
   *  With `cutoff` (ms): as they stood then (ledger events after it are taken back out; items bought after it are not refunded). */
  function computeConversion(w, cutoff) {
    var st = w.settings;
    var later = {}, laterGemcoins = 0, boughtLater = {};
    if (cutoff != null) {
      for (var e0 = 0; e0 < w.events.length; e0++) {
        var ev = w.events[e0];
        if (!ev || timeOf(ev.at) < cutoff) continue; // at the cutoff ms or later: after the conversion
        var am = Math.round(Number(ev.amount) || 0);
        if (ev.kind === 'gemcoin' || ev.kind === 'buy') { laterGemcoins += am; if (ev.kind === 'buy' && ev.ref) boughtLater[ev.ref] = 1; }
        else if (looksLikeApp(ev.app)) later[ev.app] = (later[ev.app] || 0) + am;
      }
    }
    var bal = {};
    for (var k0 in w.totals) {
      if (k0 === 'gemcoins' || !looksLikeApp(k0) || !w.totals[k0]) continue;
      bal[k0] = Math.max(0, (Number(w.totals[k0].earned) || 0) - (Number(w.totals[k0].spent) || 0) - (later[k0] || 0));
    }
    var b = { gemcoins: Math.max(0, (Number(w.totals.gemcoins.earned) || 0) - (Number(w.totals.gemcoins.spent) || 0) - laterGemcoins) };
    for (var a0 in bal) b[a0] = bal[a0];
    var T = starcrestsIn(b, st) || 0;
    var S = 0;
    for (var k in bal) S += bal[k];
    var used = 0; // the shards inside the full sets 1.3 already credited as tokens
    if (st.mode === 'any') used = T * st.anyCost;
    else for (var i = 0; i < st.appsInSet.length; i++) used += T * (st.perApp[st.appsInSet[i]] || 0);
    S = Math.max(0, S - used);
    var R = Math.max(0, b.gemcoins || 0);
    var refund = 0; // cosmetics he owns disappear: their catalog price comes back as gemcoins first
    var inv = inventory();
    for (var j = 0; j < inv.owned.length; j++) {
      if (boughtLater[inv.owned[j]]) continue;
      for (var c = 0; c < CATALOG.length; c++) if (CATALOG[c].id === inv.owned[j] && !CATALOG[c].free && CATALOG[c].price > 0) { refund += CATALOG[c].price; break; }
    }
    return { n: Math.floor((25 * S + R + refund) / 50), shards: S, gemcoins: R, refund: refund, tri: T };
  }
  function conversionState(tk, w) {
    var op = tk.ops[CONVERT_ID];
    if (op && typeof op === 'object' && isFinite(Number(op.n))) {
      var r = { done: true, virtual: false, id: CONVERT_ID, n: Math.max(0, Math.round(Number(op.n))), shards: op.shards || 0, gemcoins: op.gemcoins || 0, refund: op.refund || 0, tri: Math.max(0, Math.round(Number(op.tri) || 0)), at: op.at };
      // treasures from before the conversion that reached this laptop later (another laptop that was offline): count them
      // too, the same way on every laptop (the larger of what the op stored and what the merged data shows at its time)
      var cut = computeConversion(w, timeOf(op.at));
      var per = tokenSettingsCache ? tokenSettingsCache.starcrestTokens : TOKEN_DEFAULTS.starcrestTokens;
      if (cut.tri * per + cut.n > r.tri * per + r.n) { r.n = cut.n; r.tri = cut.tri; r.shards = cut.shards; r.gemcoins = cut.gemcoins; r.refund = cut.refund; r.grown = true; }
      return r;
    }
    var c = computeConversion(w);
    return { done: false, virtual: true, id: CONVERT_ID, n: c.n, shards: c.shards, gemcoins: c.gemcoins, refund: c.refund, tri: c.tri, at: iso(now()) };
  }
  /** Write the conversion once: a kid device (or one without family sync) whose data is current; never a grown-up device. */
  function maybeConvert() {
    if (converting) return false;
    if (convSeenAt == null) convSeenAt = now();
    var tk0 = readTokens();
    if (tk0.ops[CONVERT_ID]) return false;
    if (deviceRole() === 'grownup' || gpMode() !== 'kid') return false;
    var cfg = readJSON(SYNC_CFG);
    if (cfg && cfg.role) {
      var FSm = env.sync || (root && root.FamilySync);
      var stt = null;
      try { stt = FSm && typeof FSm.status === 'function' ? FSm.status() : null; } catch (e) {}
      if (!stt || !stt.lastSyncAt || timeOf(stt.lastSyncAt) < convSeenAt) return false; // wait for a pull in this page
    }
    var c = computeConversion(load());
    if (c.n <= 0 && c.tri <= 0) return false; // nothing to convert (yet)
    converting = true;
    try {
      ensureStart();
      var tk = readTokens();
      if (tk.ops[CONVERT_ID]) return false;
      tk.ops[CONVERT_ID] = { at: iso(now()), n: c.n, kind: 'convert', why: 'Old treasures converted \u2192 ' + c.n + ' ' + (c.n === 1 ? 'token' : 'tokens'), shards: c.shards, gemcoins: c.gemcoins, refund: c.refund, tri: c.tri };
      return writeTokens(tk);
    } finally {
      converting = false;
    }
  }
  function conversion() {
    return clone(tokenState().conversion);
  }

  // ---------- the today plan (familyApps.today.v1, written by the grown-up) ----------
  var WEEKDAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
  var TODAY_DEFAULT = [{ app: 'math', minutes: 20 }, { app: 'grammar', minutes: 15 }, { app: 'language', minutes: 10 }, { app: 'music', minutes: 15 }];
  var BONUS_APPS = ['code', 'security'];
  function normPlanDay(list) {
    if (!Array.isArray(list)) return null;
    var out = [];
    for (var i = 0; i < list.length && out.length < 6; i++) {
      var x = list[i];
      if (!x || !isApp(x.app) || out.some(function (y) { return y.app === x.app; })) continue;
      out.push({ app: x.app, minutes: clampInt(x.minutes, 5, 120, 15) });
    }
    return out;
  }
  /** { v, days: { mon: [{ app, minutes }], … } (defaults filled), custom: { mon: true|false, … } }. */
  function todayPlanSettings() {
    var v = readJSON(KEYS.today);
    var days = {}, custom = {};
    for (var i = 0; i < WEEKDAYS.length; i++) {
      var wd = WEEKDAYS[i];
      var nd = v && v.days && typeof v.days === 'object' ? normPlanDay(v.days[wd]) : null;
      custom[wd] = !!nd;
      days[wd] = nd || clone(TODAY_DEFAULT);
    }
    return { v: 1, days: days, custom: custom, updatedAt: (v && v.updatedAt) || null };
  }
  /** The next familyApps.today.v1: { day, items } | { day, reset: true } | { reset: true } (the grown-up writes it). */
  function makeTodayPlan(prev, change) {
    prev = prev && typeof prev === 'object' ? prev : {};
    change = change || {};
    var days = {};
    var pd = prev.days && typeof prev.days === 'object' ? prev.days : {};
    for (var i = 0; i < WEEKDAYS.length; i++) { var nd = normPlanDay(pd[WEEKDAYS[i]]); if (nd) days[WEEKDAYS[i]] = nd; }
    if (change.reset && !change.day) days = {};
    else if (change.day && WEEKDAYS.indexOf(change.day) >= 0) {
      if (change.reset) delete days[change.day];
      else days[change.day] = normPlanDay(change.items) || [];
    }
    return { v: 1, days: days, updatedAt: iso(now()) };
  }
  function weekdayOf(day) {
    var p = String(day).split('-');
    return WEEKDAYS[(new Date(+p[0], +p[1] - 1, +p[2], 12).getDay() + 6) % 7];
  }
  /** Today's plan with what is done: { day, weekday, items:[{ app, name, path, minutes, done, remaining, complete }],
   *  bonus:[{ app, name, path, done }], minutes, doneMinutes, remaining, complete, next }. done = minutes so far (all laptops). */
  function todayPlan(date) {
    var day = isDay(date) ? date : dayKey(date == null ? now() : timeOf(date));
    var wd = weekdayOf(day);
    var plan = todayPlanSettings().days[wd];
    var mins = splitMinutes(combinedDay(readTimeLog(), readTime(), day).apps);
    var items = plan.map(function (x) {
      var done = mins[x.app] || 0;
      return { app: x.app, name: APP_INFO[x.app].name, path: APP_INFO[x.app].path, minutes: x.minutes, done: done, remaining: Math.max(0, x.minutes - done), complete: done >= x.minutes };
    });
    var inPlan = plan.map(function (x) { return x.app; });
    var bonus = BONUS_APPS.concat(APPS.filter(function (a) { return BONUS_APPS.indexOf(a) < 0; })).filter(function (a) { return inPlan.indexOf(a) < 0 && isApp(a) && (BONUS_APPS.indexOf(a) >= 0 || (mins[a] || 0) > 0); }).map(function (a) {
      return { app: a, name: APP_INFO[a].name, path: APP_INFO[a].path, done: mins[a] || 0 };
    });
    var tot = 0, dm = 0, rem = 0, next = null;
    items.forEach(function (x) { tot += x.minutes; dm += Math.min(x.done, x.minutes); rem += x.remaining; if (!x.complete && !next) next = x; });
    return { day: day, weekday: wd, items: items, bonus: bonus, minutes: tot, doneMinutes: dm, remaining: rem, complete: !next, next: next };
  }
  function planGoal(day, fallback) {
    var p = todayPlanSettings().days[weekdayOf(day)];
    var tot = 0;
    p.forEach(function (x) { tot += x.minutes; });
    return tot > 0 ? tot : fallback;
  }
  /** 1.5: the hint is the next app in today's plan (no shards). */
  function lowestPlan() {
    var tp = todayPlan();
    return tp.next ? { app: tp.next.app, text: 'Next up: ' + tp.next.name + '!', isNew: false } : null;
  }

  // =================================================================================================================
  // 1.4.1: THE GROWN-UP PLAYER. A second player per app for the parent, completely apart from his run.
  //   familyApps.player.v1 (this device only, never synced): { v:1, player:'kid'|'grownup', at, last }. Default: the
  //   grown-up on a grown-up device (family-sync role 'grownup'), else the kid. On his laptop the switch to the grown-up
  //   needs the family PIN, back is one tap, and after 30 idle minutes the laptop returns to him by itself. On a grown-up
  //   device his run is view-only. The grown-up's app keys: key(k) = k + '@gp' (IndexedDB: db(name) = name + '@gp').
  //   Grown-up play earns nothing and never counts for him: time and lessons go to familyApps.gpStats.v1 (this device).
  // =================================================================================================================
  var GP_SUFFIX = '@gp';
  var GP_IDLE_MS = 30 * 60000;
  function deviceRole() {
    var c = readJSON(SYNC_CFG);
    return c && (c.role === 'grownup' || c.role === 'kid') ? c.role : null;
  }
  function readPlayer() {
    var v = readJSON(KEYS.player);
    return v && typeof v === 'object' ? v : null;
  }
  function playerNow() {
    var role = deviceRole();
    var v = readPlayer();
    var p = v && (v.player === 'grownup' || v.player === 'kid') ? v.player : role === 'grownup' ? 'grownup' : 'kid';
    if (p === 'grownup' && role !== 'grownup' && v && now() - (Number(v.last) || timeOf(v.at)) > GP_IDLE_MS) p = 'kid'; // his laptop returns to him
    return p;
  }
  /** 'kid' (his run), 'grownup' (the grown-up's own run) or 'view' (his run, view-only, on a grown-up device). */
  function gpMode() {
    return playerNow() === 'grownup' ? 'grownup' : deviceRole() === 'grownup' ? 'view' : 'kid';
  }
  function touchPlayer() {
    var v = readPlayer();
    if (v && v.player === 'grownup' && now() - (Number(v.last) || 0) > 30000) {
      v.last = now();
      writeJSON(KEYS.player, v);
    }
  }
  function readGp() {
    var v = readJSON(KEYS.gpStats);
    var o = v && typeof v === 'object' ? v : {};
    return { v: 1, days: o.days && typeof o.days === 'object' ? o.days : {}, mastery: o.mastery && typeof o.mastery === 'object' ? o.mastery : {} };
  }
  function writeGp(g) {
    var ks = Object.keys(g.days).sort();
    while (ks.length > 70) delete g.days[ks.shift()];
    writeJSON(KEYS.gpStats, g);
    emit('player');
  }
  var gpCarry = {};
  function gpTick(app, ms, at) {
    if (!looksLikeApp(app) || !(ms > 0)) return 0;
    var day = dayKey(at == null ? now() : at);
    var ck = app + '|' + day;
    gpCarry[ck] = (gpCarry[ck] || 0) + ms;
    var sec = Math.floor(gpCarry[ck] / 1000);
    if (sec <= 0) return 0;
    gpCarry[ck] -= sec * 1000;
    var g = readGp();
    var d = (g.days[day] = g.days[day] || {});
    var a = (d[app] = d[app] || {});
    a.s = (a.s || 0) + sec;
    writeGp(g);
    touchPlayer();
    return sec;
  }
  function gpCount(app, field) {
    if (!looksLikeApp(app)) return;
    var g = readGp();
    var day = dayKey(now());
    var d = (g.days[day] = g.days[day] || {});
    var a = (d[app] = d[app] || {});
    a[field] = (a[field] || 0) + 1;
    writeGp(g);
    touchPlayer();
  }
  /** The grown-up player's own stats on this device: { player, mode, device, synced, today:{ day, minutes, lessons,
   *  learned, apps }, week:{ from, to, minutes, lessons, days }, mastery:{ app: { mastered, learning, of, lessons, at } } }. */
  function gpStats() {
    var g = readGp();
    function info(day) {
      var d = g.days[day] || {};
      var out = { day: day, minutes: 0, lessons: 0, learned: 0, apps: {} };
      var sec = 0;
      for (var a in d) {
        var x = d[a] || {};
        sec += x.s || 0;
        out.lessons += x.l || 0;
        out.learned += x.n || 0;
        out.apps[a] = { minutes: Math.floor((x.s || 0) / 60), lessons: x.l || 0, learned: x.n || 0 };
      }
      out.minutes = Math.floor(sec / 60);
      return out;
    }
    var td = info(dayKey(now()));
    for (var i = 0; i < APPS.length; i++) if (!td.apps[APPS[i]]) td.apps[APPS[i]] = { minutes: 0, lessons: 0, learned: 0 };
    var from = dayKey(weekStart(now()));
    var days = [], wm = 0, wl = 0;
    for (var k = 0; k < 7; k++) {
      var di = info(dayAdd(from, k));
      days.push({ day: di.day, minutes: di.minutes, lessons: di.lessons });
      wm += di.minutes;
      wl += di.lessons;
    }
    return { player: playerNow(), mode: gpMode(), device: true, synced: false, today: td, week: { from: from, to: dayAdd(from, 6), minutes: wm, lessons: wl, days: days }, mastery: clone(g.mastery) };
  }
  /** The app tells the grown-up's stats how far the grown-up got (only while the grown-up plays). */
  function gpMastery(app, m) {
    if (gpMode() !== 'grownup' || !looksLikeApp(app) || !m || typeof m !== 'object') return false;
    var g = readGp();
    var o = {};
    ['mastered', 'learning', 'of', 'lessons'].forEach(function (f) { if (m[f] != null && isFinite(Number(m[f]))) o[f] = Math.max(0, Math.round(Number(m[f]))); });
    o.at = iso(now());
    g.mastery[app] = o;
    writeGp(g);
    return true;
  }
  function pinCheck(pin, fallback) {
    var FSm = env.sync || (root && root.FamilySync);
    var p = String(pin == null ? '' : pin);
    try {
      if (FSm && typeof FSm.pinIsSet === 'function' && FSm.pinIsSet()) return Promise.resolve(FSm.checkPin(p)).then(function (x) { return x ? 'ok' : 'wrong'; }, function () { return 'wrong'; });
    } catch (e) {}
    if (typeof fallback === 'function') return Promise.resolve().then(function () { return fallback(p); }).then(function (x) { return x ? 'ok' : 'wrong'; }, function () { return 'wrong'; });
    return Promise.resolve('no-pin');
  }
  /**
   * Switch the player on this device. To the grown-up on his laptop: opts.pin is checked against the family PIN (or,
   * when no family PIN is set, opts.checkPin(pin) from the app). Back to him: no PIN. -> Promise<{ ok, why, player }>
   * (why: 'ok' | 'pin' (wrong PIN) | 'no-pin' (no family PIN and no app check)).
   */
  function setPlayer(p, opts) {
    opts = opts || {};
    p = p === 'grownup' ? 'grownup' : 'kid';
    var need = p === 'grownup' && deviceRole() !== 'grownup' && playerNow() !== 'grownup';
    return (need ? pinCheck(opts.pin, opts.checkPin || env.checkPin) : Promise.resolve('ok')).then(function (r) {
      if (r !== 'ok') return { ok: false, why: r === 'wrong' ? 'pin' : r, player: playerNow() };
      var prev = playerNow();
      writeJSON(KEYS.player, { v: 1, player: p, at: iso(now()), last: now() });
      if (prev !== p) {
        emit('player');
        try {
          if (root && typeof root.dispatchEvent === 'function' && typeof CustomEvent === 'function') root.dispatchEvent(new CustomEvent('familyplayer:change', { detail: { player: p, from: prev } }));
        } catch (e) {}
      }
      return { ok: true, why: 'ok', player: p };
    });
  }
  /** A Storage-like view for an app: the listed keys (exact names, or 'prefix*') map to key + '@gp' for the grown-up; in
   *  view-only mode they read his copy (family-sync's kidValue) and writes to them are dropped. Other keys pass through. */
  function playerStorage(names, base) {
    var list = (names || []).map(String);
    function listed(k) {
      k = String(k);
      for (var i = 0; i < list.length; i++) {
        var n = list[i];
        if (k === n || (n.slice(-1) === '*' && k.indexOf(n.slice(0, -1)) === 0)) return true;
      }
      return false;
    }
    function b() { return base || store(); }
    return {
      getItem: function (k) {
        var m = gpMode();
        if (listed(k) && m === 'grownup') return b().getItem(String(k) + GP_SUFFIX);
        if (listed(k) && m === 'view') {
          var FSm = env.sync || (root && root.FamilySync);
          if (FSm && typeof FSm.kidValue === 'function') { var kv = FSm.kidValue(String(k)); if (kv !== undefined) return kv; }
        }
        return b().getItem(k);
      },
      setItem: function (k, v) {
        var m = gpMode();
        if (listed(k) && m === 'view') return;
        b().setItem(listed(k) && m === 'grownup' ? String(k) + GP_SUFFIX : k, v);
      },
      removeItem: function (k) {
        var m = gpMode();
        if (listed(k) && m === 'view') return;
        b().removeItem(listed(k) && m === 'grownup' ? String(k) + GP_SUFFIX : k);
      },
      key: function (i) { return typeof b().key === 'function' ? b().key(i) : null; },
      get length() { return b().length || 0; },
    };
  }
  var player = {
    SUFFIX: GP_SUFFIX, IDLE_MINUTES: GP_IDLE_MS / 60000, KEY: KEYS.player, STATS_KEY: KEYS.gpStats,
    current: playerNow, mode: gpMode,
    isGrownup: function () { return gpMode() === 'grownup'; },
    viewOnly: function () { return gpMode() === 'view'; },
    key: function (k) { return gpMode() === 'grownup' ? String(k) + GP_SUFFIX : String(k); },
    db: function (name) { return gpMode() === 'grownup' ? String(name) + GP_SUFFIX : String(name); },
    suffix: function () { return gpMode() === 'grownup' ? GP_SUFFIX : ''; },
    set: setPlayer, stats: gpStats, reportMastery: gpMastery, storage: playerStorage,
    needsPin: function () { return deviceRole() !== 'grownup' && playerNow() !== 'grownup'; },
  };

  var FW = {
    VERSION: VERSION, KEYS: KEYS, APPS: APPS, APP_INFO: APP_INFO, DEFAULT_SETTINGS: DEFAULT_SETTINGS, DEFAULT_REWARDS: DEFAULT_REWARDS,
    player: player,
    LEGACY_APPS: LEGACY_APPS.slice(), splitSet: splitSet, splitPerApp: splitPerApp,
    MAX_EVENTS: MAX_EVENTS, MAX_TICKETS: MAX_TICKETS, MAX_REWARDS: MAX_REWARDS, SLOTS: SLOTS, COSMETIC_CATS: COSMETIC_CATS,
    configure: function (o) {
      o = o || {};
      if ('storage' in o) env.storage = o.storage;
      if ('now' in o) env.now = o.now;
      if ('app' in o) env.app = o.app; // this app's id: the default for claim()
      if ('sync' in o) env.sync = o.sync; // 1.4.1: the FamilySync object (default: globalThis.FamilySync), for the family PIN
      if ('checkPin' in o) env.checkPin = o.checkPin; // 1.4.1: the app's own PIN check when no family PIN is set
      if (o.resetMemory) {
        memData = {};
        wrongs = {};
        guessUntil = {};
      }
    },
    load: load, balance: function () { var b = balance(); b.tokens = tokenState().balance; return b; }, settings: settings, setSettings: setSettings, getSettings: settings,
    earn: earn, earnGemcoins: earnGemcoins, finishUnit: finishUnit, beatBoss: beatBoss, comeback: comeback, secret: secret, answer: answer,
    guessing: guessing, tickActive: tickActive, startTracker: startTracker, todayMinutes: function (app) { return todayMinutes(app); },
    streak: streakOf, adjust: adjust, adjustGemcoins: adjustGemcoins,
    rewards: rewards, saveRewards: saveRewards, tickets: tickets, markUsed: markUsed, canClaim: canClaim, claim: claim,
    today: today, events: events, weeklyReport: weeklyReport, lowest: function (skin) { return TOKENS_ONLY ? lowestPlan() : lowest(skin); },
    migrateApp: migrateApp, migrated: migrated,
    catalog: function (app) { return TOKENS_ONLY ? [] : catalog(app); }, registerItems: registerItems, itemById: itemById, itemName: itemName, catName: catName,
    weeklyItem: function () { return TOKENS_ONLY ? null : weeklyItem(); },
    inventory: inventory, owns: owns, buy: buy, equip: equip, setGoal: setGoal,
    equippedItems: function () { if (!TOKENS_ONLY) return equippedItems(); var o = {}; for (var i = 0; i < SLOTS.length; i++) o[SLOTS[i]] = null; return o; },
    affordable: function (app) { return TOKENS_ONLY ? null : affordable(app); }, goalProgress: function (app) { return TOKENS_ONLY ? null : goalProgress(app); },
    TOKENS_ONLY: TOKENS_ONLY, NO_MISSED_FROM: NO_MISSED_FROM, WEEKDAYS: WEEKDAYS.slice(), TODAY_DEFAULT: clone(TODAY_DEFAULT), BONUS_APPS: BONUS_APPS.slice(),
    todayPlan: todayPlan, todayPlanSettings: todayPlanSettings, makeTodayPlan: makeTodayPlan, conversion: conversion,
    names: names, onChange: onChange, dayKey: dayKey, weekStart: weekStart,
    registerApp: registerApp, isNew: function (app) { return isNew(app); },
    MODULE_VERSION: MODULE_VERSION, earnOnce: earnOnce, gemcoinsOnce: gemcoinsOnce, releaseBanked: releaseBanked, policy: policy, daily: daily, bankedNow: bankedNow,
    TOKEN_DEFAULTS: TOKEN_DEFAULTS, tokens: tokens, tokenLedger: tokenLedger, tokenSettings: tokenSettings, makeTokenSettings: makeTokenSettings, priceFor: function (id) { return priceFor(id); },
    timeToday: timeToday, timeWeek: timeWeek, timeDays: timeDays, timeRange: function (from, to) { return timeRange(from, to); }, timeByDevice: timeByDevice,
    adjustTokens: adjustTokens, excuseDay: excuseDay, deviceId: function () { return deviceId(false); },
    _t: { canonTime: canonTime, combinedDay: combinedDay, readTimeLog: readTimeLog, dayAdd: dayAdd, foldOld: foldOld },
    appsInSet: function () { return settings().appsInSet.slice(); },
    _catalog: CATALOG,
  };

  // ---------- UI (vanilla) ----------
  function installUI(FW) {
    var SLOTS = ['background', 'buddy', 'glimmerColor', 'music', 'title'];
    var CAT_ORDER = ['background', 'buddy', 'glimmer', 'trophy', 'music', 'title', 'maker', 'partner', 'arena', 'legacy'];
    var uidSeq = 0;

    var CSS = [
      '.fw-root{--fw-bg:var(--bg,#f7f3e8);--fw-card:var(--card,#fff);--fw-ink:var(--ink,#222);--fw-muted:var(--muted,#6b6b6b);',
      '--fw-line:var(--line,#ddd6c4);--fw-accent:var(--primary,#2f6f3e);--fw-gold:#e7b53c;--fw-radius:16px;--fw-font:inherit;',
      'font-family:var(--fw-font);color:var(--fw-ink);line-height:1.4;font-size:17px;box-sizing:border-box;-webkit-text-size-adjust:100%}',
      '.fw-root *,.fw-root *::before,.fw-root *::after{box-sizing:border-box}',
      '.fw-page{max-width:680px;margin:0 auto;padding:12px 16px 24px;background:var(--fw-bg);border-radius:var(--fw-radius)}',
      '.fw-page-wide{max-width:960px}',
      '.fw-card{background:var(--fw-card);border:1px solid var(--fw-line);border-radius:var(--fw-radius);padding:16px;margin:0 0 14px}',
      '.fw-h2{font-size:20px;margin:0 0 10px;font-weight:700}',
      '.fw-h3{font-size:16px;margin:12px 0 8px;font-weight:700;color:var(--fw-muted)}',
      '.fw-muted{color:var(--fw-muted)}',
      '.fw-small{font-size:14px}',
      '.fw-note{margin:0 0 12px;padding:12px 14px;border-radius:12px;background:var(--fw-card);border:1px dashed var(--fw-gold)}',
      '.fw-line{margin:8px 0 0;color:var(--fw-muted)}',
      '.fw-ok{color:var(--fw-accent);font-weight:600}',
      '.fw-err{color:#a33a2a;font-weight:600}',
      '.fw-btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;min-height:44px;min-width:44px;padding:8px 16px;',
      'border-radius:12px;border:2px solid var(--fw-line);background:var(--fw-card);color:var(--fw-ink);font:inherit;font-weight:600;',
      'cursor:pointer;text-decoration:none;touch-action:manipulation;-webkit-tap-highlight-color:transparent;',
      'transition:background-color .15s ease,border-color .15s ease}',
      '.fw-btn:hover:not(:disabled){border-color:var(--fw-accent)}',
      '.fw-btn:focus-visible{outline:3px solid var(--fw-gold);outline-offset:2px}',
      '.fw-btn:disabled{opacity:.55;cursor:default}',
      '.fw-btn-primary{background:var(--fw-accent);border-color:var(--fw-accent);color:#fff}',
      '.fw-btn-primary:hover:not(:disabled){filter:brightness(1.08)}',
      '.fw-btn-big{width:100%;min-height:56px;font-size:19px}',
      '.fw-btn-quiet{border-color:transparent;background:transparent}',
      '.fw-btn[aria-pressed=true],.fw-tab[aria-selected=true]{background:var(--fw-ink);border-color:var(--fw-ink);color:var(--fw-card)}',
      '.fw-row{display:flex;flex-wrap:wrap;gap:8px;align-items:center}',
      '.fw-tabs{display:flex;gap:8px;margin:0 0 14px}',
      '.fw-tab{flex:1 1 0}',
      '.fw-chips{display:flex;gap:8px;overflow-x:auto;padding:2px 2px 8px;margin:0 0 8px;-webkit-overflow-scrolling:touch;scrollbar-width:thin}',
      '.fw-chip{flex:0 0 auto;border-radius:999px}',
      '.fw-tri-wrap{display:flex;flex-direction:column;align-items:center;text-align:center}',
      '.fw-tri{max-width:90%;height:auto}',
      '.fw-tri-label{margin:10px 0 0;font-weight:600}',
      '.fw-tri-full{stroke:var(--fw-gold)}',
      '.fw-big-num{font-size:32px;font-weight:800;line-height:1}',
      '.fw-gemcoin-row{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}',
      '.fw-today{display:grid;grid-template-columns:repeat(auto-fit,minmax(78px,1fr));gap:8px}',
      '.fw-today-col{border-top:4px solid var(--fw-line);background:var(--fw-bg);border-radius:10px;padding:8px;text-align:center;font-size:15px}',
      '.fw-today-col b{display:block;font-size:14px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '.fw-bar{height:12px;border-radius:999px;background:var(--fw-line);overflow:hidden;margin-top:6px}',
      '.fw-bar>span{display:block;height:100%;background:var(--fw-gold);border-radius:999px}',
      '.fw-ticket{display:flex;gap:12px;align-items:center;flex-wrap:wrap;padding:12px;border:2px solid var(--fw-line);border-radius:14px;margin:0 0 10px;background:var(--fw-card)}',
      '.fw-ticket-big{border-color:var(--fw-gold);border-style:dashed;padding:20px;flex-direction:column;text-align:center}',
      '.fw-ticket-used{opacity:.7}',
      '.fw-ticket-emoji{font-size:30px;line-height:1}',
      '.fw-ticket-big .fw-ticket-emoji{font-size:56px}',
      '.fw-ticket-body{flex:1 1 180px;min-width:0}',
      '.fw-reward-list{display:grid;grid-template-columns:repeat(auto-fill,minmax(180px,1fr));gap:10px}',
      '.fw-reward{flex-direction:column;min-height:120px;padding:14px;text-align:center;white-space:normal}',
      '.fw-reward .fw-ticket-emoji{font-size:40px}',
      '.fw-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:12px}',
      '.fw-item{display:flex;flex-direction:column;align-items:center;text-align:center;gap:6px;padding:14px 10px;',
      'background:var(--fw-card);border:1px solid var(--fw-line);border-radius:var(--fw-radius);min-width:0}',
      '.fw-item-featured{border:3px solid var(--fw-gold);flex-direction:row;text-align:left;gap:14px;flex-wrap:wrap;margin:0 0 14px}',
      '.fw-item-featured .fw-item-body{flex:1 1 180px}',
      '.fw-item-name{font-weight:700;overflow-wrap:anywhere}',
      '.fw-item .fw-btn{width:100%}',
      '.fw-item-featured .fw-btn{width:auto;min-width:120px}',
      '.fw-badge{display:inline-block;font-size:13px;font-weight:700;padding:2px 10px;border-radius:999px;background:var(--fw-gold);color:#222}',
      '.fw-vis{display:flex;align-items:center;justify-content:center;width:72px;height:72px;border-radius:50%;background:var(--fw-bg);',
      'border:1px solid var(--fw-line);font-size:38px;line-height:1;overflow:hidden;flex:0 0 auto}',
      '.fw-vis img{width:100%;height:100%;object-fit:cover}',
      '.fw-vis-s{width:40px;height:40px;font-size:22px}',
      '.fw-price{display:inline-flex;align-items:center;gap:4px;font-weight:600}',
      '.fw-confirm{width:100%;display:flex;flex-direction:column;gap:6px}',
      '.fw-pin{font-size:14px;min-height:44px;padding:6px 10px}',
      '.fw-shelf{display:flex;flex-wrap:wrap;gap:12px;padding:12px;border-bottom:6px solid var(--fw-line);border-radius:12px;background:var(--fw-bg)}',
      '.fw-shelf .fw-item{width:140px}',
      '.fw-goal{display:flex;align-items:center;gap:12px;width:100%;min-height:56px;padding:8px 14px;text-align:left;justify-content:flex-start}',
      '.fw-goal-body{flex:1 1 auto;min-width:0}',
      '.fw-goal-name{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '.fw-counter{border-radius:999px;padding:0 12px;gap:6px;font-size:16px;font-weight:700;min-height:44px;white-space:nowrap}',
      '.fw-counter .fw-chip-sep{opacity:.45;font-weight:400}.fw-mini-tri{flex:0 0 auto;display:block}',
      '.fw-counter.fw-ready{box-shadow:0 0 0 3px var(--fw-gold)}',
      '.fw-count{display:inline-flex;align-items:center;gap:3px;font-variant-numeric:tabular-nums}',
      '.fw-dot{display:inline-block;width:9px;height:9px;border-radius:50%}',
      '.fw-check{font-weight:600;gap:8px}.fw-check input{width:22px;height:22px;margin:0;accent-color:var(--fw-accent)}',
      '.fw-field{display:flex;flex-direction:column;gap:4px;font-size:15px;font-weight:600}',
      '.fw-fields{display:grid;grid-template-columns:repeat(auto-fill,minmax(190px,1fr));gap:12px;margin:0 0 12px}',
      '.fw-input{font:inherit;font-weight:400;min-height:44px;padding:8px 10px;border:2px solid var(--fw-line);border-radius:10px;background:var(--fw-card);color:var(--fw-ink);width:100%}',
      '.fw-input:focus-visible{outline:3px solid var(--fw-gold);outline-offset:1px}',
      '.fw-rw-row{display:grid;grid-template-columns:64px 1fr 84px auto;gap:8px;align-items:center;margin:0 0 8px}',
      '.fw-ev{display:grid;grid-template-columns:1fr auto;gap:2px 10px;padding:8px 0;border-bottom:1px solid var(--fw-line);font-size:15px}',
      '.fw-ev-amt{font-weight:700;font-variant-numeric:tabular-nums;text-align:right}',
      '.fw-ev-reason{grid-column:1/-1;color:var(--fw-muted)}',
      '.fw-table{width:100%;border-collapse:collapse;font-size:15px;font-variant-numeric:tabular-nums}',
      '.fw-table th,.fw-table td{padding:8px 6px;border-bottom:1px solid var(--fw-line);text-align:right}',
      '.fw-table th:first-child,.fw-table td:first-child{text-align:left}',
      '@media (max-width:480px){.fw-page{padding:10px 10px 20px}.fw-card{padding:12px}.fw-rw-row{grid-template-columns:56px 1fr 72px}',
      '.fw-rw-row .fw-btn{grid-column:1/-1}.fw-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}.fw-shelf .fw-item{width:calc(50% - 6px)}}',
      '@media (prefers-reduced-motion:reduce){.fw-root *,.fw-root{transition:none!important;animation:none!important;scroll-behavior:auto!important}}',
      /* 1.3: today chip + My time today */
      '.fw-tchip{border-radius:999px;padding:0 12px;gap:6px;font-size:16px;font-weight:700;white-space:nowrap;min-height:44px}',
      '@media (max-width:420px){.fw-tchip,.fw-counter{padding:0 8px;gap:3px;letter-spacing:-.01em;min-width:0;font-weight:600}.fw-mini-tri{width:20px;height:20px}}',
      '@media (max-width:359px){.fw-tchip .fw-unit{display:none}}',
      '.fw-tchip .fw-chip-sep{opacity:.45;font-weight:400}',
      '.fw-view-pill{border-radius:999px;padding:0 12px;min-height:44px;font-size:16px;font-weight:700;white-space:nowrap;background:#e8eef7;color:#24406e;border-color:#9fb3d6}',
      '.fw-nextup{display:flex;align-items:center;gap:10px;flex-wrap:wrap;font-size:18px;width:fit-content;max-width:100%;margin:0 auto;padding:8px 14px;border-radius:16px;background:#fffdf5;color:#2b2414;border:2px solid #e7b53c}', '.fw-nextup .fw-muted{color:#5b5240}', '.fw-nextup a.fw-btn{text-decoration:none}',
      '.fw-nextup .fw-done{font-weight:800;color:#1f6b45}',
      '.fw-plan{list-style:none;margin:8px 0 0;padding:0}', '.fw-plan li{display:flex;justify-content:space-between;gap:10px;padding:6px 0;border-bottom:1px solid var(--fw-line)}',
      '.fw-plan li.fw-ok-item b::before{content:"\\2714  ";color:var(--fw-accent)}',
      '.fw-led{list-style:none;margin:0;padding:0;font-size:15px}', '.fw-led li{display:flex;justify-content:space-between;gap:10px;padding:5px 0;border-bottom:1px solid var(--fw-line)}',
      '.fw-led .neg{color:#b3261e}',
      '.fw-gp-badge{background:#3b2a5c;color:#fff;border-color:#3b2a5c}', '.fw-gp-badge:hover{filter:brightness(1.1)}',
      '.fw-tchip.fw-gp{border-color:#6e45ad;color:#3b2a5c;background:#f3eefb}', '.fw-view-badge{background:#e8eef7;color:#24406e;border-color:#9fb3d6}',
      '.fw-gp-note{margin:0 0 12px;color:var(--fw-muted);font-size:15px}', '.fw-gp-switch{border-color:#6e45ad;color:#3b2a5c}',
      '.fw-pin-row{display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin:10px 0}', '.fw-pin-row input{font-size:24px;letter-spacing:.3em;width:7.5em;text-align:center;min-height:44px;border:1px solid var(--fw-line);border-radius:12px;padding:4px 8px}',
      '.fw-pin-err{color:#b3261e;font-weight:700;min-height:1.4em;margin:4px 0}',
      '.fw-overlay{position:fixed;inset:0;z-index:2147483000;background:rgba(10,20,14,.45);display:flex;align-items:flex-start;justify-content:center;overflow:auto;padding:24px 12px}',
      '.fw-sheet{background:var(--fw-bg);color:var(--fw-ink);border-radius:20px;max-width:560px;width:100%;box-shadow:0 18px 48px rgba(0,0,0,.35);padding:18px 18px 22px;position:relative}',
      '.fw-sheet .fw-close{position:absolute;top:12px;right:12px}',
      '.fw-time h2{font-size:24px;margin:0 0 12px}',
      '.fw-tbar{display:grid;grid-template-columns:30px minmax(86px,auto) 1fr 64px;align-items:center;gap:10px;margin:10px 0;font-size:18px}',
      '.fw-tbar .fw-ticon{font-size:24px;text-align:center}',
      '.fw-tbar .fw-track{height:18px;border-radius:999px;background:var(--fw-line);overflow:hidden}',
      '.fw-tbar .fw-fill{display:block;height:100%;border-radius:999px}',
      '.fw-tbar .fw-tmin{text-align:right;font-weight:700;font-variant-numeric:tabular-nums;white-space:nowrap}',
      '.fw-tsum{display:flex;flex-wrap:wrap;gap:10px;margin:14px 0 6px}',
      '.fw-tbox{flex:1 1 140px;background:var(--fw-card);border:1px solid var(--fw-line);border-radius:14px;padding:10px 12px;text-align:center}',
      '.fw-tbox b{display:block;font-size:30px;line-height:1.15;font-variant-numeric:tabular-nums}',
      '.fw-tbox span{font-size:15px;color:var(--fw-muted)}',
      '.fw-next{font-size:19px;font-weight:700;text-align:center;margin:10px 0 4px}',
      '.fw-rule{font-size:17px;text-align:center;margin:12px 0 0;padding:10px;border-radius:12px;background:var(--fw-card);border:1px dashed var(--fw-line)}',
      '.fw-week{display:grid;grid-template-columns:repeat(7,1fr);gap:6px;align-items:end;height:120px;margin:8px 0 4px}',
      '.fw-wday{display:flex;flex-direction:column;align-items:center;justify-content:flex-end;height:100%;font-size:13px;gap:3px}',
      '.fw-wbar{width:70%;min-height:3px;border-radius:6px 6px 2px 2px;background:var(--fw-accent);opacity:.85}',
      '.fw-wday.fw-today-d .fw-wbar{opacity:1;box-shadow:0 0 0 2px var(--fw-gold)}',
      '.fw-wday b{font-variant-numeric:tabular-nums}',
      '.fw-tokens-card{display:flex;align-items:center;gap:14px;flex-wrap:wrap}',
      '.fw-dgoal{background:var(--fw-card);border:1px solid var(--fw-line);border-radius:14px;padding:10px 12px;margin:0 0 6px}',
      '.fw-dgoal-top{display:flex;justify-content:space-between;gap:8px;font-size:19px;flex-wrap:wrap}.fw-dgoal-top span{color:var(--fw-accent);font-weight:700}',
      '.fw-dgoal-track{height:22px;border-radius:999px;background:var(--fw-line);overflow:hidden;margin:8px 0 6px}',
      '.fw-dgoal-track span{display:block;height:100%;border-radius:999px;background:linear-gradient(90deg,var(--fw-accent),var(--fw-gold))}',
      '.fw-dgoal-line{margin:0;font-size:17px;font-weight:700;text-align:center}',
      '.fw-gentle{margin:8px 0 0;text-align:center;font-size:17px;color:#7a5a12;background:#fff6dd;border-radius:12px;padding:8px 10px}',
      '.fw-missed{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:6px 0}',
      '.fw-tokens-card .fw-big-num{font-size:34px}',
      '@media (max-width:480px){.fw-tbar{grid-template-columns:26px 1fr auto;}.fw-tbar .fw-track{grid-column:1/-1;order:9}.fw-tbox b{font-size:26px}}'
    ].join('\n');

    // ---------- helpers ----------
    function injectCSS() {
      var st = document.getElementById('fw-style');
      if (!st) {
        st = document.createElement('style');
        st.id = 'fw-style';
        (document.head || document.documentElement).appendChild(st);
      }
      if (st.textContent !== CSS) st.textContent = CSS;
    }

    function add(e, kids) {
      if (kids == null || kids === false) return;
      if (Array.isArray(kids)) { for (var i = 0; i < kids.length; i++) add(e, kids[i]); return; }
      e.appendChild(typeof kids === 'object' ? kids : document.createTextNode(String(kids)));
    }

    function h(tag, props, kids) {
      var e = document.createElement(tag);
      if (props) {
        for (var k in props) {
          if (!Object.prototype.hasOwnProperty.call(props, k)) continue;
          var v = props[k];
          if (v == null || v === false) continue;
          if (k === 'class') e.className = v;
          else if (k === 'text') e.textContent = v;
          else if (k === 'key') e.setAttribute('data-fw-key', v);
          else if (k.slice(0, 2) === 'on' && typeof v === 'function') e.addEventListener(k.slice(2), v);
          else if (k === 'value' || k === 'checked' || k === 'disabled' || k === 'selected') e[k] = v;
          else e.setAttribute(k, v === true ? '' : String(v));
        }
      }
      add(e, kids);
      return e;
    }

    var SVGNS = 'http://www.w3.org/2000/svg';
    function s(tag, attrs, kids) {
      var e = document.createElementNS(SVGNS, tag);
      for (var k in attrs) if (attrs[k] != null) e.setAttribute(k, String(attrs[k]));
      if (kids) for (var i = 0; i < kids.length; i++) if (kids[i]) e.appendChild(kids[i]);
      return e;
    }

    function btn(label, onClick, opts) {
      opts = opts || {};
      return h(opts.href ? 'a' : 'button', {
        'class': 'fw-btn' + (opts.cls ? ' ' + opts.cls : ''),
        type: opts.href ? null : 'button',
        href: opts.href || null,
        disabled: !!opts.disabled,
        'aria-pressed': opts.pressed == null ? null : String(!!opts.pressed),
        'aria-label': opts.label || null,
        key: opts.key || null,
        onclick: onClick || null
      }, label);
    }

    function names(skin) { return FW.names(skin || 'oldrealm') || {}; }
    var APP_EMOJI = { math: '\u2797', language: '\uD83D\uDCAC', code: '\uD83D\uDCBB', music: '\uD83C\uDFB5', grammar: '\uD83D\uDCDC', security: '\uD83D\uDEE1\uFE0F' };
    function tokWord(n) { return n === 1 ? 'token' : 'tokens'; }
    function goalText(m) { return m % 60 === 0 ? (m / 60) + (m === 60 ? ' hour' : ' hours') : m + ' minutes'; }
    /** "1 hour of learning = 6 🪙 = 1 reward" */
    function goalLine(td) { return goalText(td.goal) + ' of learning = ' + td.tokensAtGoal + ' \uD83E\uDE99' + (td.tokensAtGoal >= td.ticketPrice && td.ticketPrice > 0 ? ' = ' + Math.floor(td.tokensAtGoal / td.ticketPrice) + (Math.floor(td.tokensAtGoal / td.ticketPrice) === 1 ? ' reward' : ' rewards') : ''); }
    /** "Every 10 minutes = 1 🪙 (up to 6 a day). Under 20 minutes in a day: −2 🪙." */
    function ruleLine(td) { return 'Every ' + td.perMinutes + ' minutes = 1 \uD83E\uDE99' + (td.dailyMax > 0 ? ' (up to ' + td.dailyMax + ' a day).' : '.') + (td.missedRule ? ' Under ' + td.missedGoal + ' minutes in a day: \u2212' + td.missedTake + ' \uD83E\uDE99.' : ''); }
    function minText(m) { return m + ' min'; }
    /** "My time today" (the panel the chip opens; also mountable on a page). */
    function timeTodayNodes(o) {
      var td = FW.timeToday();
      var wk = FW.timeWeek(0);
      var maxApp = 1;
      FW.APPS.forEach(function (a) { maxApp = Math.max(maxApp, td.apps[a] || 0); });
      var scale = Math.max(maxApp, td.perMinutes * 3);
      var bars = FW.APPS.map(function (a) {
        var m = td.apps[a] || 0;
        return h('div', { 'class': 'fw-tbar', 'data-app': a }, [
          h('span', { 'class': 'fw-ticon', 'aria-hidden': 'true', text: APP_EMOJI[a] || '\u2B50' }),
          h('b', { text: appName(a) }),
          h('span', { 'class': 'fw-track', role: 'img', 'aria-label': appName(a) + ': ' + minText(m) }, [h('span', { 'class': 'fw-fill', style: 'width:' + Math.min(100, Math.round((m / scale) * 100)) + '%;background:' + (info(a).color || '#888') })]),
          h('span', { 'class': 'fw-tmin', text: minText(m) })
        ]);
      });
      var maxDay = 1;
      wk.days.forEach(function (d) { maxDay = Math.max(maxDay, d.minutes); });
      var DN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
      var week = h('div', { 'class': 'fw-week', role: 'img', 'aria-label': 'This week: ' + wk.days.map(function (d, i) { return DN[i] + ' ' + d.minutes + ' min'; }).join(', ') }, wk.days.map(function (d, i) {
        return h('div', { 'class': 'fw-wday' + (d.day === td.day ? ' fw-today-d' : '') }, [
          h('b', { text: d.minutes ? String(d.minutes) : '' }),
          h('span', { 'class': 'fw-wbar', style: 'height:' + Math.max(3, Math.round((d.minutes / maxDay) * 80)) + 'px' }),
          h('span', { text: DN[i] })
        ]);
      }));
      var next = td.capped ? (td.dailyMax > 0 ? 'Today\u2019s max reached: ' + td.dailyMax + ' ' + tokWord(td.dailyMax) + '. Great work!' : '') : 'Next token in ' + td.nextIn + ' min';
      var gpct = Math.min(100, Math.round((td.minutes / Math.max(1, td.goal)) * 100));
      return [
        h('h2', { 'class': 'fw-h2', text: 'My time today' }),
        h('div', { 'class': 'fw-dgoal' }, [
          h('div', { 'class': 'fw-dgoal-top' }, [h('b', { text: 'Today ' + td.minutes + ' / ' + td.goal + ' min' }), td.minutes >= td.goal ? h('span', { text: '\u2714 Goal reached!' }) : null]),
          h('div', { 'class': 'fw-dgoal-track', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': String(td.goal), 'aria-valuenow': String(Math.min(td.minutes, td.goal)), 'aria-label': 'Daily goal' }, [h('span', { style: 'width:' + gpct + '%' })]),
          h('p', { 'class': 'fw-dgoal-line', text: goalLine(td) })
        ]),
        planNodes(),
        h('div', null, bars),
        h('div', { 'class': 'fw-tsum' }, [
          h('div', { 'class': 'fw-tbox' }, [h('b', { text: String(td.minutes) }), h('span', { text: 'minutes today' })]),
          h('div', { 'class': 'fw-tbox' }, [h('b', { text: '\uD83E\uDE99 ' + td.tokens }), h('span', { text: tokWord(td.tokens) + ' today' })]),
          h('div', { 'class': 'fw-tbox' }, [h('b', { text: '\uD83E\uDE99 ' + td.balance }), h('span', { text: tokWord(td.balance) + ' saved' })])
        ]),
        next ? h('p', { 'class': 'fw-next', text: next }) : null,
        td.atRisk ? h('p', { 'class': 'fw-gentle', text: 'Learn ' + td.missedGoal + ' min today to keep your \uD83E\uDE99' }) : null,
        h('h2', { 'class': 'fw-h2', style: 'margin-top:14px;font-size:19px', text: 'This week: ' + wk.minutes + ' min \u00b7 \uD83E\uDE99 ' + wk.tokens }),
        week,
        h('p', { 'class': 'fw-rule', text: ruleLine(td) })
      ];
    }
    function openTimeSheet(o) {
      injectCSS();
      var prev = document.activeElement;
      var ov = h('div', { 'class': 'fw-root fw-overlay', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'My time today' });
      var sheet = h('div', { 'class': 'fw-sheet fw-time' });
      ov.appendChild(sheet);
      var inner = h('div');
      var close = btn('Close', function () { done(); }, { cls: 'fw-close', key: 'time-close' });
      sheet.appendChild(close);
      sheet.appendChild(inner);
      function draw() { while (inner.firstChild) inner.removeChild(inner.firstChild); add(inner, timeTodayNodes(o)); }
      draw();
      var off = FW.onChange(draw);
      var iv = setInterval(draw, 15000);
      function key(e) { if (e.key === 'Escape') done(); }
      function done() { clearInterval(iv); if (typeof off === 'function') off(); document.removeEventListener('keydown', key, true); if (ov.parentNode) ov.parentNode.removeChild(ov); try { if (prev && prev.focus) prev.focus(); } catch (e) {} }
      ov.addEventListener('click', function (e) { if (e.target === ov) done(); });
      document.addEventListener('keydown', key, true);
      document.body.appendChild(ov);
      try { close.focus(); } catch (e) {}
      return { close: done, root: ov };
    }
    function info(app) { return (FW.APP_INFO && FW.APP_INFO[app]) || { name: app, color: '#888' }; }
    function appName(app) { return app && FW.APP_INFO && FW.APP_INFO[app] ? FW.APP_INFO[app].name : app ? 'All apps' : '\u2014'; }
    function shardName(n, app) { return (n.shard && n.shard[app]) || app; }
    function gemcoinWord(n, count) { return count === 1 ? (n.gemcoin || 'gemcoin') : (n.gemcoins || 'gemcoins'); }
    function triWord(n, count) {
      var w = n.starcrest || 'Starcrest';
      return count === 1 ? w : (n.starcrests || w + 's');
    }
    function affordableText(n, name) {
      var t = n.affordable;
      if (typeof t === 'function') return t(name);
      if (typeof t === 'string' && t.indexOf('{name}') >= 0) return t.replace('{name}', name);
      if (typeof t === 'string' && t) return /[!.?]$/.test(t) ? t + ' ' + name : t + ' ' + name + '!';
      return 'You can afford ' + name + '!';
    }
    function itemName(item, skin) { return FW.itemName(item, skin) || item.id; }
    function fmtTime(at) {
      var d = new Date(at);
      if (isNaN(d.getTime())) return '';
      return d.toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
    }
    function fmtDate(at) {
      var d = new Date(at);
      if (isNaN(d.getTime())) return '';
      return d.toLocaleDateString([], { month: 'short', day: 'numeric' });
    }
    function signed(n) { n = Number(n) || 0; return (n > 0 ? '+' : n < 0 ? '\u2212' : '') + Math.abs(n); }
    function clampInt(v, lo, hi, dflt) {
      var n = parseInt(v, 10);
      if (isNaN(n)) n = dflt;
      return Math.max(lo, Math.min(hi, n));
    }
    function owns(inv, id) { return (inv.owned || []).indexOf(id) >= 0; }

    function visual(item, imageFor, small) {
      var box = h('span', { 'class': 'fw-vis' + (small ? ' fw-vis-s' : ''), 'aria-hidden': 'true' });
      var url = null;
      if (item && item.image && typeof imageFor === 'function') {
        try { url = imageFor(item.image); } catch (e) { url = null; }
      }
      if (url) {
        var img = h('img', { src: url, alt: '', loading: 'lazy', decoding: 'async' });
        img.addEventListener('error', function () { box.textContent = (item && item.emoji) || '\u2B50'; });
        box.appendChild(img);
      } else {
        box.textContent = (item && item.emoji) || '\u2B50';
      }
      return box;
    }

    function gemcoinIcon(size) {
      size = size || 16;
      return s('svg', { width: size, height: size, viewBox: '0 0 16 16', 'aria-hidden': 'true', focusable: 'false' }, [
        s('polygon', { points: '8,1 13,5 13,11 8,15 3,11 3,5', fill: '#3fae5a', stroke: '#1f6e33', 'stroke-width': '1.2' }),
        s('polygon', { points: '8,4 10.5,6 10.5,10 8,12 5.5,10 5.5,6', fill: '#8fe3a1', opacity: '.8' })
      ]);
    }

    // Apps that count toward a reward (the parent's set); falls back to every app.
    function inSet() {
      var set = typeof FW.appsInSet === 'function' ? FW.appsInSet() : null;
      if (!set || !set.length) set = FW.APPS.slice();
      return FW.APPS.filter(function (a) { return set.indexOf(a) >= 0; });
    }
    function isNewApp(a) { return typeof FW.isNew === 'function' ? !!FW.isNew(a) : false; }

    // Fill fraction (0..1) per app in the set, plus label text.
    function triState(n) {
      var b = FW.balance() || {};
      var st = FW.settings() || {};
      var apps = inSet();
      var T = b.starcrests || 0; // full sets so far: each one is +6 tokens (1.3), so show the progress to the next one
      var plus = ' \u2192 +' + ((FW.tokenSettings && FW.tokenSettings().starcrestTokens) || 0) + ' \uD83E\uDE99';
      var fr = {}, parts = [];
      if (st.mode === 'any') {
        var total = 0;
        apps.forEach(function (a) { total += Number(b[a]) || 0; });
        var cost = Math.max(1, Number(st.anyCost) || 1);
        var left = Math.max(0, total - T * cost);
        var f = Math.min(left, cost) / cost;
        apps.forEach(function (a) { fr[a] = f; });
        return { fr: fr, apps: apps, label: left + '/' + cost + plus, any: true, total: left, cost: cost, b: b, sets: T };
      }
      apps.forEach(function (a) {
        var need = Math.max(0, Number(st.perApp && st.perApp[a]) || 0);
        var have = Math.max(0, (Number(b[a]) || 0) - T * need);
        fr[a] = need > 0 ? Math.min(have, need) / need : 1;
        parts.push(shardName(n, a) + ' ' + (need > 0 ? Math.min(have, need) + '/' + need : '\u2713'));
      });
      return { fr: fr, apps: apps, label: parts.join(' \u00B7 ') + plus, any: false, b: b, sets: T };
    }

    // The "full set": triangle apps form the Starcrest, note apps add an reedpipe note beside it.
    var TRI = [
      { pts: '50,2 27,42 73,42', top: 2, bot: 42 },
      { pts: '25,45.5 2,85 48,85', top: 45.5, bot: 85 },
      { pts: '75,45.5 52,85 98,85', top: 45.5, bot: 85 }
    ];
    function noteShapes(x, attrs) {
      // An eighth note, 40 wide, 85 tall, starting at x.
      function a(extra) { var o = {}; for (var k in attrs) o[k] = attrs[k]; for (k in extra) o[k] = extra[k]; return o; }
      return [
        s('ellipse', a({ cx: x + 14, cy: 72, rx: 12, ry: 9, transform: 'rotate(-20 ' + (x + 14) + ' 72)' })),
        s('rect', a({ x: x + 22, y: 8, width: 5, height: 64, rx: 2 })),
        s('path', a({ d: 'M' + (x + 22) + ' 8 C ' + (x + 34) + ' 14 ' + (x + 42) + ' 22 ' + (x + 36) + ' 40 C ' + (x + 36) + ' 30 ' + (x + 32) + ' 25 ' + (x + 24) + ' 22 Z' }))
      ];
    }
    function starcrestSVG(fr, uid, cls, label, apps) {
      apps = apps || inSet();
      var kids = [];
      var defs = s('defs', {});
      kids.push(defs);
      var triApps = FW.APPS.filter(function (a) { return !info(a).piece || info(a).piece === 'triangle'; });
      var extras = [];
      var x = 100;
      var idx = 0;
      function piece(a, drawBg, drawFill, top, bot) {
        var on = apps.indexOf(a) >= 0;
        var color = info(a).color || '#888';
        var f = on ? Math.max(0, Math.min(1, fr[a] || 0)) : 0;
        var id = uid + '-c' + (idx++);
        if (!on) { kids.push(drawBg({ fill: 'none', stroke: '#bbb', 'stroke-width': '1.5', 'stroke-dasharray': '3 3', opacity: '.6' })); return; }
        defs.appendChild(s('clipPath', { id: id }, [s('rect', { x: 0, y: top + (1 - f) * (bot - top), width: 400, height: 200 })]));
        kids.push(drawBg({ fill: color, 'fill-opacity': '.14', stroke: color, 'stroke-width': '2', 'stroke-linejoin': 'round' }));
        if (f > 0) kids.push(drawFill({ fill: color, 'clip-path': 'url(#' + id + ')' }));
        if (f >= 1) kids.push(drawBg({ fill: 'none', 'class': 'fw-tri-full', 'stroke-width': '3', 'stroke-linejoin': 'round' }));
      }
      triApps.forEach(function (a, i) {
        if (i < 3) {
          var t = TRI[i];
          var poly = function (at) { at.points = t.pts; return s('polygon', at); };
          piece(a, poly, poly, t.top, t.bot);
        } else if (apps.indexOf(a) >= 0) extras.push({ a: a, kind: 'tri' });
      });
      FW.APPS.forEach(function (a) { var pc = info(a).piece; if ((pc === 'note' || pc === 'scroll' || pc === 'shield') && apps.indexOf(a) >= 0) extras.push({ a: a, kind: pc }); });
      extras.forEach(function (e) {
        var x0 = x + 8;
        if (e.kind === 'note') {
          var g = function (at) { return s('g', {}, noteShapes(x0, at)); };
          piece(e.a, g, g, 8, 81);
        } else if (e.kind === 'scroll') {
          // 1.4: a rolled scroll (Grammar & Spelling Quest), 40 wide
          var sc = function (at) { at.d = 'M' + (x0 + 4) + ' 14 h32 a6 6 0 0 1 0 12 h-2 v42 a6 6 0 0 1 0 12 h-32 a6 6 0 0 1 0 -12 h2 v-42 a6 6 0 0 1 0 -12 Z'; return s('path', at); };
          piece(e.a, sc, sc, 14, 80);
        } else if (e.kind === 'shield') {
          // 1.4: a shield (Security Quest), 40 wide
          var sh = function (at) { at.d = 'M' + (x0 + 20) + ' 10 L' + (x0 + 38) + ' 18 V44 C' + (x0 + 38) + ' 62 ' + (x0 + 30) + ' 74 ' + (x0 + 20) + ' 82 C' + (x0 + 10) + ' 74 ' + (x0 + 2) + ' 62 ' + (x0 + 2) + ' 44 V18 Z'; return s('path', at); };
          piece(e.a, sh, sh, 10, 82);
        } else {
          var pts = (x0 + 20) + ',45.5 ' + x0 + ',85 ' + (x0 + 40) + ',85';
          var poly = function (at) { at.points = pts; return s('polygon', at); };
          piece(e.a, poly, poly, 45.5, 85);
        }
        x += 48;
      });
      var attrs = { viewBox: '0 0 ' + x + ' 87', 'class': cls, focusable: 'false' };
      if (label) { attrs.role = 'img'; attrs['aria-label'] = label; } else attrs['aria-hidden'] = 'true';
      var svg = s('svg', attrs, kids);
      svg.setAttribute('data-w', String(x));
      return svg;
    }

    function listJoin(parts) {
      if (parts.length <= 1) return parts.join('');
      return parts.slice(0, -1).join(', ') + ' and ' + parts[parts.length - 1];
    }
    function missingTotal(c) {
      var m = (c && c.missing) || {};
      var t = 0;
      for (var k in m) t += m[k] > 0 ? m[k] : 0;
      return t;
    }
    function missingText(n, c) {
      var m = (c && c.missing) || {};
      if (m.tokens != null) return 'You need ' + m.tokens + ' more ' + tokWord(m.tokens) + '.';
      if (m.any != null) return m.any + ' more to go.';
      var parts = [];
      FW.APPS.forEach(function (a) { if (m[a] > 0) parts.push(m[a] + (parts.length ? ' ' : ' more ') + shardName(n, a)); });
      return parts.length ? 'You need ' + listJoin(parts) + '.' : '';
    }

    // Claim status across all rewards.
    function claimState(n) {
      var r = FW.rewards() || {};
      var list = r.list || [];
      if (!r.enabled) return { ok: false, line: 'Rewards are resting right now.', r: r };
      if (!list.length) return { ok: false, line: 'No rewards yet. Ask a grown-up to add one.', r: r };
      var checks = list.map(function (rw) { return { rw: rw, c: FW.canClaim(rw.id) || {} }; });
      for (var i = 0; i < checks.length; i++) if (checks[i].c.ok) return { ok: true, line: '', r: r, checks: checks };
      for (i = 0; i < checks.length; i++) if (checks[i].c.why === 'cap') return { ok: false, line: 'That is all for this week. New rewards next week!', r: r, checks: checks };
      for (i = 0; i < checks.length; i++) if (checks[i].c.why === 'off') return { ok: false, line: 'Rewards are resting right now.', r: r, checks: checks };
      var cheapest = checks.slice().sort(function (x, y) { return (x.rw.price || x.rw.cost || 1) - (y.rw.price || y.rw.cost || 1); })[0];
      return { ok: false, line: (missingTotal(cheapest.c) <= 3 ? 'Almost there! ' : 'Keep going! ') + missingText(n, cheapest.c), r: r, checks: checks };
    }

    // Shared mount scaffold: renders, re-renders on FW.onChange, keeps focus, cleans up.
    function makeMount(el, render, opts) {
      injectCSS();
      var root = h('div', { 'class': 'fw-root' + (opts && opts.cls ? ' ' + opts.cls : '') });
      el.appendChild(root);
      var dead = false;
      function update() {
        if (dead) return;
        var ae = document.activeElement;
        var key = ae && root.contains(ae) ? ae.getAttribute('data-fw-key') : null;
        var frag = document.createDocumentFragment();
        add(frag, render());
        while (root.firstChild) root.removeChild(root.firstChild);
        root.appendChild(frag);
        root.hidden = !root.firstChild;
        if (key) {
          var nx = root.querySelector('[data-fw-key="' + key.replace(/"/g, '') + '"]');
          if (nx && !nx.disabled) { try { nx.focus({ preventScroll: true }); } catch (e) { nx.focus(); } }
        }
      }
      var off = FW.onChange(function () { update(); });
      update();
      return {
        update: update,
        destroy: function () {
          if (dead) return;
          dead = true;
          if (typeof off === 'function') off();
          if (root.parentNode) root.parentNode.removeChild(root);
        },
        root: root
      };
    }

    // ---------- 1. Wallet ----------
    FW.mountWallet = function (el, o) {
      o = o || {};
      var app = o.app, skin = o.skin;
      var st = { tab: 'wallet', view: 'main', ticketId: null, approved: {}, busy: false, msg: '' };
      var secretsBox = null;
      var m;
      function go(patch) { for (var k in patch) st[k] = patch[k]; m.update(); }

      function approve(t) {
        if (st.busy || typeof o.pinCheck !== 'function') return;
        st.busy = true;
        var p;
        try { p = Promise.resolve(o.pinCheck()); } catch (e) { p = Promise.resolve(false); }
        p.then(function (ok) {
          st.busy = false;
          if (ok) { FW.markUsed(t.id); st.approved[t.id] = true; }
          m.update();
        }, function () { st.busy = false; m.update(); });
      }

      function approveArea(t) {
        if (t.status === 'used') return st.approved[t.id] ? h('p', { 'class': 'fw-ok', text: 'Approved. Have fun!' }) : h('span', { 'class': 'fw-muted', text: 'Used \u2713' });
        if (typeof o.pinCheck !== 'function') return null;
        return btn('Grown-up: approve', function () { approve(t); }, { key: 'approve-' + t.id, disabled: st.busy });
      }

      function ticketCard(t, big, n) {
        var line2 = 'earned in ' + appName(t.app) + (t.status === 'used' ? '' : ' \u00B7 ' + (n.showGrownUp || 'Show a grown-up!'));
        return h('div', { 'class': 'fw-ticket' + (big ? ' fw-ticket-big' : '') + (t.status === 'used' ? ' fw-ticket-used' : ''), 'data-ticket': t.id }, [
          h('span', { 'class': 'fw-ticket-emoji', 'aria-hidden': 'true', text: t.emoji || '\uD83C\uDF9F\uFE0F' }),
          h('div', { 'class': 'fw-ticket-body' }, [
            h('div', { 'class': 'fw-item-name', text: t.rewardText || '' }),
            h('div', { 'class': 'fw-muted fw-small', text: line2 })
          ]),
          approveArea(t)
        ]);
      }

      function viewPick(n) {
        var cs = claimState(n);
        var r = cs.r;
        return [
          h('div', { 'class': 'fw-row', style: 'margin-bottom:12px' }, [btn('\u2190 Back', function () { go({ view: 'main', msg: '' }); }, { cls: 'fw-btn-quiet', key: 'back' })]),
          h('h2', { 'class': 'fw-h2', text: n.claim || 'Claim a reward' }),
          h('div', { 'class': 'fw-reward-list' }, (r.list || []).map(function (rw) {
            var c = FW.canClaim(rw.id) || {};
            var cost = rw.price || 6;
            return h('button', {
              type: 'button', 'class': 'fw-btn fw-reward', disabled: !c.ok, key: 'rw-' + rw.id, 'data-reward': rw.id,
              onclick: function () {
                var t = FW.claim(rw.id, app);
                if (t) go({ view: 'ticket', ticketId: t.id, msg: '' });
                else go({ msg: 'Not enough yet.' });
              }
            }, [
              h('span', { 'class': 'fw-ticket-emoji', 'aria-hidden': 'true', text: rw.emoji || '\uD83C\uDF81' }),
              h('span', { text: rw.text }),
              h('span', { 'class': 'fw-muted fw-small', text: '\uD83E\uDE99 ' + cost + ' ' + tokWord(cost) + (c.ok ? '' : c.why === 'short' ? ' \u00B7 ' + missingText(n, c) : '') })
            ]);
          })),
          st.msg ? h('p', { 'class': 'fw-line', text: st.msg }) : null
        ];
      }

      function viewTicket(n) {
        var t = (FW.tickets() || []).filter(function (x) { return x.id === st.ticketId; })[0];
        if (!t) { st.view = 'main'; return viewMain(n); }
        return [
          h('h2', { 'class': 'fw-h2', text: n.ticket || 'Ticket' }),
          ticketCard(t, true, n),
          h('div', { 'class': 'fw-row' }, [btn('Done', function () { go({ view: 'main' }); }, { cls: t.status === 'used' ? 'fw-btn-primary fw-btn-big' : 'fw-btn-quiet', key: 'done' })])
        ];
      }

      function viewMain(n) {
        var ts = triState(n);
        var b = ts.b;
        var out = [];
        // The full set
        var svg = starcrestSVG(ts.fr, m.uid, 'fw-tri', (n.starcrest || 'Starcrest') + ': ' + ts.label, ts.apps);
        var w = Number(svg.getAttribute('data-w')) || 100;
        svg.setAttribute('width', String(Math.round(w * 1.9)));
        svg.setAttribute('height', String(Math.round(87 * 1.9)));
        out.push(h('section', { 'class': 'fw-card fw-tri-wrap' }, [
          svg,
          h('p', { 'class': 'fw-tri-label', text: ts.label }),
          ts.any ? h('p', { 'class': 'fw-muted fw-small', style: 'margin:4px 0 0', text: ts.apps.map(function (a) { return shardName(n, a) + ' ' + (b[a] || 0); }).join(' \u00B7 ') }) : null
        ]));
        // Hint (and "New" cards for apps in the set that have never earned anything)
        var low = FW.lowest(skin);
        var lowNew = low && (low.isNew || isNewApp(low.app));
        // one calm card: the apps in the set he has not tried yet (or the hint for the one furthest behind),
        // with a button for every other app
        var fresh = ts.apps.filter(function (a) { return a !== app && isNewApp(a); });
        var others = FW.APPS.filter(function (a) { return a !== app; });
        var lead = fresh.length ? 'New: ' + listJoin(fresh.map(appName)) + '!' : low && low.text && low.app !== app ? low.text : others.length ? 'Try the other quests:' : '';
        if (lead) {
          out.push(h('section', { 'class': 'fw-card fw-hint' + (fresh.length ? ' fw-new' : ''), 'data-new': fresh.length ? fresh.join(' ') : null }, [
            h('p', { style: 'margin:0 0 10px' + (fresh.length ? ';font-weight:700' : ''), text: lead }),
            h('div', { 'class': 'fw-row' }, others.map(function (a) {
              var strong = fresh.indexOf(a) >= 0 || (!fresh.length && low && low.app === a);
              return btn(appName(a), null, { href: info(a).path, cls: strong ? 'fw-btn-primary' : '' });
            }))
          ]));
        }
        // Gemcoins + goal
        var gp = FW.goalProgress(app);
        out.push(h('section', { 'class': 'fw-card' }, [
          h('div', { 'class': 'fw-gemcoin-row' }, [
            h('div', { 'class': 'fw-row' }, [gemcoinIcon(28), h('span', { 'class': 'fw-big-num', text: String(b.gemcoins || 0) }), h('span', { 'class': 'fw-muted', text: gemcoinWord(n, b.gemcoins) })]),
            typeof o.onOpenMarket === 'function' ? btn(n.market || 'Market', function () { o.onOpenMarket(); }, { key: 'open-market' }) : null
          ]),
          gp && gp.item ? h('div', { style: 'margin-top:12px' }, [
            h('div', { 'class': 'fw-small' }, [(n.goal || 'Goal') + ': ', h('b', { text: itemName(gp.item, skin) }), ' \u00B7 ' + gp.have + '/' + gp.price]),
            h('div', { 'class': 'fw-bar', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': String(gp.price), 'aria-valuenow': String(Math.min(gp.have, gp.price)) }, [h('span', { style: 'width:' + Math.max(0, Math.min(100, gp.pct || 0)) + '%' })])
          ]) : null
        ]));
        // Today
        var td = FW.today() || {};
        var tmin = (FW.timeToday() || {}).apps || {}; // 1.3: the same minutes as the today chip (all his laptops)
        out.push(h('section', { 'class': 'fw-card' }, [
          h('h2', { 'class': 'fw-h2', text: 'Today' }),
          h('div', { 'class': 'fw-today' }, FW.APPS.map(function (a) {
            var d = td[a] || {};
            return h('div', { 'class': 'fw-today-col', style: 'border-top-color:' + info(a).color }, [
              h('b', { text: appName(a) }),
              h('div', { text: (tmin[a] != null ? tmin[a] : d.minutes || 0) + ' min' }),
              h('div', { text: (d.shards || 0) + ' ' + shardName(n, a) })
            ]);
          }))
        ]));
        // Tokens (1.3)
        var tt = FW.timeToday();
        out.push(h('section', { 'class': 'fw-card fw-tokens-card', 'data-tokens': String(tt.balance) }, [
          h('span', { 'class': 'fw-big-num', text: '\uD83E\uDE99 ' + tt.balance }),
          h('div', null, [h('b', { text: tokWord(tt.balance) + ' saved' }), h('div', { 'class': 'fw-small', text: 'Today ' + tt.minutes + '/' + tt.goal + ' min \u00b7 \uD83E\uDE99 ' + tt.tokens + ' today' }), h('div', { 'class': 'fw-muted fw-small', text: ruleLine(tt) }), tt.atRisk ? h('div', { 'class': 'fw-gentle fw-small', text: 'Learn ' + tt.missedGoal + ' min today to keep your \uD83E\uDE99' }) : null]),
          btn('My time today', function () { openTimeSheet({ app: app, skin: skin }); }, { key: 'open-time' })
        ]));
        // Claim
        var cs = claimState(n);
        out.push(h('section', { 'class': 'fw-card' }, [
          btn(n.claim || 'Claim a reward', function () { go({ view: 'pick', msg: '' }); }, { cls: 'fw-btn-primary fw-btn-big', disabled: !cs.ok, key: 'claim' }),
          cs.line ? h('p', { 'class': 'fw-line', text: cs.line }) : null
        ]));
        // My tickets
        var all = FW.tickets() || [];
        var earned = all.filter(function (t) { return t.status !== 'used'; });
        var used = all.filter(function (t) { return t.status === 'used'; }).slice(0, 3);
        out.push(h('section', { 'class': 'fw-card' }, [
          h('h2', { 'class': 'fw-h2', text: 'My tickets' }),
          earned.length || used.length ? earned.concat(used).map(function (t) { return ticketCard(t, false, n); }) : h('p', { 'class': 'fw-muted', style: 'margin:0', text: 'No tickets yet.' })
        ]));
        return out;
      }

      function render() {
        var n = names(skin);
        var hasSecrets = typeof o.renderSecrets === 'function';
        if (!hasSecrets) st.tab = 'wallet';
        var out = [];
        if (hasSecrets) {
          out.push(h('div', { 'class': 'fw-tabs', role: 'tablist' }, [
            h('button', { type: 'button', role: 'tab', 'class': 'fw-btn fw-tab', 'aria-selected': String(st.tab === 'wallet'), key: 'tab-wallet', onclick: function () { go({ tab: 'wallet' }); } }, n.wallet || 'Wallet'),
            h('button', {
              type: 'button', role: 'tab', 'class': 'fw-btn fw-tab', 'aria-selected': String(st.tab === 'secrets'), key: 'tab-secrets',
              onclick: function () {
                if (st.tab === 'secrets') return;
                secretsBox = h('div', { 'class': 'fw-secrets' });
                o.renderSecrets(secretsBox);
                go({ tab: 'secrets' });
              }
            }, n.secrets || 'Secrets')
          ]));
        }
        if (st.tab === 'secrets' && secretsBox) out.push(secretsBox);
        else if (st.view === 'pick') out.push(viewPick(n));
        else if (st.view === 'ticket') out.push(viewTicket(n));
        else out.push(viewMain(n));
        return h('div', { 'class': 'fw-page fw-wallet' }, out);
      }

      m = { uid: 'fw' + (++uidSeq) };
      var base = makeMount(el, render);
      m.update = base.update;
      return { update: base.update, destroy: base.destroy };
    };

    // ---------- 2. Market + Room ----------
    FW.mountMarket = function (el, o) {
      o = o || {};
      var app = o.app, skin = o.skin, imageFor = o.imageFor;
      var st = { tab: 'market', cat: null, confirm: null, msg: null };
      var base;
      function go(patch) { for (var k in patch) st[k] = patch[k]; base.update(); }

      function priceTag(n, price) {
        return h('span', { 'class': 'fw-price' }, [gemcoinIcon(16), String(price), h('span', { 'class': 'fw-muted fw-small', text: gemcoinWord(n, price) })]);
      }

      function actions(item, n, inv, b) {
        var name = itemName(item, skin);
        var owned = owns(inv, item.id);
        var eq = inv.equipped || {};
        if (st.confirm === item.id && !owned) {
          return h('div', { 'class': 'fw-confirm' }, [
            h('p', { style: 'margin:0', text: 'Buy ' + name + ' for ' + item.price + ' ' + gemcoinWord(n, item.price) + '?' }),
            btn('Yes', function () {
              var r = FW.buy(item.id) || {};
              if (r.ok) {
                if (inv.goal === item.id) FW.setGoal(null);
                go({ confirm: null, msg: { ok: true, text: 'It is yours: ' + name + '!' } });
              } else {
                go({ confirm: null, msg: { ok: false, text: r.why === 'short' ? 'Not enough ' + gemcoinWord(n, 2) + ' yet.' : r.why === 'owned' ? 'You already have it.' : 'That item is not here.' } });
              }
            }, { cls: 'fw-btn-primary', key: 'yes-' + item.id }),
            btn('Not now', function () { go({ confirm: null }); }, { key: 'no-' + item.id })
          ]);
        }
        var main;
        if (owned) {
          if (item.slot) {
            var on = eq[item.slot] === item.id;
            main = on ? btn('Equipped', null, { disabled: true, pressed: true, key: 'eq-' + item.id })
              : btn('Equip', function () { FW.equip(item.slot, item.id); base.update(); }, { key: 'eq-' + item.id });
          } else main = btn('Owned', null, { disabled: true, key: 'own-' + item.id });
          return main;
        }
        var short = (item.price || 0) - (b.gemcoins || 0);
        main = short > 0 ? btn(short + ' more', null, { disabled: true, key: 'buy-' + item.id, label: 'Buy ' + name + ': ' + short + ' more ' + gemcoinWord(n, short) + ' needed' })
          : btn('Buy', function () { go({ confirm: item.id, msg: null }); }, { cls: 'fw-btn-primary', key: 'buy-' + item.id, label: 'Buy ' + name });
        var pinned = inv.goal === item.id;
        var pin = btn(pinned ? '\uD83D\uDCCC Saving for this' : '\uD83D\uDCCC Save for this', function () { FW.setGoal(pinned ? null : item.id); base.update(); },
          { cls: 'fw-btn-quiet fw-pin', pressed: pinned, key: 'pin-' + item.id });
        return [main, pin];
      }

      function card(item, n, inv, b, featured) {
        var body = [
          featured ? h('span', { 'class': 'fw-badge', text: 'New this week' }) : null,
          h('div', { 'class': 'fw-item-name', text: itemName(item, skin) }),
          h('div', { 'class': 'fw-muted fw-small fw-item-cat', text: FW.catName(item.cat, skin) }),
          priceTag(n, item.price)
        ];
        if (featured) {
          return h('div', { 'class': 'fw-item fw-item-featured', 'data-item': item.id }, [
            visual(item, imageFor),
            h('div', { 'class': 'fw-item-body' }, [body, h('div', { 'class': 'fw-row', style: 'margin-top:8px' }, actions(item, n, inv, b))])
          ]);
        }
        return h('div', { 'class': 'fw-item', 'data-item': item.id }, [visual(item, imageFor), body, actions(item, n, inv, b)]);
      }

      function viewMarket(n) {
        var b = FW.balance() || {};
        var inv = FW.inventory() || {};
        var items = FW.catalog(app) || [];
        var weekly = FW.weeklyItem(app);
        var aff = FW.affordable(app);
        var cats = [];
        CAT_ORDER.concat(items.map(function (i) { return i.cat; })).forEach(function (c) {
          if (cats.indexOf(c) < 0 && items.some(function (i) { return i.cat === c; })) cats.push(c);
        });
        // A long catalog opens on its first category so the page stays short; "All" is one tap away.
        if (st.cat == null) st.cat = items.length > 16 && cats.length ? cats[0] : 'all';
        if (st.cat !== 'all' && cats.indexOf(st.cat) < 0) st.cat = 'all';
        var shown = items.filter(function (i) { return (!weekly || i.id !== weekly.id) && (st.cat === 'all' || i.cat === st.cat); });
        return [
          h('div', { 'class': 'fw-row', style: 'justify-content:space-between;margin:0 0 10px' }, [
            h('h2', { 'class': 'fw-h2', style: 'margin:0', text: n.market || 'Market' }),
            h('span', { 'class': 'fw-price', 'aria-label': (b.gemcoins || 0) + ' ' + gemcoinWord(n, b.gemcoins) }, [gemcoinIcon(20), h('b', { text: String(b.gemcoins || 0) })])
          ]),
          st.msg ? h('p', { 'class': 'fw-note ' + (st.msg.ok ? 'fw-ok' : 'fw-err'), role: 'status', text: st.msg.text }) : null,
          aff ? h('p', { 'class': 'fw-note', text: affordableText(n, itemName(aff, skin)) }) : null,
          weekly ? card(weekly, n, inv, b, true) : null,
          h('div', { 'class': 'fw-chips', role: 'group', 'aria-label': 'Categories' }, [
            btn('All', function () { go({ cat: 'all' }); }, { cls: 'fw-chip', pressed: st.cat === 'all', key: 'cat-all' })
          ].concat(cats.map(function (c) {
            return btn(FW.catName(c, skin), function () { go({ cat: c }); }, { cls: 'fw-chip', pressed: st.cat === c, key: 'cat-' + c });
          }))),
          shown.length ? h('div', { 'class': 'fw-grid' }, shown.map(function (i) { return card(i, n, inv, b, false); }))
            : h('p', { 'class': 'fw-muted', text: 'Nothing here yet.' })
        ];
      }

      function viewRoom(n) {
        var inv = FW.inventory() || {};
        var eq = inv.equipped || {};
        var items = (FW.catalog(app) || []).filter(function (i) { return owns(inv, i.id); });
        var out = [h('h2', { 'class': 'fw-h2', text: n.room || 'Room' })];
        if (!items.length) {
          out.push(h('div', { 'class': 'fw-card', style: 'text-align:center' }, [
            h('p', { style: 'margin:0 0 12px', text: 'Your room is waiting for its first treasure.' }),
            btn(n.market || 'Market', function () { go({ tab: 'market' }); }, { cls: 'fw-btn-primary', key: 'to-market' })
          ]));
          return out;
        }
        var cats = [];
        CAT_ORDER.concat(items.map(function (i) { return i.cat; })).forEach(function (c) {
          if (cats.indexOf(c) < 0 && items.some(function (i) { return i.cat === c; })) cats.push(c);
        });
        cats.forEach(function (c) {
          out.push(h('h3', { 'class': 'fw-h3', text: FW.catName(c, skin) }));
          out.push(h('div', { 'class': 'fw-shelf' }, items.filter(function (i) { return i.cat === c; }).map(function (i) {
            var on = i.slot && eq[i.slot] === i.id;
            return h('div', { 'class': 'fw-item', 'data-item': i.id }, [
              visual(i, imageFor),
              h('div', { 'class': 'fw-item-name', text: itemName(i, skin) }),
              on ? h('span', { 'class': 'fw-badge', text: 'Equipped' })
                : i.slot ? btn('Equip', function () { FW.equip(i.slot, i.id); base.update(); }, { key: 'req-' + i.id }) : null
            ]);
          })));
        });
        return out;
      }

      function render() {
        var n = names(skin);
        return h('div', { 'class': 'fw-page fw-page-wide fw-market' }, [
          h('div', { 'class': 'fw-tabs', role: 'tablist' }, [
            h('button', { type: 'button', role: 'tab', 'class': 'fw-btn fw-tab', 'aria-selected': String(st.tab === 'market'), key: 'tab-market', onclick: function () { go({ tab: 'market' }); } }, n.market || 'Market'),
            h('button', { type: 'button', role: 'tab', 'class': 'fw-btn fw-tab', 'aria-selected': String(st.tab === 'room'), key: 'tab-room', onclick: function () { go({ tab: 'room', confirm: null, msg: null }); } }, n.room || 'Room')
          ]),
          st.tab === 'room' ? viewRoom(n) : viewMarket(n)
        ]);
      }

      base = makeMount(el, render);
      return { update: base.update, destroy: base.destroy };
    };

    // ---------- 3. Parent corner ----------
    FW.mountParent = function (el, o) {
      o = o || {};
      var skin = o.skin;
      var st = { sd: null, rd: null, ledger: 'all', week: 0, adj: { app: FW.APPS[0], amount: '', reason: '' }, msg: {} };
      var base;
      function go(patch) { for (var k in patch) st[k] = patch[k]; base.update(); }

      function settingsDraft() {
        if (!st.sd) {
          var s0 = FW.settings() || {}, r0 = FW.rewards() || {};
          var pa = {};
          FW.APPS.forEach(function (a) { pa[a] = s0.perApp ? s0.perApp[a] : 0; });
          st.sd = { mode: s0.mode || 'balanced', perApp: pa, set: inSet(), minutesPerShard: s0.minutesPerShard, dailyTimeCap: s0.dailyTimeCap,
            comebackDailyCap: s0.comebackDailyCap, enabled: !!r0.enabled, weeklyCap: r0.weeklyCap };
        }
        return st.sd;
      }
      function rewardsDraft() {
        if (!st.rd) {
          var r0 = FW.rewards() || {};
          st.rd = { list: (r0.list || []).map(function (r) { return { id: r.id, emoji: r.emoji || '', text: r.text || '', cost: r.cost || 1, price: r.price || 6 }; }) };
        }
        return st.rd;
      }

      function numField(label, obj, key, lo, hi, fkey) {
        return h('label', { 'class': 'fw-field' }, [
          label + ' (' + lo + '\u2013' + hi + ')',
          h('input', {
            'class': 'fw-input', type: 'number', inputmode: 'numeric', min: lo, max: hi, step: 1, value: obj[key] == null ? '' : String(obj[key]),
            key: fkey, name: fkey, oninput: function (e) { obj[key] = e.target.value; }
          })
        ]);
      }

      function secSettings(n) {
        var d = settingsDraft();
        return h('section', { 'class': 'fw-card', 'data-sec': 'settings' }, [
          h('h2', { 'class': 'fw-h2', text: 'Settings' }),
          h('div', { 'class': 'fw-row', role: 'group', 'aria-label': 'Mode', style: 'margin:0 0 12px' }, [
            btn('Balanced', function () { d.mode = 'balanced'; base.update(); }, { pressed: d.mode !== 'any', key: 'mode-balanced' }),
            btn('Any app', function () { d.mode = 'any'; base.update(); }, { pressed: d.mode === 'any', key: 'mode-any' })
          ]),
          h('p', { 'class': 'fw-muted fw-small', style: 'margin:0 0 10px', text: d.mode === 'any'
            ? 'Any mix of shards from any app makes one ' + (n.starcrest || 'Starcrest') + '.'
            : 'Each app gives its own piece of the ' + (n.starcrest || 'Starcrest') + '.' }),
          h('h3', { 'class': 'fw-h3', text: 'Apps in the set' }),
          h('div', { 'class': 'fw-row', role: 'group', 'aria-label': 'Apps in the set', style: 'margin:0 0 12px' }, FW.APPS.map(function (a) {
            var on = d.set.indexOf(a) >= 0;
            return h('label', { 'class': 'fw-btn fw-check', 'data-app': a }, [
              h('input', { type: 'checkbox', checked: on, disabled: on && d.set.length <= 1, key: 'set-' + a, name: 'set-' + a,
                onchange: function (e) {
                  if (e.target.checked) { if (d.set.indexOf(a) < 0) d.set.push(a); }
                  else if (d.set.length > 1) d.set = d.set.filter(function (x) { return x !== a; });
                  d.set = FW.APPS.filter(function (x) { return d.set.indexOf(x) >= 0; });
                  base.update();
                } }),
              h('span', { 'class': 'fw-dot', style: 'background:' + info(a).color }),
              appName(a)
            ]);
          })),
          d.mode === 'any' ? h('p', { 'class': 'fw-small fw-any-cost', style: 'margin:0 0 12px' }, ['Cost of one ' + (n.starcrest || 'Starcrest') + ': ',
            h('b', { text: String((FW.settings() || {}).anyCost) }), ' shards (set by the apps in the set).']) : null,
          h('div', { 'class': 'fw-fields' }, (d.mode === 'any' ? [] : FW.APPS.filter(function (a) { return d.set.indexOf(a) >= 0; }).map(function (a) {
            return numField(appName(a) + ' \u00B7 ' + shardName(n, a), d.perApp, a, 0, 10, 'per-' + a);
          })).concat([
            numField('Minutes per shard', d, 'minutesPerShard', 1, 60, 'minutesPerShard'),
            numField('Daily time cap', d, 'dailyTimeCap', 0, 24, 'dailyTimeCap'),
            numField('Comeback daily cap', d, 'comebackDailyCap', 0, 10, 'comebackDailyCap'),
            numField('Weekly ticket cap', d, 'weeklyCap', 0, 14, 'weeklyCap')
          ])),
          h('div', { 'class': 'fw-row', style: 'margin:0 0 12px' }, [
            btn(d.enabled ? 'Reward tickets: on' : 'Reward tickets: off', function () { d.enabled = !d.enabled; base.update(); }, { pressed: d.enabled, key: 'tickets-on' })
          ]),
          h('div', { 'class': 'fw-row' }, [
            btn('Save', function () {
              var pa = {};
              FW.APPS.forEach(function (a) { pa[a] = clampInt(d.perApp[a], 0, 10, 0); });
              FW.setSettings({ mode: d.mode === 'any' ? 'any' : 'balanced', perApp: pa, appsInSet: d.set.length ? d.set.slice() : FW.APPS.slice(),
                minutesPerShard: clampInt(d.minutesPerShard, 1, 60, 1), dailyTimeCap: clampInt(d.dailyTimeCap, 0, 24, 0),
                comebackDailyCap: clampInt(d.comebackDailyCap, 0, 10, 0) });
              var cur = FW.rewards() || {};
              FW.saveRewards({ enabled: !!d.enabled, weeklyCap: clampInt(d.weeklyCap, 0, 14, 0), list: cur.list || [] });
              st.msg.settings = 'Saved.';
              go({ sd: null });
            }, { cls: 'fw-btn-primary', key: 'save-settings' }),
            st.msg.settings ? h('span', { 'class': 'fw-ok', role: 'status', text: st.msg.settings }) : null
          ])
        ]);
      }

      function secRewards(n) {
        var d = rewardsDraft();
        return h('section', { 'class': 'fw-card', 'data-sec': 'rewards' }, [
          h('h2', { 'class': 'fw-h2', text: 'Rewards' }),
          d.list.length ? null : h('p', { 'class': 'fw-line', 'data-fw-empty': 'rewards', text: 'No rewards yet. Add 1 to 3 that your child can earn with tokens, for example “Pick the family game” or “A trip to the park”.' }),
          d.list.map(function (r, i) {
            return h('div', { 'class': 'fw-rw-row', 'data-row': String(i) }, [
              h('input', { 'class': 'fw-input', 'aria-label': 'Emoji', maxlength: 8, value: r.emoji, key: 'rw-emoji-' + i, oninput: function (e) { r.emoji = e.target.value; } }),
              h('input', { 'class': 'fw-input', 'aria-label': 'Reward', placeholder: 'Reward', maxlength: 80, value: r.text, key: 'rw-text-' + i, oninput: function (e) { r.text = e.target.value; } }),
              h('input', { 'class': 'fw-input', type: 'number', min: '1', max: '100', 'aria-label': 'Price in tokens', value: String(r.price || 6), key: 'rw-price-' + i, oninput: function (e) { r.price = clampInt(e.target.value, 1, 100, 6); } }),
              btn('Remove', function () { d.list.splice(i, 1); base.update(); }, { key: 'rw-del-' + i })
            ]);
          }),
          h('p', { 'class': 'fw-muted fw-small', text: 'Price is in tokens (\uD83E\uDE99): every 10 minutes of learning = 1 token (up to 6 a day); a full ' + (n.starcrest || 'Starcrest') + ' = 6. Up to 8 rewards.' }),
          h('div', { 'class': 'fw-row' }, [
            btn('Add a reward', function () {
              d.list.push({ id: 'r' + Date.now().toString(36) + Math.floor(Math.random() * 1e4).toString(36), emoji: '\uD83C\uDF81', text: '', cost: 1, price: 6 });
              base.update();
            }, { disabled: d.list.length >= 8, key: 'rw-add' }),
            btn('Save rewards', function () {
              var cur = FW.rewards() || {};
              var list = d.list.filter(function (r) { return String(r.text).trim(); }).slice(0, 8).map(function (r) {
                return { id: r.id, emoji: String(r.emoji).trim() || '\uD83C\uDF81', text: String(r.text).trim(), cost: clampInt(Math.ceil((r.price || 6) / 6), 1, 5, 1), price: clampInt(r.price, 1, 100, 6) };
              });
              FW.saveRewards({ enabled: !!cur.enabled, weeklyCap: cur.weeklyCap, list: list });
              st.msg.rewards = 'Saved.';
              go({ rd: null });
            }, { cls: 'fw-btn-primary', key: 'rw-save' }),
            st.msg.rewards ? h('span', { 'class': 'fw-ok', role: 'status', text: st.msg.rewards }) : null
          ])
        ]);
      }

      function secLedger() {
        var evs = FW.events({ app: st.ledger === 'all' ? undefined : st.ledger, limit: 50 }) || [];
        return h('section', { 'class': 'fw-card', 'data-sec': 'ledger' }, [
          h('h2', { 'class': 'fw-h2', text: 'Ledger' }),
          h('div', { 'class': 'fw-chips', role: 'group', 'aria-label': 'Filter' }, [btn('All', function () { go({ ledger: 'all' }); }, { cls: 'fw-chip', pressed: st.ledger === 'all', key: 'lg-all' })]
            .concat(FW.APPS.map(function (a) { return btn(appName(a), function () { go({ ledger: a }); }, { cls: 'fw-chip', pressed: st.ledger === a, key: 'lg-' + a }); }))),
          evs.length ? h('div', { 'class': 'fw-ledger' }, evs.slice(0, 50).map(function (e) {
            return h('div', { 'class': 'fw-ev', 'data-ev': e.id }, [
              h('span', {}, [h('span', { 'class': 'fw-muted', text: fmtTime(e.at) }), ' \u00B7 ' + appName(e.app) + ' \u00B7 ', h('b', { text: e.kind })]),
              h('span', { 'class': 'fw-ev-amt', style: 'color:' + ((e.amount || 0) < 0 ? '#a33a2a' : 'var(--fw-accent)'), text: signed(e.amount) }),
              e.reason ? h('span', { 'class': 'fw-ev-reason', text: e.reason }) : null
            ]);
          })) : h('p', { 'class': 'fw-muted', style: 'margin:0', text: 'No events yet.' })
        ]);
      }

      function secWeekly() {
        var rep = FW.weeklyReport(st.week) || { apps: {} };
        return h('section', { 'class': 'fw-card', 'data-sec': 'weekly' }, [
          h('h2', { 'class': 'fw-h2', text: 'Weekly report' }),
          h('div', { 'class': 'fw-row', style: 'margin:0 0 8px' }, [
            btn('This week', function () { go({ week: 0 }); }, { pressed: st.week === 0, key: 'wk-0' }),
            btn('Last week', function () { go({ week: 1 }); }, { pressed: st.week === 1, key: 'wk-1' }),
            rep.from ? h('span', { 'class': 'fw-muted fw-small', text: fmtDate(rep.from) + ' \u2013 ' + fmtDate(rep.to) }) : null
          ]),
          h('table', { 'class': 'fw-table' }, [
            h('thead', {}, h('tr', {}, ['App', 'Minutes', 'Shards', 'Gemcoins', 'Tickets'].map(function (t) { return h('th', { scope: 'col', text: t }); }))),
            h('tbody', {}, FW.APPS.map(function (a) {
              var r = (rep.apps && rep.apps[a]) || {};
              return h('tr', {}, [h('td', { text: appName(a) }), h('td', { text: String(r.minutes || 0) }), h('td', { text: String(r.shards || 0) }),
                h('td', { text: String(r.gemcoins || 0) }), h('td', { text: String(r.tickets || 0) })]);
            }))
          ])
        ]);
      }

      function secTickets() {
        var ts = FW.tickets() || [];
        return h('section', { 'class': 'fw-card', 'data-sec': 'tickets' }, [
          h('h2', { 'class': 'fw-h2', text: 'Tickets' }),
          ts.length ? ts.map(function (t) {
            return h('div', { 'class': 'fw-ticket' + (t.status === 'used' ? ' fw-ticket-used' : ''), 'data-ticket': t.id }, [
              h('span', { 'class': 'fw-ticket-emoji', 'aria-hidden': 'true', text: t.emoji || '\uD83C\uDF9F\uFE0F' }),
              h('div', { 'class': 'fw-ticket-body' }, [
                h('div', { 'class': 'fw-item-name', text: t.rewardText || '' }),
                h('div', { 'class': 'fw-muted fw-small', text: appName(t.app) + ' \u00B7 ' + fmtTime(t.earnedAt) + (t.status === 'used' ? ' \u00B7 used ' + fmtTime(t.usedAt) : '') })
              ]),
              t.status === 'used' ? h('span', { 'class': 'fw-muted', text: 'Used \u2713' })
                : btn('Mark as used', function () { FW.markUsed(t.id); base.update(); }, { key: 'mu-' + t.id })
            ]);
          }) : h('p', { 'class': 'fw-muted', style: 'margin:0', text: 'No tickets yet.' })
        ]);
      }

      function secAdjust(n) {
        var a = st.adj;
        return h('section', { 'class': 'fw-card', 'data-sec': 'adjust' }, [
          h('h2', { 'class': 'fw-h2', text: 'Manual adjust' }),
          h('div', { 'class': 'fw-fields' }, [
            h('label', { 'class': 'fw-field' }, ['What',
              h('select', { 'class': 'fw-input', key: 'adj-app', name: 'adj-app', onchange: function (e) { a.app = e.target.value; } },
                FW.APPS.map(function (x) { return h('option', { value: x, selected: a.app === x }, appName(x) + ' \u00B7 ' + shardName(n, x)); })
                  .concat([h('option', { value: 'gemcoins', selected: a.app === 'gemcoins' }, n.gemcoins ? n.gemcoins.charAt(0).toUpperCase() + n.gemcoins.slice(1) : 'Gemcoins'), h('option', { value: 'tokens', selected: a.app === 'tokens' }, 'Tokens \uD83E\uDE99')]))
            ]),
            numField('Amount', a, 'amount', -20, 20, 'adj-amount'),
            h('label', { 'class': 'fw-field' }, ['Reason (required)',
              h('input', { 'class': 'fw-input', type: 'text', maxlength: 120, value: a.reason, key: 'adj-reason', name: 'adj-reason', oninput: function (e) { a.reason = e.target.value; } })])
          ]),
          h('div', { 'class': 'fw-row' }, [
            btn('Apply', function () {
              var amt = parseInt(a.amount, 10);
              var reason = String(a.reason || '').trim();
              if (isNaN(amt) || amt === 0 || amt < -20 || amt > 20) { st.msg.adjust = { ok: false, text: 'Pick an amount from \u221220 to 20 (not 0).' }; base.update(); return; }
              if (!reason) { st.msg.adjust = { ok: false, text: 'Add a reason.' }; base.update(); return; }
              if (a.app === 'gemcoins') FW.adjustGemcoins(amt, reason); else FW.adjust(a.app, amt, reason);
              st.msg.adjust = { ok: true, text: 'Applied ' + signed(amt) + '.' };
              a.amount = ''; a.reason = '';
              base.update();
            }, { cls: 'fw-btn-primary', key: 'adj-apply' }),
            st.msg.adjust ? h('span', { 'class': st.msg.adjust.ok ? 'fw-ok' : 'fw-err', role: 'status', text: st.msg.adjust.text }) : null
          ])
        ]);
      }

      // 1.3: missed days (last 14) with "Excuse" (sick, travel); the PIN already guards this corner
      function secMissed() {
        var tkn = FW.tokens();
        var since = FW.timeDays(14)[0].day;
        var miss = tkn.lines.filter(function (l) { return (l.kind === 'missed' || l.kind === 'excuse') && l.day >= since; });
        var td = FW.timeToday();
        return h('section', { 'class': 'fw-card', 'data-sec': 'missed' }, [
          h('h2', { 'class': 'fw-h2', text: 'Tokens \u00B7 missed days' }),
          h('p', { 'class': 'fw-small', text: '\uD83E\uDE99 ' + tkn.balance + ' saved. Every ' + td.perMinutes + ' minutes = 1 \uD83E\uDE99 (up to ' + td.dailyMax + ' a day).' + (td.missedRule ? ' Under ' + td.missedGoal + ' minutes in a day: \u2212' + td.missedTake + ' \uD83E\uDE99 (never below 0).' : ' The missed-day rule is off.') }),
          miss.length ? h('div', null, miss.map(function (l) {
            return h('div', { 'class': 'fw-missed', 'data-day': l.day }, [
              h('b', { text: l.day }),
              h('span', { 'class': 'fw-muted', text: l.why + (l.kind === 'missed' ? ' \u00B7 ' + l.n + ' \uD83E\uDE99' : '') }),
              l.kind === 'missed' ? btn('Excuse this day', function () { FW.excuseDay(l.day, 'Excused by a grown-up'); st.msg.missed = { ok: true, text: 'Excused ' + l.day + '.' }; base.update(); }, { key: 'excuse-' + l.day }) : h('span', { 'class': 'fw-ok', text: '\u2714 Excused' })
            ]);
          })) : h('p', { 'class': 'fw-muted', text: 'No missed days in the last 2 weeks.' }),
          st.msg.missed ? h('p', { 'class': st.msg.missed.ok ? 'fw-ok' : 'fw-err', role: 'status', text: st.msg.missed.text }) : null
        ]);
      }

      function render() {
        var n = names(skin);
        var appList = FW.APPS.map(appName);
        var shared = appList.length > 1 ? appList.slice(0, -1).join(', ') + ' and ' + appList[appList.length - 1] : appList.join('');
        return h('div', { 'class': 'fw-page fw-page-wide fw-parent' }, [
          h('h2', { 'class': 'fw-h2', text: 'Parent corner \u203A Rewards' }),
          secSettings(n), secRewards(n), secMissed(), secLedger(), secWeekly(), secTickets(), secAdjust(n),
          h('p', { 'class': 'fw-muted fw-small fw-shared-note', text: 'Shared by ' + shared + ' on this browser.' })
        ]);
      }

      base = makeMount(el, render);
      return { update: base.update, destroy: base.destroy };
    };

    // ---------- 4. Goal bar ----------
    FW.mountGoal = function (el, o) {
      o = o || {};
      var app = o.app, skin = o.skin, imageFor = o.imageFor;
      function wrap(kids, label) {
        if (typeof o.onOpen === 'function') {
          return h('button', { type: 'button', 'class': 'fw-btn fw-goal', 'aria-label': label, key: 'goal', onclick: function () { o.onOpen(); } }, kids);
        }
        return h('div', { 'class': 'fw-card fw-goal', 'aria-label': label }, kids);
      }
      function render() {
        var n = names(skin);
        var gp = FW.goalProgress(app);
        if (gp && gp.item) {
          var nm = itemName(gp.item, skin);
          var pct = Math.max(0, Math.min(100, gp.pct || 0));
          return wrap([
            visual(gp.item, imageFor, true),
            h('span', { 'class': 'fw-goal-body' }, [
              h('span', { 'class': 'fw-goal-name' }, [h('b', { text: nm }), h('span', { 'class': 'fw-muted fw-small', text: ' \u00B7 ' + gp.have + '/' + gp.price })]),
              h('span', { 'class': 'fw-bar', style: 'display:block' }, [h('span', { style: 'width:' + pct + '%' })])
            ])
          ], (n.goal || 'Goal') + ': ' + nm + ', ' + gp.have + ' of ' + gp.price + ' ' + gemcoinWord(n, gp.price));
        }
        var a = FW.affordable(app);
        if (a) {
          var t = affordableText(n, itemName(a, skin));
          return wrap([visual(a, imageFor, true), h('span', { 'class': 'fw-goal-body', text: t })], t);
        }
        return null;
      }
      var base = makeMount(el, render);
      return { update: base.update, destroy: base.destroy };
    };

    // ---------- 5. Top-bar counter ----------
    FW.mountCounter = function (el, o) {
      o = o || {};
      var skin = o.skin;
      var uid = 'fw' + (++uidSeq);
      function render() {
        var gm = FW.player ? FW.player.mode() : 'kid';
        if (gm !== 'kid') { // 1.4.1: a clear badge while the grown-up plays (or his run is shown view-only)
          var bl = gm === 'grownup' ? 'Grown-up player is on. Rewards are paused. Tap to switch back or see your stats.' : 'View only: the kid’s run on a grown-up device.';
          return h('button', { type: 'button', 'class': 'fw-btn fw-counter ' + (gm === 'grownup' ? 'fw-gp-badge' : 'fw-view-badge'), 'aria-label': bl, title: bl, key: 'counter', 'data-gp': gm,
            onclick: function () { openGpSheet(o); } }, [h('span', { text: gm === 'grownup' ? '\uD83D\uDC64 Grown-up' : '\uD83D\uDC41 View only' })]);
        }
        var n = names(skin);
        var ts = triState(n);
        var b = ts.b;
        var ready = claimState(n).ok;
        // 1.3: one compact chip: a mini Starcrest filled to his progress toward the next full set, then his gemcoins
        // (per-app shards stay inside the wallet; the today chip shows minutes and tokens)
        var frac = 0;
        ts.apps.forEach(function (a) { frac += Math.max(0, Math.min(1, ts.fr[a] || 0)); });
        frac = ts.apps.length ? frac / ts.apps.length : 0;
        var label = ts.apps.map(function (a) { return shardName(n, a) + ' ' + (b[a] || 0); }).join(', ') +
          ', ' + (b.gemcoins || 0) + ' ' + gemcoinWord(n, b.gemcoins) + '. Next ' + (n.starcrest || 'Starcrest') + ': ' + Math.round(frac * 100) + '%.' +
          (ready ? ' ' + (n.claim || 'Claim a reward') + ' is ready.' : '');
        var cid = uid + '-mt';
        var y = 22 - frac * 20;
        var mini = s('svg', { viewBox: '0 0 24 24', width: '22', height: '22', 'class': 'fw-mini-tri', 'aria-hidden': 'true', focusable: 'false', 'data-frac': String(Math.round(frac * 100)) }, [
          s('defs', {}, [s('clipPath', { id: cid }, [s('rect', { x: 0, y: y, width: 24, height: 24 })])]),
          s('polygon', { points: '12,2 2,22 22,22', fill: '#e7b53c', 'fill-opacity': '.2', stroke: '#8a6a12', 'stroke-width': '1.6', 'stroke-linejoin': 'round' }),
          frac > 0 ? s('polygon', { points: '12,2 2,22 22,22', fill: '#e7b53c', 'clip-path': 'url(#' + cid + ')' }) : null,
          frac > 0 ? s('polygon', { points: '12,2 2,22 22,22', fill: 'none', stroke: '#8a6a12', 'stroke-width': '1.6', 'stroke-linejoin': 'round' }) : null
        ]);
        var kids = [mini, h('span', { 'class': 'fw-chip-sep', 'aria-hidden': 'true', text: '\u00b7' }), h('span', { 'class': 'fw-count', 'data-app': 'gemcoins', text: '\uD83D\uDC8E ' + (b.gemcoins || 0) })];
        return h('button', {
          type: 'button', 'class': 'fw-btn fw-counter' + (ready ? ' fw-ready' : ''), 'aria-label': label, title: label, key: 'counter',
          onclick: typeof o.onOpen === 'function' ? function () { o.onOpen(); } : null
        }, kids);
      }
      var base = makeMount(el, render, { cls: 'fw-inline' });
      base.root.style.display = 'inline-block';
      return { update: base.update, destroy: base.destroy };
    };

    // ---------- 1.3: the today chip (top bar) and "My time today" ----------
    FW.mountTodayChip = function (el, o) {
      o = o || {};
      function render() {
        var gm = FW.player ? FW.player.mode() : 'kid';
        if (gm === 'grownup') { // 1.4.1: the grown-up's own minutes on this device, no tokens
          var gs = FW.player.stats();
          var gl = 'Grown-up player: ' + gs.today.minutes + ' minutes today on this device. Earns no rewards. Tap for your stats.';
          return h('button', { type: 'button', 'class': 'fw-btn fw-tchip fw-gp', 'aria-label': gl, title: gl, key: 'chip', 'data-gp': '1', 'data-min': String(gs.today.minutes),
            onclick: function () { openGpSheet(o); } }, [h('span', { text: '\uD83D\uDC64' }), h('span', null, ['\u23F1 ' + gs.today.minutes, h('span', { 'class': 'fw-unit', text: ' min' })])]);
        }
        if (gm === 'view') {
          var vl = 'The kid’s run, view only on this grown-up device. Tap to play as the grown-up.';
          return h('button', { type: 'button', 'class': 'fw-btn fw-tchip fw-view-badge', 'aria-label': vl, title: vl, key: 'chip', 'data-view': '1', onclick: function () { openGpSheet(o); } }, [h('span', { text: '\uD83D\uDC41 View only' })]);
        }
        var td = FW.timeToday();
        var label = 'Today: ' + td.minutes + ' of ' + td.goal + ' minutes of learning, ' + td.tokens + ' ' + tokWord(td.tokens) + '. Tap for My time today.';
        return h('button', {
          type: 'button', 'class': 'fw-btn fw-tchip', 'aria-label': label, title: label, key: 'chip', 'data-min': String(td.minutes), 'data-tok': String(td.tokens),
          onclick: function () { if (typeof o.onOpen === 'function') o.onOpen(); else openTimeSheet(o); }
        }, [h('span', null, ['\u23F1 ' + td.minutes + '/' + td.goal, h('span', { 'class': 'fw-unit', text: ' min' })]), h('span', { 'class': 'fw-chip-sep', text: '\u00b7' }), h('span', { text: '\uD83E\uDE99 ' + td.tokens })]);
      }
      var base = makeMount(el, render, { cls: 'fw-inline' });
      base.root.style.display = 'inline-block';
      var iv = setInterval(base.update, 15000); // the minutes grow while he learns (and other laptops sync)
      return { update: base.update, destroy: function () { clearInterval(iv); base.destroy(); }, open: function () { return openTimeSheet(o); } };
    };
    FW.mountTimeToday = function (el, o) {
      o = o || {};
      var base = makeMount(el, function () { return h('div', { 'class': 'fw-page fw-time' }, timeTodayNodes(o)); });
      var iv = setInterval(base.update, 15000);
      return { update: base.update, destroy: function () { clearInterval(iv); base.destroy(); } };
    };
    FW.openTimeToday = function (o) { return openTimeSheet(o || {}); };

    // ---------- 1.4.1: the grown-up player (stats sheet, PIN-gated switch) ----------
    function reloadAfterSwitch(o, p) {
      if (o && typeof o.onSwitch === 'function') return o.onSwitch(p);
      try { root.location.reload(); } catch (e) {}
      return undefined;
    }
    function gpNodes(o, close) {
      var gm = FW.player.mode();
      var st = FW.player.stats();
      var maxA = 1;
      FW.APPS.forEach(function (a) { maxA = Math.max(maxA, (st.today.apps[a] || {}).minutes || 0); });
      var bars = FW.APPS.map(function (a) {
        var x = st.today.apps[a] || { minutes: 0, lessons: 0 };
        return h('div', { 'class': 'fw-tbar', 'data-app': a }, [
          h('span', { 'class': 'fw-ticon', 'aria-hidden': 'true', text: APP_EMOJI[a] || '\u2B50' }),
          h('b', { text: appName(a) }),
          h('span', { 'class': 'fw-track', role: 'img', 'aria-label': appName(a) + ': ' + minText(x.minutes) }, [h('span', { 'class': 'fw-fill', style: 'width:' + Math.min(100, Math.round((x.minutes / Math.max(maxA, 30)) * 100)) + '%;background:' + (info(a).color || '#888') })]),
          h('span', { 'class': 'fw-tmin', text: minText(x.minutes) })
        ]);
      });
      var mastery = Object.keys(st.mastery).filter(function (a) { return FW.APP_INFO[a]; }).map(function (a) {
        var m = st.mastery[a] || {};
        var bits = [];
        if (m.mastered != null) bits.push('mastered ' + m.mastered + (m.of != null ? ' of ' + m.of : ''));
        if (m.learning != null) bits.push('learning ' + m.learning);
        if (m.lessons != null) bits.push(m.lessons + ' lessons');
        return h('li', { text: appName(a) + ': ' + (bits.join(' \u00b7 ') || '\u2014') });
      });
      var kid = o && o.kidLabel ? String(o.kidLabel).slice(0, 24) : 'the kid player';
      var out = [h('h2', { 'class': 'fw-h2', text: gm === 'view' ? '👁 Kid’s run (view only)' : '\uD83D\uDC64 Grown-up player' })];
      if (gm === 'view') {
        out.push(h('p', { 'class': 'fw-gp-note', text: 'This is a grown-up device, so the kid’s run is view only here. Nothing you do changes it.' }));
        out.push(btn('\uD83D\uDC64 Play as the grown-up', function () { FW.player.set('grownup').then(function () { if (close) close(); reloadAfterSwitch(o, 'grownup'); }); }, { cls: 'fw-gp-switch', key: 'gp-play' }));
        return out;
      }
      out.push(h('p', { 'class': 'fw-gp-note', text: 'Your own run. It earns no shards, gemcoins or tokens and never counts for your child. Saved on this device only.' }));
      out.push(h('div', { 'class': 'fw-tsum' }, [
        h('div', { 'class': 'fw-tbox' }, [h('b', { text: String(st.today.minutes) }), h('span', { text: 'minutes today' })]),
        h('div', { 'class': 'fw-tbox' }, [h('b', { text: String(st.today.lessons) }), h('span', { text: 'lessons today' })]),
        h('div', { 'class': 'fw-tbox' }, [h('b', { text: String(st.week.minutes) }), h('span', { text: 'minutes this week' })])
      ]));
      out.push(h('div', null, bars));
      if (mastery.length) out.push(h('ul', { 'class': 'fw-gp-mastery' }, mastery));
      if (FW.player.isGrownup() && !(o && o.noSwitch)) out.push(h('div', { 'class': 'fw-row', style: 'margin-top:12px' }, [btn('\u21A9 Back to ' + kid, function () { FW.player.set('kid').then(function () { if (close) close(); reloadAfterSwitch(o, 'kid'); }); }, { cls: 'fw-primary', key: 'gp-back' })]));
      return out;
    }
    function openGpSheet(o) {
      injectCSS();
      var prev = document.activeElement;
      var ov = h('div', { 'class': 'fw-root fw-overlay', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Grown-up player' });
      var sheet = h('div', { 'class': 'fw-sheet fw-time' });
      ov.appendChild(sheet);
      var inner = h('div');
      var closeB = btn('Close', function () { done(); }, { cls: 'fw-close', key: 'gp-close' });
      sheet.appendChild(closeB);
      sheet.appendChild(inner);
      function draw() { while (inner.firstChild) inner.removeChild(inner.firstChild); add(inner, gpNodes(o, done)); }
      draw();
      var off = FW.onChange(draw);
      function key(e) { if (e.key === 'Escape') done(); }
      function done() { if (typeof off === 'function') off(); document.removeEventListener('keydown', key, true); if (ov.parentNode) ov.parentNode.removeChild(ov); try { if (prev && prev.focus) prev.focus(); } catch (e) {} }
      ov.addEventListener('click', function (e) { if (e.target === ov) done(); });
      document.addEventListener('keydown', key, true);
      document.body.appendChild(ov);
      try { closeB.focus(); } catch (e) {}
      return { close: done, root: ov };
    }
    /** The family PIN prompt for the switch to the grown-up player on his laptop. */
    function openPinSheet(o) {
      injectCSS();
      var prev = document.activeElement;
      var ov = h('div', { 'class': 'fw-root fw-overlay', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Grown-up player: PIN' });
      var sheet = h('div', { 'class': 'fw-sheet' });
      ov.appendChild(sheet);
      var input = h('input', { type: 'password', inputmode: 'numeric', autocomplete: 'off', maxlength: '12', 'aria-label': 'PIN', 'data-fw-key': 'gp-pin' });
      var err = h('p', { 'class': 'fw-pin-err', role: 'alert' });
      function done() { document.removeEventListener('keydown', key, true); if (ov.parentNode) ov.parentNode.removeChild(ov); try { if (prev && prev.focus) prev.focus(); } catch (e) {} }
      function go() {
        FW.player.set('grownup', { pin: input.value, checkPin: o && o.checkPin }).then(function (r) {
          if (r.ok) { done(); reloadAfterSwitch(o, 'grownup'); return; }
          err.textContent = r.why === 'no-pin' ? 'Set a PIN in the Grown-ups corner first.' : 'That PIN is not right.';
          input.value = '';
          try { input.focus(); } catch (e) {}
        });
      }
      function key(e) { if (e.key === 'Escape') done(); else if (e.key === 'Enter' && document.activeElement === input) go(); }
      add(sheet, [
        btn('Close', function () { done(); }, { cls: 'fw-close', key: 'pin-close' }),
        h('h2', { 'class': 'fw-h2', text: '\uD83D\uDC64 Grown-up player' }),
        h('p', { 'class': 'fw-gp-note', text: 'A grown-up plays their own run here. It earns no rewards and never changes your child’s. Enter the PIN.' }),
        h('div', { 'class': 'fw-pin-row' }, [input, btn('Start', go, { cls: 'fw-primary', key: 'pin-go' })]),
        err
      ]);
      ov.addEventListener('click', function (e) { if (e.target === ov) done(); });
      document.addEventListener('keydown', key, true);
      document.body.appendChild(ov);
      try { input.focus(); } catch (e) {}
      return { close: done, root: ov, input: input };
    }
    /** 1.4.1: the player switch for an app's menu or top bar: "Grown-up player" (family PIN on his laptop) / "Back to him". */
    FW.mountPlayerSwitch = function (el, o) {
      o = o || {};
      function render() {
        var gm = FW.player.mode();
        var kid = o.kidLabel ? String(o.kidLabel).slice(0, 24) : 'the kid player';
        if (gm === 'grownup') return btn('\u21A9 Back to ' + kid, function () { FW.player.set('kid').then(function () { reloadAfterSwitch(o, 'kid'); }); }, { cls: 'fw-gp-switch', key: 'gp-switch', label: 'Grown-up player is on. Switch back to ' + kid + '.' });
        if (gm === 'view') return btn('\uD83D\uDC64 Play as the grown-up', function () { FW.player.set('grownup').then(function () { reloadAfterSwitch(o, 'grownup'); }); }, { cls: 'fw-gp-switch', key: 'gp-switch' });
        return btn('\uD83D\uDC64 Grown-up player', function () { openPinSheet(o); }, { cls: 'fw-gp-switch', key: 'gp-switch', label: 'Grown-up player (needs the PIN)' });
      }
      var base = makeMount(el, render, { cls: 'fw-inline' });
      base.root.style.display = 'inline-block';
      return { update: base.update, destroy: base.destroy, openPin: function () { return openPinSheet(o); }, openStats: function () { return openGpSheet(o); } };
    };
    FW.openPlayerStats = function (o) { return openGpSheet(o || {}); };

    // ---------- 6. Equipped items ----------
    FW.applyEquipped = function (handlers) {
      handlers = handlers || {};
      var last = null;
      function lookup(id) {
        if (id == null) return null;
        if (typeof FW.itemById === 'function') return FW.itemById(id) || null;
        var lists = FW.APPS.map(function (a) { return FW.catalog(a) || []; });
        for (var i = 0; i < lists.length; i++) for (var j = 0; j < lists[i].length; j++) if (lists[i][j].id === id) return lists[i][j];
        return null;
      }
      function run() {
        var inv = FW.inventory() || {};
        var eq = inv.equipped || {};
        var key = JSON.stringify(SLOTS.map(function (sl) { return eq[sl] == null ? null : eq[sl]; }));
        if (key === last) return;
        last = key;
        SLOTS.forEach(function (sl) {
          var fn = handlers['set' + sl.charAt(0).toUpperCase() + sl.slice(1)];
          if (typeof fn === 'function') fn(lookup(eq[sl]));
        });
      }
      run();
      var off = FW.onChange(run);
      return function () { if (typeof off === 'function') off(); off = null; };
    };

    // =================================================================================================================
    // 1.5: TOKENS ONLY. The wallet, counter, goal, Market and PIN corner show tokens and the parent's rewards only.
    // =================================================================================================================
    function planNodes() {
      if (typeof FW.todayPlan !== 'function') return null;
      var tp = FW.todayPlan();
      if (!tp.items.length) return h('p', { 'class': 'fw-muted', text: 'No plan today: free choice!' });
      return h('ul', { 'class': 'fw-plan', 'aria-label': 'Today\u2019s plan' }, tp.items.map(function (x) {
        return h('li', { 'class': x.complete ? 'fw-ok-item' : '', 'data-app': x.app }, [h('b', { text: x.name }), h('span', { text: Math.min(x.done, x.minutes) + ' / ' + x.minutes + ' min' })]);
      }));
    }
    // exactly one "View only" pill per page (the first live chip or counter mount draws it)
    var viewPillOwner = null;
    function viewPill(me) {
      if (!viewPillOwner || viewPillOwner.dead || (viewPillOwner.root && !viewPillOwner.root.isConnected)) viewPillOwner = me;
      if (viewPillOwner !== me) return null;
      var vl = 'The kid’s run, view only on this grown-up device. Tap to play as the grown-up.';
      return h('button', { type: 'button', 'class': 'fw-btn fw-view-pill', 'aria-label': vl, title: vl, key: 'view-pill', onclick: function () { openGpSheet(me.o || {}); } }, [h('span', { text: '\uD83D\uDC41 View only' })]);
    }
    function ownMount(el, render, o, cls) {
      var me = { o: o, dead: false, root: null };
      var base = makeMount(el, function () { return render(me); }, { cls: cls || 'fw-inline' });
      me.root = base.root;
      var destroy = base.destroy;
      return { me: me, base: base, destroy: function () { me.dead = true; if (viewPillOwner === me) viewPillOwner = null; destroy(); } };
    }
    FW.mountTodayChip = function (el, o) {
      o = o || {};
      var mm = ownMount(el, function (me) {
        var gm = FW.player ? FW.player.mode() : 'kid';
        if (gm === 'view') return viewPill(me);
        if (gm === 'grownup') {
          var gs = FW.player.stats();
          var gl = 'Grown-up player: ' + gs.today.minutes + ' minutes today on this device. Earns no rewards. Tap for your stats.';
          return h('button', { type: 'button', 'class': 'fw-btn fw-tchip fw-gp', 'aria-label': gl, title: gl, key: 'chip', 'data-gp': '1', 'data-min': String(gs.today.minutes), onclick: function () { openGpSheet(o); } },
            [h('span', { text: '\uD83D\uDC64' }), h('span', null, ['\u23F1 ' + gs.today.minutes, h('span', { 'class': 'fw-unit', text: ' min' })])]);
        }
        var td = FW.timeToday();
        var label = 'Today: ' + td.minutes + ' of ' + td.goal + ' minutes of learning, ' + td.tokens + ' ' + tokWord(td.tokens) + '. Tap for My time today.';
        return h('button', { type: 'button', 'class': 'fw-btn fw-tchip', 'aria-label': label, title: label, key: 'chip', 'data-min': String(td.minutes), 'data-tok': String(td.tokens),
          onclick: function () { if (typeof o.onOpen === 'function') o.onOpen(); else openTimeSheet(o); } },
          [h('span', null, ['\u23F1 ' + td.minutes + '/' + td.goal, h('span', { 'class': 'fw-unit', text: ' min' })]), h('span', { 'class': 'fw-chip-sep', text: '\u00b7' }), h('span', { text: '\uD83E\uDE99 ' + td.tokens })]);
      }, o);
      mm.base.root.style.display = 'inline-block';
      var iv = setInterval(mm.base.update, 15000);
      return { update: mm.base.update, destroy: function () { clearInterval(iv); mm.destroy(); }, open: function () { return openTimeSheet(o); } };
    };
    FW.mountCounter = function (el, o) {
      o = o || {};
      var mm = ownMount(el, function (me) {
        var gm = FW.player ? FW.player.mode() : 'kid';
        if (gm === 'view') return viewPill(me);
        if (gm === 'grownup') {
          var bl = 'Grown-up player is on. Rewards are paused. Tap to switch back or see your stats.';
          return h('button', { type: 'button', 'class': 'fw-btn fw-counter fw-gp-badge', 'aria-label': bl, title: bl, key: 'counter', 'data-gp': gm, onclick: function () { openGpSheet(o); } }, [h('span', { text: '\uD83D\uDC64 Grown-up' })]);
        }
        var bal = FW.tokens().balance;
        var ready = claimState(names(o.skin)).ok;
        var label = bal + ' ' + tokWord(bal) + ' saved. ' + (ready ? 'A reward is ready to claim. ' : '') + 'Open your rewards.';
        return h('button', { type: 'button', 'class': 'fw-btn fw-counter' + (ready ? ' fw-ready' : ''), 'aria-label': label, title: label, key: 'counter', 'data-tokens': String(bal),
          onclick: typeof o.onOpen === 'function' ? function () { o.onOpen(); } : null }, [h('span', { 'aria-hidden': 'true', text: '\uD83C\uDF81' }), h('span', { 'class': 'fw-count', text: '\uD83E\uDE99 ' + bal })]);
      }, o);
      mm.base.root.style.display = 'inline-block';
      return { update: mm.base.update, destroy: mm.destroy };
    };
    /** 1.5: "Next up: <app> →" (a link to the next app in today's plan), "Finish here: N min left", or "All done today!". */
    FW.mountNextUp = function (el, o) {
      o = o || {};
      var mm = ownMount(el, function () {
        if (FW.player && FW.player.mode() !== 'kid') return null;
        var tp = FW.todayPlan();
        var here = tp.items.filter(function (x) { return x.app === o.app; })[0];
        var nx = tp.items.filter(function (x) { return !x.complete && x.app !== o.app; })[0];
        if (!tp.items.length || tp.complete) return h('div', { 'class': 'fw-nextup', 'data-state': 'done', role: 'status' }, [h('span', { 'class': 'fw-done', text: 'All done today! \uD83C\uDF89' })]);
        if (nx) return h('div', { 'class': 'fw-nextup', 'data-state': 'next', 'data-next': nx.app }, [
          here && !here.complete ? h('span', { 'class': 'fw-muted', text: here.remaining + ' min left here \u00b7' }) : null,
          btn('Next up: ' + nx.name + ' \u2192', null, { href: o.hrefFor ? o.hrefFor(nx.app) : nx.path, cls: 'fw-btn-primary', key: 'nextup' })
        ]);
        return h('div', { 'class': 'fw-nextup', 'data-state': 'here', role: 'status' }, [h('span', { text: 'Finish here: ' + here.remaining + ' min left, then you\u2019re done!' })]);
      }, o, 'fw-inline');
      var iv = setInterval(mm.base.update, 15000);
      return { update: mm.base.update, destroy: function () { clearInterval(iv); mm.destroy(); } };
    };
    /** The wallet belongs to him: while the grown-up plays (or on a grown-up device) say so on top. */
    function gpWrap(render) {
      return function () {
        var gm = FW.player ? FW.player.mode() : 'kid';
        var nodes = render();
        if (gm === 'kid') return nodes;
        return [h('p', { 'class': 'fw-gp-note', role: 'note', 'data-gp-note': gm, text: gm === 'grownup' ? '👤 Grown-up player: rewards are paused. This is your child’s wallet; nothing here changes while you play.' : '👁 View only: the kid’s wallet on a grown-up device.' }), nodes];
      };
    }
    function ledgerList(limit) {
      var l = FW.tokenLedger({ limit: limit || 8 });
      if (!l.length) return h('p', { 'class': 'fw-muted', style: 'margin:0', text: 'Nothing yet.' });
      return h('ul', { 'class': 'fw-led' }, l.map(function (x) {
        return h('li', { 'data-kind': x.kind }, [h('span', { text: x.why || x.kind }), h('b', { 'class': x.n < 0 ? 'neg' : '', text: (x.n > 0 ? '+' : '') + x.n + ' \uD83E\uDE99' })]);
      }));
    }
    FW.mountWallet = function (el, o) {
      o = o || {};
      var app = o.app;
      var st = { view: 'main', ticketId: null, approved: {}, busy: false, msg: '' };
      var m = {};
      function go(patch) { for (var k in patch) st[k] = patch[k]; m.update(); }
      function approve(t) {
        if (st.busy || typeof o.pinCheck !== 'function') return;
        st.busy = true;
        var pr;
        try { pr = Promise.resolve(o.pinCheck()); } catch (e) { pr = Promise.resolve(false); }
        pr.then(function (ok) { st.busy = false; if (ok) { FW.markUsed(t.id); st.approved[t.id] = true; } m.update(); }, function () { st.busy = false; m.update(); });
      }
      function ticketCard(t, big) {
        var tail = t.status === 'used' ? (st.approved[t.id] ? h('p', { 'class': 'fw-ok', text: 'Approved. Have fun!' }) : h('span', { 'class': 'fw-muted', text: 'Used \u2713' }))
          : typeof o.pinCheck === 'function' ? btn('Grown-up: approve', function () { approve(t); }, { key: 'approve-' + t.id, disabled: st.busy }) : null;
        return h('div', { 'class': 'fw-ticket' + (big ? ' fw-ticket-big' : '') + (t.status === 'used' ? ' fw-ticket-used' : ''), 'data-ticket': t.id }, [
          h('span', { 'class': 'fw-ticket-emoji', 'aria-hidden': 'true', text: t.emoji || '\uD83C\uDF9F\uFE0F' }),
          h('div', { 'class': 'fw-ticket-body' }, [h('div', { 'class': 'fw-item-name', text: t.rewardText || '' }), h('div', { 'class': 'fw-muted fw-small', text: t.status === 'used' ? 'Used' : 'Show a grown-up!' })]),
          tail
        ]);
      }
      function viewPick(n) {
        var r = FW.rewards() || {};
        return [
          h('div', { 'class': 'fw-row', style: 'margin-bottom:12px' }, [btn('\u2190 Back', function () { go({ view: 'main', msg: '' }); }, { cls: 'fw-btn-quiet', key: 'back' })]),
          h('h2', { 'class': 'fw-h2', text: 'Claim a reward' }),
          h('div', { 'class': 'fw-reward-list' }, (r.list || []).map(function (rw) {
            var c = FW.canClaim(rw.id) || {};
            var cost = rw.price || 6;
            return h('button', { type: 'button', 'class': 'fw-btn fw-reward', disabled: !c.ok, key: 'rw-' + rw.id, 'data-reward': rw.id,
              onclick: function () { var t = FW.claim(rw.id, app); if (t) go({ view: 'ticket', ticketId: t.id, msg: '' }); else go({ msg: 'Not enough yet.' }); } }, [
              h('span', { 'class': 'fw-ticket-emoji', 'aria-hidden': 'true', text: rw.emoji || '\uD83C\uDF81' }),
              h('span', { text: rw.text }),
              h('span', { 'class': 'fw-muted fw-small', text: '\uD83E\uDE99 ' + cost + ' ' + tokWord(cost) + (c.ok ? '' : c.why === 'short' ? ' \u00B7 ' + missingText(n, c) : '') })
            ]);
          })),
          st.msg ? h('p', { 'class': 'fw-line', text: st.msg }) : null
        ];
      }
      function viewTicket() {
        var t = (FW.tickets() || []).filter(function (x) { return x.id === st.ticketId; })[0];
        if (!t) { st.view = 'main'; return viewMain(names(o.skin)); }
        return [h('h2', { 'class': 'fw-h2', text: 'Reward Ticket' }), ticketCard(t, true),
          h('div', { 'class': 'fw-row' }, [btn('Done', function () { go({ view: 'main' }); }, { cls: t.status === 'used' ? 'fw-btn-primary fw-btn-big' : 'fw-btn-quiet', key: 'done' })])];
      }
      function viewMain(n) {
        var tt = FW.timeToday();
        var out = [];
        out.push(h('section', { 'class': 'fw-card fw-tokens-card', 'data-tokens': String(tt.balance) }, [
          h('span', { 'class': 'fw-big-num', text: '\uD83E\uDE99 ' + tt.balance }),
          h('div', null, [h('b', { text: tokWord(tt.balance) + ' saved' }), h('div', { 'class': 'fw-small', text: 'Today ' + tt.minutes + '/' + tt.goal + ' min \u00b7 \uD83E\uDE99 ' + tt.tokens + ' today' }), h('div', { 'class': 'fw-muted fw-small', text: ruleLine(tt) })]),
          btn('My time today', function () { openTimeSheet({ app: app, skin: o.skin }); }, { key: 'open-time' })
        ]));
        var nb = h('div');
        FW.mountNextUp(nb, { app: app });
        out.push(h('section', { 'class': 'fw-card' }, [h('h2', { 'class': 'fw-h2', text: 'Today\u2019s plan' }), planNodes(), h('div', { style: 'margin-top:10px' }, [nb])]));
        var cs = claimState(n);
        var gl = cs.ok || !cs.r || cs.r.enabled === false ? null : ((cs.r.list || []).slice().sort(function (x, y) { return (x.price || 6) - (y.price || 6); })[0] || null);
        out.push(h('section', { 'class': 'fw-card' }, [btn('Claim a reward', function () { go({ view: 'pick', msg: '' }); }, { cls: 'fw-btn-primary fw-btn-big', disabled: !cs.ok, key: 'claim' }), cs.line ? h('p', { 'class': 'fw-line', text: cs.line }) : null,
          gl ? h('p', { 'class': 'fw-small', 'data-goal': gl.id }, [(gl.emoji || '\uD83C\uDF81') + ' ', h('b', { text: gl.text }), ' \u00b7 \uD83E\uDE99 ' + Math.min(tt.balance, gl.price || 6) + '/' + (gl.price || 6)]) : null]));
        var all = FW.tickets() || [];
        var earned = all.filter(function (t) { return t.status !== 'used'; });
        var used = all.filter(function (t) { return t.status === 'used'; }).slice(0, 3);
        out.push(h('section', { 'class': 'fw-card' }, [h('h2', { 'class': 'fw-h2', text: 'My tickets' }), earned.length || used.length ? earned.concat(used).map(function (t) { return ticketCard(t, false); }) : h('p', { 'class': 'fw-muted', style: 'margin:0', text: 'No tickets yet.' })]));
        out.push(h('section', { 'class': 'fw-card' }, [h('h2', { 'class': 'fw-h2', text: 'My tokens' }), ledgerList(8)]));
        return out;
      }
      function render() {
        var n = names(o.skin);
        var body = st.view === 'pick' ? viewPick(n) : st.view === 'ticket' ? viewTicket() : viewMain(n);
        return h('div', { 'class': 'fw-page fw-wallet' }, body);
      }
      var base = makeMount(el, gpWrap(render));
      m.update = base.update;
      return { update: base.update, destroy: base.destroy };
    };
    /** 1.5: the Market is closed: the same tokens-and-rewards panel as the wallet. */
    FW.mountMarket = function (el, o) { return FW.mountWallet(el, o); };
    /** 1.5: progress to the cheapest reward, in tokens. */
    FW.mountGoal = function (el, o) {
      o = o || {};
      var base = makeMount(el, function () {
        if (FW.player && FW.player.mode() !== 'kid') return null;
        var r = FW.rewards() || {};
        var list = (r.list || []).slice().sort(function (x, y) { return (x.price || 6) - (y.price || 6); });
        if (!r.enabled || !list.length) return null;
        var rw = list[0], price = rw.price || 6, bal = FW.tokens().balance, have = Math.min(bal, price);
        return h('div', { 'class': 'fw-card fw-goal', 'data-goal': rw.id }, [
          h('div', { 'class': 'fw-small' }, [(rw.emoji || '\uD83C\uDF81') + ' ', h('b', { text: rw.text }), ' \u00b7 \uD83E\uDE99 ' + have + '/' + price]),
          h('div', { 'class': 'fw-bar', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': String(price), 'aria-valuenow': String(have) }, [h('span', { style: 'width:' + Math.round((100 * have) / price) + '%' })])
        ]);
      }, { cls: 'fw-inline' });
      return { update: base.update, destroy: base.destroy };
    };
    /** 1.5: the PIN corner: rewards (in tokens), weekly cap, tickets, token adjustments, this week, the token ledger. */
    FW.mountParent = function (el, o) {
      o = o || {};
      var st = { rd: null, adj: { amount: '', reason: '' }, msg: {} };
      var base;
      function go(patch) { for (var k in patch) st[k] = patch[k]; base.update(); }
      function draft() {
        if (!st.rd) { var r = FW.rewards() || {}; st.rd = { weeklyCap: r.weeklyCap, list: (r.list || []).map(function (x) { return { id: x.id, emoji: x.emoji, text: x.text, price: x.price }; }) }; }
        return st.rd;
      }
      function render() {
        var d = draft();
        var rows = d.list.map(function (x, i) {
          return h('div', { 'class': 'fw-row', 'data-reward': x.id, style: 'margin:0 0 8px' }, [
            h('input', { 'class': 'fw-input', value: x.emoji, maxlength: '4', style: 'width:4em', 'aria-label': 'Emoji', key: 're-' + i, oninput: function (e) { x.emoji = e.target.value; } }),
            h('input', { 'class': 'fw-input', value: x.text, maxlength: '80', style: 'flex:1 1 12em', 'aria-label': 'Reward', key: 'rt-' + i, oninput: function (e) { x.text = e.target.value; } }),
            h('label', { 'class': 'fw-small' }, [h('input', { 'class': 'fw-input', type: 'number', min: '1', max: '100', value: String(x.price), style: 'width:5em', 'aria-label': 'Price in tokens', key: 'rp-' + i, oninput: function (e) { x.price = Number(e.target.value); } }), ' \uD83E\uDE99']),
            btn('\u00d7', function () { d.list.splice(i, 1); base.update(); }, { label: 'Remove reward', key: 'rx-' + i })
          ]);
        });
        var tix = (FW.tickets() || []).filter(function (t) { return t.status !== 'used'; });
        var wk = FW.timeWeek(0);
        return h('div', { 'class': 'fw-page fw-page-wide fw-parent' }, [
          o.onClose ? h('div', { 'class': 'fw-row', style: 'justify-content:flex-end' }, [btn('Close', function () { o.onClose(); }, { key: 'p-close' })]) : null,
          h('section', { 'class': 'fw-card', 'data-sec': 'rewards' }, [h('h2', { 'class': 'fw-h2', text: 'Rewards (in tokens)' }), d.list.length ? null : h('p', { 'class': 'fw-line', 'data-fw-empty': 'rewards', text: 'No rewards yet. Add 1 to 3 that your child can earn with tokens, for example “Pick the family game” or “A trip to the park”.' }), rows,
            d.list.length < 8 ? btn('+ Add a reward', function () { d.list.push({ id: 'r' + Date.now().toString(36), emoji: '\uD83C\uDF81', text: 'New reward', price: 6 }); base.update(); }, { key: 'r-add' }) : null,
            h('label', { 'class': 'fw-small', style: 'display:block;margin:10px 0' }, ['Tickets per week: ', h('input', { 'class': 'fw-input', type: 'number', min: '0', max: '14', value: String(d.weeklyCap), style: 'width:5em', key: 'r-cap', oninput: function (e) { d.weeklyCap = Number(e.target.value); } })]),
            btn('Save rewards', function () { FW.saveRewards({ weeklyCap: d.weeklyCap, list: d.list.map(function (x) { return { id: x.id, emoji: x.emoji, text: x.text, price: x.price, cost: Math.max(1, Math.min(5, Math.ceil((Number(x.price) || 6) / 6))) }; }) }); st.rd = null; go({ msg: { rewards: 'Saved.' } }); }, { cls: 'fw-btn-primary', key: 'r-save' }),
            st.msg.rewards ? h('p', { 'class': 'fw-line', text: st.msg.rewards }) : null]),
          h('section', { 'class': 'fw-card', 'data-sec': 'tickets' }, [h('h2', { 'class': 'fw-h2', text: 'Tickets waiting' }), tix.length ? tix.map(function (t) {
            return h('div', { 'class': 'fw-row', 'data-ticket': t.id, style: 'margin:0 0 8px' }, [h('span', { text: (t.emoji || '\uD83C\uDF9F\uFE0F') + ' ' + (t.rewardText || '') }), btn('Mark as used', function () { FW.markUsed(t.id); base.update(); }, { key: 'tu-' + t.id })]);
          }) : h('p', { 'class': 'fw-muted', style: 'margin:0', text: 'No tickets waiting.' })]),
          h('section', { 'class': 'fw-card', 'data-sec': 'adjust' }, [h('h2', { 'class': 'fw-h2', text: 'Give or take tokens' }), h('div', { 'class': 'fw-row' }, [
            h('input', { 'class': 'fw-input', type: 'number', value: st.adj.amount, placeholder: '+2 or -2', style: 'width:7em', 'aria-label': 'Tokens', key: 'a-n', oninput: function (e) { st.adj.amount = e.target.value; } }),
            h('input', { 'class': 'fw-input', value: st.adj.reason, placeholder: 'Why', style: 'flex:1 1 12em', 'aria-label': 'Reason', key: 'a-r', oninput: function (e) { st.adj.reason = e.target.value; } }),
            btn('Save', function () { var ok = FW.adjustTokens(Number(st.adj.amount), st.adj.reason); go({ adj: { amount: '', reason: '' }, msg: { adjust: ok ? 'Done.' : 'Enter an amount and a reason.' } }); }, { cls: 'fw-btn-primary', key: 'a-save' })]),
            st.msg.adjust ? h('p', { 'class': 'fw-line', text: st.msg.adjust }) : null]),
          h('section', { 'class': 'fw-card', 'data-sec': 'week' }, [h('h2', { 'class': 'fw-h2', text: 'This week: ' + wk.minutes + ' min \u00b7 \uD83E\uDE99 ' + wk.tokens }),
            h('table', { 'class': 'fw-table' }, [h('tbody', null, wk.days.map(function (x) { return h('tr', null, [h('td', { style: 'text-align:left', text: x.day }), h('td', { text: x.minutes + ' min' }), h('td', { text: '\uD83E\uDE99 ' + x.tokens })]); }))])]),
          h('section', { 'class': 'fw-card', 'data-sec': 'ledger' }, [h('h2', { 'class': 'fw-h2', text: 'Token ledger' }), ledgerList(20)])
        ]);
      }
      base = makeMount(el, render);
      return { update: base.update, destroy: base.destroy };
    };
    /** 1.5: cosmetics are gone: apps get the defaults (null) for every slot. */
    FW.applyEquipped = function (handlers) {
      handlers = handlers || {};
      SLOTS.forEach(function (sl) { var fn = handlers['set' + sl.charAt(0).toUpperCase() + sl.slice(1)]; if (typeof fn === 'function') { try { fn(null); } catch (e) {} } });
      return function () {};
    };
  }

  installUI(FW);
  return FW;
});

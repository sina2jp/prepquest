/* PrepQuest AI helper (public edition). Source: _server/web/pq-ai.js, copied into each quest by _server/web/install.py.
   A small "AI helper" button. For a learner with the AI Helper Pass (or a family account) it opens a chat with this
   quest's AI helper on the PrepQuest server (the Anthropic key stays on the server). It sends only the messages in this
   chat and the text on the quest screen right now, with the learner's name, emails and phone numbers taken out first.
   Chats are not saved: they live in this page until it closes. */
(function () {
  'use strict';
  var API = 'https://prepquest-ai.sina2jp.workers.dev';
  var FB_KEY = 'AIzaSyADE5z_NaAS3yc8P2bML9aSmzOnU3_QdMc';
  var W = window, D = document;
  var me = D.currentScript;
  var APP = (me && me.getAttribute('data-app')) || '';
  var TITLE = { math: 'Contest Math', language: 'Spanish & Farsi', code: 'Code & Robots', security: 'Online Safety' }[APP];
  if (!TITLE || W.self !== W.top || W.__PQAI) return;
  W.__PQAI = true;
  var ACCOUNT = (me && me.getAttribute('data-account')) || '../account/';
  var HELLO = {
    math: 'Stuck on a problem? Tell me what you tried, and I’ll give you one hint at a time.',
    language: 'Want to practise? Say something in Spanish or Farsi, or ask me how to say a word.',
    code: 'Tell me what your code should do and what happens instead. I’ll help you find the bug.',
    security: 'Ask me how a trick, scam or password attack works, and how to stay safe.',
  }[APP];

  // ------------------------------------------------------------ sign-in (same storage as pq-sync.js)
  var ls = function () { return W.__PQ_REAL || W.localStorage; };
  var ss = function () { return W.__PQ_REAL_SS || W.sessionStorage; };
  function read(st, k) { try { return JSON.parse(st().getItem(k)); } catch (e) { return null; } }
  function session() { var s = read(ls, 'pq.session'); return s && s.v === 1 && s.lid && !s.pending ? s : null; }
  function auth() { var a = read(ls, 'pq.auth'); return a && a.uid && a.rt ? a : null; }
  function fail(code, data) { var e = new Error(code); e.code = code; e.data = data || {}; return e; }
  var tok = null;
  function token(fresh) {
    var a = auth();
    if (!a) return Promise.reject(fail('signed_out'));
    if (!fresh) {
      if (tok && tok.uid === a.uid && tok.exp > Date.now() + 60000) return Promise.resolve(tok.t);
      var c = read(ss, 'pq.tok');
      if (c && c.uid === a.uid && c.t && c.exp > Date.now() + 60000) { tok = c; return Promise.resolve(c.t); }
    }
    return fetch('https://securetoken.googleapis.com/v1/token?key=' + FB_KEY, {
      method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: 'grant_type=refresh_token&refresh_token=' + encodeURIComponent(a.rt),
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) {
        if (!r.ok) throw fail(/TOKEN_EXPIRED|INVALID_REFRESH_TOKEN|USER_DISABLED|USER_NOT_FOUND|INVALID_GRANT|MISSING_REFRESH_TOKEN/.test(String(j.error && j.error.message)) ? 'signed_out' : 'offline');
        if (j.user_id !== a.uid) throw fail('signed_out');
        tok = { t: j.id_token, exp: Date.now() + Number(j.expires_in || 3600) * 1000, uid: a.uid };
        try { ss().setItem('pq.tok', JSON.stringify(tok)); } catch (e) {}
        return tok.t;
      });
    }, function () { throw fail('offline'); });
  }
  function call(path, body, again) {
    return token(!!again).then(function (t) {
      var h = { Authorization: 'Bearer ' + t };
      if (body) h['Content-Type'] = 'application/json';
      return fetch(API + path, { method: body ? 'POST' : 'GET', headers: h, body: body ? JSON.stringify(body) : undefined })
        .then(null, function () { throw fail('offline'); })
        .then(function (r) {
          return r.json().catch(function () { return {}; }).then(function (j) {
            if (r.status === 401 && !again) return call(path, body, true);
            if (!r.ok) throw fail(j.error || 'server', j);
            return j;
          });
        });
    });
  }

  // ------------------------------------------------------------ privacy: what may leave the page
  function esc(x) { return x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
  function scrub(t) {
    var s = String(t || '')
      .replace(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, '[email]')
      .replace(/\+\d{1,3}[\s.-]?\(?\d{1,4}\)?(?:[\s.-]?\d{2,4}){2,4}/g, '[number]')
      .replace(/\(?\b\d{3}\)?[\s.-]\d{3}[\s.-]\d{4}\b/g, '[number]')
      .replace(/\b1?\d{10}\b/g, '[number]');
    var me = session(), n = me && String(me.name || '').trim();
    if (n && n.length >= 2) { try { s = s.replace(new RegExp('(?<![\\p{L}\\p{N}])' + esc(n) + '(?![\\p{L}\\p{N}])', 'giu'), '[name]'); } catch (e) { s = s.split(n).join('[name]'); } }
    return s;
  }
  // what the learner is looking at: visible text on the screen (not inputs, not this helper), up to ~2500 characters
  function screenText() {
    var out = [], n = 0, vw = W.innerWidth, vh = W.innerHeight, seen = new Set();
    var walk = D.createTreeWalker(D.body, NodeFilter.SHOW_TEXT, {
      acceptNode: function (t) {
        var el = t.parentElement;
        if (!el || !t.nodeValue || !t.nodeValue.trim()) return NodeFilter.FILTER_REJECT;
        if (el.closest('#pqai, script, style, noscript, template, [aria-hidden="true"]')) return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_ACCEPT;
      },
    });
    var t;
    while ((t = walk.nextNode()) && n < 2500) {
      var el = t.parentElement, r = el.getBoundingClientRect();
      if (!r.width || !r.height || r.bottom < 0 || r.top > vh || r.right < 0 || r.left > vw) continue;
      if (!seen.has(el)) {
        var cs = W.getComputedStyle(el);
        if (cs.visibility === 'hidden' || cs.display === 'none' || Number(cs.opacity) === 0) continue;
        seen.add(el);
      }
      var s = t.nodeValue.replace(/\s+/g, ' ').trim();
      if (s) { out.push(s); n += s.length + 1; }
    }
    return scrub(out.join('\n')).slice(0, 2500);
  }

  // ------------------------------------------------------------ look
  var CSS = '#pqai{position:fixed;right:14px;bottom:14px;z-index:2147483000;font:16px/1.45 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:#1c2433}'
    + '#pqai *{box-sizing:border-box}#pqai [hidden]{display:none!important}'
    + '#pqai .pqai-fab{display:flex;align-items:center;gap:6px;border:2px solid #f1c453;background:#0f1d36;color:#fff;font:inherit;font-weight:700;border-radius:999px;padding:9px 14px;min-height:46px;cursor:pointer;box-shadow:0 4px 14px rgba(0,0,0,.25)}'
    + '#pqai .pqai-fab:hover,#pqai .pqai-fab:focus-visible{background:#17335a;outline:3px solid #f1c453;outline-offset:2px}'
    + '#pqai .pqai-panel{position:fixed;right:14px;bottom:14px;width:min(390px,calc(100vw - 28px));height:min(560px,calc(100vh - 28px));display:flex;flex-direction:column;background:#fffdf7;border:2px solid #0f1d36;border-radius:16px;box-shadow:0 10px 30px rgba(0,0,0,.3);overflow:hidden}'
    + '#pqai .pqai-head{display:flex;align-items:center;gap:8px;background:#0f1d36;color:#fff;padding:10px 12px}'
    + '#pqai .pqai-head b{font-size:17px;flex:1}'
    + '#pqai .pqai-badge{font-size:12px;font-weight:700;background:#f1c453;color:#23180a;border-radius:999px;padding:2px 8px;white-space:nowrap}'
    + '#pqai .pqai-x{background:none;border:0;color:#fff;font-size:24px;line-height:1;cursor:pointer;padding:2px 6px;border-radius:8px}'
    + '#pqai .pqai-x:focus-visible{outline:3px solid #f1c453}'
    + '#pqai .pqai-note{font-size:13px;color:#55607a;background:#f6f3ea;padding:6px 12px;border-bottom:1px solid #e6e0cf}'
    + '#pqai .pqai-log{flex:1;overflow-y:auto;padding:12px;display:flex;flex-direction:column;gap:8px}'
    + '#pqai .pqai-m{max-width:88%;padding:8px 11px;border-radius:14px;white-space:pre-wrap;overflow-wrap:anywhere}'
    + '#pqai .pqai-m.me{align-self:flex-end;background:#e3f3e8;border-bottom-right-radius:4px}'
    + '#pqai .pqai-m.ai{align-self:flex-start;background:#fff;border:1px solid #e6e0cf;border-bottom-left-radius:4px}'
    + '#pqai .pqai-m.sys{align-self:center;background:#fff8e1;border:1px solid #ecd9a4;font-size:15px;max-width:100%}'
    + '#pqai .pqai-flag{display:block;margin-top:4px;background:none;border:0;padding:0;font:inherit;font-size:12px;color:#55607a;text-decoration:underline;cursor:pointer}'
    + '#pqai .pqai-row{display:flex;gap:8px;padding:10px;border-top:1px solid #e6e0cf;background:#fff}'
    + '#pqai textarea{flex:1;resize:none;font:inherit;padding:8px 10px;border-radius:10px;border:1px solid #b9b2a0;min-height:44px;max-height:120px}'
    + '#pqai .pqai-send{font:inherit;font-weight:700;border-radius:10px;border:2px solid #1f6b45;background:#1f6b45;color:#fff;padding:0 14px;cursor:pointer;min-height:44px}'
    + '#pqai .pqai-send:disabled{opacity:.55;cursor:progress}'
    + '#pqai .pqai-foot{font-size:12px;color:#55607a;padding:0 12px 8px;background:#fff}'
    + '#pqai a.pqai-go{display:inline-block;margin-top:8px;font-weight:700;background:#f1c453;color:#23180a;border-radius:10px;padding:8px 14px;text-decoration:none}'
    + '@media (max-width:520px){#pqai .pqai-panel{right:0;bottom:0;width:100vw;height:min(80vh,620px);border-radius:16px 16px 0 0}'
    + '#pqai{right:8px;bottom:8px}#pqai .pqai-fab{width:46px;padding:0;justify-content:center}#pqai .pqai-fab span+span{display:none}}'
    + '@media print{#pqai{display:none}}';

  function el(tag, cls, text) { var e = D.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }

  // ------------------------------------------------------------ the helper
  var root, fab, panel, log, input, send, foot, status = null, busy = false, msgs = [], opened = false;
  function build() {
    if (root || !D.body) return;
    var st = el('style'); st.id = 'pqai-style'; st.textContent = CSS; D.head.appendChild(st);
    root = el('div'); root.id = 'pqai';
    fab = el('button', 'pqai-fab'); fab.type = 'button';
    fab.setAttribute('aria-label', 'Open the AI helper');
    fab.appendChild(el('span', null, '✨')); fab.appendChild(el('span', null, 'AI helper'));
    fab.addEventListener('click', open);
    root.appendChild(fab);
    D.body.appendChild(root);
  }
  function open() {
    if (!session()) return;
    if (!panel) makePanel();
    panel.hidden = false; fab.hidden = true;
    if (!opened) { opened = true; refresh(); }
    else if (input && !input.disabled) input.focus();
  }
  function close() { if (panel) panel.hidden = true; fab.hidden = false; fab.focus(); }
  function makePanel() {
    panel = el('div', 'pqai-panel'); panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-label', 'AI helper for ' + TITLE);
    var head = el('div', 'pqai-head');
    head.appendChild(el('b', null, 'AI helper · ' + TITLE));
    head.appendChild(el('span', 'pqai-badge', 'AI, not a person'));
    var x = el('button', 'pqai-x', '×'); x.type = 'button'; x.setAttribute('aria-label', 'Close the AI helper'); x.addEventListener('click', close);
    head.appendChild(x);
    panel.appendChild(head);
    panel.appendChild(el('div', 'pqai-note', 'I’m a computer program, not a person, and I can make mistakes. Never type your full name, address, school, phone, email or passwords.'));
    log = el('div', 'pqai-log'); log.setAttribute('aria-live', 'polite');
    panel.appendChild(log);
    var row = el('div', 'pqai-row');
    input = el('textarea'); input.rows = 1; input.maxLength = 1000; input.placeholder = 'Ask for a hint…'; input.setAttribute('aria-label', 'Your message to the AI helper'); input.disabled = true;
    input.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); ask(); } });
    send = el('button', 'pqai-send', 'Send'); send.type = 'button'; send.disabled = true; send.addEventListener('click', ask);
    row.appendChild(input); row.appendChild(send);
    panel.appendChild(row);
    foot = el('div', 'pqai-foot', '');
    panel.appendChild(foot);
    D.addEventListener('keydown', function (e) { if (e.key === 'Escape' && panel && !panel.hidden) close(); });
    root.appendChild(panel);
  }
  function add(kind, text) {
    var m = el('div', 'pqai-m ' + kind, text); m.dir = 'auto';
    log.appendChild(m); log.scrollTop = log.scrollHeight;
    return m;
  }
  function addAI(text) {
    var m = add('ai', text);
    var f = el('button', 'pqai-flag', 'Report this reply'); f.type = 'button';
    f.addEventListener('click', function () {
      var s = session(); if (!s) return;
      f.disabled = true; f.textContent = 'Sending…';
      call('/v1/report', { lid: s.lid, app: APP, reply: text, note: 'reported from the quest' }).then(function () { f.textContent = 'Reported. Thank you! A grown-up will look at it.'; }, function () { f.disabled = false; f.textContent = 'Could not send. Try again'; });
    });
    m.appendChild(f);
  }
  function setLeft(left, perDay) { if (foot) foot.textContent = left == null ? '' : left + ' of ' + perDay + ' messages left today · Chats are not saved.'; }
  function ready(on) { input.disabled = send.disabled = !on || busy; if (on && !busy) input.focus(); }
  function words(code, d) {
    return ({
      daily_limit: 'That’s all the helper messages for today. They come back tomorrow!',
      busy_today: 'The helper is resting until tomorrow. You can keep playing the quest.',
      helper_off: 'The helper is switched off right now. Please try again later.',
      helper_unavailable: 'The helper couldn’t answer just now. Please try again in a minute.',
      not_your_learner: 'This learner can’t use the helper. Choose who’s playing on the Account page.',
      signed_out: 'Please sign in again on the Account page.',
      offline: 'You’re offline. Connect to the internet to use the helper.',
      bad_request: 'Please try a shorter message.',
    })[code] || 'Something went wrong. Please try again.';
  }
  function noPass() {   // no price and no buy link inside a quest (D5): buying is for grown-ups on the Account page
    var m = add('sys', '');
    m.appendChild(el('b', null, 'The AI helper comes with the AI Helper Pass.'));
    m.appendChild(el('div', null, 'A grown-up can turn it on in Account. Everything else in PrepQuest stays free.'));
  }
  function refresh() {
    var s = session();
    log.textContent = ''; msgs = []; ready(false); setLeft(null);
    if (!s) { add('sys', words('signed_out')); return; }
    var wait = add('sys', 'Checking your pass…');
    call('/v1/pass?lid=' + encodeURIComponent(s.lid)).then(function (j) {
      wait.remove(); status = j;
      if (!j.on) { add('sys', words('helper_off')); return; }
      if (!j.pass || !j.canPlay) { noPass(); return; }
      addAI(HELLO); log.lastChild.removeChild(log.lastChild.lastChild); // the greeting needs no report button
      setLeft(j.left, j.perDay); ready(j.left > 0);
      if (!(j.left > 0)) add('sys', words('daily_limit'));
    }, function (e) { wait.remove(); add('sys', words(e.code)); });
  }
  function ask() {
    var s = session(), text = (input.value || '').trim();
    if (!s || !text || busy) return;
    if (text.length > 1000) text = text.slice(0, 1000);
    input.value = '';
    add('me', text);
    msgs.push({ role: 'user', content: scrub(text) });
    busy = true; ready(false);
    var think = add('sys', 'Thinking…');
    call('/v1/chat', { lid: s.lid, app: APP, messages: msgs.slice(-12), context: screenText() }).then(function (j) {
      think.remove(); busy = false;
      msgs.push({ role: 'assistant', content: j.reply });
      addAI(j.reply); setLeft(j.left, j.perDay); ready(j.left > 0);
      if (!(j.left > 0)) add('sys', words('daily_limit'));
    }, function (e) {
      think.remove(); busy = false; msgs.pop();
      if (e.code === 'no_pass') { noPass(); return; }
      add('sys', words(e.code, e.data));
      ready(e.code !== 'daily_limit' && e.code !== 'busy_today' && e.code !== 'not_your_learner' && e.code !== 'signed_out');
    });
  }

  // grown-up screens (a quest's parent corner or grown-up setup) never show the helper (D5)
  function grownUp() {
    if (/parent|grown/i.test(location.hash)) return true;
    var hs = D.querySelectorAll('h1, h2, h3');
    for (var i = 0; i < hs.length; i++) {
      var h = hs[i];
      if (root && root.contains(h)) continue;
      if (/\b(grown-?ups?|parent corner|parents? only|for parents)\b/i.test(h.textContent || '') && h.getBoundingClientRect().width > 0) return true;
    }
    return false;
  }
  function watch() {
    setInterval(function () {
      if (!root) return;
      var g = grownUp();
      if (g && panel && !panel.hidden) close();
      root.hidden = g;
    }, 800);
  }
  // the button appears only for a learner who has the pass and may use it (D5): one check per page load, and a
  // "yes" is remembered for 10 minutes in this tab. No pass, offline or any error: no button, the quest is unchanged.
  var checking = false, shown = false;
  function start() {
    var s = session();
    if (shown || checking || !s || !auth()) return;
    var key = 'pq.aiok:' + s.lid, c = null;
    try { c = JSON.parse(ss().getItem(key)); } catch (e) {}
    if (c && c.ok && c.t > Date.now() - 600000) { shown = true; build(); watch(); return; }
    checking = true;
    call('/v1/pass?lid=' + encodeURIComponent(s.lid)).then(function (j) {
      checking = false;
      if (!(j && j.on && j.pass && j.canPlay)) return;
      try { ss().setItem(key, JSON.stringify({ ok: true, t: Date.now() })); } catch (e) {}
      shown = true; build(); watch();
    }, function () { checking = false; });
  }
  if (D.readyState === 'loading') D.addEventListener('DOMContentLoaded', start); else start();
  W.addEventListener('pq:account', start);
})();

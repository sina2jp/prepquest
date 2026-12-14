/* PrepQuest account page: the AI Helper Pass. Source of truth: this file (no build step).
   Lists the learners this account can see (its own, and children it is a parent of), shows whether each has the pass,
   lets a parent or an adult learner buy it for one learner through Stripe, and tells a child to ask a parent.
   After paying, Stripe returns to ?pass=done and this page waits for the pass to switch on. */
(function () {
  'use strict';
  var API = 'https://prepquest-ai.sina2jp.workers.dev';
  var BUY = 'https://buy.stripe.com/3cI8wO80ZdlFaMc6HU8AE00';
  var FB_KEY = 'AIzaSyADE5z_NaAS3yc8P2bML9aSmzOnU3_QdMc';
  var FS = 'https://firestore.googleapis.com/v1/projects/prepquest-5230a/databases/(default)/documents';
  var W = window, D = document;
  var box = D.getElementById('pq-pass');
  if (!box) return;

  var ls = function () { return W.__PQ_REAL || W.localStorage; };
  var ss = function () { return W.__PQ_REAL_SS || W.sessionStorage; };
  function read(st, k) { try { return JSON.parse(st().getItem(k)); } catch (e) { return null; } }
  function auth() { var a = read(ls, 'pq.auth'); return a && a.uid && a.rt ? a : null; }
  function fail(code) { var e = new Error(code); e.code = code; return e; }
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
        if (!r.ok || j.user_id !== a.uid) throw fail(r.ok ? 'signed_out' : 'offline');
        tok = { t: j.id_token, exp: Date.now() + Number(j.expires_in || 3600) * 1000, uid: a.uid };
        try { ss().setItem('pq.tok', JSON.stringify(tok)); } catch (e) {}
        return tok.t;
      });
    }, function () { throw fail('offline'); });
  }
  function getJSON(url, opts, again) {
    return token(!!again).then(function (t) {
      var o = opts || {}, h = { Authorization: 'Bearer ' + t };
      if (o.body) h['Content-Type'] = 'application/json';
      return fetch(url, { method: o.body ? 'POST' : 'GET', headers: h, body: o.body ? JSON.stringify(o.body) : undefined })
        .then(null, function () { throw fail('offline'); })
        .then(function (r) {
          return r.json().catch(function () { return {}; }).then(function (j) {
            if (r.status === 401 && !again) return getJSON(url, opts, true);
            if (!r.ok) throw fail((j && j.error && (j.error.status || j.error)) || 'server');
            return j;
          });
        });
    });
  }
  // the learners this account owns, and those it is a parent of (the same two questions the page itself asks)
  function learners(uid) {
    var q = function (field, op) {
      return getJSON(FS + ':runQuery', { body: { structuredQuery: { from: [{ collectionId: 'learners' }], where: { fieldFilter: { field: { fieldPath: field }, op: op, value: { stringValue: uid } } } } } });
    };
    return Promise.all([q('owner', 'EQUAL'), q('parents', 'ARRAY_CONTAINS')]).then(function (rs) {
      var map = new Map();
      rs.forEach(function (rows) {
        (Array.isArray(rows) ? rows : []).forEach(function (r) {
          if (!r || !r.document) return;
          var f = r.document.fields || {}, s = function (n) { return (f[n] && f[n].stringValue) || ''; };
          var id = r.document.name.slice(r.document.name.lastIndexOf('/') + 1);
          map.set(id, { id: id, name: s('name') || 'Learner', kind: s('kind'), status: s('status'), owner: s('owner') });
        });
      });
      return Array.from(map.values()).filter(function (l) { return l.status === 'active'; })
        .sort(function (a, b) { return (a.owner === uid ? 0 : 1) - (b.owner === uid ? 0 : 1) || a.name.localeCompare(b.name); });
    });
  }
  function passOf(lid) { return getJSON(API + '/v1/pass?lid=' + encodeURIComponent(lid)); }

  function el(tag, cls, text) { var e = D.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  var params = new URLSearchParams(location.search);
  var justPaid = params.get('pass') === 'done';
  if (justPaid) {
    // tidy the address so a reload does not repeat the thank-you
    try { params.delete('pass'); history.replaceState(null, '', location.pathname + (params.toString() ? '?' + params : '') + location.hash); } catch (e) {}
  }
  var paidFor = null;
  try { paidFor = ss().getItem('pq.passFor'); } catch (e) {}

  var shownFor = '', renderId = 0, banner = justPaid ? 'Thank you! Turning on the pass…' : '', waiting = false;
  var PRICE = 'One payment of $19 per learner. No subscription. Includes the AI helper, with a daily limit, for as long as PrepQuest offers it.';
  // shown only on the account's home view (not during sign-in, the age question or "Add your child")
  function home() { var app = D.getElementById('app'); return !!(app && app.getAttribute('data-view') === 'home'); }
  function want() { var a = auth(); return a ? (home() || justPaid ? a.uid : 'later') : (location.hash === '#pass' ? 'signin' : ''); }
  function render() {
    var a = auth(), id = ++renderId, w = want();
    shownFor = w;
    if (w === 'signin') {   // signed out, arrived from the landing page's pass card
      box.hidden = false; box.textContent = '';
      box.appendChild(el('p', 'small', 'Sign in to get the AI Helper Pass for your child.'));
      return;
    }
    if (!a || w === 'later') { box.hidden = true; box.textContent = ''; return; }
    box.hidden = false; box.textContent = '';
    var h = el('h2', null, 'AI Helper Pass'); h.id = 'pass'; box.appendChild(h);
    box.appendChild(el('p', 'small', 'A patient AI helper inside Contest Math, Spanish & Farsi, Code & Robots and Online Safety: hints one step at a time and practice chats. ' + PRICE + ' Everything else in PrepQuest stays free.'));
    var note = el('p', 'small aibox');
    note.appendChild(el('b', null, 'The helper is an AI, not a person, and it can make mistakes. '));
    note.appendChild(D.createTextNode('It gets only the chat and the text on the quest screen, with names, emails and phone numbers taken out. '));
    var pl = el('a', null, 'What is sent and kept'); pl.href = '../privacy.html#ai-helper'; note.appendChild(pl);
    box.appendChild(note);
    if (banner) box.appendChild(el('p', 'status', banner));
    var list = el('div', 'passlist'); box.appendChild(list);
    var wait = el('p', 'small', 'Loading…'); list.appendChild(wait);
    learners(a.uid).then(function (ls) {
      if (id !== renderId) return;
      wait.remove();
      if (!ls.length) { list.appendChild(el('p', 'small', 'Add a learner above first. The pass is for one learner.')); return; }
      return Promise.all(ls.map(function (l) { return passOf(l.id).then(function (p) { return [l, p]; }, function (e) { return [l, { error: e.code }]; }); }))
        .then(function (rows) {
          if (id !== renderId) return;
          rows.forEach(function (r) { list.appendChild(row(r[0], r[1])); });
          if (justPaid && !waiting) waitForPass(rows);
        });
    }).catch(function (e) {
      if (id !== renderId) return;
      wait.textContent = e.code === 'offline' ? 'You are offline. Connect to see the AI Helper Pass.' : 'The AI Helper Pass could not be loaded right now. Please reload the page in a minute.';
    });
  }
  function row(l, p) {
    var r = el('div', 'box passrow');
    var top = el('div', 'kid');
    top.appendChild(el('b', null, l.name));
    var kind = p.role === 'child' ? 'you (child account)' : p.role === 'self' ? 'you' : l.kind === 'kid-own' ? 'child, own account' : 'child';
    top.appendChild(el('span', 'small', kind));
    r.appendChild(top);
    if (p.error) { r.appendChild(el('p', 'small', 'Could not check this learner right now.')); return r; }
    if (p.pass) {
      var on = el('p', 'pass-on', '✓ Pass is on' + (p.source === 'family' ? ' (family, free)' : ''));
      r.appendChild(on);
      if (p.left != null) r.appendChild(el('p', 'small', p.left + ' of ' + p.perDay + ' helper messages left today.'));
      return r;
    }
    if (p.role === 'child') {
      r.appendChild(el('p', null, 'Ask a parent to get it for you: on their own device they sign in to PrepQuest, open this Account page, and choose “Get the pass” next to your name.'));
      return r;
    }
    var b = el('button', 'btn go', 'Get the pass · $19'); b.type = 'button';
    var more = el('div', 'buynote'); more.hidden = true;
    more.appendChild(el('p', 'small', 'For ' + l.name + ': ' + PRICE + ' Sales tax is added where it applies. You pay on Stripe’s secure page; PrepQuest never sees your card.'));
    more.appendChild(el('p', 'small', 'Not happy? Ask for a full refund within 14 days by replying to your receipt email. A refunded pass turns off.'));
    more.appendChild(el('p', 'small', 'AI chats are processed by Anthropic, our AI provider, and are not stored by PrepQuest (only a reply someone taps “Report” on is kept for review). Names, emails and phone numbers are taken out before anything is sent.'));
    var ok = el('input'); ok.type = 'checkbox';
    var lab = el('label', 'check'), why = el('span', null, 'I’m ' + l.name + '’s parent or guardian. I agree that ' + l.name + '’s helper messages and the text on their quest screen are sent to Anthropic to write the replies, as the ');
    var pp = el('a', null, 'privacy policy'); pp.href = '../privacy.html#ai-helper'; pp.target = '_blank'; pp.rel = 'noopener';
    why.appendChild(pp); why.appendChild(D.createTextNode(' explains.'));
    lab.appendChild(ok); lab.appendChild(why);
    more.appendChild(lab);
    var go = el('button', 'btn', 'Continue to payment'); go.type = 'button'; go.disabled = true;
    ok.addEventListener('change', function () { go.disabled = !ok.checked; });
    go.addEventListener('click', function () {
      if (!ok.checked) return;
      try { ss().setItem('pq.passFor', l.id); } catch (e) {}
      location.href = BUY + '?client_reference_id=' + encodeURIComponent(l.id);
    });
    more.appendChild(go);
    b.addEventListener('click', function () {
      (W.PQ_GATE || function (f) { f(); })(function () { more.hidden = false; b.hidden = true; ok.focus(); });
    });
    r.appendChild(b); r.appendChild(more);
    return r;
  }
  // after paying: the pass switches on when Stripe tells our server (usually within seconds)
  function waitForPass(rows) {
    var target = rows.filter(function (r) { return r[0].id === paidFor; })[0] || null;
    function done(l) {
      try { ss().removeItem('pq.passFor'); } catch (e) {}
      justPaid = false; waiting = false;
      banner = '✓ The AI Helper Pass is on for ' + l.name + '. Open a quest and tap “AI helper”.';
      render();
    }
    if (target && target[1].pass) { done(target[0]); return; }
    if (!target) { justPaid = false; banner = 'Thank you! If the pass below still says off, reload this page in a minute.'; render(); return; }
    waiting = true;
    var tries = 0;
    var t = setInterval(function () {
      tries++;
      passOf(target[0].id).then(function (p) {
        if (p.pass) { clearInterval(t); done(target[0]); }
        else if (tries >= 20) {
          clearInterval(t); justPaid = false; waiting = false;
          banner = 'Thank you! Your payment went through. The pass can take a minute to switch on: reload this page shortly. If it still says off, reply to your receipt email and we will fix it.';
          render();
        }
      }, function () {});
    }, 3000);
  }

  // follow the page's own sign-in and sign-out (it keeps pq.auth up to date)
  function tick() { if (want() !== shownFor) render(); }
  setInterval(tick, 1500);
  try { var appEl = D.getElementById('app'); if (appEl && W.MutationObserver) new MutationObserver(tick).observe(appEl, { attributes: true, attributeFilter: ['data-view'] }); } catch (e) {}
  D.addEventListener('visibilitychange', function () { if (D.visibilityState === 'visible' && auth()) render(); });
  render();
  if (location.hash === '#pass') setTimeout(function () { var h = D.getElementById('pass'); if (h) h.scrollIntoView({ block: 'start' }); }, 800);
})();

/* Grammar & Spelling Quest games (host contract: see src/games/README.md) */
/* grapplevine.js */
/* Grammar & Spelling Quest — grapplevine.js (generated from src/ by build.mjs; plain ES2017, no modules) */
(function () {
'use strict';
/* ---- shared game core (inlined into each game file by build.mjs) ---- */
var FONT_T = "Cinzel, Georgia, 'Times New Roman', serif";
var FONT_B = "Nunito, system-ui, -apple-system, 'Segoe UI', sans-serif";
var COL = {
  ink: '#1b1a17', ink7: '#3a352c', parch: '#f6ecd2', parch2: '#eedfba', parch3: '#e3cf9f',
  gold7: '#9a7224', gold6: '#b88a2e', gold5: '#d4a73c', gold3: '#f0d58a', gold1: '#fbefc8',
  forest9: '#0f2a1d', forest7: '#1f4a2e', forest5: '#3f7a3a', correct: '#3f9b4a', amber: '#d9892b',
  wood8: '#3e2716', wood7: '#5a3a22', wood5: '#8a5a33', stone6: '#5c6470', stone3: '#b9bfc6'
};
function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
function lerp(a, b, t) { return a + (b - a) * t; }
function easeOut(t) { t = clamp(t, 0, 1); return 1 - Math.pow(1 - t, 3); }
function easeInOut(t) { t = clamp(t, 0, 1); return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
function easeBack(t) { t = clamp(t, 0, 1); var c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); }
function rand(a, b) { return a + Math.random() * (b - a); }
function pick(a) { return a[(Math.random() * a.length) | 0]; }
function shuffle(a) { for (var i = a.length - 1; i > 0; i--) { var j = (Math.random() * (i + 1)) | 0; var t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
function mk(tag, cls, parent, text) {
  var e = document.createElement(tag); if (cls) e.className = cls;
  if (text != null) e.textContent = text; if (parent) parent.appendChild(e); return e;
}
function rrect(ctx, x, y, w, h, r) {
  if (w < 0) { x += w; w = -w; } if (h < 0) { y += h; h = -h; }
  r = Math.max(0, Math.min(r, w / 2, h / 2)); ctx.beginPath(); ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
function font(w, px, fam) { return w + ' ' + Math.round(px) + 'px ' + fam; }
function wrapText(ctx, text, maxW) {
  var words = String(text).split(/\s+/), lines = [], cur = '';
  for (var i = 0; i < words.length; i++) {
    var t = cur ? cur + ' ' + words[i] : words[i];
    if (ctx.measureText(t).width > maxW && cur) { lines.push(cur); cur = words[i]; } else cur = t;
  }
  if (cur) lines.push(cur); return lines;
}
/* parchment panel with a gold double frame, painted look */
function drawParchment(ctx, x, y, w, h, r, alpha) {
  ctx.save(); ctx.globalAlpha = alpha == null ? 1 : alpha;
  rrect(ctx, x - 1, y + 4, w + 2, h + 4, r + 2); ctx.fillStyle = 'rgba(8,20,12,.22)'; ctx.fill();
  rrect(ctx, x, y + 2, w, h + 1, r); ctx.fillStyle = 'rgba(8,20,12,.25)'; ctx.fill();
  rrect(ctx, x, y, w, h, r); var g = ctx.createLinearGradient(x, y, x, y + h);
  g.addColorStop(0, '#fbf3dc'); g.addColorStop(0.55, COL.parch); g.addColorStop(1, COL.parch3);
  ctx.fillStyle = g; ctx.fill();
  var rg = ctx.createRadialGradient(x + w / 2, y + h / 2, Math.max(0.01,Math.min(w, h) * 0.2), x + w / 2, y + h / 2, Math.max(0.02,Math.max(w, h) * 0.75));
  rg.addColorStop(0, 'rgba(255,255,255,0)'); rg.addColorStop(1, 'rgba(150,105,40,.22)');
  ctx.fillStyle = rg; ctx.fill();
  ctx.lineWidth = 3; ctx.strokeStyle = COL.gold6; ctx.stroke();
  rrect(ctx, x + 5, y + 5, w - 10, h - 10, Math.max(2, r - 4)); ctx.lineWidth = 1.2; ctx.strokeStyle = 'rgba(154,114,36,.7)'; ctx.stroke();
  ctx.restore();
}
function drawCover(ctx, img, W, H, focusY) {
  if (!img || !img.complete || !img.naturalWidth) return false;
  var iw = img.naturalWidth, ih = img.naturalHeight, s = Math.max(W / iw, H / ih);
  var dw = iw * s, dh = ih * s, fy = focusY == null ? 0.5 : focusY;
  ctx.drawImage(img, (W - dw) / 2, (H - dh) * fy, dw, dh); return true;
}
function ok(img) { return img && img.complete && img.naturalWidth > 0; }
function speakerIcon(parent) {
  var c = mk('canvas', 'gq-ico', parent); c.width = 56; c.height = 56; c.setAttribute('aria-hidden', 'true');
  var x = c.getContext('2d'); x.scale(2, 2); x.fillStyle = COL.ink7; x.strokeStyle = COL.ink7; x.lineCap = 'round';
  x.beginPath(); x.moveTo(4, 11); x.lineTo(9, 11); x.lineTo(15, 6); x.lineTo(15, 22); x.lineTo(9, 17); x.lineTo(4, 17); x.closePath(); x.fill();
  x.lineWidth = 2.2; x.beginPath(); x.arc(15, 14, 5, -0.9, 0.9); x.stroke(); x.beginPath(); x.arc(15, 14, 9.5, -0.9, 0.9); x.stroke();
  return c;
}

function makeCore(el, opts, cfg) {
  opts = opts || {};
  var C = {};
  C.id = cfg.id; C.opts = opts;
  C.mode = opts.mode === 'demo' ? 'demo' : 'play';
  C.level = clamp(Math.round(+opts.level || 1), 1, 5);
  C.items = Array.isArray(opts.items) ? opts.items.slice() : [];
  C.skin = opts.skin === 'grove' ? 'grove' : 'oldrealm';
  C.art = opts.art || {};
  C.speed = (+opts.speed > 0) ? +opts.speed : 1;
  C.reduced = !!opts.reducedMotion;
  C.total = C.items.length; C.index = 0; C.score = 0; C.hearts = 3; C.done = false;
  C.itemDemo = C.mode === 'demo'; C.anyDemo = C.itemDemo;
  C.t = 0; C.realT = 0; C.paused = false; C.pauseWhy = ''; C.destroyed = false;
  C.W = 300; C.H = 200; C.dpr = 1; C.shake = 0; C.game = null;
  var tasks = [], listeners = [], parts = [], raf = 0, last = 0, ro = null, speakTok = 0, toastUntil = 0, demoNagAt = -99;
  C.words = C.skin === 'grove' ? { cur: 'gem', curs: 'gems' } : { cur: 'gemcoin', curs: 'gemcoins' };

  /* ---------- DOM ---------- */
  var root = mk('div', 'gq-game gq-' + cfg.id + (C.reduced ? ' gq-reduced' : ''));
  root.tabIndex = 0; root.setAttribute('role', 'application');
  root.setAttribute('aria-label', cfg.title + (cfg.help ? '. ' + cfg.help : ''));
  var canvas = mk('canvas', 'gq-canvas', root); canvas.setAttribute('aria-hidden', 'true');
  var ctx = canvas.getContext('2d');
  var hud = mk('div', 'gq-hud', root);
  var hl = mk('div', 'gq-hud__l', hud);
  var titleEl = mk('span', 'gq-chip gq-chip--title', hl, cfg.title);
  var progEl = mk('span', 'gq-chip gq-chip--prog', hl, '');
  var hr = mk('div', 'gq-hud__r', hud);
  var scoreEl = mk('span', 'gq-chip gq-chip--score', hr);
  scoreEl.setAttribute('aria-label', C.words.curs);
  if (C.art.gemcoin) { var ri = mk('img', 'gq-chip__img', scoreEl); ri.alt = ''; ri.src = C.art.gemcoin; ri.draggable = false; }
  else mk('span', 'gq-gem', scoreEl);
  var scoreNum = mk('span', 'gq-chip__num', scoreEl, '0');
  var heartsEl = null;
  if (cfg.hearts) { heartsEl = mk('span', 'gq-chip gq-chip--hearts', hr); heartsEl.setAttribute('aria-label', 'hearts'); }
  var speakBtn = null;
  if (cfg.speakBtn) {
    speakBtn = mk('button', 'gq-btn gq-btn--icon gq-speak', hr); speakBtn.type = 'button';
    speakBtn.setAttribute('aria-label', 'Hear it again'); speakBtn.title = 'Hear it again'; speakerIcon(speakBtn);
  }
  var pauseBtn = mk('button', 'gq-btn gq-btn--icon gq-pausebtn', hr); pauseBtn.type = 'button';
  pauseBtn.setAttribute('aria-label', 'Pause'); pauseBtn.title = 'Pause (Esc)'; mk('span', 'gq-pauseico', pauseBtn);
  var ribbon = mk('div', 'gq-ribbon', root, 'DEMO');
  var toastEl = mk('div', 'gq-toast', root); toastEl.setAttribute('aria-live', 'polite');
  var sr = mk('div', 'gq-sr', root); sr.setAttribute('aria-live', 'polite');
  var overlay = mk('div', 'gq-overlay', root);
  C.root = root; C.canvas = canvas; C.ctx = ctx; C.hud = hud; C.sr = sr; C.speakBtn = speakBtn; C.overlay = overlay;
  if (C.W < 520) titleEl.style.display = 'none';

  /* ---------- images ---------- */
  var imgs = {};
  C.img = function (key, url) {
    if (!url) return null;
    var k = key + '|' + url; if (imgs[k]) return imgs[k];
    var im = new Image(); im.decoding = 'async'; im.src = url; imgs[k] = im; return im;
  };
  C.artImg = function (name) { return C.img(name, C.art[name]); };
  C.extraImg = function (name) { return C.img('x_' + name, C.art.extra && C.art.extra[name]); };
  C.bgImg = function () {
    var tall = C.H > C.W * 1.05;
    return (tall && C.art.bgTall) ? C.img('bgTall', C.art.bgTall) : C.img('bg', C.art.bg || C.art.bgTall);
  };

  /* ---------- listeners ---------- */
  function on(t, type, fn, o) { t.addEventListener(type, fn, o || false); listeners.push([t, type, fn, o || false]); }
  C.on = on;

  /* ---------- scheduler in game time (respects speed + pause) ---------- */
  C.after = function (sec, fn, tag) { var tk = { at: C.t + Math.max(0, sec), fn: fn, tag: tag || '' }; tasks.push(tk); return tk; };
  C.cancel = function (tag) { for (var i = tasks.length - 1; i >= 0; i--) if (tasks[i] === tag || tasks[i].tag === tag) tasks.splice(i, 1); };
  function runTasks() {
    for (var i = 0; i < tasks.length; i++) {
      var tk = tasks[i];
      if (tk.at <= C.t) { tasks.splice(i, 1); i--; tk.fn(); if (C.destroyed) return; }
    }
  }

  /* ---------- particles ---------- */
  C.particles = parts;
  C.burst = function (x, y, kind, n, o) {
    o = o || {}; var slow = C.reduced ? 0.55 : 1;
    if (C.reduced) n = Math.ceil(n * 0.6);
    for (var i = 0; i < n; i++) {
      var a = o.angle != null ? o.angle + rand(-(o.spread || 0.6), o.spread || 0.6) : rand(0, Math.PI * 2);
      var sp = rand(o.min || 80, o.max || 260) * slow * (o.scale || 1);
      parts.push({
        kind: kind, x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, g: o.g != null ? o.g : 300,
        life: 0, max: rand(o.lmin || 0.5, o.lmax || 1.0) / slow, size: rand(o.smin || 3, o.smax || 6) * (o.scale || 1),
        rot: rand(0, 6.28), vr: rand(-6, 6), color: o.colors ? pick(o.colors) : '#f6d36b', img: o.img || null,
        tx: o.tx, ty: o.ty, drag: o.drag || 0.9, onArrive: o.onArrive
      });
    }
  };
  /* currency burst that flies to the score chip */
  C.gemcoinBurst = function (x, y, n) {
    var r = scoreEl.getBoundingClientRect(), cr = canvas.getBoundingClientRect();
    var tx = r.left - cr.left + 22, ty = r.top - cr.top + r.height / 2;
    var im = C.artImg('gemcoin'); n = n || 7; var first = true;
    C.burst(x, y, 'gemcoin', n, { min: 160, max: 340, g: 260, lmin: 1.3, lmax: 1.6, smin: 26, smax: 34, img: ok(im) ? im : null,
      colors: ['#3fae5a', '#4fbf6a'], tx: tx, ty: ty, scale: Math.max(0.7, Math.min(1.2, C.W / 900)),
      onArrive: function () { if (first) { first = false; bumpScore(); } } });
    C.burst(x, y, 'spark', 14, { min: 60, max: 220, g: 120, colors: ['#ffe39a', '#f4c35a', '#fff4d0'], lmin: 0.4, lmax: 0.8 });
  };
  function bumpScore() { scoreEl.classList.remove('gq-bump'); void scoreEl.offsetWidth; scoreEl.classList.add('gq-bump'); }
  function updateParticles(dt) {
    for (var i = parts.length - 1; i >= 0; i--) {
      var p = parts[i]; p.life += dt;
      if (p.tx != null && p.life > 0.45) {
        var k = clamp((p.life - 0.45) / (p.max - 0.45), 0, 1), e = k * k;
        p.x = lerp(p.x, p.tx, e * 0.35 + 0.02); p.y = lerp(p.y, p.ty, e * 0.35 + 0.02);
        if (Math.abs(p.x - p.tx) < 8 && Math.abs(p.y - p.ty) < 8) { p.life = p.max; if (p.onArrive) p.onArrive(); }
      } else {
        p.vy += p.g * dt; var d = Math.pow(p.drag, dt * 6); p.vx *= d; p.vy *= d; p.x += p.vx * dt; p.y += p.vy * dt;
      }
      p.rot += p.vr * dt;
      if (p.life >= p.max) { if (p.tx != null && p.onArrive) p.onArrive(); parts.splice(i, 1); }
    }
  }
  function drawParticles() {
    for (var i = 0; i < parts.length; i++) {
      var p = parts[i], a = 1 - p.life / p.max; ctx.save();
      if (p.kind === 'spark') {
        ctx.globalAlpha = clamp(a * 1.4, 0, 1); ctx.strokeStyle = p.color; ctx.lineWidth = Math.max(1.5, p.size * 0.5); ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - p.vx * 0.03, p.y - p.vy * 0.03); ctx.stroke();
      } else if (p.kind === 'puff') {
        ctx.globalAlpha = a * 0.45; ctx.fillStyle = p.color; ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (1.6 - a), 0, 6.283); ctx.fill();
      } else if (p.kind === 'leaf') {
        ctx.globalAlpha = clamp(a * 2, 0, 0.9); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.fillStyle = p.color;
        ctx.beginPath(); ctx.ellipse(0, 0, p.size, p.size * 0.45, 0, 0, 6.283); ctx.fill();
      } else if (p.kind === 'gemcoin') {
        ctx.globalAlpha = clamp(a * 3, 0, 1); ctx.translate(p.x, p.y); ctx.rotate(Math.sin(p.rot) * 0.4);
        if (p.img) ctx.drawImage(p.img, -p.size / 2, -p.size / 2, p.size, p.size);
        else { ctx.fillStyle = p.color; ctx.beginPath(); ctx.moveTo(0, -p.size / 2); ctx.lineTo(p.size * 0.3, -p.size * 0.2); ctx.lineTo(p.size * 0.3, p.size * 0.2); ctx.lineTo(0, p.size / 2); ctx.lineTo(-p.size * 0.3, p.size * 0.2); ctx.lineTo(-p.size * 0.3, -p.size * 0.2); ctx.closePath(); ctx.fill(); }
      } else { /* dot */
        ctx.globalAlpha = a; ctx.fillStyle = p.color; ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, 6.283); ctx.fill();
      }
      ctx.restore();
    }
  }
  C.drawParticles = drawParticles;
  /* static layers rendered once per size into an offscreen canvas (cheap redraw every frame) */
  var layers = {};
  C.layer = function (name, key, w, h, fn) {
    var L = layers[name]; key = key + '|' + w + 'x' + h + '@' + C.dpr;
    if (!L || L.key !== key) {
      var c = L ? L.c : document.createElement('canvas'); c.width = Math.max(1, Math.round(w * C.dpr)); c.height = Math.max(1, Math.round(h * C.dpr));
      var x = c.getContext('2d'); x.setTransform(C.dpr, 0, 0, C.dpr, 0, 0); fn(x, w, h); L = layers[name] = { c: c, key: key };
    }
    return L.c;
  };
  C.addShake = function (amt) { if (!C.reduced) C.shake = Math.max(C.shake, amt); };

  /* ---------- feedback ---------- */
  C.sfx = function (name) { try { if (typeof opts.sfx === 'function') opts.sfx(name); } catch (e) { /* host sfx is optional */ } };
  function speakOne(text, o) {
    return new Promise(function (res) {
      var done = false; function fin() { if (!done) { done = true; res(); } }
      var limit = Math.min(9, 1.2 + String(text).length * 0.09); var startedAt = C.realT;
      var w = { check: function () { return done || C.destroyed || C.realT - startedAt > limit; } };
      waiters.push({ w: w, fin: fin });
      try {
        var p = typeof opts.speak === 'function' ? opts.speak(text, o || {}) : null;
        if (p && typeof p.then === 'function') p.then(fin, fin); else fin();
      } catch (e) { fin(); }
    });
  }
  var waiters = [];
  function checkWaiters() { for (var i = waiters.length - 1; i >= 0; i--) { if (waiters[i].w.check()) { var f = waiters[i].fin; waiters.splice(i, 1); f(); } } }
  /* speak a sequence; a newer say() cancels the rest of an older one */
  C.say = function (list, gapMs) {
    var tok = ++speakTok, i = 0;
    function next() {
      if (tok !== speakTok || C.destroyed || i >= list.length) return;
      var it = list[i++]; speakOne(it.text, it.opts).then(function () { if (tok === speakTok && !C.destroyed) next(); });
    }
    next();
  };
  C.stopSpeech = function () { speakTok++; };
  C.toast = function (text, kind, ms) {
    if (C.game && C.game.toastTop) toastEl.style.top = Math.round(C.game.toastTop()) + 'px';
    toastEl.textContent = text; toastEl.className = 'gq-toast is-on' + (kind ? ' gq-toast--' + kind : '');
    toastUntil = C.realT + (ms || 1800) / 1000; sr.textContent = text;
  };
  C.hideToast = function () { toastUntil = 0; toastEl.className = 'gq-toast'; };
  C.announce = function (t) { sr.textContent = t; };

  /* ---------- HUD ---------- */
  C.setProgress = function (label) { progEl.textContent = label; };
  C.updateHud = function () {
    scoreNum.textContent = String(C.score);
    if (heartsEl) {
      heartsEl.innerHTML = '';
      for (var i = 0; i < 3; i++) {
        var hcls = 'gq-heart' + (i < C.hearts ? '' : ' is-empty');
        if (C.art.heart) { var im = mk('img', hcls + ' gq-heart--img', heartsEl); im.alt = ''; im.src = C.art.heart; im.draggable = false; }
        else mk('span', hcls, heartsEl);
      }
    }
  };
  C.updateHud();

  /* ---------- events ---------- */
  function emit(ev) {
    if (typeof opts.onEvent !== 'function') return;
    try { opts.onEvent(ev); } catch (e) { if (window.console) console.warn('[gq] onEvent handler threw', e); }
  }
  C.emitStart = function () { emit({ type: 'start', game: cfg.id, total: C.total, level: C.level, demo: C.mode === 'demo' }); };
  /* a result counts as demo if any part of that item was played by the demo */
  C.emitResult = function (ev) { ev.demo = C.mode === 'demo' || C.itemDemo; emit(ev); };
  C.nextItem = function () { C.index++; C.itemDemo = C.mode === 'demo'; };
  C.stars = function () { var r = C.total ? C.score / C.total : 0; return r >= 0.85 ? 3 : r >= 0.5 ? 2 : 1; };
  C.finish = function (o) {
    if (C.done) return; o = o || {};
    C.done = true;
    var stars = C.stars();
    emit({ type: 'finish', score: C.score, total: C.total, stars: stars, demo: C.mode === 'demo' || C.anyDemo });
    C.sfx(o.kindEnd ? 'page' : 'levelup');
    showFinish(stars, o);
  };
  function starRow(parent, n) {
    var row = mk('div', 'gq-stars', parent); row.setAttribute('aria-label', n + ' of 3 stars');
    for (var i = 0; i < 3; i++) { var s = mk('span', 'gq-star' + (i < n ? ' is-on' : ''), row); s.style.animationDelay = (0.25 + i * 0.22) + 's'; }
  }
  function showFinish(stars, o) {
    overlay.innerHTML = ''; overlay.className = 'gq-overlay is-on';
    var card = mk('div', 'gq-card gq-card--finish', overlay);
    var img = C.art.heroCheer || C.art.hero;
    if (img) { var im = mk('img', 'gq-card__hero', card); im.alt = ''; im.src = img; im.draggable = false; }
    var body = mk('div', 'gq-card__body', card);
    var title = o.kindEnd ? 'Great try!' : C.mode === 'demo' ? 'Demo complete' : stars === 3 ? 'Amazing!' : stars === 2 ? 'Well done!' : 'Nice work!';
    mk('h2', 'gq-card__title', body, title);
    starRow(body, stars);
    var line = o.kindEnd ? "Great try! Let's practice and run again." : (o.line || ('You got ' + C.score + ' of ' + C.total + '.'));
    mk('p', 'gq-card__text', body, line);
    if (!o.kindEnd && o.sub) mk('p', 'gq-card__sub', body, o.sub);
    C.announce(title + ' ' + line);
  }
  C.showPauseCard = function () {
    overlay.innerHTML = ''; overlay.className = 'gq-overlay is-on';
    var card = mk('div', 'gq-card gq-card--pause', overlay); var body = mk('div', 'gq-card__body', card);
    mk('h2', 'gq-card__title', body, 'Paused');
    mk('p', 'gq-card__text', body, 'Take a breath. Ready when you are!');
    var b = mk('button', 'gq-btn gq-btn--primary', body, 'Keep going'); b.type = 'button';
    on(b, 'click', function (e) { e.stopPropagation(); api.resume(); });
  };

  /* ---------- pause / mode ---------- */
  function pause(why) {
    if (C.paused || C.done || C.destroyed) return; C.paused = true; C.pauseWhy = why || 'user';
    C.stopSpeech(); C.showPauseCard(); pauseBtn.setAttribute('aria-label', 'Resume');
    if (C.game && C.game.onPause) C.game.onPause();
  }
  function resume() {
    if (!C.paused || C.destroyed) return; C.paused = false; C.pauseWhy = '';
    if (!C.done) { overlay.className = 'gq-overlay'; overlay.innerHTML = ''; }
    pauseBtn.setAttribute('aria-label', 'Pause'); last = 0;
    if (C.game && C.game.onResume) C.game.onResume();
  }
  function setMode(m) {
    m = m === 'demo' ? 'demo' : 'play';
    if (m === C.mode || C.destroyed) return;
    C.mode = m; if (m === 'demo') { C.itemDemo = true; C.anyDemo = true; }
    root.classList.toggle('is-demo', m === 'demo');
    if (C.game && C.game.onMode) C.game.onMode(m);
    try { root.focus({ preventScroll: true }); } catch (e) { /* old browsers */ }
  }
  root.classList.toggle('is-demo', C.mode === 'demo');

  /* ---------- input ---------- */
  function keyAllowed(e) {
    var ae = document.activeElement;
    if (!ae || ae === document.body || ae === document.documentElement || root.contains(ae)) return true;
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName) || ae.isContentEditable) return false;
    if ((e.key === ' ' || e.key === 'Enter') && /^(BUTTON|A)$/.test(ae.tagName)) return false;
    var other = ae.closest && ae.closest('.gq-game'); if (other && other !== root) return false;
    return true;
  }
  on(window, 'keydown', function (e) {
    if (C.destroyed || e.metaKey || e.ctrlKey || e.altKey || !keyAllowed(e)) return;
    if (e.key === 'Escape' || e.key === 'Esc') { if (C.paused) resume(); else pause('user'); e.preventDefault(); return; }
    if (C.paused) { if (e.key === 'Enter' || e.key === ' ') { resume(); e.preventDefault(); } return; }
    if (C.done) return;
    if (C.mode === 'demo') { if (e.key.length === 1 || /^Arrow|Enter|Backspace/.test(e.key)) demoNag(); return; }
    if (C.game && C.game.onKey && C.game.onKey(e.key, e, true)) e.preventDefault();
  });
  on(window, 'keyup', function (e) {
    if (C.destroyed || C.paused || C.done || C.mode === 'demo') return;
    if (C.game && C.game.onKeyUp) C.game.onKeyUp(e.key, e);
  });
  function demoNag() {
    if (C.realT - demoNagAt < 3) return; demoNagAt = C.realT;
    C.toast('This is the demo. Press \u25B6 Play to take over!', 'info', 2200);
  }
  function pt(e) { var r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
  var activePtr = null;
  on(canvas, 'pointerdown', function (e) {
    if (C.destroyed || C.paused || C.done) return;
    try { root.focus({ preventScroll: true }); } catch (er) { /* ignore */ }
    if (C.mode === 'demo') { demoNag(); return; }
    if (activePtr != null && activePtr !== e.pointerId) return;
    activePtr = e.pointerId; try { canvas.setPointerCapture(e.pointerId); } catch (er) { /* ignore */ }
    var p = pt(e); if (C.game && C.game.onPointer) C.game.onPointer('down', p.x, p.y, e); e.preventDefault();
  });
  on(canvas, 'pointermove', function (e) {
    if (C.destroyed || C.paused || C.mode === 'demo') return;
    var p = pt(e); if (C.game && C.game.onPointer) C.game.onPointer(activePtr === e.pointerId ? 'move' : 'hover', p.x, p.y, e);
  });
  function up(e) {
    if (activePtr !== e.pointerId) return; activePtr = null;
    if (C.destroyed || C.paused || C.mode === 'demo') { if (C.game && C.game.onPointer) C.game.onPointer('cancel', 0, 0, e); return; }
    var p = pt(e); if (C.game && C.game.onPointer) C.game.onPointer(e.type === 'pointercancel' ? 'cancel' : 'up', p.x, p.y, e);
  }
  on(canvas, 'pointerup', up); on(canvas, 'pointercancel', up);
  on(canvas, 'contextmenu', function (e) { e.preventDefault(); });
  on(pauseBtn, 'click', function (e) { e.stopPropagation(); if (C.paused) resume(); else pause('user'); });
  if (speakBtn) on(speakBtn, 'click', function (e) { e.stopPropagation(); C.sfx('tap'); if (C.game && C.game.onSpeak) C.game.onSpeak(); });
  on(document, 'visibilitychange', function () {
    if (document.hidden) pause('hidden');
    else if (C.paused && C.pauseWhy === 'hidden' && C.mode === 'demo') resume();
  });

  /* ---------- size ---------- */
  function measure() {
    var r = root.getBoundingClientRect();
    var W = Math.max(200, Math.round(r.width)), H = Math.max(200, Math.round(r.height));
    var dpr = clamp(window.devicePixelRatio || 1, 1, 2.5);
    if (W === C.W && H === C.H && dpr === C.dpr) return;
    C.W = W; C.H = H; C.dpr = dpr; canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    C.phone = W < 600; titleEl.style.display = W < 560 ? 'none' : '';
    root.classList.toggle('gq-narrow', W < 600);
    if (C.game && C.game.layout) C.game.layout();
  }
  C.measure = measure;

  /* ---------- loop ---------- */
  function frame(ts) {
    if (C.destroyed) return; raf = requestAnimationFrame(frame);
    var dtR = last ? Math.min(0.1, Math.max(0, (ts - last) / 1000)) : 0.016; last = ts; C.realT += dtR;
    checkWaiters();
    if (toastUntil && C.realT > toastUntil) C.hideToast();
    if (!C.paused) {
      var dt = dtR * C.speed, n = Math.max(1, Math.ceil(dt / 0.034)), sd = dt / n;
      for (var i = 0; i < n && !C.destroyed; i++) {
        C.t += sd; runTasks(); if (C.destroyed) return;
        if (C.game && C.game.update) C.game.update(sd); updateParticles(sd);
      }
      C.shake = Math.max(0, C.shake - dt * 30);
    }
    if (C.destroyed) return;
    ctx.setTransform(C.dpr, 0, 0, C.dpr, 0, 0);
    if (C.shake > 0.1) ctx.translate(rand(-C.shake, C.shake), rand(-C.shake, C.shake));
    if (C.game && C.game.draw) C.game.draw(ctx);
  }

  var api = {
    setMode: setMode,
    getState: function () { return { mode: C.mode, index: Math.min(C.index, C.total), total: C.total, score: C.score, hearts: C.hearts, done: C.done }; },
    pause: function () { pause('api'); },
    resume: resume,
    destroy: function () {
      if (C.destroyed) return; C.destroyed = true; cancelAnimationFrame(raf); C.stopSpeech();
      tasks.length = 0; parts.length = 0; waiters.length = 0;
      for (var i = 0; i < listeners.length; i++) listeners[i][0].removeEventListener(listeners[i][1], listeners[i][2], listeners[i][3]);
      listeners.length = 0; if (ro) { ro.disconnect(); ro = null; }
      if (C.game && C.game.destroy) C.game.destroy();
      if (root.parentNode) root.parentNode.removeChild(root);
      C.game = null; imgs = {}; layers = {};
    }
  };
  if (opts.debug) api.debug = function () { return C.debug ? C.debug() : null; };
  C.api = api;
  C.start = function (game) {
    C.game = game; el.appendChild(root);
    canvas.style.position = 'absolute'; canvas.style.left = '0'; canvas.style.top = '0'; canvas.style.width = '100%'; canvas.style.height = '100%';
    if (window.getComputedStyle(root).position === 'static') { // games.css missing: keep a sane box
      root.style.position = 'relative'; root.style.display = 'block'; root.style.width = '100%'; root.style.height = 'min(70vh, 640px)'; root.style.overflow = 'hidden';
    }
    measure();
    if (typeof ResizeObserver === 'function') { ro = new ResizeObserver(function () { measure(); }); ro.observe(root); }
    else on(window, 'resize', measure);
    try { root.focus({ preventScroll: true }); } catch (e) { /* ignore */ }
    raf = requestAnimationFrame(frame);
    C.emitStart();
    if (game.begin) game.begin();
    if (!C.total) C.finish({ line: 'No items yet.' });
    return api;
  };
  return C;
}

/* ---- Grapplevine Speller (grove: Grapple Speller) ---- */
var HS_CONFUSE = { a: ['e', 'y', 'i', 'u'], e: ['i', 'a', 'y'], i: ['e', 'y', 'a'], o: ['u', 'a', 'w'], u: ['o', 'w'], y: ['i', 'e'],
  c: ['k', 's'], k: ['c', 'q'], s: ['c', 'z'], z: ['s'], f: ['v', 'p'], v: ['f', 'w'], g: ['j', 'q'], j: ['g'], m: ['n'], n: ['m', 'u'],
  b: ['d', 'p'], d: ['b', 't'], p: ['q', 'b'], q: ['p', 'k'], t: ['d', 'f'], w: ['u', 'v'], h: ['n', 'k'], l: ['i', 'r'], r: ['w', 'l'], x: ['k', 's'] };
var HS_SORT = { ai: ['y', 'e'], ay: ['i', 'e'], 'a_e': ['i', 'y'], 'a-e': ['i', 'y'], ee: ['a', 'i'], ea: ['e', 'y'], 'e_e': ['a'], ie: ['e', 'y'],
  igh: ['e', 'y'], 'i_e': ['g', 'h'], oa: ['w', 'e'], ow: ['a', 'e'], 'o_e': ['a', 'w'], ue: ['o', 'w'], ew: ['u', 'o'], oo: ['u', 'e'],
  ou: ['w'], oi: ['y'], oy: ['i'], ar: ['e'], er: ['i', 'u'], ir: ['e', 'u'], ur: ['e', 'i'], or: ['e', 'a'], kn: ['n'], wr: ['r'],
  mb: ['m'], double: ['e'], silent: ['e', 'h'], ph: ['f'], ck: ['k', 'c'], tch: ['c', 'h'], dge: ['j', 'g'] };
var HS_FILL = 'abcdefghiklmnoprstuvwy';
var HS_MISS_LINES = ['Hmm, not that one. Try again!', 'So close! Look for the golden ring.', 'Let me help with this one!'];

function hsDecoys(word, sort, count) {
  var inWord = {}, out = [], i, k;
  for (i = 0; i < word.length; i++) inWord[word[i]] = 1;
  function add(ch) { if (ch && ch.length === 1 && /[a-z]/.test(ch) && !inWord[ch] && out.indexOf(ch) < 0) out.push(ch); }
  var sk = String(sort || '').toLowerCase().split(/[\s,/]+/);
  for (i = 0; i < sk.length; i++) (HS_SORT[sk[i]] || []).forEach(add);
  if (/(.)\1/.test(word)) add(word.match(/(.)\1/)[1] === 'l' ? 'r' : 'e');
  var conf = [];
  for (i = 0; i < word.length; i++) (HS_CONFUSE[word[i]] || []).forEach(function (c) { conf.push(c); });
  shuffle(conf).forEach(add);
  var fill = shuffle(HS_FILL.split(''));
  for (k = 0; k < fill.length && out.length < count; k++) add(fill[k]);
  return out.slice(0, count);
}

function mountGrapplevine(el, opts) {
  var C = makeCore(el, opts, { id: 'grapplevine', title: opts && opts.skin === 'grove' ? 'Grapple Speller' : 'Grapplevine Speller', speakBtn: true,
    help: 'Spell the word you hear. Tap a letter tile, or type the letter, or aim with the arrow keys and press Space.' });
  var L = C.level, tool = C.skin === 'grove' ? 'grapple' : 'grapplevine';
  var P = { decoys: [2, 3, 5, 6, 8][L - 1], cross: [17, 14, 12, 10, 8.5][L - 1] };
  var g = {};
  var TS = 64, SS = 56, rows = 1, slotsTop = 70, slotsBottom = 140, bandTop = 200, bandBot = 400, heroH = 150, hx = 0, hy = 0, cx = 0;
  var lanes = [], margin = 128, loopLen = 600;
  var word = '', item = null, slot = 0, filled = [], slotPop = [], slotShake = 0, slotMiss = 0, misses = 0, helped = false;
  var decoys = [], phase = 'idle', phaseT = 0, scrollT = 0, wordOk = false, heroPose = 'hero', poseUntil = 0;
  var aimA = 0, aimDir = 0, aimLock = null, lastAimInput = -99, hoverAim = false;
  var chain = { st: 'idle', x: 0, y: 0, dx: 0, dy: -1, target: null, carry: null, carrySlot: -1, len: 0 };
  var flying = [], fairy = null, queue = [], tileCache = {}, fontsReady = false;
  var ai = { wait: 0, target: null, aimT: 0, missUsed: false };
  var t0 = 0;

  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { if (!C.destroyed) { fontsReady = true; tileCache = {}; } });

  /* ---------- tiles ---------- */
  function tileImg(letter, mat, s) {
    var key = letter + mat + s + (fontsReady ? 'f' : '') + C.dpr;
    if (tileCache[key]) return tileCache[key];
    var pad = Math.ceil(s * 0.08), size = s + pad * 2, c = document.createElement('canvas');
    c.width = Math.ceil(size * C.dpr); c.height = Math.ceil(size * C.dpr);
    var x = c.getContext('2d'); x.scale(C.dpr, C.dpr); x.translate(pad, pad);
    var r = s * 0.2, gr = x.createLinearGradient(0, 0, s * 0.3, s);
    if (mat === 'stone') { gr.addColorStop(0, '#b6bcc0'); gr.addColorStop(0.5, '#8d959c'); gr.addColorStop(1, '#5f676f'); }
    else { gr.addColorStop(0, '#c08a52'); gr.addColorStop(0.5, '#93602f'); gr.addColorStop(1, '#6a4120'); }
    rrect(x, 0, 0, s, s, r); x.fillStyle = gr; x.fill();
    x.save(); rrect(x, 0, 0, s, s, r); x.clip();
    var seed = letter.charCodeAt(0) * 9301 + (mat === 'stone' ? 7 : 3);
    function rnd() { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; }
    if (mat === 'stone') {
      for (var i = 0; i < 26; i++) { x.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,.10)' : 'rgba(30,35,40,.14)'; x.beginPath(); x.arc(rnd() * s, rnd() * s, 0.6 + rnd() * 1.8, 0, 6.283); x.fill(); }
      x.strokeStyle = 'rgba(40,44,50,.35)'; x.lineWidth = 1; x.beginPath(); var sx = s * (0.6 + rnd() * 0.3); x.moveTo(sx, 0); x.lineTo(sx - s * 0.08, s * 0.18); x.lineTo(sx + s * 0.02, s * 0.3); x.stroke();
      x.fillStyle = 'rgba(90,140,70,.35)'; x.beginPath(); x.ellipse(s * 0.15, s * 0.92, s * 0.22, s * 0.1, 0, 0, 6.283); x.fill();
    } else {
      x.lineWidth = 1.2;
      for (var j = 0; j < 6; j++) {
        var yy = s * (0.1 + j * 0.16 + rnd() * 0.05); x.strokeStyle = 'rgba(60,32,12,' + (0.18 + rnd() * 0.15) + ')';
        x.beginPath(); x.moveTo(-2, yy); x.bezierCurveTo(s * 0.3, yy + (rnd() - 0.5) * 8, s * 0.7, yy + (rnd() - 0.5) * 8, s + 2, yy + (rnd() - 0.5) * 4); x.stroke();
      }
      x.fillStyle = 'rgba(60,32,12,.3)'; x.beginPath(); x.ellipse(s * (0.2 + rnd() * 0.6), s * (0.75 + rnd() * 0.15), 3, 1.8, 0.3, 0, 6.283); x.fill();
    }
    var sh = x.createLinearGradient(0, 0, 0, s); sh.addColorStop(0, 'rgba(255,236,190,.28)'); sh.addColorStop(0.35, 'rgba(255,236,190,0)'); sh.addColorStop(1, 'rgba(20,10,0,.28)');
    x.fillStyle = sh; x.fillRect(0, 0, s, s); x.restore();
    rrect(x, 1.5, 1.5, s - 3, s - 3, r - 1); x.lineWidth = 3; var bv = x.createLinearGradient(0, 0, s, s);
    bv.addColorStop(0, 'rgba(255,238,200,.65)'); bv.addColorStop(0.5, 'rgba(255,238,200,.05)'); bv.addColorStop(1, 'rgba(25,12,2,.55)'); x.strokeStyle = bv; x.stroke();
    rrect(x, 0, 0, s, s, r); x.lineWidth = 1.5; x.strokeStyle = mat === 'stone' ? 'rgba(35,40,46,.8)' : 'rgba(50,26,8,.85)'; x.stroke();
    x.font = font(900, s * 0.62, FONT_B); x.textAlign = 'center'; x.textBaseline = 'middle';
    var ly = s * 0.53; x.fillStyle = 'rgba(25,12,2,.75)'; x.fillText(letter, s / 2 - 1, ly - 1.5);
    x.fillStyle = 'rgba(255,240,205,.35)'; x.fillText(letter, s / 2 + 1, ly + 1.5);
    x.fillStyle = mat === 'stone' ? '#fff6dc' : '#fbe9c2'; x.fillText(letter, s / 2, ly);
    var res = { c: c, pad: pad, size: size }; tileCache[key] = res; return res;
  }
  function drawTile(ctx, letter, mat, x, y, s, rot, sc) {
    var ti = tileImg(letter, mat, Math.round(s / 4) * 4); var d = ti.size * s / (Math.round(s / 4) * 4);
    ctx.save(); ctx.translate(x, y); if (rot) ctx.rotate(rot); if (sc && sc !== 1) ctx.scale(sc, sc);
    ctx.drawImage(ti.c, -d / 2, -d / 2, d, d); ctx.restore();
  }
  function newTile(letter) { return { letter: letter, mat: Math.random() < 0.5 ? 'wood' : 'stone', bounce: 0, bv: 0, wob: 0, flip: 0, ph: rand(0, 6.28) }; }

  /* ---------- lanes / seats ---------- */
  function seatX(lane, i) {
    var f = (lane.off + i / lane.n) % 1;
    return lane.dir > 0 ? -margin + f * loopLen : C.W + margin - f * loopLen;
  }
  function buildLanes(keep) {
    var nL = clamp(Math.floor((bandBot - bandTop) / (TS * 1.12)), 2, 4);
    var old = [];
    if (keep) lanes.forEach(function (ln) { ln.seats.forEach(function (s) { if (s.tile) old.push(s.tile); }); });
    lanes = [];
    var spd = [1, 0.84, 1.12, 0.93], gap = (bandBot - bandTop) / nL;
    for (var l = 0; l < nL; l++) {
      var n = Math.max(3, Math.floor(loopLen / (TS * 1.55)));
      var ln = { y: bandTop + gap * (l + 0.5), dir: l % 2 ? -1 : 1, n: n, off: Math.random(), seats: [], v: spd[l] / P.cross * (C.W + 2 * margin) / loopLen, prevF: [] };
      for (var i = 0; i < n; i++) { ln.seats.push({ tile: null }); ln.prevF.push(0); }
      lanes.push(ln);
    }
    if (keep && old.length) placeTiles(old);
  }
  function allSeats() { var a = []; lanes.forEach(function (ln) { ln.seats.forEach(function (s, i) { a.push({ lane: ln, i: i, seat: s }); }); }); return a; }
  function placeTiles(tiles) {
    var seats = shuffle(allSeats()), on = [], off = [];
    seats.forEach(function (r) { var x = seatX(r.lane, r.i); (x > TS && x < C.W - TS ? on : off).push(r); });
    var order = on.concat(off);
    // keep spacing: avoid neighbours both filled when possible
    order.sort(function (a, b) { return (a.i % 2) - (b.i % 2); });
    for (var k = 0; k < tiles.length && k < order.length; k++) order[k].seat.tile = tiles[k];
  }
  function presentCounts() {
    var m = {}, n = 0;
    lanes.forEach(function (ln) { ln.seats.forEach(function (s) { if (s.tile) { m[s.tile.letter] = (m[s.tile.letter] || 0) + 1; n++; } }); });
    return { m: m, n: n };
  }
  function remainingLetters() { var r = []; for (var i = slot; i < word.length; i++) if (/[a-z]/.test(word[i])) r.push(word[i]); return r; }
  function population() { var u = {}; for (var i = 0; i < word.length; i++) if (/[a-z]/.test(word[i])) u[word[i]] = 1; var nu = Object.keys(u).length; return nu + P.decoys + Math.max(2, Math.round(C.W / 240)); }
  function chooseLetter() {
    var pc = presentCounts(), rem = remainingLetters(), i, miss = [];
    for (i = 0; i < rem.length; i++) if (!pc.m[rem[i]] && miss.indexOf(rem[i]) < 0) miss.push(rem[i]);
    if (miss.length) return miss[0] === rem[0] ? miss[0] : pick(miss);
    var dp = 0; decoys.forEach(function (d) { dp += pc.m[d] || 0; });
    if (dp < P.decoys && decoys.length) {
      var fresh = decoys.filter(function (d) { return !pc.m[d]; });
      return pick(fresh.length ? fresh : decoys);
    }
    if (rem.length) return pick(rem);
    return pick(decoys.length ? decoys : ['e']);
  }
  function targetable(x) { return x > TS * 0.55 && x < C.W - TS * 0.55; }
  function tilePos(ln, i) { var s = ln.seats[i]; var t = s.tile; return { x: seatX(ln, i), y: ln.y + (t ? t.bounce + Math.sin(C.t * 1.6 + t.ph) * 3 : 0) }; }
  function ensureNext() {
    if (phase !== 'spell' || slot >= word.length) return;
    var need = word[slot], have = false;
    lanes.forEach(function (ln) {
      ln.seats.forEach(function (s, i) {
        if (have || !s.tile || s.tile.letter !== need) return;
        var x = seatX(ln, i);
        if (ln.dir > 0 ? x < C.W - TS * 0.8 : x > TS * 0.8) have = true; // on screen with room left, or still entering
      });
    });
    if (have) return;
    var best = null, bd = 1e9;
    lanes.forEach(function (ln) {
      ln.seats.forEach(function (s, i) {
        var x = seatX(ln, i), d;
        if (ln.dir > 0) d = x < -TS * 0.6 ? (-TS * 0.6 - x) : 1e9; else d = x > C.W + TS * 0.6 ? (x - C.W - TS * 0.6) : 1e9;
        if (d < bd) { bd = d; best = s; }
      });
    });
    if (best) best.tile = newTile(need);
  }

  /* ---------- layout ---------- */
  g.layout = function () {
    var W = C.W, H = C.H;
    TS = clamp(Math.round(Math.min(W, H) * 0.11), 56, 72);
    cx = W / 2; slotsTop = (C.phone ? 66 : 66);
    var n = Math.max(1, word.length || 5);
    rows = 1; SS = Math.min(TS, Math.floor((W - 40) / n) - 6);
    if (SS < 38 && n > 7) { rows = 2; SS = Math.min(TS, Math.floor((W - 40) / Math.ceil(n / 2)) - 6); }
    SS = Math.max(30, SS);
    slotsBottom = slotsTop + rows * SS + (rows - 1) * 8 + 22;
    heroH = clamp(H * (C.phone ? 0.25 : 0.27), 110, 200);
    hx = cx + heroH * 0.16; hy = H - 10 - heroH * 0.47;
    bandTop = slotsBottom + TS * 0.7; bandBot = H - heroH - 14;
    if (bandBot - bandTop < TS * 2.2) { bandBot = bandTop + TS * 2.2; }
    margin = TS * 2.2; loopLen = W + 2 * margin;
    chain.target = null; ai.target = null;
    buildLanes(true);
  };

  /* ---------- word flow ---------- */
  function startWord() {
    item = C.items[C.index] || {}; word = String(item.w || '').toLowerCase().trim();
    filled = []; slotPop = [];
    for (var i = 0; i < word.length; i++) { filled.push(/[a-z]/.test(word[i]) ? null : word[i]); slotPop.push(0); }
    slot = 0; skipNonLetters(); slotMiss = 0; misses = 0; helped = false; wordOk = false; queue = []; ai.missUsed = false; ai.target = null; ai.wait = C.t + rand(1.2, 1.8);
    decoys = hsDecoys(word, item.sort, P.decoys);
    g.layout();
    // re-letter the conveyor for the new word (tiles flip over to their new letters)
    lanes.forEach(function (ln) { ln.seats.forEach(function (s) { s.tile = null; }); });
    var tiles = [], u = {}, pop = population(), k;
    for (k = 0; k < word.length; k++) if (/[a-z]/.test(word[k]) && !u[word[k]]) { u[word[k]] = 1; tiles.push(newTile(word[k])); }
    for (k = 0; k < decoys.length; k++) tiles.push(newTile(decoys[k]));
    var wl = Object.keys(u);
    while (tiles.length < pop && wl.length) tiles.push(newTile(pick(wl)));
    tiles.forEach(function (t) { t.flip = 1; });
    placeTiles(shuffle(tiles));
    phase = 'spell'; phaseT = C.t;
    C.setProgress('Word ' + (C.index + 1) + ' of ' + C.total);
    C.announce('Word ' + (C.index + 1) + ' of ' + C.total + '. Listen and spell it.');
    speakWord();
  }
  function speakWord() {
    var list = [{ text: item.w }]; if (item.s) list.push({ text: item.s, opts: { sentence: true } }); list.push({ text: item.w });
    C.say(list);
  }
  function skipNonLetters() { while (slot < word.length && !/[a-z]/.test(word[slot])) slot++; }
  function neededLetter() { return slot < word.length ? word[slot] : null; }
  function slotXY(i) {
    var n = word.length, perRow = rows === 2 ? Math.ceil(n / 2) : n, r = rows === 2 && i >= perRow ? 1 : 0, j = r ? i - perRow : i;
    var cnt = r ? n - perRow : perRow, w = cnt * SS + (cnt - 1) * 6;
    return { x: cx - w / 2 + j * (SS + 6) + SS / 2, y: slotsTop + 11 + r * (SS + 8) + SS / 2 };
  }
  function landed(i, letter) {
    filled[i] = letter; slotPop[i] = 1; C.sfx('tap');
    var p = slotXY(i); C.burst(p.x, p.y, 'spark', 10, { min: 60, max: 180, g: 100, colors: ['#ffe39a', '#f4c35a', '#fff4d0'], lmin: 0.3, lmax: 0.6 });
    var all = true; for (var k = 0; k < filled.length; k++) if (filled[k] == null) all = false;
    if (all && phase === 'spell') wordDone();
  }
  function wordDone() {
    phase = 'scroll'; phaseT = C.t; scrollT = 0; wordOk = misses <= 1 && !helped;
    queue = []; aimDir = 0;
    C.emitResult({ type: 'word', w: item.w, correct: wordOk, misses: misses, helped: helped });
    if (wordOk) {
      C.score++; C.updateHud(); C.sfx('correct');
      C.after(0.25, function () { C.gemcoinBurst(cx, scrollCenterY(), 6); C.sfx('gemcoin'); }, 'w');
    } else C.sfx('page');
    heroPose = 'heroCheer'; poseUntil = C.t + 2.4;
    C.announce((wordOk ? 'You got it! ' : 'Nice work! ') + item.w + (item.d ? ': ' + item.d : ''));
    C.after(C.mode === 'demo' ? 2.3 : 2.9, nextWord, 'w');
  }
  function nextWord() {
    if (phase !== 'scroll') return; C.cancel('w');
    C.nextItem();
    if (C.index >= C.total) { phase = 'done'; C.index = C.total; C.finish({ line: 'You spelled ' + C.score + ' of ' + C.total + (C.total === 1 ? ' word' : ' words') + ' like a pro.' }); return; }
    startWord();
  }
  function scrollCenterY() { return (bandTop + bandBot) / 2; }

  /* ---------- grapplevine ---------- */
  function handTip() { return { x: hx + Math.sin(aimA) * TS * 0.58, y: hy - Math.cos(aimA) * TS * 0.58 }; }
  function fireAt(ln, i) {
    if (chain.st !== 'idle' || phase !== 'spell') return false;
    var s = ln.seats[i]; if (!s.tile) return false;
    var p = tilePos(ln, i); aimA = clamp(Math.atan2(p.x - hx, hy - p.y), -1.45, 1.45);
    var tp = handTip(); chain.st = 'out'; chain.x = tp.x; chain.y = tp.y; chain.target = { ln: ln, i: i, tile: s.tile }; chain.carry = null;
    C.sfx('select'); return true;
  }
  function fireDir() {
    if (chain.st !== 'idle' || phase !== 'spell') return;
    var tp = handTip(); chain.st = 'out'; chain.x = tp.x; chain.y = tp.y; chain.target = null; chain.dx = Math.sin(aimA); chain.dy = -Math.cos(aimA); chain.carry = null;
    C.sfx('select');
  }
  function reach(ln, i) {
    var s = ln.seats[i], t = s.tile; if (!t) { chain.st = 'back'; return; }
    var need = neededLetter();
    if (need && t.letter === need) {
      s.tile = null; chain.carry = t; chain.carrySlot = slot; slot++; skipNonLetters(); slotMiss = 0; chain.st = 'back';
      C.burst(chain.x, chain.y, 'spark', 8, { min: 50, max: 160, g: 80, colors: ['#ffe39a', '#fff4d0'], lmin: 0.25, lmax: 0.5 });
      ensureNext();
    } else {
      t.bv = -260; t.wob = 1; chain.st = 'back'; misses++; slotMiss++; slotShake = 1; C.sfx('wrong');
      heroPose = 'heroThink'; poseUntil = C.t + 1.1;
      C.burst(chain.x, chain.y, 'puff', 5, { min: 20, max: 60, g: -20, colors: ['#e9dcc0', '#cdbf9f'], smin: 6, smax: 10, lmin: 0.5, lmax: 0.8 });
      C.toast(HS_MISS_LINES[Math.min(slotMiss, 3) - 1], 'wrong', 1700);
      if (slotMiss >= 3) autoFill();
    }
  }
  function autoFill() {
    if (slot >= word.length) return;
    helped = true; var si = slot, letter = word[si]; slot++; skipNonLetters(); slotMiss = 0;
    var p = slotXY(si);
    fairy = { t: 0, dur: 1.0, x0: hx - heroH * 0.3, y0: hy - heroH * 0.3, x1: p.x, y1: p.y, slot: si, letter: letter };
    C.sfx('secret'); ensureNext();
  }
  function updateChain(dt) {
    var CS = TS * 26, tp = handTip();
    if (chain.st === 'out') {
      var tgt = chain.target;
      if (tgt && tgt.ln.seats[tgt.i].tile === tgt.tile) {
        var p = tilePos(tgt.ln, tgt.i), dx = p.x - chain.x, dy = p.y - chain.y, d = Math.sqrt(dx * dx + dy * dy);
        aimA = clamp(Math.atan2(p.x - hx, hy - p.y), -1.45, 1.45);
        if (d < CS * dt + 6) { chain.x = p.x; chain.y = p.y; reach(tgt.ln, tgt.i); }
        else { chain.dx = dx / d; chain.dy = dy / d; chain.x += chain.dx * CS * dt; chain.y += chain.dy * CS * dt; }
      } else {
        chain.target = null; chain.x += chain.dx * CS * dt; chain.y += chain.dy * CS * dt;
        var hit = null, hd = TS * 0.55;
        lanes.forEach(function (ln) { ln.seats.forEach(function (s, i) { if (!s.tile) return; var q = tilePos(ln, i); var dd = Math.hypot(q.x - chain.x, q.y - chain.y); if (dd < hd) { hd = dd; hit = [ln, i]; } }); });
        if (hit) reach(hit[0], hit[1]);
        else if (chain.y < 0 || chain.x < -10 || chain.x > C.W + 10 || chain.y > C.H) chain.st = 'back';
      }
    } else if (chain.st === 'back') {
      var bx = tp.x - chain.x, by = tp.y - chain.y, bd = Math.sqrt(bx * bx + by * by), sp = CS * 0.85 * dt;
      if (bd <= sp + 2) {
        chain.st = 'idle';
        if (chain.carry) {
          var t = chain.carry, si = chain.carrySlot, q = slotXY(si); chain.carry = null;
          flying.push({ tile: t, slot: si, t: 0, dur: 0.38, x0: tp.x, y0: tp.y, x1: q.x, y1: q.y });
        }
      } else { chain.x += bx / bd * sp; chain.y += by / bd * sp; }
    }
  }

  /* ---------- input ---------- */
  function nearestWithLetter(letter) {
    var best = null, bd = 1e9;
    lanes.forEach(function (ln) { ln.seats.forEach(function (s, i) { if (!s.tile || s.tile.letter !== letter) return; var p = tilePos(ln, i); if (!targetable(p.x)) return; var d = Math.hypot(p.x - hx, p.y - hy); if (d < bd) { bd = d; best = [ln, i]; } }); });
    return best;
  }
  function typed(letter) {
    if (phase !== 'spell') return;
    if (queue.length < 14) queue.push({ letter: letter, t: C.t });
  }
  function processQueue() {
    if (chain.st !== 'idle' || !queue.length || phase !== 'spell') return;
    var q = queue[0], hit = nearestWithLetter(q.letter);
    if (hit) { queue.shift(); fireAt(hit[0], hit[1]); return; }
    var need = neededLetter(), waited = C.t - q.t;
    var inWord = word.indexOf(q.letter) >= 0, present = presentCounts().m[q.letter];
    if (q.letter === need) { ensureNext(); if (waited > 8) queue.shift(); return; }
    if (!inWord && !present) { queue.shift(); C.toast('No \u201C' + q.letter + '\u201D tile right now. Try another letter!', 'wrong', 1500); return; }
    if (waited > 1.6) queue.shift();
  }
  function lockTarget() {
    var best = null, bp = TS * 0.95, dx = Math.sin(aimA), dy = -Math.cos(aimA);
    lanes.forEach(function (ln) {
      ln.seats.forEach(function (s, i) {
        if (!s.tile) return; var p = tilePos(ln, i); if (!targetable(p.x)) return;
        var vx = p.x - hx, vy = p.y - hy, along = vx * dx + vy * dy; if (along < 0) return;
        var perp = Math.abs(vx * dy - vy * dx); if (perp < bp) { bp = perp; best = [ln, i]; }
      });
    });
    return best;
  }
  g.onKey = function (key) {
    if (phase === 'scroll') { if ((key === 'Enter' || key === ' ') && C.t - phaseT > 0.7) { nextWord(); return true; } return key === ' '; }
    if (phase !== 'spell') return false;
    if (key === 'ArrowLeft') { aimDir = -1; lastAimInput = C.t; hoverAim = false; return true; }
    if (key === 'ArrowRight') { aimDir = 1; lastAimInput = C.t; hoverAim = false; return true; }
    if (key === ' ' || key === 'ArrowUp') { var lk = lockTarget(); if (lk) fireAt(lk[0], lk[1]); else fireDir(); lastAimInput = C.t; return true; }
    if (key === 'Enter') { speakWord(); return true; }
    if (/^[a-zA-Z]$/.test(key)) { typed(key.toLowerCase()); return true; }
    return false;
  };
  g.onKeyUp = function (key) { if ((key === 'ArrowLeft' && aimDir < 0) || (key === 'ArrowRight' && aimDir > 0)) aimDir = 0; };
  g.onPointer = function (type, x, y, e) {
    if (type === 'hover') {
      if (e.pointerType === 'mouse' && phase === 'spell' && y < hy) { aimA = clamp(Math.atan2(x - hx, hy - y), -1.45, 1.45); hoverAim = true; lastAimInput = C.t; }
      return;
    }
    if (type !== 'down') return;
    if (phase === 'scroll') { if (C.t - phaseT > 0.6) nextWord(); return; }
    if (phase !== 'spell') return;
    var best = null, bd = TS * 0.8;
    lanes.forEach(function (ln) { ln.seats.forEach(function (s, i) { if (!s.tile) return; var p = tilePos(ln, i); var d = Math.hypot(p.x - x, p.y - y); if (d < bd && targetable(p.x)) { bd = d; best = [ln, i]; } }); });
    if (best) { if (chain.st === 'idle') fireAt(best[0], best[1]); else if (queue.length < 4) queue.push({ letter: best[0].seats[best[1]].tile.letter, t: C.t }); return; }
    if (y < hy - 10 && chain.st === 'idle') { aimA = clamp(Math.atan2(x - hx, hy - y), -1.45, 1.45); fireDir(); }
  };
  g.onSpeak = function () { if (item) speakWord(); };
  g.onMode = function (m) { ai.target = null; ai.wait = C.t + 0.5; aimDir = 0; queue = []; };

  /* ---------- demo AI ---------- */
  function demoUpdate(dt) {
    if (phase === 'scroll' || phase !== 'spell') return;
    if (chain.st !== 'idle' || C.t < ai.wait) return;
    var need = neededLetter(); if (!need) return;
    if (ai.target) {
      var tg = ai.target, s = tg[0].seats[tg[1]];
      if (!s.tile || s.tile !== tg[2] || !targetable(tilePos(tg[0], tg[1]).x)) { ai.target = null; return; }
      var p = tilePos(tg[0], tg[1]), want = Math.atan2(p.x - hx, hy - p.y);
      aimA += (want - aimA) * Math.min(1, dt * 7); ai.aimT += dt;
      if (Math.abs(want - aimA) < 0.04 || ai.aimT > 0.7) { fireAt(tg[0], tg[1]); ai.target = null; ai.wait = C.t + rand(0.55, 1.15); }
      return;
    }
    var cands = [], wrong = [];
    lanes.forEach(function (ln) { ln.seats.forEach(function (s2, i) { if (!s2.tile) return; var q = tilePos(ln, i); if (!targetable(q.x) || q.x < TS * 1.2 || q.x > C.W - TS * 1.2) return; (s2.tile.letter === need ? cands : wrong).push([ln, i, s2.tile, Math.hypot(q.x - hx, q.y - hy)]); }); });
    var choice = null;
    if (!ai.missUsed && misses === 0 && wrong.length && Math.random() < 0.16) { ai.missUsed = true; choice = pick(wrong); }
    else if (cands.length) { cands.sort(function (a, b) { return a[3] - b[3]; }); choice = cands[0]; }
    else if (!ai.missUsed) ai.missUsed = Math.random() < 0.01;
    if (choice) { ai.target = choice; ai.aimT = 0; }
  }

  /* ---------- update ---------- */
  g.update = function (dt) {
    // conveyor
    lanes.forEach(function (ln) {
      ln.off = (ln.off + ln.v * dt) % 1;
      for (var i = 0; i < ln.n; i++) {
        var f = (ln.off + i / ln.n) % 1, s = ln.seats[i];
        if (f < ln.prevF[i] - 0.5) { // wrapped: seat is off-screen, re-decide its tile
          if (!(chain.target && chain.target.tile === s.tile)) {
            s.tile = null; var pc = presentCounts();
            if (phase === 'spell' && pc.n < population()) s.tile = newTile(chooseLetter());
          }
        }
        ln.prevF[i] = f;
        var t = s.tile;
        if (t) {
          if (t.bounce || t.bv) { t.bv += 1400 * dt; t.bounce += t.bv * dt; if (t.bounce > 0) { t.bounce = 0; t.bv = t.bv > 120 ? -t.bv * 0.3 : 0; } }
          if (t.wob > 0) t.wob = Math.max(0, t.wob - dt * 1.6);
          if (t.flip > 0) t.flip = Math.max(0, t.flip - dt * 2.2);
        }
      }
    });
    if (phase === 'spell') ensureNext();
    // aim
    if (aimDir) aimA = clamp(aimA + aimDir * 1.7 * dt, -1.45, 1.45);
    aimLock = (phase === 'spell' && chain.st === 'idle') ? lockTarget() : null;
    updateChain(dt);
    if (C.mode === 'demo') demoUpdate(dt); else processQueue();
    // flying tiles
    for (var k = flying.length - 1; k >= 0; k--) {
      var fl = flying[k]; fl.t += dt;
      if (fl.t >= fl.dur) { flying.splice(k, 1); landed(fl.slot, fl.tile.letter); }
    }
    if (fairy) { fairy.t += dt; if (fairy.t >= fairy.dur) { var fs = fairy.slot, fltr = fairy.letter; fairy = null; landed(fs, fltr); } }
    for (var j = 0; j < slotPop.length; j++) if (slotPop[j] > 0) slotPop[j] = Math.max(0, slotPop[j] - dt * 3);
    slotShake = Math.max(0, slotShake - dt * 2.2);
    if (phase === 'scroll') scrollT += dt;
    if (heroPose !== 'hero' && C.t > poseUntil) heroPose = 'hero';
    // ambient leaves
    if (Math.random() < dt * (C.reduced ? 0.4 : 1.2)) {
      C.particles.push({ kind: 'leaf', x: rand(-20, C.W), y: -10, vx: rand(10, 40), vy: rand(20, 45), g: 0, life: 0, max: rand(8, 12), size: rand(4, 7), rot: rand(0, 6), vr: rand(-1.5, 1.5), color: pick(['#9cc06a', '#c9a24a', '#6f9f4a', '#d98a3a']), drag: 1 });
    }
  };

  /* ---------- draw ---------- */
  function drawBg(ctx) {
    var im = C.bgImg(), lay = C.layer('bg', (ok(im) ? im.src : '-') + hx + heroH, C.W, C.H, drawBgStatic);
    ctx.drawImage(lay, 0, 0, C.W, C.H);
  }
  function drawBgStatic(ctx) {
    var W = C.W, H = C.H;
    ctx.fillStyle = '#1d3a26'; ctx.fillRect(0, 0, W, H);
    drawCover(ctx, C.bgImg(), W, H, 0.45);
    var v = ctx.createLinearGradient(0, 0, 0, H);
    v.addColorStop(0, 'rgba(10,25,16,.45)'); v.addColorStop(0.25, 'rgba(10,25,16,.08)'); v.addColorStop(0.75, 'rgba(10,25,16,.12)'); v.addColorStop(1, 'rgba(10,25,16,.55)');
    ctx.fillStyle = v; ctx.fillRect(0, 0, W, H);
    var rg = ctx.createRadialGradient(W / 2, H * 0.55, Math.max(0.01,Math.min(W, H) * 0.3), W / 2, H * 0.55, Math.max(0.02,Math.max(W, H) * 0.8));
    rg.addColorStop(0, 'rgba(0,0,0,0)'); rg.addColorStop(1, 'rgba(8,18,10,.45)'); ctx.fillStyle = rg; ctx.fillRect(0, 0, W, H);
    // mossy ledge under the hero
    var ly = H - 8, lw = Math.min(W * 0.7, heroH * 2.4), hx = cx;
    var lg = ctx.createLinearGradient(0, ly - 30, 0, H); lg.addColorStop(0, '#6f8a4a'); lg.addColorStop(0.3, '#4f6a3a'); lg.addColorStop(1, '#2b3a22');
    ctx.fillStyle = lg; ctx.beginPath(); ctx.ellipse(hx, ly + 6, lw / 2, 24, 0, Math.PI, 0); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,236,180,.18)'; ctx.beginPath(); ctx.ellipse(hx - lw * 0.08, ly - 12, lw * 0.32, 5, 0, 0, 6.283); ctx.fill();
  }
  function drawLanes(ctx) {
    var need = neededLetter(), help = phase === 'spell' && slotMiss >= 2;
    lanes.forEach(function (ln) {
      for (var i = 0; i < ln.n; i++) {
        var s = ln.seats[i]; if (!s.tile) continue;
        var t = s.tile, p = tilePos(ln, i); if (p.x < -TS || p.x > C.W + TS) continue;
        var dim = phase === 'scroll' ? 0.55 : 1;
        ctx.save(); ctx.globalAlpha = dim;
        ctx.fillStyle = 'rgba(10,20,10,.28)'; ctx.beginPath(); ctx.ellipse(p.x + 4, ln.y + TS * 0.62, TS * 0.42, TS * 0.1, 0, 0, 6.283); ctx.fill();
        var rot = Math.sin(C.t * 1.3 + t.ph) * 0.06 + (t.wob ? Math.sin(t.wob * 18) * t.wob * 0.35 : 0);
        var sx = t.flip > 0 ? Math.abs(Math.cos(t.flip * Math.PI)) : 1;
        ctx.translate(p.x, p.y); ctx.scale(Math.max(0.05, sx), 1); drawTile(ctx, t.letter, t.mat, 0, 0, TS, rot, 1);
        if (help && t.letter === need) {
          var pulse = 0.55 + 0.45 * Math.sin(C.t * 4);
          ctx.rotate(rot); ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(240,213,138,' + (0.55 + pulse * 0.45) + ')';
          rrect(ctx, -TS / 2 - 6, -TS / 2 - 6, TS + 12, TS + 12, TS * 0.26); ctx.stroke();
          ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(154,114,36,.9)'; rrect(ctx, -TS / 2 - 9, -TS / 2 - 9, TS + 18, TS + 18, TS * 0.3); ctx.stroke();
          if (Math.random() < 0.08) C.burst(p.x + rand(-TS / 2, TS / 2), p.y - TS / 2, 'dot', 1, { min: 10, max: 30, g: -40, colors: ['#f0d58a', '#fff4d0'], smin: 1.5, smax: 2.5, lmin: 0.6, lmax: 1 });
        }
        ctx.restore();
      }
    });
  }
  function drawSlots(ctx) {
    if (!word) return;
    var n = word.length, perRow = rows === 2 ? Math.ceil(n / 2) : n, w = perRow * SS + (perRow - 1) * 6 + 28;
    var x = cx - w / 2, y = slotsTop, h = slotsBottom - slotsTop;
    var shx = slotShake ? Math.sin(slotShake * 30) * 6 * slotShake : 0;
    drawParchment(ctx, x, y, w, h, 14);
    for (var i = 0; i < n; i++) {
      var p = slotXY(i), sx = p.x + (i === slot ? shx : 0);
      ctx.save();
      rrect(ctx, sx - SS / 2, p.y - SS / 2, SS, SS, SS * 0.18);
      var ig = ctx.createLinearGradient(0, p.y - SS / 2, 0, p.y + SS / 2); ig.addColorStop(0, '#5a3a22'); ig.addColorStop(1, '#7a5532');
      ctx.fillStyle = ig; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = COL.gold7; ctx.stroke();
      ctx.restore();
      if (filled[i] != null) {
        var sc = 1 + slotPop[i] * 0.25 * Math.sin(slotPop[i] * Math.PI);
        if (/[a-z]/.test(filled[i])) drawTile(ctx, filled[i], 'wood', sx, p.y, SS - 4, 0, sc);
        else { ctx.fillStyle = COL.parch; ctx.font = font(900, SS * 0.6, FONT_B); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(filled[i], sx, p.y); }
      } else if (i === slot && phase === 'spell') {
        var b = Math.sin(C.t * 5) * 3;
        ctx.fillStyle = COL.gold5; ctx.beginPath(); ctx.moveTo(sx - 8, p.y + SS / 2 + 4 + b); ctx.lineTo(sx + 8, p.y + SS / 2 + 4 + b); ctx.lineTo(sx, p.y + SS / 2 - 4 + b); ctx.closePath(); ctx.fill();
        ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(240,213,138,.9)'; rrect(ctx, sx - SS / 2 + 3, p.y - SS / 2 + 3, SS - 6, SS - 6, SS * 0.15); ctx.stroke();
      }
    }
  }
  function drawHero(ctx) {
    var im = C.artImg(heroPose); if (!ok(im)) im = C.artImg('hero');
    if (ok(im)) {
      var hh = heroH, ww = hh * im.naturalWidth / im.naturalHeight, bob = phase === 'scroll' && heroPose === 'heroCheer' ? -Math.abs(Math.sin(C.t * 7)) * 6 : 0;
      ctx.fillStyle = 'rgba(10,18,8,.35)'; ctx.beginPath(); ctx.ellipse(cx, C.H - 10, ww * 0.42, 8, 0, 0, 6.283); ctx.fill();
      ctx.drawImage(im, cx - ww / 2, C.H - 10 - hh + bob, ww, hh);
    } else {
      ctx.fillStyle = '#2d6238'; rrect(ctx, cx - heroH * 0.18, C.H - 10 - heroH, heroH * 0.36, heroH, 20); ctx.fill();
    }
    // the grapplevine device in the hero's hands, pointing where we aim
    ctx.save(); ctx.translate(hx, hy); ctx.rotate(aimA);
    var k = TS / 64;
    ctx.fillStyle = '#5a3a22'; rrect(ctx, -4.5 * k, -2 * k, 9 * k, 16 * k, 3 * k); ctx.fill();
    ctx.fillStyle = '#3e2716'; for (var gi = 0; gi < 3; gi++) ctx.fillRect(-4.5 * k, (1 + gi * 4) * k, 9 * k, 1.2 * k);
    var bg = ctx.createLinearGradient(-6 * k, 0, 6 * k, 0); bg.addColorStop(0, '#7a5a1c'); bg.addColorStop(0.4, '#e7c66a'); bg.addColorStop(1, '#8a6420');
    ctx.fillStyle = bg; rrect(ctx, -6 * k, -26 * k, 12 * k, 26 * k, 4 * k); ctx.fill(); ctx.strokeStyle = 'rgba(60,40,10,.8)'; ctx.lineWidth = 1.2; ctx.stroke();
    var sg = ctx.createLinearGradient(-4 * k, 0, 4 * k, 0); sg.addColorStop(0, '#5c6470'); sg.addColorStop(0.45, '#d5dade'); sg.addColorStop(1, '#3d434b');
    ctx.fillStyle = sg; rrect(ctx, -4 * k, -36 * k, 8 * k, 11 * k, 2 * k); ctx.fill();
    ctx.fillStyle = '#3d434b'; ctx.fillRect(-6.5 * k, -12 * k, 13 * k, 3 * k); ctx.fillRect(-6.5 * k, -22 * k, 13 * k, 2 * k);
    if (chain.st === 'idle') drawClaw(ctx, 0, -38 * k, k, 0);
    ctx.restore();
  }
  function drawClaw(ctx, x, y, k, ang) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
    ctx.strokeStyle = '#c9ced4'; ctx.lineWidth = 3.5 * k; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -10 * k); ctx.stroke();
    ctx.strokeStyle = '#e0c068'; ctx.lineWidth = 3 * k;
    ctx.beginPath(); ctx.moveTo(-7 * k, -4 * k); ctx.quadraticCurveTo(-9 * k, -14 * k, -2 * k, -17 * k); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(7 * k, -4 * k); ctx.quadraticCurveTo(9 * k, -14 * k, 2 * k, -17 * k); ctx.stroke();
    ctx.restore();
  }
  function drawChain(ctx) {
    if (chain.st === 'idle') return;
    var tp = handTip(), dx = chain.x - tp.x, dy = chain.y - tp.y, d = Math.sqrt(dx * dx + dy * dy), k = TS / 64;
    var n = Math.floor(d / (9 * k)), ux = dx / (d || 1), uy = dy / (d || 1), ang = Math.atan2(dy, dx);
    ctx.save();
    for (var i = 0; i < n; i++) {
      var x = tp.x + ux * i * 9 * k, y = tp.y + uy * i * 9 * k;
      ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
      if (i % 2) { ctx.fillStyle = '#3d434b'; ctx.fillRect(-5 * k, -1.5 * k, 10 * k, 3 * k); }
      else { ctx.strokeStyle = '#2b3036'; ctx.lineWidth = 3.4 * k; ctx.beginPath(); ctx.ellipse(0, 0, 6 * k, 3.6 * k, 0, 0, 6.283); ctx.stroke(); ctx.strokeStyle = '#b9bfc6'; ctx.lineWidth = 1.6 * k; ctx.stroke(); }
      ctx.restore();
    }
    drawClaw(ctx, chain.x, chain.y, k, ang + Math.PI / 2);
    if (chain.carry) drawTile(ctx, chain.carry.letter, chain.carry.mat, chain.x + ux * TS * 0.3, chain.y + uy * TS * 0.3, TS, 0, 1);
    ctx.restore();
  }
  function drawAim(ctx) {
    if (phase !== 'spell' || chain.st !== 'idle') return;
    var show = C.mode === 'demo' ? !!ai.target : (C.t - lastAimInput < 3.5 || aimDir !== 0);
    if (!show) return;
    var tp = handTip(), dx = Math.sin(aimA), dy = -Math.cos(aimA), len = hy - bandTop + TS;
    var lk = C.mode === 'demo' ? (ai.target ? [ai.target[0], ai.target[1]] : null) : aimLock;
    var end = { x: tp.x + dx * len, y: tp.y + dy * len };
    if (lk) end = tilePos(lk[0], lk[1]);
    ctx.save(); ctx.setLineDash([6, 10]); ctx.lineDashOffset = -C.t * 40; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(251,239,200,.75)';
    ctx.beginPath(); ctx.moveTo(tp.x, tp.y); ctx.lineTo(end.x, end.y); ctx.stroke(); ctx.setLineDash([]);
    if (lk) {
      var s = TS / 2 + 8, c = 12; ctx.strokeStyle = COL.gold3; ctx.lineWidth = 4;
      [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(function (q) {
        ctx.beginPath(); ctx.moveTo(end.x + q[0] * s, end.y + q[1] * (s - c)); ctx.lineTo(end.x + q[0] * s, end.y + q[1] * s); ctx.lineTo(end.x + q[0] * (s - c), end.y + q[1] * s); ctx.stroke();
      });
    }
    ctx.restore();
  }
  function drawFlying(ctx) {
    flying.forEach(function (fl) {
      var k = easeInOut(fl.t / fl.dur), x = lerp(fl.x0, fl.x1, k), y = lerp(fl.y0, fl.y1, k) - Math.sin(k * Math.PI) * TS * 1.2;
      drawTile(ctx, fl.tile.letter, fl.tile.mat, x, y, lerp(TS, SS - 4, k), k * Math.PI * 2, 1);
    });
    if (fairy) {
      var k = easeInOut(fairy.t / fairy.dur), x = lerp(fairy.x0, fairy.x1, k) + Math.sin(k * 9) * 20 * (1 - k), y = lerp(fairy.y0, fairy.y1, k) - Math.sin(k * Math.PI) * 60;
      var fim = C.artImg('fairy'), fs = TS * 1.1;
      if (ok(fim)) ctx.drawImage(fim, x - fs / 2 - 20, y - fs / 2 - 26, fs, fs * fim.naturalHeight / fim.naturalWidth);
      drawTile(ctx, fairy.letter, 'wood', x, y, lerp(TS * 0.8, SS - 4, k), 0, 1);
      if (Math.random() < 0.5) C.burst(x, y, 'dot', 1, { min: 10, max: 40, g: 30, colors: ['#fff4d0', '#a9e4ff'], smin: 1.5, smax: 3, lmin: 0.4, lmax: 0.8 });
    }
  }
  function drawScroll(ctx) {
    if (phase !== 'scroll' || !item) return;
    var k = easeOut(scrollT / 0.45), W = C.W, cy = scrollCenterY();
    var w = Math.min(W - 36, 640) * (0.18 + 0.82 * k), h = Math.min(C.phone ? 230 : 220, bandBot - bandTop + TS);
    var x = cx - w / 2, y = cy - h / 2;
    ctx.save();
    drawParchment(ctx, x, y, w, h, 10);
    // scroll rods
    [x - 8, x + w - 10].forEach(function (rx) {
      var rg = ctx.createLinearGradient(rx, 0, rx + 18, 0); rg.addColorStop(0, '#5a3a22'); rg.addColorStop(0.5, '#a5763f'); rg.addColorStop(1, '#4a2e18');
      ctx.fillStyle = rg; rrect(ctx, rx, y - 10, 18, h + 20, 8); ctx.fill();
      ctx.fillStyle = COL.gold6; rrect(ctx, rx - 2, y - 14, 22, 8, 3); ctx.fill(); rrect(ctx, rx - 2, y + h + 6, 22, 8, 3); ctx.fill();
    });
    if (k > 0.85) {
      ctx.globalAlpha = clamp((scrollT - 0.38) / 0.25, 0, 1);
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = wordOk ? '#2f7a39' : '#8a5a10'; ctx.font = font(800, C.phone ? 21 : 23, FONT_B);
      ctx.fillText(wordOk ? 'You got it!' : (helped ? 'Nice work \u2014 now you know it!' : 'Well done!'), cx, y + 30);
      var ws = C.phone ? 42 : 56; ctx.font = font(900, ws, FONT_B);
      while (ctx.measureText(item.w).width > w - 50 && ws > 24) { ws -= 2; ctx.font = font(900, ws, FONT_B); }
      ctx.fillStyle = COL.ink; ctx.fillText(item.w, cx, y + 30 + ws * 0.95);
      if (item.d) {
        ctx.font = font(700, C.phone ? 20 : 22, FONT_B); ctx.fillStyle = COL.ink7;
        var lines = wrapText(ctx, item.d, w - 56), ly = y + 30 + ws * 1.7 + 4;
        for (var i = 0; i < lines.length && i < 3; i++) ctx.fillText(lines[i], cx, ly + i * 26);
      }
    }
    ctx.restore();
  }
  g.draw = function (ctx) {
    drawBg(ctx);
    drawLanes(ctx);
    drawSlots(ctx);
    drawAim(ctx);
    drawHero(ctx);
    drawChain(ctx);
    drawFlying(ctx);
    C.drawParticles();
    drawScroll(ctx);
  };
  g.begin = function () {
    if (!C.total) return;
    startWord();
    if (C.mode === 'play') C.toast(C.phone ? 'Tap the letters in order!' : 'Type, or tap the letter tiles in order!', 'info', 2600);
  };
  g.toastTop = function () { return slotsBottom + 10; };
  C.debug = function () {
    var tiles = [];
    lanes.forEach(function (ln) { ln.seats.forEach(function (s, i) { if (!s.tile) return; var p = tilePos(ln, i); if (targetable(p.x)) tiles.push({ letter: s.tile.letter, x: p.x, y: p.y, vx: ln.dir * ln.v * loopLen }); }); });
    return { phase: phase, need: neededLetter(), busy: chain.st !== 'idle' || queue.length > 0, slot: slot, word: word, tiles: tiles, ts: TS };
  };
  g.destroy = function () { tileCache = {}; lanes = []; flying = []; };
  return C.start(g);
}

window.GQ = window.GQ || {}; window.GQ.games = window.GQ.games || {};
window.GQ.games.grapplevine = {
  id: 'grapplevine',
  title: function (skin) { return skin === 'grove' ? 'Grapple Speller' : 'Grapplevine Speller'; },
  mount: function (el, opts) { return mountGrapplevine(el, opts || {}); }
};

})();

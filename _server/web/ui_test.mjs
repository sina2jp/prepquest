// Browser test of the AI helper button (pq-ai.js in a real quest page) and the account page's pass section (pass.js),
// with Google, the helper server and Stripe replaced by stand-ins. Run from the repo root:
//   node _server/web/ui_test.mjs            (needs Playwright and Chrome; serves the repo on 127.0.0.1:8099)
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import path from 'node:path';
const require = createRequire(import.meta.url);
let pw; try { pw = require('playwright'); } catch (e) { pw = require('/opt/npm-tools/node_modules/playwright'); }
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..', '..');
const PORT = 8099, ORIGIN = 'http://127.0.0.1:' + PORT, API = 'https://prepquest-ai.sina2jp.workers.dev';
const UID = 'UIDADULT00000000000000000001', LID = 'LIDSELF0001', KID = 'LIDKID00001';
const srv = spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1', '--directory', ROOT], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 800));

const results = []; const ok = (n, c, extra) => { results.push([n, !!c]); if (!c) console.log('  FAIL:', n, extra === undefined ? '' : JSON.stringify(extra).slice(0, 400)); };
const browser = await pw.chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });

// what the stand-in helper server answers; tests change it
let pass = { pass: true, source: 'family', left: 40, perDay: 40, role: 'self', canPlay: true, on: true };
let passSeq = null; // a list of answers to give in turn (the ?pass=done wait)
const sent = { chat: [], report: [], buy: [] };
const cors = { 'access-control-allow-origin': ORIGIN, 'access-control-allow-headers': 'authorization, content-type', 'access-control-allow-methods': 'GET, POST, OPTIONS', 'content-type': 'application/json' };
const doc = (id, f) => ({ document: { name: 'projects/prepquest-5230a/databases/(default)/documents/learners/' + id, fields: Object.fromEntries(Object.entries(f).map(([k, v]) => [k, Array.isArray(v) ? { arrayValue: { values: v.map((x) => ({ stringValue: x })) } } : { stringValue: v }])) } });

async function newPage(session) {
  const ctx = await browser.newContext({ viewport: { width: 1200, height: 800 } });
  await ctx.addInitScript(([uid, s]) => {
    if (location.hostname !== '127.0.0.1') return;
    localStorage.setItem('pq.auth', JSON.stringify({ uid, rt: 'refresh-test', email: 'sam@example.com' }));
    if (s) localStorage.setItem('pq.session', JSON.stringify(s));
  }, [UID, session]);
  await ctx.route('https://securetoken.googleapis.com/**', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ id_token: 'idtok', expires_in: '3600', user_id: UID }) }));
  await ctx.route('https://identitytoolkit.googleapis.com/**', (r) => r.fulfill({ status: 400, contentType: 'application/json', body: '{"error":{"message":"test"}}' }));
  await ctx.route('https://apis.google.com/**', (r) => r.fulfill({ status: 200, contentType: 'text/javascript', body: '' }));
  await ctx.route('https://firestore.googleapis.com/**', async (r) => {
    const u = r.request().url(), body = r.request().postData() || '';
    if (/:runQuery$/.test(u) && /"learners"/.test(body) && /"owner"/.test(body)) return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([doc(LID, { name: 'Sam', kind: 'self', status: 'active', owner: UID })]) });
    if (/:runQuery$/.test(u) && /"learners"/.test(body) && /"parents"/.test(body)) return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([doc(KID, { name: 'Mia', kind: 'kid-own', status: 'active', owner: 'UIDKID', parents: [UID] })]) });
    if (/:runQuery$/.test(u)) return r.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
    if (/:commit$/.test(u)) return r.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
    return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(doc(LID, { name: 'Sam', kind: 'self', status: 'active', owner: UID }).document) });
  });
  await ctx.route(API + '/**', async (r) => {
    const req = r.request(), u = new URL(req.url());
    if (req.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors });
    if (u.pathname === '/v1/pass') {
      const lid = u.searchParams.get('lid');
      let j = passSeq && passSeq.length ? passSeq.shift() : pass;
      if (lid === KID) j = { pass: true, source: 'stripe', left: null, perDay: 40, role: 'parent', canPlay: false, on: true };
      return r.fulfill({ status: 200, headers: cors, body: JSON.stringify(j) });
    }
    if (u.pathname === '/v1/chat') {
      const b = JSON.parse(req.postData()); sent.chat.push({ body: b, auth: req.headers()['authorization'] });
      if (pass.left === 0) return r.fulfill({ status: 429, headers: cors, body: JSON.stringify({ error: 'daily_limit', perDay: 40 }) });
      return r.fulfill({ status: 200, headers: cors, body: JSON.stringify({ reply: 'Good start! What is 12 × 4?', left: 39, perDay: 40 }) });
    }
    if (u.pathname === '/v1/report') { sent.report.push(JSON.parse(req.postData())); return r.fulfill({ status: 200, headers: cors, body: '{"ok":true}' }); }
    return r.fulfill({ status: 404, headers: cors, body: '{"error":"not_found"}' });
  });
  await ctx.route('https://buy.stripe.com/**', (r) => { sent.buy.push(r.request().url()); return r.fulfill({ status: 200, contentType: 'text/html', body: '<title>stripe</title>stripe checkout' }); });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error' && /pq-ai|pass\.js|Content Security Policy|prepquest-ai/i.test(m.text())) errors.push(m.text()); });
  return { ctx, page, errors };
}

// ---------------- 1. a quest with the pass (family): ask, answer, report, limit
{
  const { ctx, page, errors } = await newPage({ v: 1, uid: UID, lid: LID, name: 'Sam', kind: 'self', pending: false, at: Date.now() });
  await page.goto(ORIGIN + '/math-arena/', { waitUntil: 'load' });
  const fab = page.locator('#pqai .pqai-fab');
  await fab.waitFor({ timeout: 15000 });
  ok('quest: the AI helper button shows for a signed-in learner', await fab.isVisible());
  ok('quest: the button sits in the bottom-right corner', await page.evaluate(() => { const r = document.querySelector('#pqai .pqai-fab').getBoundingClientRect(); return r.right > innerWidth - 40 && r.bottom > innerHeight - 40; }));
  await fab.click();
  const panel = page.locator('#pqai .pqai-panel');
  await panel.waitFor();
  ok('panel: the button hides while the panel is open', await fab.isHidden());
  ok('panel: says it is an AI, not a person', /AI, not a person/.test(await panel.innerText()) && /computer program, not a person/.test(await panel.innerText()));
  await page.locator('#pqai .pqai-m.ai').first().waitFor({ timeout: 8000 });
  ok('panel: greeting and messages left', /hint/i.test(await page.locator('#pqai .pqai-m.ai').first().innerText()) && /40 of 40 messages left today/.test(await page.locator('#pqai .pqai-foot').innerText()));
  await page.screenshot({ path: '/tmp/pqai_open.png' });
  const input = page.locator('#pqai textarea');
  await input.fill('How do I start? I am Sam, email sam@example.com');
  await input.press('Enter');
  await page.locator('#pqai .pqai-m.ai', { hasText: 'Good start' }).waitFor({ timeout: 8000 });
  const c = sent.chat[0];
  ok('chat: sent with the learner id, app and sign-in', c && c.body.lid === LID && c.body.app === 'math' && c.auth === 'Bearer idtok', c && c.body);
  ok('chat: name and email taken out before sending', c && !/sam@example\.com|\bSam\b/.test(JSON.stringify(c.body.messages)) && /\[email\]/.test(c.body.messages[0].content) && /\[name\]/.test(c.body.messages[0].content), c && c.body.messages);
  ok('chat: the quest screen text goes along, without the helper itself', c && c.body.context.length > 20 && !/AI, not a person/.test(c.body.context), c && c.body.context.slice(0, 200));
  ok('chat: reply shown, count updated', /39 of 40/.test(await page.locator('#pqai .pqai-foot').innerText()));
  await page.locator('#pqai .pqai-flag').last().click();
  await page.locator('#pqai .pqai-flag', { hasText: 'Reported' }).waitFor({ timeout: 5000 });
  ok('report: sent with the reply text', sent.report[0] && sent.report[0].reply.includes('Good start') && sent.report[0].lid === LID);
  pass = { ...pass, left: 0 };
  await input.fill('one more');
  await input.press('Enter');
  await page.locator('#pqai .pqai-m.sys', { hasText: 'all the helper messages for today' }).waitFor({ timeout: 5000 });
  ok('daily limit: friendly message and the box is off', await input.isDisabled());
  await page.keyboard.press('Escape');
  ok('Escape closes the panel', await page.locator('#pqai .pqai-panel').isHidden());
  ok('quest: no script or CSP errors', errors.length === 0, errors);
  await ctx.close();
  pass = { pass: true, source: 'family', left: 40, perDay: 40, role: 'self', canPlay: true, on: true };
}

// ---------------- 2. a child without the pass: "ask a parent", no chat box
{
  pass = { pass: false, source: null, left: 0, perDay: 40, role: 'child', canPlay: true, on: true };
  const { ctx, page, errors } = await newPage({ v: 1, uid: UID, lid: LID, name: 'Leo', kind: 'kid-own', pending: false, at: Date.now() });
  await page.goto(ORIGIN + '/code-quest/', { waitUntil: 'load' });
  await page.locator('#pqai .pqai-fab').click({ timeout: 15000 });
  await page.locator('#pqai .pqai-m.sys', { hasText: 'AI Helper Pass' }).waitFor({ timeout: 8000 });
  const t = await page.locator('#pqai .pqai-log').innerText();
  ok('child without pass: told to ask a parent, no buy link', /Ask a parent/.test(t) && (await page.locator('#pqai a.pqai-go').count()) === 0, t);
  ok('child without pass: cannot type', await page.locator('#pqai textarea').isDisabled());
  ok('code quest: no script or CSP errors', errors.length === 0, errors);
  await ctx.close();
}

// ---------------- 3. an adult without the pass in the safety quest: link to buy
{
  pass = { pass: false, source: null, left: 0, perDay: 40, role: 'self', canPlay: true, on: true };
  const { ctx, page, errors } = await newPage({ v: 1, uid: UID, lid: LID, name: 'Sam', kind: 'self', pending: false, at: Date.now() });
  await page.goto(ORIGIN + '/security-quest/', { waitUntil: 'load' });
  await page.locator('#pqai .pqai-fab').click({ timeout: 15000 });
  await page.locator('#pqai a.pqai-go').waitFor({ timeout: 8000 });
  ok('adult without pass: "Get the pass" goes to the account page', (await page.locator('#pqai a.pqai-go').getAttribute('href')) === '../account/#pass');
  ok('security quest: no script or CSP errors', errors.length === 0, errors);
  await ctx.close();
}

// ---------------- 3b. the Spanish & Farsi quest has the helper too
{
  pass = { pass: true, source: 'family', left: 12, perDay: 40, role: 'self', canPlay: true, on: true };
  const { ctx, page, errors } = await newPage({ v: 1, uid: UID, lid: LID, name: 'Sam', kind: 'self', pending: false, at: Date.now() });
  await page.goto(ORIGIN + '/language-quest/', { waitUntil: 'load' });
  await page.locator('#pqai .pqai-fab').click({ timeout: 15000 });
  await page.locator('#pqai .pqai-m.ai').first().waitFor({ timeout: 8000 });
  ok('language quest: helper opens with its own greeting', /Spanish or Farsi/.test(await page.locator('#pqai .pqai-m.ai').first().innerText()) && /12 of 40/.test(await page.locator('#pqai .pqai-foot').innerText()));
  ok('language quest: no script or CSP errors', errors.length === 0, errors);
  await ctx.close();
}

// ---------------- 4. account page: list, buy, come back
{
  pass = { pass: false, source: null, left: 0, perDay: 40, role: 'self', canPlay: true, on: true };
  const { ctx, page, errors } = await newPage(null);
  // the sign-in part of the page (Firebase) is not under test here: without a real Google sign-in it would sign out
  await ctx.route(ORIGIN + '/account/account.js', (r) => r.fulfill({ status: 200, contentType: 'text/javascript', body: '/* stub */' }));
  await page.goto(ORIGIN + '/account/', { waitUntil: 'load' });
  const sec = page.locator('#pq-pass');
  await sec.locator('.passrow').nth(1).waitFor({ timeout: 10000 });
  const txt = await sec.innerText();
  ok('account: pass section lists both learners', /Sam/.test(txt) && /Mia/.test(txt), txt);
  ok('account: says the helper is an AI, links to privacy', /an AI, not a person/.test(txt) && (await sec.locator('a[href="../privacy.html#ai-helper"]').count()) === 1);
  ok('account: the child with a pass shows it on', /Pass is on/.test(await sec.locator('.passrow', { hasText: 'Mia' }).innerText()));
  await page.screenshot({ path: '/tmp/pass_section.png', fullPage: true });
  await sec.locator('.passrow', { hasText: 'Sam' }).locator('button', { hasText: 'Get the pass' }).click();
  ok('account: buying shows the price, tax, Stripe and refund note first', /\$19 \(plus sales tax/.test(await sec.locator('.buynote').innerText()) && await sec.locator('.passrow', { hasText: 'Sam' }).locator('button', { hasText: 'Get the pass' }).isHidden());
  await Promise.all([page.waitForURL(/buy\.stripe\.com/, { timeout: 8000 }), sec.locator('button', { hasText: 'Continue to payment' }).click()]);
  ok('account: goes to the Stripe link with this learner', sent.buy[0] === 'https://buy.stripe.com/3cI8wO80ZdlFaMc6HU8AE00?client_reference_id=' + LID, sent.buy);
  // Stripe sends the buyer back: the page waits for the pass to switch on
  passSeq = [{ ...pass }, { ...pass }, { ...pass, pass: true, source: 'stripe', left: 40 }];
  await page.goto(ORIGIN + '/account/?pass=done', { waitUntil: 'load' });
  ok('account: remembered which learner was paid for', (await page.evaluate(() => sessionStorage.getItem('pq.passFor'))) === LID);
  await sec.locator('.status', { hasText: 'Turning on' }).waitFor({ timeout: 8000 });
  ok('account: thank-you shows after paying', true);
  await sec.locator('.status', { hasText: 'is on for Sam' }).waitFor({ timeout: 20000 });
  ok('account: says when the pass is on', /is on for Sam/.test(await sec.innerText()));
  ok('account: tidies the address', !/pass=done/.test(page.url()), page.url());
  ok('account: no script or CSP errors', errors.length === 0, errors);
  await ctx.close();
}

await browser.close(); srv.kill();
const bad = results.filter((r) => !r[1]).length;
console.log(results.length - bad + '/' + results.length + ' page checks passed' + (bad ? ' — ' + bad + ' FAILED' : ''));
process.exit(bad ? 1 : 0);

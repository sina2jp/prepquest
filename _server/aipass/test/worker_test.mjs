// PrepQuest AI helper Worker, run locally (Miniflare) against stand-ins for Google's keys, Firestore, Anthropic and Stripe.
// Run: npm i -D miniflare@4 && node test/worker_test.mjs
import { Miniflare } from 'miniflare';
import fs from 'node:fs';
import crypto from 'node:crypto';

const PROJECT = 'prepquest-5230a';
const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
const jwk = { ...publicKey.export({ format: 'jwk' }), kid: 'k1', alg: 'RS256', use: 'sig' };
const other = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey;
const b64 = (o) => Buffer.from(typeof o === 'string' ? o : JSON.stringify(o)).toString('base64url');
function token(uid, opts = {}) {
  const now = Math.floor(Date.now() / 1000);
  const h = b64({ alg: 'RS256', kid: opts.kid || 'k1', typ: 'JWT' });
  const p = b64({ aud: opts.aud || PROJECT, iss: 'https://securetoken.google.com/' + PROJECT, sub: uid, iat: now - 10, exp: opts.exp || now + 3600, email: opts.email || uid + '@example.com', email_verified: opts.verified !== false });
  const sig = crypto.sign('RSA-SHA256', Buffer.from(h + '.' + p), opts.key || privateKey).toString('base64url');
  return h + '.' + p + '.' + sig;
}
// learners as Firestore would answer each account (the access rules: owner or a parent may read)
const learners = {
  KIDLEARNER1: { owner: 'PARENT1', kind: 'kid-managed', status: 'active', parents: ['PARENT1'], name: 'Mia' },
  OWNKID00001: { owner: 'OWNKID00001', kind: 'kid-own', status: 'active', parents: ['PARENT1'], name: 'Leo' },
  PENDINGKID1: { owner: 'PENDINGKID1', kind: 'kid-own', status: 'pending', parents: [], name: 'Ana' },
  ADULT000001: { owner: 'ADULT000001', kind: 'self', status: 'active', parents: [], name: 'Sam' },
  KIDFAMILY01: { owner: 'FAMILY0001', kind: 'self', status: 'active', parents: [], name: 'Dad' },
  FAMKIDOWN01: { owner: 'FAMKID0001', kind: 'kid-own', status: 'active', parents: ['FAMILY0001'], name: 'Soren' },
  MAILKIDOWN1: { owner: 'MAILKID001', kind: 'kid-own', status: 'active', parents: ['FAMILY0001'], name: 'Kai' },
  MOMSELF0001: { owner: 'MOM0000001', kind: 'self', status: 'active', parents: [], name: 'Mom' },
};
const anthropicCalls = [];
let anthropicFails = false, anthropicReply = 'Good try! What did you get for 3 x 4?';
async function outbound(req) {
  const url = new URL(req.url);
  if (url.hostname === 'keys.test') return new Response(JSON.stringify({ keys: [jwk] }), { headers: { 'content-type': 'application/json', 'cache-control': 'max-age=3600' } });
  if (url.hostname === 'firestore.test') {
    const lid = decodeURIComponent(url.pathname.split('/').pop()), L = learners[lid];
    const uid = (req.headers.get('authorization') || '').replace('Bearer ', '').split('.')[1];
    const sub = uid ? JSON.parse(Buffer.from(uid, 'base64url').toString()).sub : '';
    if (!L) return new Response('{}', { status: 404 });
    if (!(L.owner === sub || L.parents.includes(sub))) return new Response(JSON.stringify({ error: { status: 'PERMISSION_DENIED' } }), { status: 403 });
    return new Response(JSON.stringify({ fields: { owner: { stringValue: L.owner }, kind: { stringValue: L.kind }, status: { stringValue: L.status }, name: { stringValue: L.name }, parents: { arrayValue: { values: L.parents.map((p) => ({ stringValue: p })) } } } }), { headers: { 'content-type': 'application/json' } });
  }
  if (url.hostname === 'anthropic.test') {
    const body = await req.json(); anthropicCalls.push({ body, key: req.headers.get('x-api-key') });
    if (anthropicFails) return new Response('{"error":{}}', { status: 529 });
    return new Response(JSON.stringify({ content: [{ type: 'text', text: anthropicReply }], usage: { input_tokens: 1800, output_tokens: 300 } }), { headers: { 'content-type': 'application/json' } });
  }
  return new Response('unexpected ' + req.url, { status: 599 });
}
const WEBHOOK_SECRET = 'whsec_test_123';
const base = { STRIPE_WEBHOOK_SECRET: WEBHOOK_SECRET, FREE_UIDS: 'FAMILY0001, FAMKID0001', FREE_EMAILS: 'Kid@Family.example, mom@family.example', DAILY_MESSAGES: '3', DAILY_BUDGET_USD: '1', ORIGINS: 'https://sina2jp.github.io', JWKS_URL: 'https://keys.test/jwks', FIRESTORE_URL: 'https://firestore.test/docs', ANTHROPIC_URL: 'https://anthropic.test/v1/messages', PAYMENT_LINK_ID: 'plink_PASS' };
const mk = (bindings) => new Miniflare({ modules: true, scriptPath: new URL('../src/worker.js', import.meta.url).pathname, d1Databases: ['DB'], bindings, outboundService: outbound });
const mf = mk({ ...base, ANTHROPIC_KEY: 'sk-test' });
const db = await mf.getD1Database('DB');
for (const stmt of fs.readFileSync(new URL('../schema.sql', import.meta.url), 'utf8').split(';').map((s) => s.replace(/--.*$/gm, '').trim()).filter(Boolean)) await db.prepare(stmt).run();

const results = []; const ok = (n, c, extra) => { results.push([n, !!c]); if (!c) console.log('  FAIL:', n, extra === undefined ? '' : JSON.stringify(extra)); };
const callOn = (m) => async (path, { method = 'GET', tok, body, origin = 'https://sina2jp.github.io', headers = {} } = {}) => {
  const r = await m.dispatchFetch('https://ai.test' + path, { method, headers: { origin, ...(tok ? { authorization: 'Bearer ' + tok } : {}), ...(body ? { 'content-type': 'application/json' } : {}), ...headers }, body: body ? (typeof body === 'string' ? body : JSON.stringify(body)) : undefined });
  let j = null; try { j = await r.json(); } catch (e) {}
  return { status: r.status, j, headers: r.headers };
};
const call = callOn(mf);
const ask = (tok, lid, extra = {}) => call('/v1/chat', { method: 'POST', tok, body: { lid, app: 'math', messages: [{ role: 'user', content: 'How do I start problem 7?' }], ...extra } });
async function stripe(ev, secret = WEBHOOK_SECRET, t = Math.floor(Date.now() / 1000)) {
  const raw = JSON.stringify(ev);
  const sig = crypto.createHmac('sha256', secret).update(t + '.' + raw).digest('hex');
  return call('/v1/stripe', { method: 'POST', body: raw, headers: { 'stripe-signature': 't=' + t + ',v1=' + sig } });
}
const passOf = async (lid) => !!(await db.prepare('SELECT lid FROM passes WHERE lid = ?').bind(lid).first());

const P = token('PARENT1'), K = token('OWNKID00001'), A = token('ADULT000001'), F = token('FAMILY0001'), FK = token('FAMKID0001'), X = token('STRANGER01'), PK = token('PENDINGKID1');
// ---- the door
ok('health: on', (await call('/v1/health')).j?.on === true);
ok('no sign-in: refused', (await ask(null, 'KIDLEARNER1')).status === 401);
ok('forged token: refused', (await ask(token('PARENT1', { key: other }), 'KIDLEARNER1')).status === 401);
ok('expired token: refused', (await ask(token('PARENT1', { exp: Math.floor(Date.now() / 1000) - 60 }), 'KIDLEARNER1')).status === 401);
ok('token for another project: refused', (await ask(token('PARENT1', { aud: 'other-project' }), 'KIDLEARNER1')).status === 401);
ok('someone else’s learner: refused', (await ask(X, 'KIDLEARNER1')).j?.error === 'not_your_learner');
ok('a parent cannot chat as a child’s own account', (await ask(P, 'OWNKID00001')).j?.error === 'not_your_learner');
ok('a child still waiting for a parent: no AI', (await ask(PK, 'PENDINGKID1')).j?.error === 'not_your_learner');
ok('no pass yet: refused', (await ask(P, 'KIDLEARNER1')).j?.error === 'no_pass');
ok('nothing sent to Anthropic so far', anthropicCalls.length === 0);
// ---- who sees what on the pass page
const v1 = await call('/v1/pass?lid=OWNKID00001', { tok: P });
ok('pass page: a parent can see a child’s own account (role parent, cannot play)', v1.status === 200 && v1.j?.role === 'parent' && v1.j?.canPlay === false && v1.j?.pass === false, v1.j);
const v2 = await call('/v1/pass?lid=OWNKID00001', { tok: K });
ok('pass page: the child sees role child (shows "Ask my parent")', v2.j?.role === 'child' && v2.j?.canPlay === true, v2.j);
ok('pass page: an adult sees role self', (await call('/v1/pass?lid=ADULT000001', { tok: A })).j?.role === 'self');
ok('pass page: a stranger is refused', (await call('/v1/pass?lid=ADULT000001', { tok: X })).status === 403);

// ---- buying the pass
const paid = { id: 'evt_1', type: 'checkout.session.completed', livemode: true, data: { object: { id: 'cs_1', livemode: true, client_reference_id: 'KIDLEARNER1', payment_status: 'paid', currency: 'usd', amount_subtotal: 1900, payment_intent: 'pi_1', payment_link: 'plink_PASS' } } };
ok('Stripe: wrong signature refused', (await stripe(paid, 'whsec_wrong')).status === 400);
ok('Stripe: old message refused', (await stripe(paid, WEBHOOK_SECRET, Math.floor(Date.now() / 1000) - 3600)).status === 400);
ok('Stripe: unsigned refused', (await call('/v1/stripe', { method: 'POST', body: JSON.stringify(paid) })).status === 400);
ok('Stripe: pass recorded', (await stripe(paid)).status === 200 && (await passOf('KIDLEARNER1')));
ok('Stripe: same event twice is fine', (await stripe(paid)).j?.duplicate === true);
await stripe({ id: 'evt_2', type: 'checkout.session.completed', data: { object: { id: 'cs_2', client_reference_id: 'ADULT000001', payment_status: 'paid', currency: 'usd', amount_subtotal: 1900, payment_link: 'plink_OTHER' } } });
ok('Stripe: a purchase from another link grants no pass', !(await passOf('ADULT000001')));
await stripe({ id: 'evt_2b', type: 'checkout.session.completed', data: { object: { id: 'cs_2b', client_reference_id: 'ADULT000001', payment_status: 'unpaid', payment_link: 'plink_PASS' } } });
ok('Stripe: an unpaid (delayed) checkout grants no pass yet', !(await passOf('ADULT000001')));
await stripe({ id: 'evt_2c', type: 'checkout.session.async_payment_succeeded', data: { object: { id: 'cs_2b', client_reference_id: 'ADULT000001', payment_status: 'paid', payment_link: 'plink_PASS', payment_intent: 'pi_2' } } });
ok('Stripe: the delayed payment succeeding grants it', await passOf('ADULT000001'));
await stripe({ id: 'evt_2d', type: 'checkout.session.completed', data: { object: { id: 'cs_2d', client_reference_id: 'OWNKID00001', payment_status: 'no_payment_required', payment_link: 'plink_PASS' } } });
ok('Stripe: a 100%-off gift code grants it', await passOf('OWNKID00001'));
ok('pass page: the parent now sees the child’s pass', (await call('/v1/pass?lid=OWNKID00001', { tok: P })).j?.pass === true);
await stripe({ id: 'evt_2e', type: 'checkout.session.completed', data: { object: { id: 'cs_2e', client_reference_id: 'bad id!', payment_status: 'paid', payment_link: 'plink_PASS' } } });
ok('Stripe: a malformed learner id grants nothing', (await db.prepare('SELECT COUNT(*) AS n FROM passes').first()).n === 3);

// ---- using it
const s1 = await call('/v1/pass?lid=KIDLEARNER1', { tok: P });
ok('pass status: yes, 3 left', s1.j?.pass === true && s1.j?.left === 3 && s1.j?.on === true, s1.j);
const r1 = await ask(P, 'KIDLEARNER1', { context: 'Mia’s problem 7: what is 12 x 4? Email mia@home.com', messages: [{ role: 'assistant', content: 'hi' }, { role: 'user', content: 'I am Mia, call 650-555-1234 ' + 'x'.repeat(5000) }] });
ok('chat: answered', r1.status === 200 && /Good try/.test(r1.j?.reply) && r1.j?.left === 2, r1);
const sent = anthropicCalls[anthropicCalls.length - 1];
ok('chat: our key, our instructions, the child’s text trimmed', sent.key === 'sk-test' && /children aged about 8 to 12/.test(sent.body.system) && /problem 7/.test(sent.body.system) && sent.body.messages.length === 1 && sent.body.messages[0].content.length <= 2000 && sent.body.max_tokens === 600);
ok('chat: name, email and phone never reach the AI', !/Mia|mia@|650-555/.test(JSON.stringify(sent.body)) && /\[name\]/.test(sent.body.messages[0].content) && /\[email\]/.test(sent.body.system), sent.body.messages[0].content.slice(0, 60));
ok('chat: the page cannot choose the instructions', !(await call('/v1/chat', { method: 'POST', tok: P, body: { lid: 'KIDLEARNER1', app: 'anything', messages: [{ role: 'user', content: 'hi' }] } })).j?.reply);
anthropicReply = 'See https://example.com/x or www.games.example for more, Mia!';
const r2 = await ask(P, 'KIDLEARNER1');
ok('chat: links and the name are taken out of replies', r2.status === 200 && !/https?:|www\.|Mia/.test(r2.j?.reply) && /\[link removed\]/.test(r2.j?.reply), r2.j);
anthropicReply = 'Good try! What did you get for 3 x 4?';
await ask(P, 'KIDLEARNER1');
const r4 = await ask(P, 'KIDLEARNER1');
ok('daily limit: 4th message refused', r4.status === 429 && r4.j?.error === 'daily_limit', r4.j);
const spend = await db.prepare('SELECT micro_usd FROM spend').first();
ok('spending recorded (3 answers at Haiku prices)', spend && spend.micro_usd === 3 * Math.ceil(1800 * 0.1 + 300 * 0.5), spend);

// ---- family: free
ok('family account: free pass', (await ask(F, 'KIDFAMILY01')).status === 200);
ok('family child’s own account: free', (await ask(FK, 'FAMKIDOWN01')).status === 200);
ok('family parent sees the child is covered', (await call('/v1/pass?lid=FAMKIDOWN01', { tok: F })).j?.source === 'family');
ok('family by verified email: child’s own account is free', (await ask(token('MAILKID001', { email: 'kid@family.example' }), 'MAILKIDOWN1')).status === 200);
ok('family by verified email: adult is free', (await call('/v1/pass?lid=MOMSELF0001', { tok: token('MOM0000001', { email: 'mom@family.example' }) })).j?.source === 'family');
ok('an unverified email is not family', (await ask(token('MOM0000001', { email: 'mom@family.example', verified: false }), 'MOMSELF0001')).j?.error === 'no_pass');

// ---- the spending limit protects the bill
await db.prepare('UPDATE spend SET micro_usd = 2000000').run();
ok('spending limit: everyone paused for the day', (await ask(F, 'KIDFAMILY01')).j?.error === 'busy_today');
await db.prepare('UPDATE spend SET micro_usd = 0').run();

// ---- Anthropic down: the message is not counted
anthropicFails = true;
const before = (await db.prepare('SELECT n FROM usage WHERE lid = ?').bind('KIDFAMILY01').first()).n;
ok('helper down: error', (await ask(F, 'KIDFAMILY01')).j?.error === 'helper_unavailable');
ok('helper down: not counted', (await db.prepare('SELECT n FROM usage WHERE lid = ?').bind('KIDFAMILY01').first()).n === before);
anthropicFails = false;

// ---- reporting a reply
ok('report: saved without personal details', (await call('/v1/report', { method: 'POST', tok: P, body: { lid: 'KIDLEARNER1', app: 'math', reply: 'odd answer for Mia', note: 'mail me at p@x.com' } })).j?.ok === true
  && /\[name\]/.test((await db.prepare('SELECT reply FROM reports').first()).reply) && !/p@x/.test((await db.prepare('SELECT note FROM reports').first()).note));
ok('report: a stranger cannot', (await call('/v1/report', { method: 'POST', tok: X, body: { lid: 'KIDLEARNER1', app: 'math', reply: 'x' } })).status === 403);

// ---- refund: the pass stops
await stripe({ id: 'evt_3', type: 'charge.refunded', data: { object: { id: 'ch_1', payment_intent: 'pi_1' } } });
ok('refund: pass removed', !(await passOf('KIDLEARNER1')));
await stripe({ id: 'evt_4', type: 'charge.dispute.created', data: { object: { id: 'dp_1', payment_intent: 'pi_2' } } });
ok('dispute: pass removed', !(await passOf('ADULT000001')));

// ---- CORS
const pre = await call('/v1/chat', { method: 'OPTIONS' });
ok('CORS: PrepQuest pages allowed', pre.headers.get('access-control-allow-origin') === 'https://sina2jp.github.io');
const pre2 = await call('/v1/chat', { method: 'OPTIONS', origin: 'https://evil.example' });
ok('CORS: other sites not allowed', !pre2.headers.get('access-control-allow-origin'));
await mf.dispose();

// ---- before the Anthropic key is added: nothing breaks, the helper says it is off
const mf2 = mk({ ...base });
const db2 = await mf2.getD1Database('DB');
for (const stmt of fs.readFileSync(new URL('../schema.sql', import.meta.url), 'utf8').split(';').map((s) => s.replace(/--.*$/gm, '').trim()).filter(Boolean)) await db2.prepare(stmt).run();
const call2 = callOn(mf2);
ok('no key yet: health says off', (await call2('/v1/health')).j?.on === false);
ok('no key yet: chat says helper_off', (await call2('/v1/chat', { method: 'POST', tok: F, body: { lid: 'KIDFAMILY01', app: 'math', messages: [{ role: 'user', content: 'hi' }] } })).j?.error === 'helper_off');
await mf2.dispose();

const bad = results.filter((r) => !r[1]).length;
console.log(results.length - bad + '/' + results.length + ' AI helper checks passed' + (bad ? ' — ' + bad + ' FAILED' : ''));
process.exit(bad ? 1 : 0);

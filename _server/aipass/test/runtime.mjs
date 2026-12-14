// Runs src/worker.js for the tests. With Miniflare installed (`npm i`), the Worker runs in workerd exactly as deployed.
// Without it (offline machines), the same module runs in Node 22 with a small D1 stand-in on node:sqlite and a fake fetch.
// Either way every outside call goes to the test's own `outbound(request)`; nothing reaches the network.
import fs from 'node:fs';

const SCRIPT = new URL('../src/worker.js', import.meta.url);
const SCHEMA = fs.readFileSync(new URL('../schema.sql', import.meta.url), 'utf8').split(';').map((s) => s.replace(/--.*$/gm, '').trim()).filter(Boolean);

let Miniflare = null;
try { ({ Miniflare } = await import('miniflare')); } catch (e) { Miniflare = null; }
export const kind = Miniflare ? 'miniflare' : 'node-shim';

// ---- the Node stand-in for D1 (prepare / bind / first / run / all), enough for this Worker
class Stmt {
  constructor(db, sql, params = []) { this.db = db; this.sql = sql; this.params = params; }
  bind(...p) { return new Stmt(this.db, this.sql, p); }
  async first(col) { const r = this.db.prepare(this.sql).get(...this.params); return r === undefined ? null : col ? r[col] : { ...r }; }
  async run() { const st = this.db.prepare(this.sql); if (/\bRETURNING\b/i.test(this.sql)) st.all(...this.params); else st.run(...this.params); return { success: true, meta: {} }; }
  async all() { return { results: this.db.prepare(this.sql).all(...this.params).map((r) => ({ ...r })), success: true }; }
}
async function shimD1() {
  const { DatabaseSync } = await import('node:sqlite');
  const db = new DatabaseSync(':memory:');
  return { prepare: (sql) => new Stmt(db, sql) };
}

let fetchInstalled = false, n = 0;
// make({ bindings, outbound }) -> { fetch(url, init), db, scheduled(timeMs), dispose() }
export async function make({ bindings, outbound }) {
  if (Miniflare) {
    const mf = new Miniflare({ modules: true, scriptPath: SCRIPT.pathname, d1Databases: ['DB'], bindings, outboundService: outbound });
    const db = await mf.getD1Database('DB');
    for (const s of SCHEMA) await db.prepare(s).run();
    return {
      db,
      fetch: (url, init) => mf.dispatchFetch(url, init),
      scheduled: async (t) => (await mf.getWorker()).scheduled({ scheduledTime: new Date(t), cron: '17 10 * * *' }),
      dispose: () => mf.dispose(),
    };
  }
  if (!fetchInstalled) { globalThis.fetch = async (input, init) => outbound(input instanceof Request && !init ? input : new Request(input, init)); fetchInstalled = true; }
  const mod = await import(SCRIPT.href + '?instance=' + (++n)); // a fresh module = a fresh Worker isolate (empty caches)
  const db = await shimD1();
  for (const s of SCHEMA) await db.prepare(s).run();
  const env = { ...bindings, DB: db };
  const ctx = () => { const waits = []; return { waits, waitUntil: (p) => waits.push(p), passThroughOnException() {} }; };
  return {
    db,
    fetch: async (url, init) => { const c = ctx(); const r = await mod.default.fetch(new Request(url, init), env, c); await Promise.all(c.waits); return r; },
    scheduled: async (t) => { const c = ctx(); await mod.default.scheduled({ scheduledTime: t, cron: '17 10 * * *' }, env, c); await Promise.all(c.waits); },
    dispose: async () => {},
  };
}

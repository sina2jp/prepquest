-- PrepQuest AI helper: passes, messages per learner per day, spending per day, Stripe events already handled, flagged replies,
-- spending per learner per day, and paid checkouts that could not be matched to a learner. Safe to run again (IF NOT EXISTS):
--   npx wrangler d1 execute prepquest-ai --remote --file=schema.sql
CREATE TABLE IF NOT EXISTS passes (lid TEXT PRIMARY KEY, source TEXT NOT NULL, created INTEGER NOT NULL, session TEXT, payment_intent TEXT);
CREATE INDEX IF NOT EXISTS passes_pi ON passes (payment_intent);
CREATE TABLE IF NOT EXISTS usage (day TEXT NOT NULL, lid TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (day, lid));
CREATE TABLE IF NOT EXISTS spend (day TEXT PRIMARY KEY, micro_usd INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS events (id TEXT PRIMARY KEY, at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS reports (id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, day TEXT NOT NULL, lid TEXT NOT NULL, app TEXT NOT NULL, reply TEXT, note TEXT);
CREATE INDEX IF NOT EXISTS reports_day ON reports (day, lid);
CREATE TABLE IF NOT EXISTS lspend (day TEXT NOT NULL, lid TEXT NOT NULL, micro_usd INTEGER NOT NULL, PRIMARY KEY (day, lid));
CREATE TABLE IF NOT EXISTS unmatched (session TEXT PRIMARY KEY, at INTEGER NOT NULL, payment_intent TEXT, link TEXT, ref TEXT, why TEXT NOT NULL);

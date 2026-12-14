# PrepQuest (preview edition)

Short daily practice quests for children aged 8 to 12: Contest math, Grammar & spelling, Spanish & Farsi, Piano practice, Code & robots and Online safety.

- Static site on GitHub Pages. Anyone can play as a guest; guest progress stays in the browser on that device.
- A grown-up can sign in with Google (Firebase Authentication) to save progress in Cloud Firestore and use it on every device. Children never sign in: a grown-up adds them.
- Optional AI Helper Pass: one payment of $19 per learner, no subscription. The helper runs through a small Cloudflare Worker (`_server/aipass`) that calls Anthropic's API. Payments go through Stripe.
- No ads and no analytics.

See `privacy.html`, `terms.html` and `credits.html`. Third-party licenses: `THIRD_PARTY_NOTICES.txt`.

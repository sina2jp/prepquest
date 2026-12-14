#!/usr/bin/env python3
"""PrepQuest content lint (offline). Checks answer keys and easy-to-game patterns in the six quests.

Usage (from the repo root):  python3 -I tools/pq_content_lint.py [--strict] [--root .]
Needs Node (it loads the content data files in a bare vm sandbox; nothing else runs).

Hard errors (exit 1):
  - a key points outside its choices, duplicate choices, the answer listed as a wrong choice
  - Math Arena: the keyed choice does not equal the stored answer; a solution uses run-on equals ("= 4 groups x $2 = $8")
  - Piano: a bar does not add up to its time signature
Warnings (exit 1 only with --strict):
  - "pick the longest" cue: the key is strictly the longest option in more than LONGEST_MAX of a unit's items
"""
import argparse, base64, json, os, re, subprocess, sys
from fractions import Fraction

LONGEST_MAX = 0.40  # share of items where the key is strictly the longest option

NODE_LOAD = r"""
const fs = require('fs'), vm = require('vm');
const [mode, ...files] = process.argv.slice(1);
const timers = []; const sb = { window: {}, setTimeout: f => timers.push(f) }; sb.window.window = sb.window; vm.createContext(sb);
if (mode === 'units') {               // security-quest: SQ.unit({...}) literals only
  const s = fs.readFileSync(files[0], 'utf8'); const out = []; let p = 0;
  while ((p = s.indexOf('SQ.unit({', p)) >= 0) {
    let i = p + 8, d = 0, q = null, e = false;
    for (; i < s.length; i++) { const c = s[i];
      if (q) { if (e) e = false; else if (c === '\\') e = true; else if (c === q) q = null; continue; }
      if (c === '"' || c === "'" || c === '`') { q = c; continue; }
      if (c === '{') d++; else if (c === '}') { d--; if (d === 0) { i++; break; } } }
    out.push(vm.runInContext('(' + s.slice(p + 8, i) + ')', vm.createContext({}), { timeout: 2000 })); p = i; }
  process.stdout.write(JSON.stringify(out));
} else {                              // data files that assign window.X
  for (const f of files) { vm.runInContext(fs.readFileSync(f, 'utf8'), sb, { timeout: 20000 }); while (timers.length) timers.shift()(); }
  const w = sb.window; process.stdout.write(JSON.stringify(mode === 'math' ? w.MA_BANK : w.GQ_DATA));
}
"""

errors, warns = [], []

def node(mode, files):
    r = subprocess.run(['node', '-e', NODE_LOAD, mode] + files, capture_output=True, text=True, timeout=300)
    if r.returncode:
        raise RuntimeError(r.stderr[-400:])
    return json.loads(r.stdout)

def longest(key, others):
    return len(str(key)) > max(len(str(o)) for o in others) if others else False

def bias(quest, groups):
    tot = sum(len(v) for v in groups.values()); lg = sum(sum(v) for v in groups.values())
    for g, v in sorted(groups.items()):
        if len(v) >= 5 and sum(v) / len(v) > LONGEST_MAX:
            warns.append('%s/%s: key is the longest option in %d of %d items' % (quest, g, sum(v), len(v)))
    return lg, tot

def lint_security(root):
    units = node('units', [os.path.join(root, 'security-quest/app.js')])
    groups, n = {}, 0
    for u in units:
        for T in (u.get('tiers') or {}).values():
            for it in T.get('items', []):
                n += 1
                if it.get('t') == 'mc':
                    a, w = it.get('a'), it.get('w') or []
                    if not a or not w: errors.append('security %s: mc without answer or wrong choices' % it.get('id'))
                    if a in w: errors.append('security %s: answer is also a wrong choice' % it.get('id'))
                    if len(set(w)) != len(w): errors.append('security %s: duplicate wrong choices' % it.get('id'))
                    groups.setdefault(u['id'], []).append(longest(a, w))
                elif it.get('t') == 'tf' and not isinstance(it.get('a'), bool):
                    errors.append('security %s: true/false key is not true or false' % it.get('id'))
    lg, tot = bias('security', groups)
    return 'security: %d items, key longest in %d of %d multiple choice' % (n, lg, tot)

def lint_grammar(root):
    D = node('data', [os.path.join(root, 'grammar-quest/data.js')])
    groups, n = {}, 0
    for S in D['skills']:
        for it in S['items']:
            n += 1
            if it['t'] in ('mc', 'why'):
                c, a = it.get('c') or [], it.get('a')
                if not isinstance(a, int) or not 0 <= a < len(c): errors.append('grammar %s: key out of range' % it['id']); continue
                if len(set(c)) != len(c): errors.append('grammar %s: duplicate choices' % it['id'])
                groups.setdefault(S['id'], []).append(longest(c[a], [x for j, x in enumerate(c) if j != a]))
    lg, tot = bias('grammar', groups)
    return 'grammar: %d items, key longest in %d of %d mc/why' % (n, lg, tot)

STR = r'"(?:[^"\\]|\\.)*"'
QUIZ = re.compile(r'q:(' + STR + r'),options:\[((?:' + STR + r',?)+)\],answer:(\d+)')

def lint_code(root):
    n, groups = 0, {}
    for f in ('code-quest/app.js', 'code-quest/trials.js'):
        s = open(os.path.join(root, f), encoding='utf-8').read()
        for m in QUIZ.finditer(s):
            n += 1
            opts = re.findall(STR, m.group(2)); a = int(m.group(3))
            if not 0 <= a < len(opts): errors.append('code %s: quiz key out of range: %s' % (f, m.group(1)[:60])); continue
            if len(set(opts)) != len(opts): errors.append('code %s: duplicate options: %s' % (f, m.group(1)[:60]))
            groups.setdefault(os.path.basename(f), []).append(longest(opts[a], [o for j, o in enumerate(opts) if j != a]))
    lg, tot = bias('code', groups)
    return 'code: %d quiz items, key longest in %d' % (n, lg)

def num(x):
    t = str(x).replace('−', '-').replace('$', '').replace(',', '').strip()
    m = re.match(r'(-?\d+(?:\.\d+)?)(?:\s+(\d+)/(\d+)|/(\d+))?(?![\d:])', t)
    if not m: return None
    v = Fraction(m.group(1))
    if m.group(2): v += Fraction(int(m.group(2)), int(m.group(3)))
    if m.group(4): v /= int(m.group(4))
    return v

RUNON = re.compile(r'\d\s*[×÷+−-]\s*\$?\d+\s*=\s*\$?\d+(?:\.\d+)?\s+[a-z]+(?:\s+[a-z]+)?\s*[×÷+−-]\s*\$?\d+[^=]{0,20}=\s*\$?\d')  # a op b = c units op d = e

def lint_math(root):
    d = os.path.join(root, 'math-arena')
    files = sorted([f for f in os.listdir(d) if re.match(r'bank-.*\.js$', f)], key=lambda f: ('-cx' in f, f))
    B = node('math', [os.path.join(d, f) for f in files])
    key = B['BANK_KEY'].encode()
    def dec(k):
        raw = base64.b64decode(k); return json.loads(bytes(b ^ key[i % len(key)] for i, b in enumerate(raw)).decode())
    items = [(p['id'], p) for p in B['PROBLEM_LIST']] + [('%s#%d' % (b['id'], i + 1), s) for b in B['BOSS_LIST'] for i, s in enumerate(b['steps'])]
    for iid, it in items:
        K = dec(it['k']); ch = it.get('choices')
        if ch:
            c = K.get('c')
            if not isinstance(c, int) or not 0 <= c < len(ch): errors.append('math %s: key out of range' % iid); continue
            a, kc = num(K.get('a')), num(ch[c])
            same = (a is not None and kc is not None and a == kc) or str(ch[c]).strip().lower() == str(K.get('a')).strip().lower() or str(K.get('ct')).strip() == str(ch[c]).strip()
            if not same: errors.append('math %s: keyed choice %r differs from answer %r' % (iid, ch[c], K.get('a')))
            if len(set(ch)) != len(ch): errors.append('math %s: duplicate choices' % iid)
        for t in K.get('s') or []:
            if RUNON.search(t): errors.append('math %s: run-on equals in solution: %s' % (iid, t[:80]))
    return 'math: %d items' % len(items)

DUR = {'w': Fraction(4), 'h': Fraction(2), 'q': Fraction(1), 'e': Fraction(1, 2), 's': Fraction(1, 4)}

def lint_music(root):
    s = open(os.path.join(root, 'music-quest/app.js'), encoding='utf-8').read()
    songs = re.findall(r'''["']?id["']?:\s*["']([a-z0-9_]+)["'][^{}]*?["']?ts["']?:\s*["'](\d+/\d+)["'][^{}]*?["']?rh["']?:\s*["']([^"']+)["']''', s)
    bars = 0
    for sid, ts, rh in songs:
        nn, dd = map(int, ts.split('/')); L = Fraction(nn * 4, dd); parts = [b for b in rh.split('|')]
        for i, b in enumerate(parts):
            tot = Fraction(0)
            for tok in b.split():
                m = re.fullmatch(r'.+?:([whqes])(\.?)[~!]*', tok)
                if m: tot += DUR[m.group(1)] * (Fraction(3, 2) if m.group(2) else 1)
            bars += 1
            if tot != L and not (i in (0, len(parts) - 1) and tot < L):
                errors.append('music %s bar %d: %s beats, %s needs %s' % (sid, i + 1, tot, ts, L))
    return 'music: %d songs, %d bars' % (len(songs), bars)

def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--root', default='.'); ap.add_argument('--strict', action='store_true')
    o = ap.parse_args()
    for f in (lint_math, lint_grammar, lint_security, lint_code, lint_music):
        try:
            print(f(o.root))
        except Exception as e:  # a loader problem is an error, not a crash
            errors.append('%s: could not check (%s)' % (f.__name__, str(e)[:200]))
    for w in warns: print('WARN', w)
    for e in errors: print('ERROR', e)
    print('%d errors, %d warnings%s' % (len(errors), len(warns), ' (strict)' if o.strict else ''))
    sys.exit(1 if errors or (o.strict and warns) else 0)

if __name__ == '__main__':
    main()

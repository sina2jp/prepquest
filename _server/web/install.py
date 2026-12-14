#!/usr/bin/env python3
"""Put the AI helper (pq-ai.js) into PrepQuest quests. Safe to run again: it only changes what is missing or stale.

  python3 _server/web/install.py math-arena:math code-quest:code security-quest:security language-quest:language

For each quest folder: copies pq-ai.js, lets the page talk to the helper server (Content-Security-Policy connect-src),
loads the script, and adds it to the service worker's file list. Then run the public guard, which gives the service
worker its new cache version (so installed copies pick the helper up) and re-checks the public-edition rules:

  python3 tools/pq_public_guard.py math-arena language-quest code-quest grammar-quest music-quest security-quest
"""
import hashlib, json, os, re, shutil, sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
SRC = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'pq-ai.js')
API = 'https://prepquest-ai.sina2jp.workers.dev'


def patch(folder, app):
    d = os.path.join(ROOT, folder)
    shutil.copyfile(SRC, os.path.join(d, 'pq-ai.js'))
    changed = ['pq-ai.js']

    p = os.path.join(d, 'index.html')
    s = open(p, encoding='utf-8').read()
    o = s
    csp = re.search(r'<meta http-equiv="Content-Security-Policy" content="([^"]*)"', s)
    assert csp, folder + ': no CSP meta'
    pol = csp.group(1)
    if API not in pol:
        new = re.sub(r'connect-src ([^;]*)', lambda m: 'connect-src ' + m.group(1).rstrip() + ' ' + API, pol, count=1)
        assert new != pol, folder + ': no connect-src'
        s = s.replace(pol, new, 1)
    tag = '<script src="pq-ai.js" data-app="%s" defer></script>' % app
    if 'src="pq-ai.js"' not in s:
        assert s.count('</body>') == 1, folder + ': </body> count'
        s = s.replace('</body>', tag + '\n</body>', 1)
    if s != o:
        open(p, 'w', encoding='utf-8').write(s)
        changed.append('index.html')

    p = os.path.join(d, 'sw.js')
    s = open(p, encoding='utf-8').read()
    o = s
    m = re.search(r'const FILES = (\[[^\]]*\]);', s)
    files = json.loads(m.group(1))  # a plain JSON list of strings (never eval what is read from a file)
    if 'pq-ai.js' not in files:
        files = sorted(set(files + ['pq-ai.js']), key=lambda f: (f != './', f))
        s = s.replace(m.group(0), 'const FILES = ' + '[' + ','.join('"%s"' % f for f in files) + '];', 1)
    m = re.search(r"const NETWORK_FIRST = \[([^\]]*)\];", s)
    if "'pq-ai.js'" not in m.group(1):
        s = s.replace(m.group(0), "const NETWORK_FIRST = [" + m.group(1).rstrip() + ", 'pq-ai.js'];", 1)
    # the cache name (its version) is set by tools/pq_public_guard.py, which must run after this script
    if s != o:
        open(p, 'w', encoding='utf-8').write(s)
        changed.append('sw.js')
    print(folder, '->', ', '.join(changed))


if __name__ == '__main__':
    for arg in sys.argv[1:]:
        folder, app = arg.split(':')
        patch(folder, app)

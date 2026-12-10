#!/usr/bin/env python3
"""V18.5 minimal data/code patch. Idempotent; asserts each expected edit."""
import re, sys, pathlib

ROOT = pathlib.Path(__file__).resolve().parents[1]
DATA = ROOT / 'public' / 'v18'
LANGS = ['en', 'zh', 'fr', 'de', 'ru']
report = []

# ---------- 1. platform CTA label: YOUTH X -> YOUTH X ATLAS ----------
CTA = {
    'en': ('"label":"Explore YOUTH X"', '"label":"Explore YOUTH X ATLAS"'),
    'zh': ('"label":"访问 YOUTH X"', '"label":"访问 YOUTH X ATLAS"'),
    'fr': ('"label":"Découvrir YOUTH X"', '"label":"Découvrir YOUTH X ATLAS"'),
    'de': ('"label":"YOUTH X entdecken"', '"label":"YOUTH X ATLAS entdecken"'),
    'ru': ('"label":"Перейти к YOUTH X"', '"label":"Перейти к YOUTH X ATLAS"'),
}

for lg in LANGS:
    p = DATA / f'data-{lg}.js'
    s = p.read_text()
    old, new = CTA[lg]
    n = s.count(old)
    assert n == 1, f'{lg}: cta occurrences {n}'
    # ensure we only touch the youth-x card (its href is youthx.uno)
    idx = s.index(old)
    assert 'youthx.uno' in s[idx:idx + 120], f'{lg}: cta not followed by youthx.uno href'
    s = s.replace(old, new)
    report.append(f'{lg}: platform CTA -> YOUTH X ATLAS')

    # ---------- 2. remove dead Substack links (publication 404) ----------
    total = 0
    for case_id in ['qiandao', 'brussels', 'joint-ai']:
        pat = re.compile(r'(\{"id":"' + re.escape(case_id) + r'"[\s\S]{0,3000}?)"sourceUrl":"https://singaporeyouthcommunity\.substack\.com[^"]*"')
        s, k = pat.subn(lambda m: m.group(1) + '"sourceUrl":""', s, count=1)
        assert k == 1, f'{lg}/{case_id}: sourceUrl not patched ({k})'
        total += k
    jm = re.search(r'("journey":\[)([\s\S]*?)(\],"platforms")', s)
    assert jm, f'{lg}: journey block not found'
    body, k = re.subn(r'"url":"https://singaporeyouthcommunity\.substack\.com[^"]*"', '"url":""', jm.group(2))
    assert k == 4, f'{lg}: journey urls patched {k}'
    s = s[:jm.start(2)] + body + s[jm.end(2):]
    total += k
    # relationship records (unrendered backend data) must keep their URLs
    assert s.count('singaporeyouthcommunity.substack.com') == 3, f'{lg}: unexpected remaining dead links {s.count("singaporeyouthcommunity.substack.com")}'
    report.append(f'{lg}: removed {total} dead Substack links (cases+journey)')

    # ---------- 3. French contact meta title ----------
    if lg == 'fr':
        old_t = '"id":"contact","route":"/contact/","seo":{"title":"Contact | Singapore Youth Community"'
        new_t = '"id":"contact","route":"/contact/","seo":{"title":"Nous contacter | Singapore Youth Community"'
        assert s.count(old_t) == 1, 'fr contact seo title not found'
        s = s.replace(old_t, new_t)
        report.append('fr: contact meta title -> Nous contacter')

    p.write_text(s)

# ---------- 4. app.js: journey link guard + nearest-pin map resolution ----------
p = DATA / 'app.js'
s = p.read_text()

old_j = "${link(u('readSource'),a.url,'textlink')}"
new_j = "${a.url?link(u('readSource'),a.url,'textlink'):''}"
assert s.count(old_j) == 1, 'journey link template not found'
s = s.replace(old_j, new_j)
report.append('app.js: journey timeline link now conditional')

old_pin = "document.querySelectorAll('[data-pin]').forEach(b=>b.onclick=()=>renderMap(b.dataset.pin));"
new_pin = ("document.querySelectorAll('[data-pin]').forEach(b=>b.onclick=ev=>{let t=b.dataset.pin;"
           "const cv=b.closest('.map-canvas');"
           "if(cv&&ev&&ev.clientX){const r=cv.getBoundingClientRect(),px=ev.clientX-r.left,py=ev.clientY-r.top;"
           "let d=Infinity;document.querySelectorAll('[data-pin]').forEach(p=>{if(p.classList.contains('filtered'))return;"
           "const q=p.getBoundingClientRect(),dist=Math.hypot(q.left+q.width/2-r.left-px,q.top+q.height/2-r.top-py);"
           "if(dist<d){d=dist;t=p.dataset.pin}})}renderMap(t)});")
assert s.count(old_pin) == 1, f'pin handler occurrences {s.count(old_pin)}'
s = s.replace(old_pin, new_pin)
report.append('app.js: map pin click resolves to nearest pin center (fixes overlapping hit boxes)')

p.write_text(s)
print('\n'.join(report))

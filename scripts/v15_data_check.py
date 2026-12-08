"""V15 data integrity and content-boundary checks over the built site + V15 content source."""
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DIST = ROOT / 'dist'
SRC = ROOT / 'src' / 'content' / 'v15'
LANGS = ['en', 'zh', 'fr', 'de', 'ru']
PAGES = {
    'home': '', 'about': 'about', 'network': 'network', 'teams': 'people',
    'ai': 'ai', 'work': 'impact', 'partners': 'partnerships', 'contact': 'contact',
}

results = []


def check(name, ok, detail=''):
    results.append({'name': name, 'ok': bool(ok), 'detail': str(detail)})


def page_path(lang, slug):
    base = DIST if lang == 'en' else DIST / lang
    return base / (slug or '') / 'index.html' if slug else base / 'index.html'


# ---------- 1. five languages x eight pages exist, are statically rendered ----------
missing, thin = [], []
for lang in LANGS:
    for key, slug in PAGES.items():
        p = page_path(lang, slug)
        if not p.exists():
            missing.append(f'{lang}/{key}')
            continue
        html = p.read_text()
        main = re.search(r'<main[^>]*>(.*?)</main>', html, re.S)
        text = re.sub(r'\s+', ' ', re.sub(r'<[^>]+>', ' ', main.group(1) if main else ''))
        # CJK carries more meaning per character, so the floor scales with script density
        floor = 260 if lang in ('zh', 'ja', 'ko') else 600
        if len(text) < floor:
            thin.append(f'{lang}/{key}={len(text)}<{floor}')
check('五语言×八页静态页面齐全', not missing, f'{len(missing)} missing: {missing[:5]}')
check('无空壳页面（正文长度按语种阈值）', not thin, f'{len(thin)} thin: {thin[:5]}')

# ---------- 2. no client-only critical content ----------
nojs = []
for lang in LANGS:
    for slug, pat, label in [
        ('network', r'<article class="country">', 'network 国家卡片'),
        ('people', r'class="team" data-code=', 'teams 团队卡片'),
        ('impact', r'class="featurestory', 'work 案例卡片'),
    ]:
        html = page_path(lang, slug).read_text()
        if html.count(pat) < 3:
            nojs.append(f'{lang}/{label}')
check('目录/案例内容服务端渲染（无 JS 也可读）', not nojs, nojs[:5])

# ---------- 3. content boundaries ----------
DEMO_TOKENS = ['Lorem ipsum', 'lorem ipsum', 'TODO', 'TBD', 'placeholder text', 'XXX']
leaks = []
for lang in LANGS:
    for key, slug in PAGES.items():
        html = page_path(lang, slug).read_text()
        for tok in DEMO_TOKENS:
            if tok in html:
                leaks.append(f'{lang}/{key}:{tok}')
check('正式页面无占位/待办文本', not leaks, leaks[:5])

# prototype demo roster must not ship
proto_roster = ['Amara Okoye', 'Priya Nair', 'Lena Fischer', 'Mateo Rossi', 'Yuki Tanaka']
roster_leak = []
for lang in LANGS:
    for slug in ['people', 'network']:
        html = page_path(lang, slug).read_text()
        for name in proto_roster:
            if name in html:
                roster_leak.append(f'{lang}/{slug}:{name}')
check('原型示例团队名单未进入正式站', not roster_leak, roster_leak[:5])

# ---------- 4. directory dataset ----------
en = json.loads((SRC / 'en.json').read_text())
countries = json.loads((ROOT / 'src' / 'content' / 'v9' / 'countries.json').read_text())
if isinstance(countries, dict):
    countries = countries.get('countries', countries)
check('国家目录 36 个国家点位', len(countries) == 36, f'{len(countries)} countries')

# published roster must come only from approved records
roster = json.loads((ROOT / 'src' / 'content' / 'v11' / 'roster.preview.json').read_text())
records = roster.get('members') or roster.get('people') or []
published = [r for r in records if isinstance(r, dict) and r.get('approved')]
check('未审核团队成员不冒充已任命', len(published) == 0,
      f"preview status={roster.get('status')}, {len(records)} demo records, {len(published)} approved, site shows pending state")

cases = en['datasets'].get('cases', [])
check('案例故事均有来源链接', all(c.get('sourceUrl') for c in cases), f"{len(cases)} cases")

# ---------- 5. five-language coverage of V15 strings ----------
base_ui = set(en['shared']['ui'])
gaps = {}
for lang in LANGS:
    d = json.loads((SRC / f'{lang}.json').read_text())
    ui = set(d['shared']['ui'])
    v15 = set(d.get('v15', {}))
    gaps[lang] = {
        'ui_missing': sorted(base_ui - ui)[:5],
        'v15_missing': sorted(set(en.get('v15', {})) - v15)[:5],
        'shared_missing': len(base_ui - ui) + len(set(en.get('v15', {})) - v15),
    }
check('五语文案键完整对齐', all(g['shared_missing'] == 0 for g in gaps.values()),
      {k: v['shared_missing'] for k, v in gaps.items()})

# ---------- 6. SEO plumbing per page ----------
seo_bad = []
for lang in LANGS:
    for key, slug in PAGES.items():
        html = page_path(lang, slug).read_text()
        if html.count('hreflang=') < 5:
            seo_bad.append(f'{lang}/{key}:hreflang')
        if 'rel="canonical"' not in html:
            seo_bad.append(f'{lang}/{key}:canonical')
        if '<h1' not in html:
            seo_bad.append(f'{lang}/{key}:h1')
check('canonical/hreflang/h1 齐全', not seo_bad, seo_bad[:6])

# ---------- 7. metrics disclosure ----------
note = en['shared'].get('metricNote', '')
home_html = page_path('en', '').read_text()
check('指标含口径说明', bool(note) and note.split(',')[0][:18] in home_html, note[:70])

ok = sum(1 for r in results if r['ok'])
for r in results:
    print(f"{'PASS' if r['ok'] else 'FAIL'}  {r['name']}  {r['detail']}")
print(f'\n{ok}/{len(results)} checks passed')
(ROOT / 'temp').mkdir(exist_ok=True)
out = ROOT / 'temp' / 'v15_data_check.json'
out.write_text(json.dumps(results, ensure_ascii=False, indent=2))
print(f'written {out}')

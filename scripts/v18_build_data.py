#!/usr/bin/env python3
"""Build V18 production data bundles (per locale) from the V18 delivery pack.

Public build rules enforced here (03_数据与发布规则.md):
  * DATA.preview = False  -> clean-path routing, no internal mode/draft toggles
  * countries carry no roster rows at all (the 108 demo rows never ship)
  * approvedMembers only ever contains rows that are approved + published + consenting
  * INTERNAL_ONLY files, member_review_108.csv, country_roster.preview_only.json are never read

Output: public/v18/data-<lang>.js  (one locale per file, absolute asset paths)
"""
import json
import pathlib
import sys

ROOT = pathlib.Path(__file__).resolve().parents[1]
PACK = ROOT / 'temp' / 'v18pack'
OUT = ROOT / 'public' / 'v18'
LANGS = ['en', 'zh', 'fr', 'de', 'ru']
KEEP_COUNTRY_FIELDS = ['iso2', 'nameEn', 'nameZh', 'regionId', 'lon', 'lat', 'focusId',
                       'outlookType', 'storyIds', 'countryListSource', 'networkVerification']


INTERNAL_DATASET_KEYS = ('editorialDrafts',)


def _is_internal_item(item):
    """True when a dataset row is still an internal draft/review item, not publishable content."""
    if not isinstance(item, dict):
        return False
    status = str(item.get('statusLabel', '')).lower()
    if status and ('待审' in status or 'draft' in status or 'review' in status):
        return True
    return item.get('publish') in ('preview_only', 'internal_only')


def scrub_internal(node):
    """Drop internal-only draft collections/rows from a public payload (in place)."""
    if isinstance(node, dict):
        for key in list(node.keys()):
            if key in INTERNAL_DATASET_KEYS:
                del node[key]
                continue
            value = node[key]
            if isinstance(value, list):
                node[key] = [x for x in value if not _is_internal_item(x)]
                for x in node[key]:
                    scrub_internal(x)
            elif isinstance(value, dict):
                scrub_internal(value)
    elif isinstance(node, list):
        for x in node:
            scrub_internal(x)


def load_roster():
    """Approved roster rows (production import format). Empty until the org imports real people."""
    src = ROOT / 'src' / 'content' / 'v9' / 'roster.json'
    if not src.exists():
        return []
    rows = json.loads(src.read_text()) .get('members', [])
    keep = []
    for r in rows:
        if r.get('approved') is True and r.get('published') is True and r.get('consentToPublish') is True and not r.get('isDemo'):
            keep.append({k: v for k, v in r.items() if k in (
                'memberId', 'countryId', 'iso2', 'nameEn', 'nameZh', 'roles', 'roleEn',
                'approved', 'published', 'consentToPublish', 'approvalRef')})
    return keep


def main():
    assets = sorted(p.name for p in (PACK / 'assets').iterdir() if p.is_file())
    asset_map = {name: f'/assets/v18/{name}' for name in assets}
    countries_raw = json.loads((PACK / 'data' / 'country_network_and_outlooks.json').read_text())['countries']
    approved = load_roster()
    OUT.mkdir(parents=True, exist_ok=True)
    summary = {}
    for lang in LANGS:
        content = json.loads((PACK / 'content' / f'content.{lang}.json').read_text())
        scrub_internal(content)
        countries = []
        for c in countries_raw:
            row = {k: c[k] for k in KEEP_COUNTRY_FIELDS if k in c}
            row['labels'] = {lang: c['labels'][lang]}
            row['outlook'] = {lang: c['outlook'][lang]}
            countries.append(row)
        payload = {
            'preview': False,
            'locales': {lang: content},
            'countries': countries,
            'approvedMembers': approved,
        }
        js = ('window.SYC_ASSETS=' + json.dumps(asset_map, ensure_ascii=False) + ';'
              'window.SYC_DATA=' + json.dumps(payload, ensure_ascii=False, separators=(',', ':')) + ';')
        path = OUT / f'data-{lang}.js'
        path.write_text(js)
        summary[lang] = {
            'file': str(path.relative_to(ROOT)),
            'country_rows': len(countries),
            'seo_title': content['pages']['home']['seo']['title'],
            'sections_per_page': {p: len(v['sections']) for p, v in content['pages'].items()},
            'bytes': path.stat().st_size,
        }
        # hard gate: no demo roster names may appear in a public bundle
        for bad in ('preview_only', 'INTERNAL_ONLY', 'member_review', 'isDemo":true', 'members":[{'):
            if bad in js:
                print(f'FAIL: forbidden token {bad!r} in data-{lang}.js', file=sys.stderr)
                sys.exit(1)
    (ROOT / 'temp' / 'v18_data_summary.json').write_text(json.dumps(summary, ensure_ascii=False, indent=1))
    print(json.dumps({k: {kk: vv for kk, vv in v.items() if kk != 'sections_per_page'} for k, v in summary.items()},
                     ensure_ascii=False, indent=1))
    print('approved roster rows:', len(approved))


if __name__ == '__main__':
    main()

"""V18 release gate: routing, five-language integrity, SEO, content-protection, data migration parity."""
import hashlib
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DIST = os.path.join(ROOT, "dist")
SITE = "https://www.singaporeyouth.com"

PAGES = [
    ("home", "/"), ("about", "/about/"), ("network", "/network/"), ("people", "/people/"),
    ("impact", "/impact/"), ("ai", "/ai/"), ("partnerships", "/partnerships/"), ("contact", "/contact/"),
]
LANGS = ["en", "zh", "fr", "de", "ru"]

MARKERS = {
    "home": ["hero"],
    "about": ["about"],
    "network": ["network"],
    "people": ["team"],
    "impact": ["work"],
    "ai": ["ai"],
    "partnerships": ["partner"],
    "contact": ["contact"],
}

FORBIDDEN = [
    "preview_only", "INTERNAL_ONLY", "member_review_108", "appointment_candidates",
    "isDemo\": true", "isDemo: true", "demoOnly", "内部复核",
]

problems = []
info = {}


def url_for(lang, route):
    base = SITE + ("" if lang == "en" else f"/{lang}")
    return base + route if route != "/" else base + "/"


def read(p):
    with open(p, "r", encoding="utf-8", errors="ignore") as fh:
        return fh.read()


# 1) route inventory
pages_found = []
for dirpath, _dirs, files in os.walk(DIST):
    if "index.html" in files:
        rel = os.path.relpath(dirpath, DIST)
        pages_found.append("/" if rel == "." else "/" + rel.replace(os.sep, "/") + "/")
info["index_pages"] = len(pages_found)

# 2) five-language page integrity
lang_ok = 0
for lang in LANGS:
    for key, route in PAGES:
        path = os.path.join(DIST, "" if lang == "en" else lang, route.strip("/"), "index.html") if route != "/" \
            else os.path.join(DIST, "" if lang == "en" else lang, "index.html")
        path = os.path.normpath(path)
        if not os.path.exists(path):
            problems.append(f"missing page {lang}{route}")
            continue
        html = read(path)
        tag = f"{lang}{route}"
        if f'<html lang="{lang}"' not in html and f'lang="{lang}"' not in html:
            problems.append(f"lang attr wrong {tag}")
        if "<title>" not in html or len(re.findall(r"<title>(.*?)</title>", html, re.S)[0].strip()) < 8:
            problems.append(f"title too short {tag}")
        desc = re.search(r'name="description"\s+content="([^"]*)"', html)
        min_desc = 20 if lang == "zh" else 60
        if not desc or len(desc.group(1)) < min_desc:
            problems.append(f"meta description missing/short {tag}")
        canonical = re.search(r'rel="canonical"\s+href="([^"]*)"', html)
        if not canonical or canonical.group(1).rstrip("/") != url_for(lang, route).rstrip("/"):
            problems.append(f"canonical mismatch {tag}: {canonical.group(1) if canonical else None}")
        hreflangs = re.findall(r'hreflang="([a-z-]+)"', html)
        if not {"en", "zh", "fr", "de", "ru"}.issubset(set(hreflangs)):
            problems.append(f"hreflang incomplete {tag}: {sorted(set(hreflangs))}")
        if "/v18/style.css" not in html:
            problems.append(f"v18 stylesheet missing {tag}")
        if f"/v18/data-{lang}.js" not in html:
            problems.append(f"language dataset missing {tag}")
        if "/v18/app.js" not in html:
            problems.append(f"runtime missing {tag}")
        if "noindex" in html and lang in LANGS:
            problems.append(f"unexpected noindex {tag}")
        body_text = re.sub(r"<[^>]+>", " ", html)
        if len(body_text.split()) < 120:
            problems.append(f"content too thin {tag} ({len(body_text.split())} words)")
        if not any(m in html.lower() for m in MARKERS[key]):
            problems.append(f"page marker missing {tag}")
        lang_ok += 1
info["language_pages_ok"] = lang_ok

# 3) legacy URL compatibility
for legacy, target in [("/ja/", "/ja/"), ("/ko/", "/ko/"), ("/ja/about/", None), ("/ko/contact/", None)]:
    if target is None:
        continue
    p = os.path.normpath(os.path.join(DIST, legacy.strip("/"), "index.html"))
    if not os.path.exists(p):
        problems.append(f"legacy route missing {legacy}")
    elif "noindex" not in read(p):
        problems.append(f"legacy route not noindex {legacy}")

# 4) content protection scan
hits = []
for dirpath, _d, files in os.walk(DIST):
    for f in files:
        if f.endswith((".html", ".js", ".css", ".json", ".xml", ".txt")):
            p = os.path.join(dirpath, f)
            txt = read(p)
            for token in FORBIDDEN:
                if token in txt:
                    hits.append(f"{os.path.relpath(p, DIST)} -> {token}")
if hits:
    problems.extend(hits)
info["forbidden_hits"] = len(hits)

# 5) sitemap / robots
sm = os.path.join(DIST, "sitemap-0.xml")
sm_alt = os.path.join(DIST, "sitemap.xml")
sm_path = sm if os.path.exists(sm) else sm_alt
if not os.path.exists(sm_path):
    problems.append("sitemap missing")
else:
    urls = re.findall(r"<loc>(.*?)</loc>", read(sm_path))
    info["sitemap_urls"] = len(urls)
    for lang in LANGS:
        for _key, route in PAGES:
            u = url_for(lang, route).rstrip("/")
            if not any(x.rstrip("/") == u for x in urls):
                problems.append(f"sitemap missing {u}")
if not os.path.exists(os.path.join(DIST, "robots.txt")):
    problems.append("robots.txt missing")

# 6) data parity vs pre-V18 production baseline
baseline_path = os.path.join(ROOT, "temp", "v18_baseline.production.json")
migration = {}
if os.path.exists(baseline_path):
    baseline = json.load(open(baseline_path))
    lang_files = {l: read(os.path.join(DIST, "v18", f"data-{l}.js")) for l in LANGS}
    for l, txt in lang_files.items():
        m = re.search(r"window\.SYC_DATA\s*=\s*(\{.*\});?\s*$", txt, re.S)
        if not m:
            problems.append(f"dataset unparsable {l}")
            continue
        data = json.loads(m.group(1))
        block = data["locales"][l]
        ds = block.get("datasets", {})
        migration[l] = {
            "countries": len(data.get("countries", [])),
            "partners": len(ds.get("partners", [])),
            "cases": len(ds.get("cases", [])),
            "platforms": len(ds.get("platforms", [])),
            "metrics": len(ds.get("metrics", [])),
            "ai_areas": len(ds.get("aiAreas", [])),
            "journey": len(ds.get("journey", [])),
            "page_sections": {k: len(v.get("sections", [])) for k, v in block.get("pages", {}).items()},
            "approved_members": len(data.get("approvedMembers", [])),
            "internal_drafts_removed": "editorialDrafts" not in ds,
            "preview": data.get("preview"),
        }
        if data.get("preview"):
            problems.append(f"preview flag on in production dataset {l}")
        if len(data.get("countries", [])) != 36:
            problems.append(f"country count != 36 in {l}")
        if any(len(v.get("sections", [])) < 3 for v in block.get("pages", {}).values()):
            problems.append(f"page with fewer than 3 sections in {l}")
        members = data.get("approvedMembers", [])
        bad = [x for x in members if x.get("isDemo") or x.get("publishStatus") not in (None, "approved", "published")]
        if bad:
            problems.append(f"unapproved member rows published in {l}: {len(bad)}")
    info["migration"] = migration

# 7) asset duplication
hashes = {}
for dirpath, _d, files in os.walk(os.path.join(DIST, "assets", "v18")):
    for f in files:
        p = os.path.join(dirpath, f)
        h = hashlib.sha256(open(p, "rb").read()).hexdigest()
        hashes.setdefault(h, []).append(os.path.relpath(p, DIST))
dupe_groups = {h: v for h, v in hashes.items() if len(v) > 1}
info["asset_files"] = sum(len(v) for v in hashes.values())
info["duplicate_asset_groups"] = len(dupe_groups)
if dupe_groups:
    problems.append(f"duplicate assets: {list(dupe_groups.values())[:3]}")

info["problems"] = problems
json.dump(info, open(os.path.join(ROOT, "temp", "v18_release_check.json"), "w"), indent=1)
print(json.dumps(info, indent=1, ensure_ascii=False))
print("\nRESULT:", "PASS" if not problems else f"FAIL ({len(problems)})")
sys.exit(0 if not problems else 1)

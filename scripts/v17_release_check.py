#!/usr/bin/env python3
"""V17 release gate: shared visual system, publication red lines and asset hygiene."""
from __future__ import annotations
import hashlib, json, re, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DIST = ROOT / "dist"
LANGS = ["en", "zh", "fr", "de", "ru"]
PAGES = ["", "about", "network", "people", "ai", "impact", "partnerships", "contact"]
FORBIDDEN_ASSETS = ["hero-concept", "about-concept", "community-concept", "ai-concept",
                    "brand-reference", "person-1", "person-2", "person-3", "person-4",
                    "person-5", "person-6", "hero-ai-youth", "hero-partnership", "hero-people",
                    "community-group", "workshop.jpg", "ai-chip", "city-", "event-stage",
                    "event-exhibition"]
INTERNAL = ["outreach-prospects", "priority-outreach"]

fails: list[str] = []
notes: list[str] = []

def url(lang: str, page: str) -> str:
    base = f"/{lang}/" if lang != "en" else "/"
    return base + (f"{page}/" if page else "")

def file_for(lang: str, page: str) -> Path:
    d = DIST / ("" if lang == "en" else lang) / (page if page else "")
    return d / "index.html"

pages = 0
for lang in LANGS:
    for page in PAGES:
        f = file_for(lang, page)
        if not f.exists():
            fails.append(f"missing page {url(lang, page)}"); continue
        html = f.read_text()
        pages += 1
        expect_lang = {"zh": "zh-CN"}.get(lang, lang)
        if f'<html lang="{expect_lang}"' not in html:
            fails.append(f"{url(lang,page)}: lang attribute wrong")
        if "<title>" not in html or html.count("<title>") != 1:
            fails.append(f"{url(lang,page)}: missing title")
        if 'rel="canonical"' not in html:
            fails.append(f"{url(lang,page)}: missing canonical")
        hl = len(re.findall(r'hreflang="', html))
        if hl < 6:
            fails.append(f"{url(lang,page)}: hreflang count {hl}")
        if "siteheader" not in html or 'class="footer"' not in html:
            fails.append(f"{url(lang,page)}: shared header/footer missing")
        if "v17-runtime" not in html:
            fails.append(f"{url(lang,page)}: runtime payload missing")
        for bad in ["v15.css", "v16.css", "v15-client", "v16-client", "_views/"]:
            if bad in html:
                fails.append(f"{url(lang,page)}: legacy reference {bad}")
        css = re.findall(r'href="(/_astro/[^"]+\.css)"', html)
        if len(css) != 1:
            fails.append(f"{url(lang,page)}: expected 1 stylesheet, found {len(css)}")
        for token in FORBIDDEN_ASSETS:
            if token in html:
                fails.append(f"{url(lang,page)}: forbidden asset token {token}")
        for token in INTERNAL:
            if token in html:
                fails.append(f"{url(lang,page)}: internal file leaked {token}")

# assets: every referenced path exists, nothing orphan, no duplicate bytes
refs: set[str] = set()
for html in DIST.rglob("*.html"):
    refs |= set(re.findall(r'/assets/[A-Za-z0-9_./-]+', html.read_text()))
for css in DIST.rglob("*.css"):
    refs |= set(re.findall(r'/assets/[A-Za-z0-9_./-]+', css.read_text()))
dist_assets = {"/" + str(p.relative_to(DIST)) for p in (DIST / "assets").rglob("*") if p.is_file()}
for r in sorted(refs):
    if r not in dist_assets:
        fails.append(f"referenced asset missing in dist: {r}")
orphans = sorted(dist_assets - refs - {"/assets/ATTRIBUTION.md"})
for o in orphans:
    fails.append(f"orphan asset shipped: {o}")

hashes: dict[str, list[str]] = {}
for p in sorted((DIST / "assets").rglob("*")):
    if p.is_file() and p.suffix.lower() in {".jpg", ".jpeg", ".png", ".webp", ".svg", ".gif"}:
        h = hashlib.sha256(p.read_bytes()).hexdigest()
        hashes.setdefault(h, []).append("/" + str(p.relative_to(DIST)))
for h, files in hashes.items():
    if len(files) > 1:
        fails.append(f"duplicate image bytes: {', '.join(files)}")
notes.append(f"images in dist/assets: {sum(len(v) for v in hashes.values())}, duplicate byte groups: {sum(1 for v in hashes.values() if len(v) > 1)}")

# publication policy on roster + partners
roster = json.loads((ROOT / "src/content/v9/roster.json").read_text())
approved = [m for m in roster.get("members", [])
            if m.get("approved") is True and m.get("consentToPublish") is True
            and m.get("status") in {"approved", "published"} and not m.get("isDemo")]
notes.append(f"approved roster members: {len(approved)}")
pub = json.loads((ROOT / "src/content/v17/en.json").read_text())
for p in pub["datasets"]["partners"]:
    if not (p.get("sourceUrl") or p.get("sourceRef")):
        fails.append(f"partner without source: {p.get('id')}")
    if p.get("publish") in {"draft", "prospect"}:
        fails.append(f"partner drafted as public: {p.get('id')}")

# sitemap coverage
sitemap = (DIST / "sitemap-0.xml").read_text() if (DIST / "sitemap-0.xml").exists() else ""
urls = re.findall(r"<loc>([^<]+)</loc>", sitemap)
for lang in LANGS:
    for page in PAGES:
        suffix = url(lang, page)
        if not any(u.endswith(suffix) for u in urls):
            fails.append(f"sitemap missing {suffix}")

print(json.dumps({"passed": not fails, "pages": pages, "checks": notes, "errors": fails}, ensure_ascii=False, indent=2))
sys.exit(0 if not fails else 1)

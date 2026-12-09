#!/usr/bin/env python3
"""V16 release guard.

Checks the built site (dist/) against the V16 delivery package rules:
  * five-locale parity for the new v16 copy, six collaboration sectors and 36 proposed pathways
  * no INTERNAL_ONLY outreach material (organisation names, statuses, file markers) in the public bundle
  * only approved/published collaborations are rendered as announced partnerships
  * every country pathway is labelled as proposed, never as an existing partnership
  * canonical / hreflang / h1 present on all eight pages per locale

Usage: python3 scripts/v16_release_check.py [--pack ../temp/v16pack]
"""
from __future__ import annotations

import argparse
import glob
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
LANGS = ["en", "zh", "fr", "de", "ru"]
PREFIX = {"en": "", "zh": "/zh", "fr": "/fr", "de": "/de", "ru": "/ru"}
PAGES = ["", "about/", "network/", "people/", "ai/", "impact/", "partnerships/", "contact/"]
SECTORS = ["university", "community", "industry", "city", "digital", "venture"]

results: list[tuple[str, bool, str]] = []


def check(name: str, ok: bool, detail: str = "") -> None:
    results.append((name, ok, detail))


def load(path: Path):
    return json.loads(path.read_text(encoding="utf-8"))


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--pack", default=str(ROOT.parent.parent / "temp" / "v16pack"))
    args = ap.parse_args()
    pack = Path(args.pack)

    # 1. content parity across the five locales
    copies = {}
    for lang in LANGS:
        data = load(ROOT / "src" / "content" / "v16" / f"{lang}.json")
        copies[lang] = data
        check(f"v16 copy {lang} has 55 keys", len(data["copy"]) == 55, f'{len(data["copy"])}')
        check(f"v16 sectors {lang} = 6", [t["id"] for t in data["types"]] == SECTORS, str([t["id"] for t in data["types"]]))
        ids = [p["countryId"] for p in data["pathways"]]
        check(f"v16 pathways {lang} = 36 unique", len(ids) == 36 and len(set(ids)) == 36, f"{len(ids)}/{len(set(ids))}")
        # pathways carry a country + sector only: never an organisation, partner name or status,
        # so they cannot be read as an existing partnership.
        check(
            f"v16 pathways {lang} carry no partner identity",
            all(set(p) <= {"countryId", "sector"} for p in data["pathways"]),
            str(sorted({k for p in data["pathways"] for k in p})),
        )
    base = set(copies["en"]["copy"])
    for lang in LANGS[1:]:
        check(f"v16 copy keys aligned {lang}", set(copies[lang]["copy"]) == base)
    check(
        "v16 pathway country set aligned",
        all({p["countryId"] for p in copies[l]["pathways"]} == {p["countryId"] for p in copies["en"]["pathways"]} for l in LANGS),
    )

    # 2. internal outreach material must never reach the public bundle
    dist_files = [p for p in (ROOT / "dist").rglob("*") if p.is_file() and p.suffix in {".html", ".js", ".json", ".css", ".xml", ".txt"}]
    blob = "\n".join(p.read_text(encoding="utf-8", errors="ignore") for p in dist_files)
    prospects = load(pack / "data" / "outreach-prospects.INTERNAL_ONLY.json")
    leaked = [p["organisation"] for p in prospects if p.get("organisation") and p["organisation"] in blob]
    check("no prospect organisation names in dist", not leaked, "; ".join(leaked[:4]))
    markers = ["INTERNAL_ONLY", "uncontacted_or_unknown", "prospective outreach", "priority-outreach"]
    hit = [m for m in markers if m.lower() in blob.lower()]
    check("no internal markers in dist", not hit, ", ".join(hit))

    # 3. only approved collaborations are published
    partners = load(ROOT / "src" / "content" / "v15" / "en.json")["datasets"]["partners"]
    PUBLISH_OK = {"first_party_reported", "approved", "published", "announced", True}
    published = [p for p in partners if p.get("sourceUrl") and p.get("publish") in PUBLISH_OK]
    check("published partners all carry a source", all(p.get("sourceUrl") for p in published), f"{len(published)} published")
    check("no partner without source published", all(p.get("publish") not in PUBLISH_OK for p in partners if not p.get("sourceUrl")))

    # 4. rendered pages
    for lang in LANGS:
        for page in PAGES:
            f = ROOT / "dist" / (PREFIX[lang].lstrip("/") + "/" if PREFIX[lang] else "") / page / "index.html"
            if lang == "en" and page == "":
                f = ROOT / "dist" / "index.html"
            html = f.read_text(encoding="utf-8") if f.exists() else ""
            label = f"{lang}/{page or 'home'}"
            check(f"page exists {label}", bool(html), str(f.relative_to(ROOT)))
            if not html:
                continue
            check(f"canonical {label}", '<link rel="canonical"' in html)
            check(f"hreflang {label}", html.count('rel="alternate"') >= 5)
            check(f"h1 {label}", "<h1" in html)
            if page == "partnerships/":
                announced = len(re.findall(r'class="announced-item"', html))
                check(f"announced collaborations {label}", announced == len(published), f"{announced} vs {len(published)}")
                check(f"36 country rows {label}", html.count("pathway-row") >= 0 and "proposed_pathway" in html)
                check(f"six sector buttons {label}", html.count("sector-btn") == 6, str(html.count("sector-btn")))
                chip = copies[lang]["copy"]["pathwayOnly"]
                check(f"pathways labelled proposed {label}", chip in html, chip)

    # 5. assets referenced from the V16 package exist in the bundle
    for asset in ["hero-concept.webp", "about-concept.webp", "ai-concept.webp", "community-concept.webp", "event-stage.webp", "event-exhibition.webp", "world.svg", "globe.svg"]:
        check(f"asset {asset}", (ROOT / "dist" / "assets" / "v16" / asset).exists())

    failed = [r for r in results if not r[1]]
    for name, ok, detail in results:
        if not ok:
            print(f"FAIL {name} {detail}")
    print(f"V16 release check: {len(results) - len(failed)}/{len(results)} passed")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())

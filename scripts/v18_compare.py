"""V18 design-vs-live comparison: side-by-side plates + structural similarity."""
import json
import os
from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PACK = os.path.join(ROOT, "temp", "v18pack", "design")
SHOTS = os.path.join(ROOT, "screenshots", "v18-final")
OUT = os.path.join(ROOT, "screenshots", "v18-compare")
os.makedirs(OUT, exist_ok=True)

PAGES = [("home", "home"), ("about", "about"), ("network", "network"), ("people", "teams"),
         ("impact", "work"), ("ai", "ai"), ("partnerships", "partners"), ("contact", "contact")]


def load_design(page, kind):
    p = os.path.join(PACK, f"{page}-{kind}.webp")
    return Image.open(p).convert("RGB") if os.path.exists(p) else None


def diff_score(a, b):
    """Mean absolute pixel difference after normalising to a common 400px-wide greyscale canvas."""
    def norm(img, w=400):
        h = int(img.height * w / img.width)
        return img.convert("L").resize((w, h), Image.LANCZOS)
    na, nb = norm(a), norm(b)
    h = min(na.height, nb.height)
    na, nb = na.crop((0, 0, 400, h)), nb.crop((0, 0, 400, h))
    pa, pb = na.load(), nb.load()
    total = 0
    for y in range(0, h, 2):
        for x in range(0, 400, 2):
            total += abs(pa[x, y] - pb[x, y])
    return round(total / ((h // 2 + 1) * 200) / 255 * 100, 2)


report = []
for kind in ["desktop", "mobile"]:
    for page, design_key in PAGES:
        live_path = os.path.join(SHOTS, kind, "en", f"{page}.png")
        design = load_design(design_key, kind)
        if not (design and os.path.exists(live_path)):
            report.append({"page": page, "kind": kind, "status": "missing"})
            continue
        live = Image.open(live_path).convert("RGB")
        target_w = 620
        d = design.resize((target_w, int(design.height * target_w / design.width)), Image.LANCZOS)
        l = live.resize((target_w, int(live.height * target_w / live.width)), Image.LANCZOS)
        canvas = Image.new("RGB", (target_w * 2 + 24, max(d.height, l.height) + 34), "white")
        canvas.paste(d, (0, 34))
        canvas.paste(l, (target_w + 24, 34))
        dr = ImageDraw.Draw(canvas)
        dr.text((6, 10), f"APPROVED DESIGN — {page} {kind}", fill="black")
        dr.text((target_w + 30, 10), f"LIVE BUILD — {page} {kind}", fill="black")
        out = os.path.join(OUT, f"{page}-{kind}.png")
        canvas.save(out, optimize=True)
        report.append({
            "page": page, "kind": kind,
            "design_size": list(design.size), "live_size": list(live.size),
            "height_ratio": round(live.height / design.height, 3),
            "diff_pct": diff_score(design, live), "plate": os.path.relpath(out, ROOT),
        })

# home close-up: hero viewport only
for kind, box in [("desktop", (0, 0, 1440, 900)), ("mobile", (0, 0, 390, 844))]:
    design = load_design("home", kind)
    live = Image.open(os.path.join(SHOTS, kind, "en", "home.png")).convert("RGB")
    if design:
        d = design.crop((0, 0, min(design.width, box[2]), min(design.height, box[3])))
        l = live.crop((0, 0, min(live.width, box[2]), min(live.height, box[3])))
        w = 620
        d = d.resize((w, int(d.height * w / d.width)), Image.LANCZOS)
        l = l.resize((w, int(l.height * w / l.width)), Image.LANCZOS)
        canvas = Image.new("RGB", (w * 2 + 24, max(d.height, l.height) + 34), "white")
        canvas.paste(d, (0, 34)); canvas.paste(l, (w + 24, 34))
        dr = ImageDraw.Draw(canvas)
        dr.text((6, 10), f"APPROVED HERO — {kind}", fill="black")
        dr.text((w + 30, 10), f"LIVE HERO — {kind}", fill="black")
        canvas.save(os.path.join(OUT, f"hero-{kind}.png"), optimize=True)

json.dump(report, open(os.path.join(ROOT, "temp", "v18_compare_report.json"), "w"), indent=1)
for r in report:
    print(r)

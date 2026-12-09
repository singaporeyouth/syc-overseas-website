"""Live-vs-design comparison sheets: approved home reference + V18 design screenshots vs live screenshots."""
import json
import os
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LIVE = os.path.join(ROOT, "screenshots", "v18-live")
OUT = os.path.join(LIVE, "compare")
PACK = os.path.join(ROOT, "temp", "v18pack")
os.makedirs(OUT, exist_ok=True)

PAIRS = [
    ("home-desktop-vs-approved", "reference/APPROVED_HOME.png", "desktop/v18-home-desktop.png", "Approved home design (APPROVED_HOME.png)", "Live site 1440px"),
    ("home-desktop-vs-design", "design/home-desktop.webp", "desktop/v18-home-desktop.png", "V18 design (home-desktop.webp)", "Live site 1440px"),
    ("home-mobile-vs-design", "design/home-mobile.webp", "mobile/v18-home-mobile.png", "V18 design (home-mobile.webp)", "Live site 390px"),
]
PAGE_MAP = {"about": "about", "network": "network", "people": "teams", "impact": "work", "ai": "ai", "partnerships": "partners", "contact": "contact"}
for key, dname in PAGE_MAP.items():
    PAIRS.append((f"{key}-desktop-vs-design", f"design/{dname}-desktop.webp", f"desktop/v18-{key}-desktop.png", f"V18 design ({dname}-desktop.webp)", "Live site 1440px"))
    PAIRS.append((f"{key}-mobile-vs-design", f"design/{dname}-mobile.webp", f"mobile/v18-{key}-mobile.png", f"V18 design ({dname}-mobile.webp)", "Live site 390px"))


def font(size):
    for p in ("/System/Library/Fonts/Supplemental/Arial.ttf", "/System/Library/Fonts/Helvetica.ttc"):
        if os.path.exists(p):
            try:
                return ImageFont.truetype(p, size)
            except Exception:
                pass
    return ImageFont.load_default()


def fit(path, height):
    im = Image.open(path).convert("RGB")
    w = max(1, int(im.width * height / im.height))
    return im.resize((w, height), Image.LANCZOS)


report = []
for name, design_rel, live_rel, dl, ll in PAIRS:
    dpath = os.path.join(PACK, design_rel)
    lpath = os.path.join(LIVE, live_rel)
    if not (os.path.exists(dpath) and os.path.exists(lpath)):
        report.append({"name": name, "status": "missing", "design": os.path.exists(dpath), "live": os.path.exists(lpath)})
        continue
    target_h = int(os.environ.get("V18_CMP_H", "2600"))
    d, l = fit(dpath, target_h), fit(lpath, target_h)
    bar = 46
    canvas = Image.new("RGB", (d.width + l.width + 30, target_h + bar + 20), (247, 246, 243))
    canvas.paste(d, (0, bar))
    canvas.paste(l, (d.width + 30, bar))
    draw = ImageDraw.Draw(canvas)
    f = font(22)
    draw.text((10, 12), dl, fill=(30, 30, 30), font=f)
    draw.text((d.width + 40, 12), ll, fill=(30, 30, 30), font=f)
    draw.line([(d.width + 15, bar), (d.width + 15, target_h + bar)], fill=(180, 176, 168), width=2)
    outp = os.path.join(OUT, f"v18-live-{name}.png")
    canvas.save(outp, optimize=True)
    report.append({"name": name, "out": os.path.relpath(outp, ROOT), "design_h": Image.open(dpath).height,
                   "live_h": Image.open(lpath).height,
                   "height_ratio": round(Image.open(lpath).height / Image.open(dpath).height, 3)})

json.dump(report, open(os.path.join(ROOT, "temp", "v18_live_compare.json"), "w"), indent=1)
print(json.dumps(report, indent=1))

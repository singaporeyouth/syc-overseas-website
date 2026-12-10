"""V18.4 before/after comparison sheets for the eight public pages (desktop + mobile)."""
import json
import os
from PIL import Image, ImageDraw, ImageFont, ImageChops

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BEFORE = os.path.join(ROOT, "output", "v184-before")
AFTER = os.path.join(ROOT, "output", "v184-after")
OUT = os.path.join(ROOT, "output", "v184-compare")
os.makedirs(OUT, exist_ok=True)

PAGES = [
    ("home", "Home", "/"),
    ("about", "About", "/about/"),
    ("network", "Network", "/network/"),
    ("people", "Country Teams", "/people/"),
    ("impact", "Our Work", "/impact/"),
    ("ai", "Youth & AI", "/ai/"),
    ("partnerships", "Partnerships", "/partnerships/"),
    ("contact", "Contact", "/contact/"),
]


def font(size):
    for p in ("/System/Library/Fonts/Supplemental/Arial.ttf", "/System/Library/Fonts/Helvetica.ttc"):
        if os.path.exists(p):
            try:
                return ImageFont.truetype(p, size)
            except Exception:
                pass
    return ImageFont.load_default()


def fit_h(path, h):
    im = Image.open(path).convert("RGB")
    return im.resize((max(1, int(im.width * h / im.height)), h), Image.LANCZOS)


def sheet(kind, height):
    report = []
    panels = []
    for key, label, route in PAGES:
        b = os.path.join(BEFORE, f"{kind}-{key}.png")
        a = os.path.join(AFTER, f"{kind}-{key}.png")
        if not (os.path.exists(b) and os.path.exists(a)):
            continue
        ib, ia = fit_h(b, height), fit_h(a, height)
        # pixel difference ratio on a common size
        w = min(ib.width, ia.width)
        cb, ca = ib.crop((0, 0, w, height)), ia.crop((0, 0, w, height))
        diff = ImageChops.difference(cb, ca)
        bbox = diff.getbbox()
        changed = 0
        if bbox:
            gray = diff.convert("L").point(lambda v: 255 if v > 18 else 0)
            changed = sum(gray.histogram()[255:]) / float(w * height)
        report.append({
            "page": label, "route": route, "before": os.path.relpath(b, ROOT), "after": os.path.relpath(a, ROOT),
            "before_size": list(Image.open(b).size), "after_size": list(Image.open(a).size),
            "height_delta": Image.open(a).height - Image.open(b).height,
            "changed_ratio": round(changed, 4),
        })
        panels.append((label, route, ib, ia))

    pad, top, gap = 24, 74, 28
    width = max(p[2].width + p[3].width + gap for p in panels) + pad * 2
    total_h = top + sum(p[2].height + 58 for p in panels) + gap * len(panels) + pad
    canvas = Image.new("RGB", (width, total_h), "#f3f5f9")
    d = ImageDraw.Draw(canvas)
    f_title, f_pg, f_tag = font(30), font(24), font(19)
    d.text((pad, 20), f"SYC V18.4 before / after — {kind} view", fill="#0b214e", font=f_title)
    y = top
    for label, route, ib, ia in panels:
        d.text((pad, y), f"{label}  {route}", fill="#0b214e", font=f_pg)
        d.text((pad, y + 32), "BEFORE (V18.3 live)", fill="#8a4b16", font=f_tag)
        d.text((pad + ib.width + gap, y + 32), "AFTER (V18.4 live)", fill="#14532d", font=f_tag)
        canvas.paste(ib, (pad, y + 58))
        canvas.paste(ia, (pad + ib.width + gap, y + 58))
        d.rectangle([pad - 1, y + 57, pad + ib.width, y + 58 + ib.height], outline="#c7cfdd")
        d.rectangle([pad + ib.width + gap - 1, y + 57, pad + ib.width + gap + ia.width, y + 58 + ia.height], outline="#c7cfdd")
        y += ib.height + 58 + gap
    path = os.path.join(OUT, f"V18.4_{kind}_before_after.png")
    canvas.save(path, optimize=True)
    return path, report


out = {}
d_path, d_rep = sheet("desktop", 900)
m_path, m_rep = sheet("mobile", 760)
out["desktop_sheet"] = os.path.relpath(d_path, ROOT)
out["mobile_sheet"] = os.path.relpath(m_path, ROOT)
out["pages"] = d_rep
json.dump(out, open(os.path.join(OUT, "compare.json"), "w"), indent=1)
print(json.dumps(out, indent=1))

"""Overview contact sheets for the live V18 delivery (8 pages desktop/mobile + design compare)."""
import os
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LIVE = os.path.join(ROOT, "screenshots", "v18-live")
OUT = os.path.join(LIVE, "overview")
os.makedirs(OUT, exist_ok=True)

PAGES = [("home", "Home"), ("about", "About SYC"), ("network", "Global Network"), ("people", "Country Teams"),
         ("impact", "Our Work"), ("ai", "Youth & AI"), ("partnerships", "Partnerships"), ("contact", "Contact")]


def font(size):
    for p in ("/System/Library/Fonts/Supplemental/Arial.ttf", "/System/Library/Fonts/Helvetica.ttc"):
        if os.path.exists(p):
            try:
                return ImageFont.truetype(p, size)
            except Exception:
                pass
    return ImageFont.load_default()


def sheet(kind, cols, thumb_w, label_h=34, pad=18):
    tiles = []
    for key, title in PAGES:
        path = os.path.join(LIVE, kind, f"v18-{key}-{kind}.png")
        if not os.path.exists(path):
            continue
        im = Image.open(path).convert("RGB")
        ratio = thumb_w / im.width
        tiles.append((title, im.resize((thumb_w, max(1, int(im.height * ratio))), Image.LANCZOS)))
    if not tiles:
        return None
    col_h = [0] * cols
    rows = (len(tiles) + cols - 1) // cols
    row_heights = []
    for r in range(rows):
        row = tiles[r * cols:(r + 1) * cols]
        row_heights.append(max(t[1].height for t in row) + label_h)
    width = cols * thumb_w + (cols + 1) * pad
    height = sum(row_heights) + (rows + 1) * pad
    canvas = Image.new("RGB", (width, height), (244, 243, 240))
    draw = ImageDraw.Draw(canvas)
    f = font(20)
    y = pad
    for r, rh in enumerate(row_heights):
        x = pad
        for title, im in tiles[r * cols:(r + 1) * cols]:
            draw.text((x + 2, y + 6), title, fill=(28, 28, 30), font=f)
            canvas.paste(im, (x, y + label_h))
            draw.rectangle([x, y + label_h, x + im.width - 1, y + label_h + im.height - 1], outline=(205, 200, 192))
            x += thumb_w + pad
        y += rh + pad
    out = os.path.join(OUT, f"v18-live-{kind}-all-pages.png")
    canvas.save(out, optimize=True)
    return out


d = sheet("desktop", 4, 620)
m = sheet("mobile", 8, 230)
print(d)
print(m)

# design comparison contact sheet: home desktop vs approved design + 8 desktop design pairs scaled
pairs = [("Home · Approved design vs Live", "v18-live-home-desktop-vs-approved.png"),
         ("Home · V18 design vs Live", "v18-live-home-desktop-vs-design.png"),
         ("Home mobile · V18 design vs Live", "v18-live-home-mobile-vs-design.png")]
tiles = []
for title, name in pairs:
    p = os.path.join(LIVE, "compare", name)
    if not os.path.exists(p):
        continue
    im = Image.open(p).convert("RGB")
    w = 1600
    tiles.append((title, im.resize((w, max(1, int(im.height * w / im.width))), Image.LANCZOS)))
if tiles:
    label_h = 36
    height = sum(t[1].height + label_h + 14 for t in tiles) + 14
    canvas = Image.new("RGB", (1600 + 28, height), (244, 243, 240))
    draw = ImageDraw.Draw(canvas)
    f = font(22)
    y = 14
    for title, im in tiles:
        draw.text((16, y + 6), title, fill=(28, 28, 30), font=f)
        canvas.paste(im, (14, y + label_h))
        y += im.height + label_h + 14
    out = os.path.join(OUT, "v18-live-home-design-compare-sheet.png")
    canvas.save(out, optimize=True)
    print(out)

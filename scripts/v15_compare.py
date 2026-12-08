"""Build V14 vs V15 before/after comparison sheets (desktop + mobile) per page."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[1]
BEFORE = ROOT / 'screenshots' / 'v14-local'
AFTER = ROOT / 'screenshots' / 'v15-final'
OUT = ROOT / 'screenshots' / 'v15-compare'
OUT.mkdir(parents=True, exist_ok=True)

PAGES = ['home', 'about', 'network', 'teams', 'ai', 'work', 'partners', 'contact']
NAMES = {
    'home': 'Home 首页',
    'about': 'About 关于',
    'network': 'Network 全球网络',
    'teams': 'Country Teams 国家团队',
    'ai': 'Youth & AI',
    'work': 'Our Work 工作',
    'partners': 'Partnerships 合作',
    'contact': 'Contact 联系',
}

DEVICES = {'desktop': ('desktop.png', '1440'), 'mobile': ('mobile.png', '390')}

FONT = '/System/Library/Fonts/Supplemental/Arial.ttf'
try:
    TITLE = ImageFont.truetype(FONT, 30)
    LABEL = ImageFont.truetype(FONT, 26)
except OSError:
    TITLE = LABEL = ImageFont.load_default()

COL_W = 720
CROP_H = 2600
PAD = 24
HEADER = 76
LABEL_H = 46


def load(path: Path) -> Image.Image:
    return Image.open(path).convert('RGB')


def fit(img: Image.Image, width: int, max_h: int) -> Image.Image:
    """Scale to width, crop to the first max_h pixels (top of page)."""
    ratio = width / img.width
    h = int(img.height * ratio)
    scaled = img.resize((width, h), Image.LANCZOS)
    return scaled.crop((0, 0, width, min(h, max_h)))


def sheet(page: str, device: str) -> dict:
    suffix, _ = DEVICES[device]
    before_path = BEFORE / f'{page}-en-1440-full.png' if device == 'desktop' else BEFORE / f'{page}-en-390-full.png'
    if page in ('teams',) :
        before_path = BEFORE / ('people-en-1440-full.png' if device == 'desktop' else 'people-en-390-full.png')
    after_path = AFTER / f'{page}-{suffix}'
    b_raw, a_raw = load(before_path), load(after_path)
    b, a = fit(b_raw, COL_W, CROP_H), fit(a_raw, COL_W, CROP_H)

    width = COL_W * 2 + PAD * 3
    height = HEADER + LABEL_H + max(b.height, a.height) + PAD
    canvas = Image.new('RGB', (width, height), 'white')
    draw = ImageDraw.Draw(canvas)
    draw.text((PAD, PAD), f'{NAMES[page]} — V14 → V15 ({device})', font=TITLE, fill='#10283D')

    for col, (img, label) in enumerate(((b, 'BEFORE · V14'), (a, 'AFTER · V15'))):
        x = PAD + col * (COL_W + PAD)
        y = HEADER
        draw.text((x, y), label, font=LABEL, fill='#204E82')
        canvas.paste(img, (x, y + LABEL_H))
        draw.rectangle([x - 1, y + LABEL_H - 1, x + COL_W, y + LABEL_H + img.height], outline='#DDE5EE')

    out = OUT / f'{page}-{device}-compare.png'
    canvas.save(out, optimize=True)
    return {
        'page': page,
        'device': device,
        'before': str(before_path.relative_to(ROOT)),
        'after': str(after_path.relative_to(ROOT)),
        'before_size': f'{b_raw.width}x{b_raw.height}',
        'after_size': f'{a_raw.width}x{a_raw.height}',
        'out': str(out.relative_to(ROOT)),
    }


rows = []
for page in PAGES:
    for device in DEVICES:
        rows.append(sheet(page, device))

for row in rows:
    print(f"{row['page']:<9} {row['device']:<8} {row['before_size']:>11} -> {row['after_size']:<11} {row['out']}")
print(f'{len(rows)} comparison sheets -> {OUT}')

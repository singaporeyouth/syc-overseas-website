import re

p = 'src/components/v9/Sections.astro'
s = open(p).read()
orig = s

helper = """
/**
 * V12.1 responsive photography.
 * Each photograph ships at 800w / 1200w / 1600w so phones never download the
 * 1600w original. imgSet builds the src set; width/height keep the layout box
 * stable before the file decodes.
 */
const imgSet = (file: string) => {
  const base = String(file).replace(/\\.jpe?g$/i, '');
  return `/assets/v11/${base}-800.jpg 800w, /assets/v11/${base}-1200.jpg 1200w, /assets/v11/${file} 1600w`;
};
const IMG_SIZES = '(max-width: 700px) 92vw, (max-width: 1100px) 48vw, 620px';
"""

anchor = "const esc = (value: unknown) => String(value ?? '');\n"
assert anchor in s
s = s.replace(anchor, anchor + helper, 1)

pattern = re.compile(r'src=\{`/assets/v11/\$\{([^}]+)\}`\}\n(\s*)alt=(\{[^}]*\}|"[^"]*")')


def repl(m):
    expr, indent, alt = m.group(1), m.group(2), m.group(3)
    return (
        'src={`/assets/v11/${%s}`}\n' % expr
        + indent + 'srcset={imgSet(%s)}\n' % expr
        + indent + 'sizes="' + '(max-width: 700px) 92vw, (max-width: 1100px) 48vw, 620px"' + '"\n'
        + indent + 'width="1600"\n'
        + indent + 'height="1000"\n'
        + indent + 'alt=' + alt
    )


s, n = pattern.subn(repl, s)
print('srcset applied:', n)

old_aria = """                  aria-label={
                    lang === 'zh'
                      ? '以青年为中心的六大AI方向'
                      : 'Youth at the centre of six AI priorities'
                  }"""
new_aria = """                  aria-label={
                    section.ariaLabel ||
                    (lang === 'zh'
                      ? '以青年为中心的六大AI方向'
                      : 'Youth at the centre of six AI priorities')
                  }"""
if old_aria in s:
    s = s.replace(old_aria, new_aria, 1)
    print('aria patched')
else:
    print('aria NOT patched')

assert s != orig
open(p, 'w').write(s)
print('written')

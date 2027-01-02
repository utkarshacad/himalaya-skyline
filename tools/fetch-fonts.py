#!/usr/bin/env python3
"""Fetch the app's web fonts from Google Fonts once and self-host them (assets/fonts/, css/fonts.css).

Keeps only the scripts the app writes in (Latin, plus Devanagari for Rozha One) and merges weights that Google
serves as one variable file. Run it again only to add or change a family: edit FAMILIES, then
    python3 tools/fetch-fonts.py
"""
import hashlib, os, re, urllib.request, collections

FAMILIES = ('Forum&family=Pinyon+Script&family=JetBrains+Mono:wght@400;500&family=Cinzel:wght@500;700'
            '&family=Rozha+One&family=IM+Fell+English:ital@1'
            '&family=Cormorant+Garamond:ital,wght@0,400;0,500;0,600;1,400;1,500;1,600')
KEEP = {'latin', 'devanagari'}
UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36'
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'assets', 'fonts')


def get(url):
    return urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': UA})).read()


# A large file whose rare letters are never used is cut down further (needs: pip install fonttools brotli)
TRIM = {'im-fell-english-italic.woff2': 'U+0020-007E,U+00B0,U+00B7,U+00C9,U+00E0-00E2,U+00E7-00EA,U+00F1,U+00F6,U+00FC,U+2013,U+2014,U+2018,U+2019,U+201C,U+201D,U+2026'}


def main():
    css = get('https://fonts.googleapis.com/css2?family=' + FAMILIES + '&display=swap').decode()
    groups = collections.OrderedDict()
    for sub, block in re.findall(r'/\* ([a-z-]+) \*/\s*(@font-face \{.*?\})', css, re.S):
        if sub not in KEEP:
            continue
        fam = re.search(r"font-family: '([^']+)'", block).group(1)
        style = re.search(r'font-style: (\w+)', block).group(1)
        weight = [int(w) for w in re.search(r'font-weight: ([\d ]+);', block).group(1).split()]
        url = re.search(r'url\((https://[^)]+)\)', block).group(1)
        rng = re.search(r'unicode-range: ([^;]+);', block).group(1)
        data = get(url)
        key = (fam, style, sub, hashlib.md5(data).hexdigest())     # one variable file can serve several weights
        g = groups.setdefault(key, {'data': data, 'w': [], 'range': rng})
        g['w'] += weight
    os.makedirs(OUT, exist_ok=True)
    lines = ['/* Self-hosted fonts (18 Dec 2026, Exploded View study): the same families Google Fonts served, trimmed to the',
             ' * scripts the app writes in (Latin, plus Devanagari for Rozha One), no third-party request. Browsers fetch a file',
             ' * only when text on screen uses it.',
             ' * Built by tools/fetch-fonts.py. Licences: SIL Open Font License 1.1 (all families); see assets/fonts/LICENSE.md. */']
    for (fam, style, sub, _), g in groups.items():
        lo, hi = min(g['w']), max(g['w'])
        name = fam.lower().replace(' ', '-') + ('-italic' if style == 'italic' else '') + ('-deva' if sub == 'devanagari' else '') + '.woff2'
        with open(os.path.join(OUT, name), 'wb') as f:
            f.write(g['data'])
        if name in TRIM:
            from fontTools import subset
            subset.main([f.name, '--unicodes=' + TRIM[name], '--no-hinting', '--flavor=woff2', '--layout-features=kern,liga', '--output-file=' + f.name])
            g['range'] = TRIM[name]
        wr = str(lo) if lo == hi else f'{lo} {hi}'
        lines.append(f"@font-face {{ font-family: '{fam}'; font-style: {style}; font-weight: {wr}; font-display: swap; "
                     f"src: url(../assets/fonts/{name}) format('woff2'); unicode-range: {g['range']}; }}")
    with open(os.path.join(ROOT, 'css', 'fonts.css'), 'w') as f:
        f.write('\n'.join(lines) + '\n')
    print(len(groups), 'font files written to', OUT)


if __name__ == '__main__':
    main()

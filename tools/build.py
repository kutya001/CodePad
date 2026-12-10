#!/usr/bin/env python3
"""Собирает однофайловую версию dist/CodePad.html из index.html.

Локальные <link rel="stylesheet" href="css/..."> и <script src="js/..."> встраиваются
внутрь страницы. Библиотеки с CDN (Monaco, marked и др.) остаются ссылками.
Запуск: python3 tools/build.py
"""
import pathlib
import re
import sys

root = pathlib.Path(__file__).resolve().parent.parent
html = (root / 'index.html').read_text(encoding='utf-8')
counts = {'css': 0, 'js': 0}


def inline_css(m):
    href = m.group(1)
    css = (root / href).read_text(encoding='utf-8')
    counts['css'] += 1
    css = re.sub(r'</style', r'<\\/style', css, flags=re.I)
    return f'<style data-src="{href}">\n{css}\n</style>'


def inline_js(m):
    src = m.group(1)
    js = (root / src).read_text(encoding='utf-8')
    # внутри <script> нельзя встречаться «</script» и «<!--» — экранируем (в строках JS это те же символы)
    js = re.sub(r'</script', r'<\\/script', js, flags=re.I).replace('<!--', '<\\x21--')
    counts['js'] += 1
    return f'<script data-src="{src}">\n{js}\n</script>'


out = re.sub(r'<link rel="stylesheet" href="(css/[^"]+)">', inline_css, html)
out = re.sub(r'<script src="(js/[^"]+)"></script>', inline_js, out)

left = re.findall(r'<link rel="stylesheet" href="((?:css)/[^"]+)">|<script src="(js/[^"]+)"></script>', html)
left = [a or b for a, b in left if (a and f'data-src="{a}"' not in out) or (b and f'data-src="{b}"' not in out)]
if left:
    sys.exit('Не встроены файлы: ' + ', '.join(left))

target = root / 'dist' / 'CodePad.html'
target.parent.mkdir(exist_ok=True)
target.write_text(out, encoding='utf-8')
print(f'{target.relative_to(root)} — {len(out.encode("utf-8")) // 1024} КБ, CSS: {counts["css"]}, JS: {counts["js"]}')

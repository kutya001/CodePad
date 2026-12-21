#!/usr/bin/env python3
"""Рисует значки приложения для установки (PWA) в папку icons/.
Запуск: python3 tools/icons.py   (нужен Pillow: pip install pillow)
Значок тот же, что в index.html: синий скруглённый квадрат и </>."""
import pathlib
from PIL import Image, ImageDraw

root = pathlib.Path(__file__).resolve().parent.parent
out = root / 'icons'
out.mkdir(exist_ok=True)
ACCENT = (79, 140, 255, 255)
WHITE = (255, 255, 255, 255)


def draw(size, maskable=False):
    k = 4  # рисуем крупнее и уменьшаем — сглаженные края
    S = size * k
    img = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    if maskable:
        d.rectangle([0, 0, S, S], fill=ACCENT)   # «безопасная зона» — значок во внутренних 80 %
        scale, off = S * 0.62 / 32, S * 0.19
    else:
        d.rounded_rectangle([S / 32, S / 32, S * 31 / 32, S * 31 / 32], radius=S * 8 / 32, fill=ACCENT)
        scale, off = S / 32, 0
    p = lambda x, y: (off + x * scale, off + y * scale)
    w = max(1, round(2.6 * scale))
    for pts in ([(12.5, 10.5), (7.5, 16), (12.5, 21.5)], [(19.5, 10.5), (24.5, 16), (19.5, 21.5)]):
        d.line([p(*a) for a in pts], fill=WHITE, width=w, joint='curve')
        for a in (pts[0], pts[2]):
            cx, cy = p(*a); r = w / 2
            d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=WHITE)
    return img.resize((size, size), Image.LANCZOS)


for name, size, mask in [('icon-192.png', 192, False), ('icon-512.png', 512, False), ('maskable-512.png', 512, True), ('apple-touch-icon.png', 180, True)]:
    draw(size, mask).save(out / name, optimize=True)
    print('icons/' + name)
(out / 'icon.svg').write_text("""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect x="1" y="1" width="30" height="30" rx="8" fill="#4f8cff"/><path d="M12.5 10.5 7.5 16l5 5.5M19.5 10.5l5 5.5-5 5.5" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>
""", encoding='utf-8')
print('icons/icon.svg')

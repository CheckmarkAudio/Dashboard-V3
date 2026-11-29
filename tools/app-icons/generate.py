#!/usr/bin/env python3
"""Generate Checkmark Workspace app icons from the official Checkmark Audio logo.

Source art: tools/app-icons/source/*.png are the official transparent logo exports
(gold gradient / black / white), tightly cropped and scaled to 1024px. The logo
geometry is never redrawn or recolored; it is only scaled and centered on a solid
brand background.

Usage: python3 tools/app-icons/generate.py [--option black-gold|gold-black|cream-black] [--out public]
Requires Pillow.
"""
import argparse
from pathlib import Path
from PIL import Image

HERE = Path(__file__).parent
OPTIONS = {
    # name: (background RGB, logo variant, label)
    'black-gold': ((11, 11, 16), 'gold', 'Studio black + gold logo (matches checkmarkaudio.com)'),
    'gold-black': ((212, 160, 72), 'black', 'Brand gold + black logo'),
    'cream-black': ((252, 250, 245), 'black', 'Portal cream + black logo'),
}

def render(size, bg, logo_name, fill):
    """Solid, fully opaque square; logo height = fill * size, centered."""
    logo = Image.open(HERE / 'source' / f'checkmark-audio-logo-{logo_name}.png').convert('RGBA')
    h = round(size * fill); w = round(logo.width * h / logo.height)
    logo = logo.resize((w, h), Image.LANCZOS)
    canvas = Image.new('RGB', (size, size), bg)
    canvas.paste(logo, ((size - w) // 2, (size - h) // 2), logo)
    return canvas

def build(option):
    bg, logo, _ = OPTIONS[option]
    return {
        # iOS fills transparency with black and rounds corners itself: opaque, ~16% padding each side.
        'apple-touch-icon.png': render(180, bg, logo, 0.66),
        'app-icon-192.png': render(192, bg, logo, 0.70),
        'app-icon-512.png': render(512, bg, logo, 0.70),
        # Maskable: keep the mark inside the 80% safe-zone circle (half-diagonal of the mark <= 0.4 * size; measured ~0.38 at 0.72).
        'maskable-icon-512.png': render(512, bg, logo, 0.72),
        # Favicons are tiny: less padding so the mark stays legible.
        'favicon-32.png': render(32, bg, logo, 0.90),
        'favicon-48.png': render(48, bg, logo, 0.90),
        'favicon-64.png': render(64, bg, logo, 0.90),
    }

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--option', default='black-gold', choices=OPTIONS)
    ap.add_argument('--out', default='public')
    args = ap.parse_args()
    out = Path(args.out)
    (out / 'icons').mkdir(parents=True, exist_ok=True)
    icons = build(args.option)
    for name, image in icons.items():
        image.save(out / 'icons' / name, optimize=True)
    icons['favicon-64.png'].save(out / 'favicon.ico', sizes=[(16, 16), (32, 32), (48, 48), (64, 64)])
    print(f'wrote {len(icons)} icons + favicon.ico to {out} ({args.option}: {OPTIONS[args.option][2]})')

if __name__ == '__main__':
    main()

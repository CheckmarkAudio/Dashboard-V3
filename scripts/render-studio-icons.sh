#!/bin/sh
# Pass the original transparent CM - LOGO GOLD.png as argument 1 (requires librsvg).
set -eu
cd "$(dirname "$0")/.."
tile=$(mktemp)
trap 'rm -f "$tile"' EXIT
{
  cat <<'SVG'
<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 128 128">
  <defs><linearGradient id="ink" x2=".4" y2="1"><stop stop-color="#242429"/><stop offset="1" stop-color="#101013"/></linearGradient></defs>
  <rect width="128" height="128" rx="28" fill="url(#ink)"/>
  <rect x="1.5" y="1.5" width="125" height="125" rx="27" fill="none" stroke="#ffdf92" stroke-opacity=".36" stroke-width="3"/>
SVG
  printf '<image x="13" y="13" width="102" height="102" xlink:href="data:image/png;base64,'
  base64 < "$1" | tr -d '\n'
  printf '"/></svg>'
} > "$tile"
for size in 180 192 512; do
  rsvg-convert -w "$size" -h "$size" "$tile" -o "public/icons/studio-$size.png"
done
rsvg-convert -w 1024 -h 1024 "$tile" -o desktop/assets/icon.png
rsvg-convert -w 512 -h 512 --background-color '#151517' "$tile" -o public/icons/studio-maskable.png

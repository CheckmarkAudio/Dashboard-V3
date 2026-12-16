#!/bin/sh
# Render transparent launcher assets from the original headset paths using librsvg.
set -eu
cd "$(dirname "$0")/.."
style=$(mktemp)
trap 'rm -f "$style"' EXIT
printf 'path {fill: #e7cda1} path[style] {stroke: #e7cda1 !important}' > "$style"
render() {
  offset=$(( ($1 - $2) / 2 ))
  rsvg-convert --stylesheet "$style" --page-width "$1" --page-height "$1" \
    --left "$offset" --top "$offset" -w "$2" -h "$2" public/icons/headset.svg -o "$3"
}
render 192 174 public/icons/studio-192.png
render 512 464 public/icons/studio-512.png
render 512 380 public/icons/studio-maskable.png
render 1024 920 desktop/assets/icon.png
# Use the original solid black artwork for the static touch icon.
rsvg-convert --page-width 180 --page-height 180 --left 18 --top 18 -w 144 -h 144 public/icons/headset.svg -o public/icons/studio-180.png

# Project card clip art

Gold line-art on a dark plate, matching the checkmarkaudio.com clip art (gold `#B8904F` outline, black fills).

Copied from the live site / website repo (CheckmarkAudio/CheckmarkAudio.com):
- mic.png          <- MEDIA/ARTWORK/live-recording-microphone-stand-gold.png
- headphones.png   <- MEDIA/IMAGES/BY_PAGE/team/clipart/logo-headphones.png
- piano.png        <- MEDIA/IMAGES/BY_PAGE/team/clipart/grand-piano.png
- guitar-amp.png   <- MEDIA/ARTWORK/live-recording-guitar-amplifier.png
- cd.png           <- MEDIA/ARTWORK/mastering-compact-disc-gold.png
- patchbay.png     <- MEDIA/ARTWORK/not-found-patchbay-cable-gold.png
- fader-rack.png   <- MEDIA/ARTWORK/mixing-fader-rack-black-gold.png
- vu-rack.png      <- MEDIA/IMAGES/BY_PAGE/team/clipart/rack-unit-vu-meters.png
(cropped to content and downscaled to <=640px; otherwise unmodified)

Drawn to match that style (simple geometric SVG, gold 6px stroke, rounded caps, black fills):
- brainstorm.png (light bulb), website.png (browser window), app.png (phone with check),
  checklist.png (clipboard), calendar.png (calendar)

## Light and dark variants

Each catalog image has two transparent PNGs, switched by `html[data-theme]` with no layout shift:

- `{name}.png` — gold ink (`#B8904F`) for dark mode, on the dark plate
- `{name}-light.png` — warm brown ink (`#8A5A24`, near the light-mode `--workspace-accent` / gold-dim text) for light mode (the primary theme), on a cream plate that matches the cards (`#fcfaf5` to `#f4efe4`). No green.

All 13 light images are normalized to a 640×640 canvas, the same padding, and a consistent clean stroke weight so they read the same at phone card size.

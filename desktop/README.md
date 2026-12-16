# Checkmark Workspace desktop

Author: Codex / OpenAI; GPT-6
Date: 2026-12-10
Task: Real Mac and Windows file downloads behind the website button.

This small Electron app opens https://cm-audio.vercel.app in its own window. It contains no credentials, private workspace data, or copied website bundle. Sign-in uses a persistent local browser profile. Website releases use the existing idle-aware updater, so project and interface updates do not require reinstalling this shell. Electron/runtime upgrades require a new desktop package; no native binary auto-updater is configured.

## Desktop companions in 1.1.0

On first launch, click **Comet**, **Nova** or **Fuzz** to add a companion, or choose **Not now**. The app remembers the choice on this computer. Use **View → Choose companion** to reopen the picker or **View → Show companion** to toggle visibility.

- Click the floating head to restore Workspace. If the window has been closed, the companion reopens it at My tasks.
- Drag to reposition. Right-click and select **Switch companion** to change faces in place. The menu also offers My tasks, size, gentle motion, hide and quit. Quitting Workspace also closes the companion.
- The companion runs in a separate sandboxed local window. Its headphones are artwork and it does not use a microphone. The app profile's `companion.json` stores the choice, position, size and motion setting.

Run `npm test` and `npm run preview:companions` from this directory. The preview uses a fresh temporary profile and a local sample page for Workspace. It is excluded from installers. Check a single click, drag, both switching controls and the show/hide toggle. Verify the prompt stays dismissed after relaunching an installed test build with the same profile.

## Workspace branding

The header uses the same three SVG files as the native picker. A sandboxed, read-only preload reports just the visible companion name to the production main frame on load and on changes. The site cannot send commands back or access preferences. When no pet is active or a previous build is installed, the header offers a local icon choice. The floating pet is still controlled from View → Choose companion.

The new desktop icon and automatic mirroring ship with the next desktop build. Assign a fresh release version before packaging. Never replace the published 1.1.0 artifacts.

## Build

Run `npm ci` in this directory, then `npm run build:mac` or `npm run build:win`. Outputs go into ignored `release/`. Mac produces a universal DMG for Apple silicon and Intel. Windows produces an x64 NSIS installer. Dependency versions are locked.

The Mac package currently has a local ad-hoc signature, not an Apple Developer ID signature or notarization. Windows is not publisher-signed. Operating systems may warn or block first launch. Public distribution without those warnings requires publisher certificates and Apple notarization. Never disable OS security checks in an installer or suggest removing quarantine metadata.

## Runtime boundary

Remote content runs with node integration disabled, context isolation, Chromium sandboxing, web security and no privileged preload bridge. Workspace navigation stays on the exact production origin. External HTTPS links open in the default browser. Privileged URL schemes and webviews are blocked. Clipboard writes are permitted only for the workspace origin; clipboard reads and device permission requests are denied. No installation control appears inside the wrapper.

## Release

The website’s Mac button uses `/download/mac`, a temporary redirect in `vercel.json` to the universal DMG in `desktop-v1.1.0`. Windows remains on `desktop-v1.0.1`. For a Mac release, verify the installer against SHA256SUMS, publish it, update the redirect and version label in InstallApp.tsx, then check the production download hash. Keep binaries out of Git and the website bundle.

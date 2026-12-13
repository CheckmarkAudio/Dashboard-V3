# Checkmark Workspace desktop

Author: Codex / OpenAI; GPT-6
Date: 2026-12-10
Task: Real Mac and Windows file downloads behind the website button.

This small Electron app opens https://cm-audio.vercel.app in its own window. It contains no credentials, private workspace data, or copied website bundle. Sign-in uses a persistent local browser profile. Website releases use the existing idle-aware updater, so project and interface updates do not require reinstalling this shell. Electron/runtime upgrades require a new desktop package; no native binary auto-updater is configured.

## Build

Run `npm ci` in this directory, then `npm run build:mac` or `npm run build:win`. Outputs go into ignored `release/`. Mac produces a universal DMG for Apple silicon and Intel. Windows produces an x64 NSIS installer. Dependency versions are locked.

The Mac package currently has a local ad-hoc signature, not an Apple Developer ID signature or notarization. Windows is not publisher-signed. Operating systems may warn or block first launch. Public distribution without those warnings requires publisher certificates and Apple notarization. Never disable OS security checks in an installer or suggest removing quarantine metadata.

## Runtime boundary

Remote content runs with node integration disabled, context isolation, Chromium sandboxing, web security and no privileged preload bridge. Workspace navigation stays on the exact production origin. External HTTPS links open in the default browser. Privileged URL schemes and webviews are blocked. Clipboard writes are permitted only for the workspace origin; clipboard reads and device permission requests are denied. No installation control appears inside the wrapper.

## Release

Publish the DMG and EXE plus SHA256SUMS to the public `desktop-v1.0.1` GitHub release. `InstallApp.tsx` links to those exact assets. Keep packages out of git and out of the website bundle. Before publishing a new version, update both URLs, verify package hashes, and run the website build/release guard and desktop navigation tests.

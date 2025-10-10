# deepl-pinyin — DeepL Pinyin Overlay

![Manifest Version](https://img.shields.io/badge/Chrome%20Extension-MV3-informational) ![Status](https://img.shields.io/badge/status-WIP-yellow)

A work‑in‑progress Chrome extension that overlays **pinyin** on Chinese text in DeepL (and maybe other pages eventually). This repo currently includes a ready‑to‑load build for quick testing.

> **Status:** WIP. APIs and selectors may change while iterating.

**Keyboard Shortcuts**
Use these while viewing DeepL to tweak the pinyin overlay in real time:

Action	Shortcut	Effect
Nudge overlay up	Alt + ↑	Decrease vertical lift by 2px (moves overlay up)
Nudge overlay down	Alt + ↓	Increase vertical lift by 2px (moves overlay down)
Increase pinyin size	Alt + = (or Alt + +)	Increase scale by 0.05 (min clamp 0.4)
Decrease pinyin size	Alt + -	Decrease scale by 0.05 (min clamp 0.4)

**Notes**
“+” usually requires Shift on US keyboards; Alt + = also works so you don’t need Shift.
Changes persist via localStorage:
Vertical lift: localStorage.setItem('dpLiftPx', String(value))
Font scale: localStorage.setItem('dpScale', String(value))
Defaults (if unset): lift ≈ -14px, scale 1.0.
**Reset to defaults**
Open DevTools Console on the page and run:
localStorage.removeItem('dpLiftPx');
localStorage.removeItem('dpScale');
location.reload();

## Quick Start (Unpacked Install)

1. Download this repository (Code ▸ **Download ZIP**) or clone it.
2. Open **Chrome** (or Chromium/Edge) and visit `chrome://extensions`.
3. Turn on **Developer mode** (top‑right).
4. Click **Load unpacked** and select the `./deepl-pinyin/dist` folder.
5. Navigate to DeepL and test.

## Project Layout

```
./
deepl-pinyin/
deepl-pinyin/dist/
    └─ content.js
    └─ manifest.json
```
__

- **Manifest version:** 3
- **Extension version:** `0.1.0`
- **Permissions:** —

## Development

If you have the build setup locally:

```bash
npm i
your build command
# Output should go to ./deepl-pinyin/dist
```

If you’re not using Node, replace with your actual build command and output path.

### Hot reload tips
- Content scripts don’t auto‑reload. After rebuilding, toggle the extension off/on in `chrome://extensions` or click **Reload** on the extension card.
- For CSS/overlay tweaks, prefer minimal delta reloads and guard against `contenteditable` areas where possible.

## Known Issues / TODO

- Fine‑tune overlay positioning and avoid interfering with existing `<ruby>` elements.
- Handle DeepL’s dynamic DOM changes and virtualized content.
- Add options page for lift/padding (e.g., `localStorage.dpLiftPx`).
- Improve selectors and fallbacks for when the target container changes.

## License

MIT © Tyler Swist

# Card Studio

[![Release](https://img.shields.io/github/v/release/fentonmartin/open-card-studio?style=flat-square&color=111111)](https://github.com/fentonmartin/open-card-studio/releases)
[![License: MIT](https://img.shields.io/badge/license-MIT-111111?style=flat-square)](LICENSE)
[![CI](https://github.com/fentonmartin/open-card-studio/actions/workflows/ci.yml/badge.svg)](https://github.com/fentonmartin/open-card-studio/actions/workflows/ci.yml)
![Node](https://img.shields.io/badge/node-%3E%3D22.23.4-339933?style=flat-square&logo=node.js&logoColor=white)
![Astro](https://img.shields.io/badge/Astro-7-BC52EE?style=flat-square&logo=astro&logoColor=white)
[![Live](https://img.shields.io/badge/live-lab.fen.my.id%2Fcard--studio-111111?style=flat-square)](https://lab.fen.my.id/card-studio)

A simple tool designed for **browser (web) users**: design a QR name card, entirely on the device. No account, no tracking, no server.

**Live:** https://lab.fen.my.id/card-studio

![Card Studio](docs/screenshot.jpg)

Part of **open-\***, a collection of free, open source tools by Fenton Martin. Use, modify and share them under the [MIT License](LICENSE).

> Everything runs in your browser. The page loads nothing from other origins (CSP `connect-src 'self'`), and works offline after one visit.

## Features

- **Five templates** (horizontal 90 x 55 mm and vertical 55 x 90 mm), all fully editable.
- **One contact, two outputs.** Name, title, organization, phone, email and site are typed once; the printed text and the vCard QR are built from the same data. First and last name are separate fields, so they can use different fonts.
- **Visual editor.** Select, move, resize, rotate, snap, align, reorder, hide, lock, undo/redo, zoom and full screen.
- **Shapes, patterns, dividers and 58 open-source icons** (Lucide and Simple Icons), plus your own SVG or PNG upload. Every option is shown as a live preview.
- **Fonts per element.** Six open-source families bundled (Plus Jakarta Sans, Inter, Poppins, Playfair Display, Space Grotesk, Roboto Mono).
- **Flexible QR.** Built from the contact (vCard) or from a QR image exported by [QR Generator](https://lab.fen.my.id/qr-generator).
- **Export.** Print-ready PDF at trim + bleed (94 x 59 mm) via pdf-lib, PNG at 300 DPI, vector SVG, and print.
- **Saved cards.** Every design is saved automatically and can be reused or deleted, kept in this browser only.
- **Disclaimer on first use**, reopenable from the saved-cards section. Export, import and delete data as JSON.
- **Bilingual** Indonesian/English, installable PWA, fully offline.

## Quick start

```bash
git clone https://github.com/fentonmartin/open-card-studio.git
cd open-card-studio
npm install
npm run dev        # http://localhost:4321/card-studio/
```

| Command | What it does |
|---|---|
| `npm run dev` | Dev server with live reload (no service worker) |
| `npm test` | Unit checks: vCard payload, icon set, template rendering |
| `npm run build` | Astro build + postbuild (sitemap, service worker, `build.json`) → `dist/` |
| `npm run qa` | Static checks on `dist/`: links, ids, alt text, manifest, precache, branding |
| `npm run check` | `test` + `build` + `qa` |

Requires **Node 22.23.4+** (Astro 7).

## How it works

```
src/lib/card.ts        the card model (layers, spec, vCard binding, Bold Block template)
src/lib/cardRender.ts   a card side → one SVG document, geometry in millimetres
src/lib/templates.ts    the five built-in templates
src/lib/editor.ts       hit-testing, snapping, resize, element factories (pure)
src/lib/icons.ts        the bundled icon set (Lucide + Simple Icons), generated
src/lib/qr/             the QR engine (Project Nayuki, MIT), vCard payload, colour checks
src/scripts/app.ts      the UI: editor, saved cards, export/import, PDF/PNG/SVG/print
src/pages/              index, 404, offline
src/styles/             global.css is the shared chrome; app.css is this page
scripts/postbuild.mjs    base-path links, sitemap, service worker, build.json
scripts/gen-icons.mjs    regenerates src/lib/icons.ts from the Iconify API
public/.htaccess         clean URLs, CSP, caching, 404 for Apache/cPanel
public/vendor/           pdf-lib (MIT), loaded only to build the PDF
```

The preview and every export come from the same SVG geometry, so what you see is what you get. The app is served under `/card-studio`; `BASE` in `src/data/site.mjs` must match `base` in `astro.config.mjs`.

Printing: the PDF is 94 x 59 mm (90 x 55 mm trim plus a 2 mm bleed). Impose it 10-up on A4 with [Impose](https://lab.fen.my.id/impose) and print at 100 percent.

## Privacy

Everything is computed on the device, and no cookie, analytics or third-party script is used. Saved cards live in this browser's `localStorage` (`card-studio:v1:active`, `card-studio:v1:saved`, `card-studio:v1:ack`); the theme and language use `fen-theme` and `tools-lang`.

## Contributing

Contributions are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) first; AI coding agents should read [AGENTS.md](AGENTS.md).

## Security

To report a vulnerability, see [SECURITY.md](SECURITY.md). Please do not open a public issue for security problems.

## Credits

QR engine © [Project Nayuki](https://www.nayuki.io/page/qr-code-generator-library) (MIT); icons from [Lucide](https://lucide.dev) (ISC) and [Simple Icons](https://simpleicons.org) (CC0); fonts from [Fontsource](https://fontsource.org) (SIL OFL 1.1); PDF by [pdf-lib](https://github.com/Hopding/pdf-lib) (MIT). See [NOTICE.md](NOTICE.md).

## License

Released under the [MIT License](LICENSE). Copyright (c) 2026 Fenton Martin.

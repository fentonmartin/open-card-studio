# AGENTS.md

Guidance for AI coding agents and automated tools working in this repository. Human contributors can read it too.

## What this project is

Card Studio is a browser-based QR name card designer. You pick a template, fill in one contact, arrange the text and layout on a 90 x 55 mm (or 55 x 90 mm) card, and export a print-ready PDF, PNG or SVG. Everything runs locally in the browser.

## Commands

| Task | Command |
|------|---------|
| Unit checks | `npm test` |
| Build | `npm run build` |
| Static QA on `dist/` | `npm run qa` |
| All of the above | `npm run check` |
| Dev server | `npm run dev` |

`npm test` bundles the pure modules with esbuild and runs assertions; there is no test runner dependency.

## Constraints

- Astro static build, strict CSP, no server and no analytics.
- No network requests from the tool at runtime. The only third-party code is vendored and listed in [NOTICE.md](NOTICE.md); videos, images and fonts are self-hosted.
- Keep geometry and the model pure: `src/lib/card.ts`, `src/lib/cardRender.ts`, `src/lib/qr/*`. `src/scripts/app.ts` only wires the UI.
- SVG geometry is in millimetres; the same geometry drives the preview and the export, so what you see is what you get.
- The UI is bilingual; every visible string carries `data-id` and `data-en`.
- Bump `APP_VERSION`, `public/manifest.webmanifest` and the changelog together when the public contract changes.

## Before you change code

1. Read the model and renderer, and the matching tests.
2. Make the smallest change that solves the problem.
3. Add or update a test for the behaviour you change.
4. Run `npm run check` and make sure it passes.
5. If user-facing behaviour changes, update `README.md` and `CHANGELOG.md`.

## Do not

- Do not add tracking, telemetry, or remote calls.
- Do not add a dependency to save a few lines of code.
- Do not commit `dist/`, `node_modules/`, secrets or personal data.
- Do not change the licence.

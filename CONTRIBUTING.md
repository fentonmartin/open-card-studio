# Contributing

Thank you for helping improve this project. Contributions of all sizes are welcome: bug reports, documentation, tests, and code.

## Ground rules

- **English only** in code, comments, docs, and UI text. (The UI itself is bilingual Indonesian/English through `data-id` and `data-en` attributes.)
- **No network calls** from the tool, and no analytics or tracking. Anything offline-first must stay offline-first.
- **Keep the geometry pure.** Rendering lives in `src/lib/cardRender.ts` and the model in `src/lib/card.ts`; the UI in `src/scripts/app.ts` only wires them. Keep pure logic out of the DOM.
- **No dependency to save a few lines.** Only add a package when the platform cannot do the job (see [NOTICE.md](NOTICE.md) for what is already vendored).
- **Tests must pass** before you open a pull request.

## Getting started

```
git clone https://github.com/fentonmartin/open-card-studio.git
cd open-card-studio
npm install
npm test           # pure model, payload and renderer checks via esbuild
npm run dev        # http://localhost:4321/card-studio/
```

| Command | What it does |
|---|---|
| `npm run dev` | Dev server with live reload (no service worker) |
| `npm test` | Unit checks: vCard payload, icon set, template rendering |
| `npm run build` | Astro build + postbuild (sitemap, service worker, `build.json`) -> `dist/` |
| `npm run qa` | Static checks on `dist/`: links, ids, alt text, manifest, precache, branding |
| `npm run check` | `test` + `build` + `qa` |

Requires **Node 22.23.4+** (Astro 7).

## Workflow

1. Open an issue first for larger changes, so the approach can be agreed.
2. Create a branch from `master`.
3. Make the change and add or update tests.
4. Run `npm run check`.
5. Open a pull request. Describe what changed and why.

## Commit messages

Short, imperative English messages, for example `fix: keep the QR inside the safe area` or `docs: clarify print size`. Prefixes used so far: `feat`, `fix`, `style`, `docs`, `test`, `chore`.

## Reporting security issues

Do not open a public issue for a security problem. See [SECURITY.md](SECURITY.md).

## License

By contributing, you agree that your contribution is licensed under the MIT License.

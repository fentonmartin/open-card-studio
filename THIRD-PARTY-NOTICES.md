# Third-party notices: Card Studio

Card Studio reuses the QR engine from the QR Generator tool in this repository.

## QR engine

- `qrcodegen.ts` is the TypeScript QR Code generator by Project Nayuki, MIT licensed.
- Source: <https://www.nayuki.io/page/qr-code-generator-library>
- The copy here is kept identical to `tools/qr-generator/src/lib/qrcodegen.ts`. Any change there is copied here.

## Vendor libraries

- `public/vendor/pdf-lib.min.js` is pdf-lib by Andrew Dillon, MIT licensed. Source: <https://github.com/Hopding/pdf-lib>. Kept byte-for-byte identical to the copy used by Impose and loaded with Subresource Integrity. Used only to build the print-ready PDF.

## Icons

- Outline icons come from Lucide (<https://lucide.dev>), ISC licence.
- Brand marks come from Simple Icons (<https://simpleicons.org>), CC0 licence.
- Both are generated into `src/lib/icons.ts` by `scripts/gen-icons.mjs` (run once, needs network) and bundled inline, so the app loads nothing from another origin at runtime. Brand names and logos remain trademarks of their owners.

"QR Code" is a registered trademark of DENSO WAVE INCORPORATED.

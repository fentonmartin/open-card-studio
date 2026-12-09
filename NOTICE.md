# Third-party notices

## QR code generator library

`src/lib/qr/qrcodegen.ts` is the TypeScript QR Code generator by Project Nayuki, used unchanged.

- Source: https://www.nayuki.io/page/qr-code-generator-library
- Copyright (c) Project Nayuki
- Licence: MIT (full text is in the file header)

"QR Code" is a registered trademark of DENSO WAVE INCORPORATED.

## Icons

Outline icons come from Lucide (<https://lucide.dev>), ISC licence. Brand marks come from Simple Icons (<https://simpleicons.org>), CC0 licence. Both are generated into `src/lib/icons.ts` by `scripts/gen-icons.mjs` (run once, needs network) and bundled inline, so the app loads nothing from another origin at runtime. Brand names and logos remain trademarks of their owners.

## Fonts

The bundled fonts are self-hosted from Fontsource and licensed under the SIL Open Font License 1.1: Plus Jakarta Sans, Inter, Poppins, Playfair Display, Space Grotesk and Roboto Mono (each © its authors).

## Libraries

`public/vendor/pdf-lib.min.js` is pdf-lib by Andrew Dillon, MIT licensed (<https://github.com/Hopding/pdf-lib>). It is kept byte-for-byte and loaded with Subresource Integrity, only when the print-ready PDF is built.

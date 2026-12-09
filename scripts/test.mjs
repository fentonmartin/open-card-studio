/**
 * Unit checks for the pure modules (model, payload, renderer, icons, templates).
 * Bundles the TypeScript with esbuild and runs the result, so no test runner is needed.
 *
 *   npm test
 */
import { build } from 'esbuild';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { join } from 'node:path';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const OUT = join(ROOT, '.test-build');
const abs = (p) => JSON.stringify(join(ROOT, p));

mkdirSync(OUT, { recursive: true });
const entry = join(OUT, 'entry.ts');
writeFileSync(
  entry,
  `import { buildPayload } from ${abs('src/lib/qr/payload.ts')};
import { boldBlock, displayName, contactMap } from ${abs('src/lib/card.ts')};
import { renderSide } from ${abs('src/lib/cardRender.ts')};
import { ICONS, ICON_NAMES } from ${abs('src/lib/icons.ts')};
import { TEMPLATES } from ${abs('src/lib/templates.ts')};

let fails = 0;
const ok = (cond, msg) => { if (!cond) { console.error('FAIL: ' + msg); fails++; } };

const v = buildPayload('vcard', { first: 'Ada', last: 'Lovelace', email: 'ada@example.com', phone: '+62 812 3456 7890' });
ok(v.ok, 'vCard payload builds');
if (v.ok) {
  ok(v.text.includes('BEGIN:VCARD') && v.text.endsWith('END:VCARD'), 'vCard envelope');
  ok(v.text.includes('FN:Ada Lovelace'), 'vCard full name');
}
ok(buildPayload('vcard', {}).ok === false, 'empty vCard is refused');
ok(displayName({ first: 'Ada', last: 'Lovelace' }) === 'Ada Lovelace', 'displayName joins first and last');
ok(contactMap({ first: 'Ada', last: 'Lovelace' }).name === 'Ada Lovelace', 'contactMap name');

ok(ICON_NAMES.length >= 50, 'icon set has at least 50 icons');
ok(ICON_NAMES.every((n) => ICONS[n] && ICONS[n].body.length > 10), 'every icon has a body');

const qrText = v.ok ? v.text : 'x';
const design = boldBlock({ widthMm: 90, heightMm: 55, bleedMm: 2, safeMm: 4 }, { first: 'Ada', last: 'Lovelace' }, qrText);
const front = renderSide(design, 'front', {});
ok(front.startsWith('<svg') && front.endsWith('</svg>'), 'bold block front renders an SVG');
ok(front.includes('<path'), 'front contains the QR geometry');

for (const t of TEMPLATES) {
  const d = t.build(qrText);
  const f = renderSide(d, 'front', {});
  const b = renderSide(d, 'back', {});
  ok(f.startsWith('<svg') && f.endsWith('</svg>'), 'template ' + t.id + ' front renders');
  ok(b.startsWith('<svg') && b.endsWith('</svg>'), 'template ' + t.id + ' back renders');
}

if (fails) {
  console.error('\\n' + fails + ' check(s) failed');
  process.exit(1);
}
console.log('all checks passed');
`,
);

await build({
  entryPoints: [entry],
  bundle: true,
  format: 'esm',
  platform: 'node',
  outfile: join(OUT, 'entry.mjs'),
  logLevel: 'error',
});
await import(pathToFileURL(join(OUT, 'entry.mjs')).href);

/**
 * Postbuild pass: runs after `astro build` (see package.json "build").
 *
 *  1. Prefixes root-absolute internal links with BASE (/card-studio).
 *  2. Writes sitemap.xml (indexable pages only). robots.txt lives at the hub root.
 *  3. Generates dist/sw.js (service worker) from scripts/sw.template.js with a content-hash version
 *     and the precache list, and dist/build.json (version + build time) for deploy verification.
 *
 * There are no separate English pages: the ID/EN button swaps the text in place (see Base.astro).
 */
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SITE, BASE, APP_VERSION } from '../src/data/site.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const DIST = join(ROOT, 'dist');

const walk = (dir) =>
  readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
const rel = (p) => relative(DIST, p).split(sep).join('/');
// "index.html" → "/", "offline.html" → "/offline.html"
const urlPath = (f) => (f === 'index.html' ? '/' : f.endsWith('/index.html') ? '/' + f.slice(0, -'index.html'.length) : '/' + f);

// ── Base path ────────────────────────────────────────────────────────────
// Astro writes root-absolute internal links (href="/offline.html"). Prefix them with BASE so the whole
// build works from the sub-path. Links that already carry BASE, and protocol-relative links, are left alone.
const hrefRe = new RegExp(`((?:href|src|action)=\")\/(?!\/|${BASE.slice(1)}\/)`, 'g');
const pages = walk(DIST).filter((p) => p.endsWith('.html'));
for (const f of pages) {
  const s0 = readFileSync(f, 'utf8');
  const s1 = s0.replace(hrefRe, `$1${BASE}/`);
  if (s1 !== s0) writeFileSync(f, s1);
}

// ── Sitemap ──────────────────────────────────────────────────────────────
const today = new Date().toISOString().slice(0, 10);
const indexable = pages
  .filter((p) => !/<meta name="robots" content="[^"]*noindex/.test(readFileSync(p, 'utf8')))
  .map(rel)
  .sort((a, b) => (a === 'index.html' ? -1 : b === 'index.html' ? 1 : a.localeCompare(b)));
writeFileSync(
  join(DIST, 'sitemap.xml'),
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
    indexable.map((f) => `  <url><loc>${SITE + urlPath(f)}</loc><lastmod>${today}</lastmod></url>`).join('\n') +
    '\n</urlset>\n',
);
console.log(`sitemap.xml: ${indexable.length} URLs`);

// ── Service worker + build info ──────────────────────────────────────────
const SKIP = new Set(['sw.js', 'build.json', 'sitemap.xml', '.htaccess']);
const files = walk(DIST).map(rel).filter((f) => !SKIP.has(f) && !f.endsWith('.map')).sort();
const hash = createHash('sha256');
for (const f of files) hash.update(f).update(readFileSync(join(DIST, f)));
const version = hash.digest('hex').slice(0, 12);

const precache = files.map((f) => BASE + urlPath(f));
const tpl = readFileSync(join(ROOT, 'scripts', 'sw.template.js'), 'utf8');
writeFileSync(join(DIST, 'sw.js'), tpl.replace('__VERSION__', version).replace('__BASE__', BASE).replace('__PRECACHE__', JSON.stringify(precache, null, 2)));
writeFileSync(join(DIST, 'build.json'), JSON.stringify({ app: 'card-studio', version: APP_VERSION, build: version, site: SITE, builtAt: new Date().toISOString(), precached: precache.length }, null, 2) + '\n');
console.log(`sw.js: ${precache.length} precached files · cache card-studio-${version}`);

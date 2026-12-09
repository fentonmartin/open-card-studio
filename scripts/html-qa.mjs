#!/usr/bin/env node
/**
 * Static QA for a build folder: node scripts/html-qa.mjs dist
 *
 * Errors (exit 1): duplicate ids, <img> without alt, links without text/aria-label, missing/multiple h1,
 * missing <title>/description/canonical, internal links or assets that do not exist in dist/, manifest icons
 * missing, service-worker precache entries missing, and any
 * leftover company branding (the terms are split below so this file does not match itself) in the output.
 * Warnings (do not fail): heading level jumps.
 */
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, relative, sep, resolve } from 'node:path';
import { parse } from 'node-html-parser';
import { BASE } from '../src/data/site.mjs';

const dist = resolve(process.argv[2] || 'dist');
if (!existsSync(dist)) {
  console.error(`dist folder not found: ${dist} (run npm run build first)`);
  process.exit(1);
}
const walk = (d) => readdirSync(d).flatMap((n) => (statSync(join(d, n)).isDirectory() ? walk(join(d, n)) : [join(d, n)]));
const all = walk(dist);
const rel = (p) => relative(dist, p).split(sep).join('/');
const htmlFiles = all.filter((f) => f.endsWith('.html'));
const fileSet = new Set(all.map(rel));

/** Does a root-absolute URL resolve to something we ship (or something Apache rewrites to)? */
function resolves(href) {
  // Every root-absolute link must live under BASE (/card-studio); anything else is broken when hosted there.
  if (!(href === BASE || href.startsWith(BASE + '/'))) return false;
  const p = href.slice(BASE.length).split('#')[0].split('?')[0];
  if (p === '' || p === '/') return true;
  const clean = p.replace(/^\//, '');
  if (clean.endsWith('/')) return fileSet.has(clean + 'index.html');
  return fileSet.has(clean) || fileSet.has(clean + '.html');
}

let errors = 0;
let warnings = 0;
const err = (f, m) => { errors++; console.error(`ERROR ${f}: ${m}`); };
const warn = (f, m) => { warnings++; console.warn(`warn  ${f}: ${m}`); };

for (const full of htmlFiles) {
  const f = rel(full);
  const src = readFileSync(full, 'utf8');
  const root = parse(src);

  if (!root.querySelector('title')?.text.trim()) err(f, 'missing <title>');
  if (!root.querySelector('meta[name="description"]')?.getAttribute('content')) err(f, 'missing meta description');
  if (!root.querySelector('link[rel="canonical"]')) err(f, 'missing canonical');
  const css = root.querySelectorAll('style').reduce((n, e) => n + e.text.length, 0);
  if (css < 3000 && !root.querySelector('link[rel="stylesheet"]')) err(f, `page has no CSS (inline <style> ${css} bytes); build output is broken`);
  const h1 = root.querySelectorAll('h1').length;
  if (h1 !== 1) err(f, `expected exactly one <h1>, found ${h1}`);

  const ids = new Map();
  for (const el of root.querySelectorAll('[id]')) ids.set(el.id, (ids.get(el.id) || 0) + 1);
  for (const [id, n] of ids) if (n > 1) err(f, `duplicate id "${id}" (${n}x)`);

  for (const img of root.querySelectorAll('img')) if (img.getAttribute('alt') === undefined) err(f, `<img> without alt: ${img.getAttribute('src')}`);

  for (const a of root.querySelectorAll('a')) {
    const href = a.getAttribute('href');
    if (!a.text.trim() && !a.getAttribute('aria-label') && !a.getAttribute('data-aria-id') && !a.querySelector('img[alt]')) err(f, `link without text: ${href}`);
    if (href && href.startsWith('/') && !href.startsWith('//') && !resolves(href)) err(f, `broken internal link: ${href}`);
    if (href && /^https?:/.test(href) && a.getAttribute('target') === '_blank' && !/noopener/.test(a.getAttribute('rel') || '')) err(f, `target=_blank without rel=noopener: ${href}`);
  }
  for (const el of root.querySelectorAll('[src],link[href]')) {
    const u = el.getAttribute('src') || el.getAttribute('href');
    if (u && u.startsWith('/') && !u.startsWith('//') && !resolves(u)) err(f, `missing asset: ${u}`);
  }

  let last = 0;
  for (const h of root.querySelectorAll('h1,h2,h3,h4,h5,h6')) {
    const lvl = Number(h.tagName[1]);
    if (last && lvl > last + 1) warn(f, `heading jump h${last} → h${lvl}: "${h.text.trim().slice(0, 40)}"`);
    last = lvl;
  }
}

// Manifest icons / shortcuts / required files
const required = ['index.html', '404.html', 'offline.html', '.htaccess', 'sw.js', 'manifest.webmanifest', 'sitemap.xml', 'avatar.jpg', 'icon-192.png', 'icon-512.png', 'build.json'];
for (const r of required) if (!fileSet.has(r)) err('dist', `required file missing: ${r}`);
if (fileSet.has('manifest.webmanifest')) {
  const m = JSON.parse(readFileSync(join(dist, 'manifest.webmanifest'), 'utf8'));
  for (const i of m.icons || []) if (!resolves(i.src)) err('manifest', `icon missing: ${i.src}`);
  if (!(m.icons || []).some((i) => i.sizes === '512x512')) err('manifest', 'no 512x512 icon');
  for (const s of m.shortcuts || []) if (!resolves(s.url)) err('manifest', `shortcut url missing: ${s.url}`);
}
if (fileSet.has('sw.js')) {
  const sw = readFileSync(join(dist, 'sw.js'), 'utf8');
  const m = sw.match(/const PRECACHE = (\[[\s\S]*?\]);/);
  if (!m) err('sw.js', 'PRECACHE list not found (template not filled?)');
  else for (const u of JSON.parse(m[1])) if (!resolves(u)) err('sw.js', `precache entry missing: ${u}`);
  if (sw.includes('__VERSION__') || sw.includes('__PRECACHE__')) err('sw.js', 'unreplaced template placeholder');
}

// Brand guard: the previous company branding must never appear in the output (removed on the port).
// Terms are split so that this file does not match its own guard. Matches: old company name, registration numbers.
const BRAND_LEAK = new RegExp(['ber' + 'ani', 'bes' + 'tari', 'kemen' + 'kumham', 'NP' + 'WP', 'AH' + 'U-\d', 'NI' + 'B\s*\d'].join('|'), 'i');
for (const full of all.filter((f) => /\.(html|js|css|json|webmanifest|xml|txt)$/.test(f))) {
  if (BRAND_LEAK.test(readFileSync(full, 'utf8'))) err(rel(full), 'contains old company branding or registration numbers');
}

console.log(`\nQA: ${htmlFiles.length} HTML files checked · ${errors} error(s) · ${warnings} warning(s)`);
process.exit(errors ? 1 : 0);

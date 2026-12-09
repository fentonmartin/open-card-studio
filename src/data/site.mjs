// Single source of truth for site-wide constants.
// Imported by astro.config.mjs, scripts/postbuild.mjs and the Astro layouts.
//
// The tool is served as a sub-path of the personal hub: https://lab.fen.my.id/card-studio
// PUBLIC_SITE_URL (origin only) can override the domain at build time without a code edit.
// BASE must match `base` in astro.config.mjs and the hard-coded paths in public/manifest.webmanifest.

export const ORIGIN = (process.env.PUBLIC_SITE_URL || 'https://lab.fen.my.id').replace(/\/+$/, '');

/** URL path prefix the app is served under. Root-absolute internal URLs are prefixed with it. */
export const BASE = '/card-studio';

/** Canonical root of the app, e.g. https://lab.fen.my.id/card-studio */
export const SITE = ORIGIN + BASE;

/** Prefix an app-relative root path (e.g. "/offline.html") with BASE. */
export const withBase = (p) => BASE + p;

export const BRAND = {
  company: 'Fenton Martin',
  product: 'Card Studio',
  /** The Labs hub: target of the "Labs" link in the header. */
  home: ORIGIN,
};

/** Version of this tool (vYY.A.B). Bump when the public contract (storage keys, SW) changes incompatibly. */
export const APP_VERSION = '26.0.3';

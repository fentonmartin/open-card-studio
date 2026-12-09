import { defineConfig } from 'astro/config';
import { ORIGIN, BASE } from './src/data/site.mjs';

// Static output, served under https://lab.fen.my.id/card-studio (the hub copies dist/ to dist/card-studio/).
// `base` makes Astro's own asset URLs start with /card-studio; internal links are prefixed by Base.astro and
// scripts/postbuild.mjs. build.format 'file' creates flat .html pages (offline.html, 404.html);
// public/.htaccess serves them without the extension (cPanel/Apache).
export default defineConfig({
  site: ORIGIN,
  base: BASE,
  build: {
    format: 'file',
    // Inline all CSS into <style> in <head>: no render-blocking stylesheet request.
    inlineStylesheets: 'always',
  },
});

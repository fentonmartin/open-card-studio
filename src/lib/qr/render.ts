/**
 * Renderer: QR module matrix → vector geometry (one SVG path in "module units").
 * The same path string drives both the live SVG preview and the canvas (Path2D)
 * used for PNG/JPG export, so what you see is exactly what you download.
 * Pure (no DOM) → unit-tested in tests/render.test.ts.
 */
import type qrcodegen from './qrcodegen';

type QrCode = InstanceType<typeof qrcodegen.QrCode>;

export type ModuleStyle = 'square' | 'rounded' | 'dots' | 'hbar' | 'vbar' | 'diamond';
export type LogoShape = 'square' | 'rounded' | 'circle';
export type EyeStyle = 'square' | 'rounded' | 'circle';

export interface StyleOptions {
  fg: string;
  bg: string;
  transparent: boolean;
  /** Quiet zone in modules (the QR spec asks for 4). */
  margin: number;
  moduleStyle: ModuleStyle;
  eyeStyle: EyeStyle;
}

export interface LogoSpec {
  /** data: URL of the (already validated) image. */
  href: string;
  /** Logo width as % of the whole symbol (clamped to MAX_LOGO_PCT). */
  pct: number;
  /** Outline the image is cropped to (default rounded). */
  shape?: LogoShape;
  /** Clear space around the image, as % of the image width (0–25, default 8). */
  pad?: number;
  /** Draw a thin ring in the foreground colour around the image. */
  ring?: boolean;
}

/** Logos above this cover too many codewords even at ECC "H". */
export const MAX_LOGO_PCT = 22;

export interface Geometry {
  /** Symbol size incl. quiet zone, in modules. */
  total: number;
  /** SVG path data for every dark module and finder pattern. */
  d: string;
  /** Plate + image box for the logo (module units) or null. Radii are corner radii in module units. */
  logo: { plate: Box; image: Box; href: string; shape: LogoShape; plateR: number; imageR: number; ring: number } | null;
}

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

const n = (v: number) => String(Math.round(v * 1000) / 1000);

/** Rounded rect, clockwise (dark) or counter-clockwise (hole). r=0 → plain rect. */
function rrect(x: number, y: number, w: number, h: number, r: number, ccw = false): string {
  const a = (sweep: number, ex: number, ey: number) => (r > 0 ? `A${n(r)} ${n(r)} 0 0 ${sweep} ${n(ex)} ${n(ey)}` : '');
  if (!ccw) {
    return (
      `M${n(x + r)} ${n(y)}H${n(x + w - r)}${a(1, x + w, y + r)}V${n(y + h - r)}${a(1, x + w - r, y + h)}` +
      `H${n(x + r)}${a(1, x, y + h - r)}V${n(y + r)}${a(1, x + r, y)}Z`
    );
  }
  return (
    `M${n(x + r)} ${n(y)}${a(0, x, y + r)}V${n(y + h - r)}${a(0, x + r, y + h)}` +
    `H${n(x + w - r)}${a(0, x + w, y + h - r)}V${n(y + r)}${a(0, x + w - r, y)}Z`
  );
}

function eyePath(ox: number, oy: number, style: EyeStyle): string {
  const [ro, rh, ri] = style === 'square' ? [0, 0, 0] : style === 'rounded' ? [2, 1.2, 0.9] : [3.5, 2.5, 1.5];
  return rrect(ox, oy, 7, 7, ro) + rrect(ox + 1, oy + 1, 5, 5, rh, true) + rrect(ox + 2, oy + 2, 3, 3, ri);
}

const isEye = (x: number, y: number, size: number) =>
  (x < 7 && y < 7) || (x >= size - 7 && y < 7) || (x < 7 && y >= size - 7);

/** Alignment-pattern centre coordinates for a version (same algorithm as the QR spec / qrcodegen). */
export function alignmentCenters(version: number, size: number): number[] {
  if (version === 1) return [];
  const n = Math.floor(version / 7) + 2;
  const step = version === 32 ? 26 : Math.ceil((version * 4 + 4) / (n * 2 - 2)) * 2;
  const r = [6];
  for (let pos = size - 7; r.length < n; pos -= step) r.splice(1, 0, pos);
  return r;
}

/**
 * Timing lines and alignment patterns are what scanners use to find the module grid and correct
 * perspective. Drawing them as dots makes many scanners fail, so they always stay solid squares.
 */
export function isStructural(x: number, y: number, size: number, centers: number[]): boolean {
  if (x === 6 || y === 6) return true;
  const last = size - 7;
  for (const cx of centers)
    for (const cy of centers) {
      if ((cx === 6 && cy === 6) || (cx === 6 && cy === last) || (cx === last && cy === 6)) continue; // under a finder
      if (Math.abs(x - cx) <= 2 && Math.abs(y - cy) <= 2) return true;
    }
  return false;
}

export function buildGeometry(qr: QrCode, opts: StyleOptions, logo?: LogoSpec | null): Geometry {
  const size = qr.size;
  const m = Math.max(0, Math.min(16, Math.round(opts.margin)));
  const total = size + m * 2;
  const logoGeo = logo?.href ? buildLogo(logo, total) : null;
  /** A module is dropped when the logo plate touches it, so no half-covered dots poke out around the image. */
  const covered = (x: number, y: number) => {
    if (!logoGeo) return false;
    const p = logoGeo.plate;
    const x0 = x + m;
    const y0 = y + m;
    if (logoGeo.shape === 'circle') {
      const cx = p.x + p.w / 2;
      const cy = p.y + p.h / 2;
      return Math.hypot(Math.max(x0, Math.min(cx, x0 + 1)) - cx, Math.max(y0, Math.min(cy, y0 + 1)) - cy) < p.w / 2;
    }
    return x0 + 1 > p.x && x0 < p.x + p.w && y0 + 1 > p.y && y0 < p.y + p.h;
  };
  const dark = (x: number, y: number) =>
    x >= 0 && y >= 0 && x < size && y < size && !isEye(x, y, size) && qr.getModule(x, y) && !covered(x, y);
  const parts: string[] = [];

  if (opts.moduleStyle === 'square') {
    // Merge horizontal runs → much smaller path.
    for (let y = 0; y < size; y++) {
      let x = 0;
      while (x < size) {
        if (!dark(x, y)) {
          x++;
          continue;
        }
        const start = x;
        while (x < size && dark(x, y)) x++;
        parts.push(`M${start + m} ${y + m}h${x - start}v1h${-(x - start)}z`);
      }
    }
  } else if (opts.moduleStyle === 'dots' || opts.moduleStyle === 'diamond') {
    // Every module follows the style (timing/alignment included) so no stray squares remain.
    const r = opts.moduleStyle === 'dots' ? 0.45 : 0.5;
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++)
        if (dark(x, y)) {
          const cx = x + m + 0.5;
          const cy = y + m + 0.5;
          parts.push(
            opts.moduleStyle === 'dots'
              ? `M${n(cx - r)} ${n(cy)}a${r} ${r} 0 1 0 ${n(2 * r)} 0a${r} ${r} 0 1 0 ${n(-2 * r)} 0z`
              : `M${n(cx)} ${n(cy - r)}L${n(cx + r)} ${n(cy)}L${n(cx)} ${n(cy + r)}L${n(cx - r)} ${n(cy)}Z`,
          );
        }
  } else if (opts.moduleStyle === 'hbar' || opts.moduleStyle === 'vbar') {
    // Runs of neighbouring modules become one capsule; a lone module becomes a dot.
    const horiz = opts.moduleStyle === 'hbar';
    const g = 0.06; // gap between capsules
    for (let a = 0; a < size; a++) {
      let b = 0;
      const at = (i: number) => (horiz ? dark(i, a) : dark(a, i));
      while (b < size) {
        if (!at(b)) {
          b++;
          continue;
        }
        const start = b;
        while (b < size && at(b)) b++;
        const len = b - start;
        parts.push(
          horiz
            ? rrect(start + m + g, a + m + g, len - 2 * g, 1 - 2 * g, 0.5 - g)
            : rrect(a + m + g, start + m + g, 1 - 2 * g, len - 2 * g, 0.5 - g),
        );
      }
    }
  } else {
    // Rounded: a corner is rounded only where both touching neighbours are empty ("liquid" look).
    const r = 0.5;
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) {
        if (!dark(x, y)) continue;
        const up = dark(x, y - 1);
        const down = dark(x, y + 1);
        const left = dark(x - 1, y);
        const right = dark(x + 1, y);
        const tl = !up && !left ? r : 0;
        const tr = !up && !right ? r : 0;
        const br = !down && !right ? r : 0;
        const bl = !down && !left ? r : 0;
        const X = x + m;
        const Y = y + m;
        const arc = (rad: number, ex: number, ey: number) => (rad ? `A${rad} ${rad} 0 0 1 ${n(ex)} ${n(ey)}` : '');
        parts.push(
          `M${n(X + tl)} ${Y}H${n(X + 1 - tr)}${arc(tr, X + 1, Y + tr)}V${n(Y + 1 - br)}${arc(br, X + 1 - br, Y + 1)}` +
            `H${n(X + bl)}${arc(bl, X, Y + 1 - bl)}V${n(Y + tl)}${arc(tl, X + tl, Y)}Z`,
        );
      }
  }

  parts.push(eyePath(m, m, opts.eyeStyle), eyePath(m + size - 7, m, opts.eyeStyle), eyePath(m, m + size - 7, opts.eyeStyle));

  return { total, d: parts.join(''), logo: logoGeo };
}

function buildLogo(logo: LogoSpec, total: number): NonNullable<Geometry['logo']> {
  const pct = Math.max(8, Math.min(MAX_LOGO_PCT, logo.pct));
  const shape = logo.shape ?? 'rounded';
  const pad = Math.max(0, Math.min(25, logo.pad ?? 8)) / 100;
  const side = (total * pct) / 100;
  const plateSide = side * (1 + 2 * pad);
  const c = total / 2;
  const radius = (w: number) => (shape === 'circle' ? w / 2 : shape === 'rounded' ? w * 0.2 : 0);
  return {
    href: logo.href,
    shape,
    plate: { x: c - plateSide / 2, y: c - plateSide / 2, w: plateSide, h: plateSide },
    image: { x: c - side / 2, y: c - side / 2, w: side, h: side },
    plateR: radius(plateSide),
    imageR: radius(side),
    ring: logo.ring ? Math.max(0.08, side * 0.035) : 0,
  };
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

/** Colour used for the logo plate: the background, or white when the background is transparent. */
export const plateColor = (o: StyleOptions) => (o.transparent ? '#ffffff' : o.bg);

/** Standalone SVG document. `px` sets width/height (omit for a fluid, viewBox-only SVG). */
export function toSvg(g: Geometry, opts: StyleOptions, px?: number): string {
  const t = g.total;
  const dim = px ? ` width="${px}" height="${px}"` : '';
  let s = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${t} ${t}"${dim} role="img" aria-label="QR code">`;
  if (!opts.transparent) s += `<rect width="${t}" height="${t}" fill="${esc(opts.bg)}"/>`;
  s += `<path d="${g.d}" fill="${esc(opts.fg)}"/>`;
  if (g.logo) {
    const { plate: p, image: i, plateR, imageR, ring } = g.logo;
    s += `<rect x="${n(p.x)}" y="${n(p.y)}" width="${n(p.w)}" height="${n(p.h)}" rx="${n(plateR)}" fill="${esc(plateColor(opts))}"/>`;
    s += `<clipPath id="qr-logo-clip"><rect x="${n(i.x)}" y="${n(i.y)}" width="${n(i.w)}" height="${n(i.h)}" rx="${n(imageR)}"/></clipPath>`;
    s += `<image href="${esc(g.logo.href)}" x="${n(i.x)}" y="${n(i.y)}" width="${n(i.w)}" height="${n(i.h)}" preserveAspectRatio="xMidYMid slice" clip-path="url(#qr-logo-clip)"/>`;
    if (ring)
      s += `<rect x="${n(i.x + ring / 2)}" y="${n(i.y + ring / 2)}" width="${n(i.w - ring)}" height="${n(i.h - ring)}" rx="${n(Math.max(0, imageR - ring / 2))}" fill="none" stroke="${esc(opts.fg)}" stroke-width="${n(ring)}"/>`;
  }
  return s + '</svg>';
}

/**
 * Card renderer: a CardDesign side → one SVG document, geometry in millimetres.
 * `renderSide` is the clean output (for export); `renderCanvas` adds the editor overlay
 * (selection box, resize handles, snap guides). Both share the same element markup.
 */
import qrcodegen from './qr/qrcodegen';
import { buildGeometry, toSvg, type StyleOptions } from './qr/render';
import { ICONS } from './icons';
import { type CardDesign, type CardElement, type DividerElement, type IconElement, type PatternElement, type QrElement, type ShapeElement, type Side, type TextElement, FONTS } from './card';
import type { Handle } from './editor';

const { QrCode } = qrcodegen;
/** Millimetres per point (so text can be sized in pt but drawn in mm). */
const PT = 0.3527777778;
/** Unique id counter for gradient/pattern defs, so inline previews never collide. */
let gid = 0;
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const num = (v: number) => String(Math.round(v * 1000) / 1000);
const opa = (el: { opacity?: number }) => (el.opacity != null && el.opacity !== 1 ? ` opacity="${num(el.opacity)}"` : '');
const xf = (el: CardElement) => (el.rot ? ` transform="rotate(${num(el.rot)} ${num(el.x + el.w / 2)} ${num(el.y + el.h / 2)})"` : '');

const poly = (pts: [number, number][]) => pts.map(([a, b]) => `${num(a)},${num(b)}`).join(' ');

function shapeMarkup(el: ShapeElement): string {
  const fill = el.fill ? ` fill="${esc(el.fill)}"` : ' fill="none"';
  const stroke = el.stroke ? ` stroke="${esc(el.stroke)}" stroke-width="${num(el.strokeWidth ?? 0.3)}"` : '';
  const attrs = `${xf(el)}${fill}${stroke}${opa(el)}`;
  const { x, y, w, h } = el;
  const cx = x + w / 2;
  const cy = y + h / 2;
  switch (el.kind) {
    case 'circle': {
      const r = Math.min(w, h) / 2;
      return `<circle cx="${num(cx)}" cy="${num(cy)}" r="${num(r)}"${attrs}/>`;
    }
    case 'ellipse':
      return `<ellipse cx="${num(cx)}" cy="${num(cy)}" rx="${num(w / 2)}" ry="${num(h / 2)}"${attrs}/>`;
    case 'triangle':
      return `<polygon points="${poly([[x + w, y], [x, y], [x + w, y + h]])}"${attrs}/>`;
    case 'diamond':
      return `<polygon points="${poly([[cx, y], [x + w, cy], [cx, y + h], [x, cy]])}"${attrs}/>`;
    case 'hexagon': {
      const pts: [number, number][] = [];
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI / 180) * (60 * i - 30);
        pts.push([cx + (w / 2) * Math.cos(a), cy + (h / 2) * Math.sin(a)]);
      }
      return `<polygon points="${poly(pts)}"${attrs}/>`;
    }
    case 'star': {
      const pts: [number, number][] = [];
      const R = Math.min(w, h) / 2;
      for (let i = 0; i < 10; i++) {
        const r = i % 2 ? R * 0.45 : R;
        const a = (Math.PI / 180) * (36 * i - 90);
        pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
      }
      return `<polygon points="${poly(pts)}"${attrs}/>`;
    }
    case 'line':
      return `<rect x="${num(x)}" y="${num(y)}" width="${num(w)}" height="${num(h)}" rx="${num(h / 2)}"${attrs}/>`;
    case 'ring': {
      const rx = el.radius ?? Math.min(w, h) / 2;
      const sc = el.stroke ?? el.fill ?? '#111113';
      return `<rect x="${num(x)}" y="${num(y)}" width="${num(w)}" height="${num(h)}" rx="${num(rx)}" fill="none" stroke="${esc(sc)}" stroke-width="${num(el.strokeWidth ?? 0.5)}"${xf(el)}${opa(el)}/>`;
    }
    case 'rounded':
      return `<rect x="${num(x)}" y="${num(y)}" width="${num(w)}" height="${num(h)}" rx="${num(el.radius ?? Math.min(w, h) * 0.22)}"${attrs}/>`;
    default: {
      const rx = el.radius ? ` rx="${num(el.radius)}"` : '';
      return `<rect x="${num(x)}" y="${num(y)}" width="${num(w)}" height="${num(h)}"${rx}${attrs}/>`;
    }
  }
}

function patternDef(id: string, el: PatternElement): string {
  const s = Math.max(0.5, el.scale);
  const head = `<pattern id="${id}" width="${num(s)}" height="${num(s)}" patternUnits="userSpaceOnUse">`;
  const c = esc(el.color);
  const L = (d: string, w = 0.17) => `${head}<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}"/></pattern>`;
  switch (el.kind) {
    case 'dots': {
      const r = el.radius ?? s * 0.09;
      return `${head}<circle cx="${num(s / 2)}" cy="${num(s / 2)}" r="${num(r)}" fill="${c}"/></pattern>`;
    }
    case 'grid':
      return L(`M${num(s)} 0H0V${num(s)}`, 0.15);
    case 'hatch':
      return L(`M0 ${num(s)}L${num(s)} 0`, 0.18);
    case 'crosshatch':
      return L(`M0 ${num(s)}L${num(s)} 0M0 0L${num(s)} ${num(s)}`, 0.16);
    case 'waves':
      return L(`M0 ${num(s * 0.5)}Q${num(s * 0.25)} ${num(s * 0.15)} ${num(s * 0.5)} ${num(s * 0.5)}T${num(s)} ${num(s * 0.5)}`, 0.18);
    case 'zigzag':
      return L(`M0 ${num(s * 0.72)}L${num(s * 0.25)} ${num(s * 0.28)}L${num(s * 0.5)} ${num(s * 0.72)}L${num(s * 0.75)} ${num(s * 0.28)}L${num(s)} ${num(s * 0.72)}`, 0.18);
    case 'hex': {
      const r = s * 0.42;
      const pts: [number, number][] = [];
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI / 180) * (60 * i - 30);
        pts.push([s / 2 + r * Math.cos(a), s / 2 + r * Math.sin(a)]);
      }
      return L(`M${poly(pts).split(' ').join(' L')}Z`, 0.15);
    }
    case 'lines':
      return L(`M0 ${num(s / 2)}H${num(s)}`, 0.16);
    case 'vlines':
      return L(`M${num(s / 2)} 0V${num(s)}`, 0.16);
    default:
      return `${head}<circle cx="${num(s / 2)}" cy="${num(s / 2)}" r="${num(s * 0.09)}" fill="${c}"/></pattern>`;
  }
}

function dividerMarkup(el: DividerElement): { defs: string; body: string } {
  const style = el.style ?? 'solid';
  const color = esc(el.color);
  if (style === 'gradient') {
    const gid2 = `div${gid++}`;
    return {
      defs: `<linearGradient id="${gid2}" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${color}"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></linearGradient>`,
      body: `<rect x="${num(el.x)}" y="${num(el.y)}" width="${num(el.w)}" height="${num(el.h)}" fill="url(#${gid2})"${opa(el)}/>`,
    };
  }
  if (style === 'solid') {
    return { defs: '', body: `<rect x="${num(el.x)}" y="${num(el.y)}" width="${num(el.w)}" height="${num(el.h)}" fill="${color}"${opa(el)}/>` };
  }
  const y = el.y + el.h / 2;
  const dash = style === 'dashed' ? `${num(el.h * 2)} ${num(el.h * 1.3)}` : `${num(el.h * 0.1)} ${num(el.h * 1.8)}`;
  return {
    defs: '',
    body: `<line x1="${num(el.x)}" y1="${num(y)}" x2="${num(el.x + el.w)}" y2="${num(y)}" stroke="${color}" stroke-width="${num(el.h)}" stroke-dasharray="${dash}" stroke-linecap="${style === 'dotted' ? 'round' : 'butt'}"${opa(el)}/>`,
  };
}

function textMarkup(el: TextElement): string {
  if (!el.value) return '';
  const ff = FONTS[el.font ?? 'body'] ?? FONTS.body;
  const size = el.sizePt * PT;
  const lh = (el.lineHeight ?? 1.2) * size;
  const anchor = el.align === 'center' ? 'middle' : el.align === 'right' ? 'end' : 'start';
  const x0 = el.align === 'center' ? el.x + el.w / 2 : el.align === 'right' ? el.x + el.w : el.x;
  const tspans = String(el.value)
    .split('\n')
    .map((ln, i) => `<tspan x="${num(x0)}"${i === 0 ? '' : ` dy="${num(lh)}"`}>${esc(ln)}</tspan>`)
    .join('');
  const tracking = el.tracking ? ` letter-spacing="${num(el.tracking)}"` : '';
  return `<text x="${num(x0)}" y="${num(el.y)}" font-family="${ff},sans-serif" font-size="${num(size)}" font-weight="${el.weight ?? 400}" fill="${esc(el.color)}" text-anchor="${anchor}"${tracking}${opa(el)}>${tspans}</text>`;
}

function iconMarkup(el: IconElement): string {
  if (el.source === 'image') {
    if (!el.href) return '';
    return `<image href="${esc(el.href)}" x="${num(el.x)}" y="${num(el.y)}" width="${num(el.w)}" height="${num(el.h)}" preserveAspectRatio="xMidYMid meet"${opa(el)}/>`;
  }
  const def = ICONS[el.name];
  if (!def) return '';
  const sc = el.w / 24;
  return `<g transform="translate(${num(el.x)} ${num(el.y)}) scale(${num(sc)})" style="color:${esc(el.color)}" stroke-width="${num(el.strokeWidth ?? 2)}" stroke-linecap="round" stroke-linejoin="round"${opa(el)}>${def.body}</g>`;
}

const qrCache = new Map<string, string>();
/** A quiet placeholder while the QR has no data yet (no sudden, unexplained code). */
function qrPlaceholder(el: QrElement): string {
  const cx = el.x + el.w / 2;
  const cy = el.y + el.h / 2;
  return (
    `<rect x="${num(el.x)}" y="${num(el.y)}" width="${num(el.w)}" height="${num(el.h)}" fill="none" stroke="#8b8b91" stroke-width="0.3" stroke-dasharray="1 1"/>` +
    `<text x="${num(cx)}" y="${num(cy + 1)}" text-anchor="middle" font-family="'Inter',sans-serif" font-size="2.2" fill="#8b8b91">QR</text>`
  );
}
function qrMarkup(el: QrElement): string {
  if (el.source === 'image') {
    if (!el.href) return qrPlaceholder(el);
    return (
      `<rect x="${num(el.x)}" y="${num(el.y)}" width="${num(el.w)}" height="${num(el.h)}" fill="${esc(el.bg)}"/>` +
      `<image href="${esc(el.href)}" x="${num(el.x)}" y="${num(el.y)}" width="${num(el.w)}" height="${num(el.h)}" preserveAspectRatio="xMidYMid meet"${opa(el)}/>`
    );
  }
  if (!el.payload) return qrPlaceholder(el);
  const key = `${el.payload}|${el.fg}|${el.bg}|${el.margin}|${el.moduleStyle}|${el.eyeStyle}|${el.logo ? el.logo.href : ''}`;
  let inner = qrCache.get(key);
  let total: number;
  if (inner) {
    total = Number(inner.slice(0, inner.indexOf(';')));
    inner = inner.slice(inner.indexOf(';') + 1);
  } else {
    const style: StyleOptions = { fg: el.fg, bg: el.bg, transparent: false, margin: el.margin, moduleStyle: el.moduleStyle, eyeStyle: el.eyeStyle };
    const qr = QrCode.encodeText(el.payload, el.logo ? QrCode.Ecc.HIGH : QrCode.Ecc.MEDIUM);
    const g = buildGeometry(qr, style, el.logo);
    total = g.total;
    inner = toSvg(g, style).replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '');
    if (qrCache.size > 40) qrCache.clear();
    qrCache.set(key, `${total};${inner}`);
  }
  const sc = el.w / total;
  return `<g transform="translate(${num(el.x)} ${num(el.y)}) scale(${num(sc)})"${opa(el)}>${inner}</g>`;
}

function imageMarkup(el: Extract<CardElement, { type: 'image' }>): string {
  if (!el.href) return '';
  return `<image href="${esc(el.href)}" x="${num(el.x)}" y="${num(el.y)}" width="${num(el.w)}" height="${num(el.h)}" preserveAspectRatio="${el.fit === 'contain' ? 'xMidYMid meet' : 'xMidYMid slice'}"${opa(el)}/>`;
}

interface SideMarkup {
  defs: string[];
  body: string[];
  W: number;
  H: number;
  bl: number;
}

function buildSide(design: CardDesign, side: Side, guides: boolean): SideMarkup {
  const { spec } = design;
  const bl = spec.bleedMm;
  const W = spec.widthMm + 2 * bl;
  const H = spec.heightMm + 2 * bl;
  const els = design.sides[side].filter((e) => !e.hidden && !e.autoHidden).sort((a, b) => a.z - b.z);
  const defs: string[] = [];
  const body: string[] = [];
  for (const el of els) {
    if (el.type === 'pattern') {
      const id = `pat${gid++}`;
      defs.push(patternDef(id, el));
      body.push(`<g data-el="${el.id}"><rect x="${num(el.x)}" y="${num(el.y)}" width="${num(el.w)}" height="${num(el.h)}" fill="url(#${id})"${opa(el)}/></g>`);
      continue;
    }
    if (el.type === 'divider') {
      const d = dividerMarkup(el);
      if (d.defs) defs.push(d.defs);
      body.push(`<g data-el="${el.id}">${d.body}</g>`);
      continue;
    }
    let m = '';
    switch (el.type) {
      case 'shape':
        m = shapeMarkup(el);
        break;
      case 'text':
        m = textMarkup(el);
        break;
      case 'icon':
        m = iconMarkup(el);
        break;
      case 'qr':
        m = qrMarkup(el);
        break;
      case 'image':
        m = imageMarkup(el);
        break;
    }
    if (m) body.push(`<g data-el="${el.id}">${m}</g>`);
  }
  if (guides) {
    const s = spec.safeMm;
    body.push(
      `<g fill="none" stroke-width="0.25">` +
        `<rect x="0" y="0" width="${num(spec.widthMm)}" height="${num(spec.heightMm)}" stroke="#e11d74" stroke-opacity=".9"/>` +
        `<rect x="${num(s)}" y="${num(s)}" width="${num(spec.widthMm - 2 * s)}" height="${num(spec.heightMm - 2 * s)}" stroke="#0aa2e0" stroke-opacity=".9" stroke-dasharray="1.2 1.2"/>` +
        `</g>`,
    );
  }
  return { defs, body, W, H, bl };
}

const CURSOR: Record<Handle, string> = { nw: 'nwse-resize', n: 'ns-resize', ne: 'nesw-resize', e: 'ew-resize', se: 'nwse-resize', s: 'ns-resize', sw: 'nesw-resize', w: 'ew-resize' };

export interface CanvasOpts {
  guides?: boolean;
  selectedId?: string | null;
  snapX?: number[];
  snapY?: number[];
}

function overlayMarkup(design: CardDesign, side: Side, opts: CanvasOpts): string {
  const { spec } = design;
  let o = '';
  for (const x of opts.snapX ?? []) o += `<line x1="${num(x)}" y1="${num(-6)}" x2="${num(x)}" y2="${num(spec.heightMm + 6)}" stroke="#0aa2e0" stroke-width="0.18" stroke-dasharray="1 1" pointer-events="none"/>`;
  for (const y of opts.snapY ?? []) o += `<line x1="${num(-6)}" y1="${num(y)}" x2="${num(spec.widthMm + 6)}" y2="${num(y)}" stroke="#0aa2e0" stroke-width="0.18" stroke-dasharray="1 1" pointer-events="none"/>`;
  const el = opts.selectedId ? design.sides[side].find((e) => e.id === opts.selectedId) : null;
  if (el) {
    o += `<rect x="${num(el.x)}" y="${num(el.y)}" width="${num(el.w)}" height="${num(el.h)}" fill="none" stroke="#0aa2e0" stroke-width="0.3" pointer-events="none"/>`;
    const hs = 1.8;
    const pts: [Handle, number, number][] = [
      ['nw', el.x, el.y], ['n', el.x + el.w / 2, el.y], ['ne', el.x + el.w, el.y],
      ['e', el.x + el.w, el.y + el.h / 2], ['se', el.x + el.w, el.y + el.h],
      ['s', el.x + el.w / 2, el.y + el.h], ['sw', el.x, el.y + el.h], ['w', el.x, el.y + el.h / 2],
    ];
    for (const [h, hx, hy] of pts) o += `<rect data-handle="${h}" x="${num(hx - hs / 2)}" y="${num(hy - hs / 2)}" width="${num(hs)}" height="${num(hs)}" fill="#ffffff" stroke="#0aa2e0" stroke-width="0.25" style="cursor:${CURSOR[h]}"/>`;
  }
  return o;
}

function wrap(m: SideMarkup, extra: string, transparent = false): string {
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 ${num(m.W)} ${num(m.H)}" role="img" aria-label="Card" style="touch-action:none">` +
    `<defs>${m.defs.join('')}</defs>` +
    (transparent ? '' : `<rect x="0" y="0" width="${num(m.W)}" height="${num(m.H)}" fill="#ffffff"/>`) +
    `<g transform="translate(${num(m.bl)} ${num(m.bl)})">${m.body.join('')}${extra}</g>` +
    `</svg>`
  );
}

/** Clean card side (preview/export without editor chrome). */
export function renderSide(design: CardDesign, side: Side, opts: { guides?: boolean; transparent?: boolean } = {}): string {
  return wrap(buildSide(design, side, !!opts.guides), '', !!opts.transparent);
}

/** Card side with the editor overlay (selection box, handles, snap guides). */
export function renderCanvas(design: CardDesign, side: Side, opts: CanvasOpts = {}): string {
  return wrap(buildSide(design, side, !!opts.guides), `<g class="overlay">${overlayMarkup(design, side, opts)}</g>`);
}

/**
 * Card model: a 90 x 55 mm card as a stack of typed layers per side.
 * Coordinates are in millimetres relative to the trim edge (0,0 = top-left of the trimmed card).
 * Negative values bleed past the trim; the renderer offsets everything by the bleed.
 *
 * Elements bound to a contact field carry `link`; `bindContact` keeps them in sync so the
 * printed text and the vCard QR are always generated from the same contact.
 */
import type { EyeStyle, LogoSpec, ModuleStyle } from './qr/render';

export type Side = 'front' | 'back';

export interface CardSpec {
  widthMm: number;
  heightMm: number;
  bleedMm: number;
  safeMm: number;
}

/** Contact values that feed both the printed text and the vCard QR. */
export interface ContactFields {
  first?: string;
  last?: string;
  title?: string;
  org?: string;
  phone?: string;
  email?: string;
  url?: string;
  address?: string;
  note?: string;
}

interface BaseElement {
  id: string;
  /** Millimetres, trim-relative. */
  x: number;
  y: number;
  w: number;
  h: number;
  rot?: number;
  opacity?: number;
  /** Hidden by the user. */
  hidden?: boolean;
  /** Hidden because its bound contact field is empty. */
  autoHidden?: boolean;
  locked?: boolean;
  z: number;
}

export interface ShapeElement extends BaseElement {
  type: 'shape';
  kind: 'rect' | 'rounded' | 'circle' | 'ellipse' | 'ring' | 'triangle' | 'diamond' | 'hexagon' | 'star' | 'line';
  fill?: string;
  stroke?: string;
  strokeWidth?: number;
  radius?: number;
}

export interface TextElement extends BaseElement {
  type: 'text';
  value: string;
  /** Font key from FONTS (jakarta, inter, poppins, playfair, grotesk, mono). */
  font?: string;
  sizePt: number;
  weight?: number;
  color: string;
  align?: 'left' | 'center' | 'right';
  lineHeight?: number;
  tracking?: number;
  /** Bind to a contact-map key (name, title, org, phone, email, url). */
  link?: string;
}

export interface DividerElement extends BaseElement {
  type: 'divider';
  color: string;
  style?: 'solid' | 'dashed' | 'dotted' | 'gradient';
}

export interface PatternElement extends BaseElement {
  type: 'pattern';
  kind: 'dots' | 'grid' | 'hatch' | 'crosshatch' | 'waves' | 'zigzag' | 'hex' | 'lines' | 'vlines';
  color: string;
  /** Tile size in millimetres. */
  scale: number;
  radius?: number;
}

export interface IconElement extends BaseElement {
  type: 'icon';
  /** 'set' uses the bundled icon set; 'image' uses an uploaded SVG/PNG. */
  source?: 'set' | 'image';
  name: string;
  href?: string;
  color: string;
  strokeWidth?: number;
  link?: string;
}

export interface QrElement extends BaseElement {
  type: 'qr';
  /** 'vcard' builds the code from the contact; 'image' places an uploaded QR image. */
  source?: 'vcard' | 'image';
  /** Image URL (data URL) when `source` is 'image'. */
  href?: string;
  payload: string;
  fg: string;
  bg: string;
  margin: number;
  moduleStyle: ModuleStyle;
  eyeStyle: EyeStyle;
  logo?: LogoSpec | null;
}

export interface ImageElement extends BaseElement {
  type: 'image';
  href: string;
  fit?: 'cover' | 'contain';
  shape?: 'rect' | 'rounded' | 'circle';
}

export type CardElement =
  | ShapeElement
  | TextElement
  | DividerElement
  | PatternElement
  | IconElement
  | QrElement
  | ImageElement;

export interface CardDesign {
  spec: CardSpec;
  sides: { front: CardElement[]; back: CardElement[] };
}

export const DEFAULT_SPEC: CardSpec = { widthMm: 90, heightMm: 55, bleedMm: 2, safeMm: 4 };

/** Bundled fonts (SIL OFL). `display`/`body` are aliases kept by the built-in templates. */
export const FONTS: Record<string, string> = {
  jakarta: "'Plus Jakarta Sans'",
  inter: "'Inter'",
  poppins: "'Poppins'",
  playfair: "'Playfair Display'",
  grotesk: "'Space Grotesk'",
  mono: "'Roboto Mono'",
  display: "'Plus Jakarta Sans'",
  body: "'Inter'",
};

/** Fonts offered in the editor (key + display name). */
export const FONT_LIST: { key: string; name: string }[] = [
  { key: 'jakarta', name: 'Plus Jakarta Sans' },
  { key: 'inter', name: 'Inter' },
  { key: 'poppins', name: 'Poppins' },
  { key: 'playfair', name: 'Playfair Display' },
  { key: 'grotesk', name: 'Space Grotesk' },
  { key: 'mono', name: 'Roboto Mono' },
];

export { ICONS, ICON_NAMES, type IconDef } from './icons';

/** Monochrome palette for the built-in templates (artwork colour, not UI chrome). */
const C = {
  ink: '#111113',
  raise: '#1d1d22',
  dots: '#2a2a31',
  paper: '#ffffff',
  onInk: '#ffffff',
  softOnInk: '#cfcfd4',
  text: '#17171a',
  muted: '#7a7a80',
  mutedOnInk: '#9c9ca3',
};

/** A full display name, falling back to the organisation when there is no personal name. */
export function displayName(c: ContactFields): string {
  const name = [c.first, c.last].filter((v) => v && v.trim()).join(' ').trim();
  return name || (c.org ?? '').trim();
}

/** URL without the scheme, for compact printing. */
export function prettyUrl(url: string): string {
  return url.trim().replace(/^https?:\/\//i, '').replace(/\/$/, '');
}

/** The values a bound element reads from, keyed by `link`. */
export function contactMap(c: ContactFields): Record<string, string> {
  return {
    name: displayName(c),
    first: (c.first ?? '').trim(),
    last: (c.last ?? '').trim(),
    title: (c.title ?? '').trim(),
    org: (c.org ?? '').trim(),
    phone: (c.phone ?? '').trim(),
    email: (c.email ?? '').trim(),
    url: prettyUrl(c.url ?? ''),
  };
}

/** Push contact values into every bound element, and the vCard text into every QR. */
export function bindContact(design: CardDesign, map: Record<string, string>, qrText: string): void {
  for (const sd of ['front', 'back'] as Side[]) {
    for (const el of design.sides[sd]) {
      if (el.type === 'text' && el.link) {
        el.value = map[el.link] ?? '';
        el.autoHidden = !el.value;
      } else if (el.type === 'icon' && el.link) {
        el.autoHidden = !(map[el.link] ?? '');
      } else if (el.type === 'qr') {
        el.payload = qrText;
      }
    }
  }
}

/**
 * Bold Block: a full-bleed ink front with a two-tone vector corner and a dot pattern,
 * reversed text, and the vCard QR on a light plate. The back is the quiet details side.
 * Elements are all present; `bindContact` hides the empty ones.
 */
export function boldBlock(spec: CardSpec, contact: ContactFields, qrText: string): CardDesign {
  const bl = spec.bleedMm;
  const R = spec.widthMm + 2 * bl;
  const H = spec.heightMm + 2 * bl;

  const front: CardElement[] = [
    { id: 'f-bg', type: 'shape', kind: 'rect', x: -bl, y: -bl, w: R, h: H, fill: C.ink, z: 0 },
    { id: 'f-dots', type: 'pattern', kind: 'dots', color: C.dots, scale: 4, x: -bl, y: -bl, w: R, h: H, opacity: 0.55, z: 1 },
    { id: 'f-wedge', type: 'shape', kind: 'triangle', x: 60, y: -bl, w: 30 + bl, h: 24 + bl, fill: C.raise, z: 2 },
    { id: 'f-first', type: 'text', value: '', link: 'first', font: 'display', sizePt: 18, weight: 700, color: C.onInk, align: 'left', x: 7, y: 22, w: 55, h: 10, lineHeight: 1.1, z: 3 },
    { id: 'f-last', type: 'text', value: '', link: 'last', font: 'display', sizePt: 18, weight: 700, color: C.onInk, align: 'left', x: 7, y: 29.5, w: 55, h: 10, lineHeight: 1.1, z: 3 },
    { id: 'f-rule', type: 'divider', color: C.softOnInk, x: 7, y: 33, w: 30, h: 0.5, z: 3 },
    { id: 'f-title', type: 'text', value: '', link: 'title', font: 'body', sizePt: 8.5, weight: 500, color: C.softOnInk, align: 'left', x: 7, y: 38, w: 52, h: 6, z: 3 },
    { id: 'f-org', type: 'text', value: '', link: 'org', font: 'body', sizePt: 8, weight: 400, color: C.mutedOnInk, align: 'left', x: 7, y: 43, w: 52, h: 6, z: 3 },
    { id: 'f-qr', type: 'qr', payload: qrText, fg: C.ink, bg: C.paper, margin: 2, moduleStyle: 'rounded', eyeStyle: 'rounded', x: 63, y: 30, w: 21, h: 21, z: 4 },
  ];

  const back: CardElement[] = [
    { id: 'b-bg', type: 'shape', kind: 'rect', x: -bl, y: -bl, w: R, h: H, fill: C.paper, z: 0 },
    { id: 'b-bar', type: 'shape', kind: 'rect', x: -bl, y: -bl, w: R, h: 6 + bl, fill: C.ink, z: 1 },
    { id: 'b-dots', type: 'pattern', kind: 'dots', color: C.dots, scale: 3, x: -bl, y: -bl, w: R, h: 6 + bl, opacity: 0.6, z: 2 },
    { id: 'b-org', type: 'text', value: '', link: 'org', font: 'display', sizePt: 10, weight: 700, color: C.text, align: 'left', x: 7, y: 17, w: 60, h: 7, z: 3 },
    { id: 'b-rule', type: 'divider', color: C.text, x: 7, y: 20, w: 16, h: 0.5, z: 3 },
    { id: 'b-first', type: 'text', value: '', link: 'first', font: 'display', sizePt: 15, weight: 700, color: C.text, align: 'left', x: 7, y: 28, w: 62, h: 8, z: 3 },
    { id: 'b-last', type: 'text', value: '', link: 'last', font: 'display', sizePt: 15, weight: 700, color: C.text, align: 'left', x: 7, y: 34.5, w: 62, h: 8, z: 3 },
    { id: 'b-i0', type: 'icon', name: 'phone', link: 'phone', color: C.text, strokeWidth: 1.9, x: 7, y: 37, w: 2.9, h: 2.9, z: 3 },
    { id: 'b-t0', type: 'text', value: '', link: 'phone', font: 'body', sizePt: 8, weight: 400, color: C.text, align: 'left', x: 11.6, y: 40, w: 70, h: 5, z: 3 },
    { id: 'b-i1', type: 'icon', name: 'mail', link: 'email', color: C.text, strokeWidth: 1.9, x: 7, y: 42, w: 2.9, h: 2.9, z: 3 },
    { id: 'b-t1', type: 'text', value: '', link: 'email', font: 'body', sizePt: 8, weight: 400, color: C.text, align: 'left', x: 11.6, y: 45, w: 70, h: 5, z: 3 },
    { id: 'b-i2', type: 'icon', name: 'globe', link: 'url', color: C.text, strokeWidth: 1.9, x: 7, y: 47, w: 2.9, h: 2.9, z: 3 },
    { id: 'b-t2', type: 'text', value: '', link: 'url', font: 'body', sizePt: 8, weight: 400, color: C.text, align: 'left', x: 11.6, y: 50, w: 70, h: 5, z: 3 },
  ];

  return { spec, sides: { front, back } };
}

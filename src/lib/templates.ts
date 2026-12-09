/**
 * Built-in card templates. Each returns a full CardDesign for a given vCard text;
 * linked elements start empty and are filled by `bindContact`.
 * Templates differ in card orientation (landscape 90x55 or portrait 55x90 mm).
 */
import { boldBlock, type CardDesign, type CardElement, type CardSpec, type DividerElement, type IconElement, type PatternElement, type QrElement, type ShapeElement, type TextElement } from './card';

const ink = '#111113';
const raise = '#1d1d22';
const dots = '#2a2a31';
const paper = '#ffffff';
const onInk = '#ffffff';
const softOnInk = '#cfcfd4';
const text = '#17171a';
const muted = '#7a7a80';
const mutedOnInk = '#9c9ca3';

const LS: CardSpec = { widthMm: 90, heightMm: 55, bleedMm: 2, safeMm: 4 };
const PT: CardSpec = { widthMm: 55, heightMm: 90, bleedMm: 2, safeMm: 4 };

interface Bi {
  id: string;
  en: string;
}

export interface Template {
  id: string;
  name: Bi;
  build: (qrText: string) => CardDesign;
}

// ---- small element factories (ids are unique within a side) ----
const bg = (spec: CardSpec, color: string): ShapeElement => ({ id: 'bg', type: 'shape', kind: 'rect', x: -spec.bleedMm, y: -spec.bleedMm, w: spec.widthMm + 2 * spec.bleedMm, h: spec.heightMm + 2 * spec.bleedMm, fill: color, z: 0 });
const dot = (spec: CardSpec, color: string, scale: number, opacity: number, h?: number): PatternElement => ({ id: 'dots', type: 'pattern', kind: 'dots', color, scale, opacity, x: -spec.bleedMm, y: -spec.bleedMm, w: spec.widthMm + 2 * spec.bleedMm, h: h ?? spec.heightMm + 2 * spec.bleedMm, z: 1 });
const rect = (id: string, x: number, y: number, w: number, h: number, fill: string, z = 2, radius?: number): ShapeElement => ({ id, type: 'shape', kind: 'rect', x, y, w, h, fill, radius, z });
const tri = (id: string, x: number, y: number, w: number, h: number, fill: string, z = 2): ShapeElement => ({ id, type: 'shape', kind: 'triangle', x, y, w, h, fill, z });
const rule = (id: string, x: number, y: number, w: number, h: number, color: string, z = 3): DividerElement => ({ id, type: 'divider', x, y, w, h, color, z });
const tx = (id: string, link: string | undefined, x: number, y: number, w: number, o: Partial<TextElement>): TextElement => ({ id, type: 'text', value: '', link, x, y, w, h: 6, sizePt: 9, font: 'body', weight: 400, color: text, align: 'left', lineHeight: 1.2, z: 3, ...o });
const ic = (id: string, name: string, link: string, x: number, y: number, color = text, s = 2.9): IconElement => ({ id, type: 'icon', name, link, color, strokeWidth: 1.9, x, y, w: s, h: s, z: 3 });
const qr = (x: number, y: number, w: number, payload: string): QrElement => ({ id: 'qr', type: 'qr', source: 'vcard', payload, fg: ink, bg: paper, margin: 2, moduleStyle: 'rounded', eyeStyle: 'rounded', x, y, w, h: w, z: 9 });
const cap = (id: string, x: number, y: number, w: number, align: 'left' | 'center' | 'right' = 'center'): TextElement =>
  tx(id, undefined, x, y, w, { value: 'Scan untuk simpan kontak', sizePt: 6, color: muted, align });

/** Contact rows (phone, email, site) as icon + text lines. */
function rows(base: number, xIcon: number, xText: number, gap = 5): CardElement[] {
  return [
    ic('i0', 'phone', 'phone', xIcon, base - 3),
    tx('t0', 'phone', xText, base, 70, { sizePt: 8 }),
    ic('i1', 'mail', 'email', xIcon, base + gap - 3),
    tx('t1', 'email', xText, base + gap, 70, { sizePt: 8 }),
    ic('i2', 'globe', 'url', xIcon, base + 2 * gap - 3),
    tx('t2', 'url', xText, base + 2 * gap, 70, { sizePt: 8 }),
  ];
}

export const TEMPLATES: Template[] = [
  {
    id: 'bold-block',
    name: { id: 'Bold Block', en: 'Bold Block' },
    build: (q) => boldBlock(LS, {}, q),
  },
  {
    id: 'minimal-ink',
    name: { id: 'Minimal Ink', en: 'Minimal Ink' },
    build: (q) => ({
      spec: LS,
      sides: {
        front: [
          bg(LS, paper),
          rect('mark', 7, 7, 6, 6, ink, 2),
          tx('first', 'first', 7, 22, 62, { font: 'display', sizePt: 18, weight: 700, color: text, lineHeight: 1.1 }),
          tx('last', 'last', 7, 29, 62, { font: 'display', sizePt: 18, weight: 700, color: text, lineHeight: 1.1 }),
          rule('rule', 7, 32.5, 12, 0.6, ink),
          tx('title', 'title', 7, 37, 62, { sizePt: 9, color: muted }),
          tx('org', 'org', 7, 42, 62, { sizePt: 9, color: muted }),
        ],
        back: [
          bg(LS, paper),
          qr(59, 9, 24, q),
          cap('cap', 59, 36, 24),
          tx('bf', 'first', 7, 14, 48, { font: 'display', sizePt: 12, weight: 700, color: text }),
          tx('bl', 'last', 7, 19, 48, { font: 'display', sizePt: 12, weight: 700, color: text }),
          tx('bt', 'title', 7, 24, 48, { sizePt: 8, color: muted }),
          ...rows(32, 7, 11.6),
        ],
      },
    }),
  },
  {
    id: 'split-ink',
    name: { id: 'Split Ink', en: 'Split Ink' },
    build: (q) => ({
      spec: LS,
      sides: {
        front: [
          bg(LS, paper),
          rect('panel', -LS.bleedMm, -LS.bleedMm, 38 + LS.bleedMm, LS.heightMm + 2 * LS.bleedMm, ink, 1),
          { ...dot(LS, dots, 4, 0.5), w: 38 + LS.bleedMm, z: 2 },
          tx('first', 'first', 6, 25, 28, { font: 'display', sizePt: 12.5, weight: 700, color: onInk, lineHeight: 1.1 }),
          tx('last', 'last', 6, 31, 28, { font: 'display', sizePt: 12.5, weight: 700, color: onInk, lineHeight: 1.1 }),
          tx('title', 'title', 6, 36, 28, { sizePt: 8, color: softOnInk }),
          tx('org', 'org', 6, 41, 28, { sizePt: 7.5, color: mutedOnInk }),
          qr(57, 15, 24, q),
        ],
        back: [
          bg(LS, paper),
          tx('first', 'first', 7, 17, 62, { font: 'display', sizePt: 15, weight: 700, color: text }),
          tx('last', 'last', 7, 23.5, 62, { font: 'display', sizePt: 15, weight: 700, color: text }),
          rule('rule', 7, 27, 14, 0.5, ink),
          tx('title', 'title', 7, 32, 62, { sizePt: 8.5, color: muted }),
          ...rows(41, 7, 11.6),
        ],
      },
    }),
  },
  {
    id: 'vertical-block',
    name: { id: 'Vertikal Blok', en: 'Vertical Block' },
    build: (q) => ({
      spec: PT,
      sides: {
        front: [
          bg(PT, paper),
          rect('block', -PT.bleedMm, -PT.bleedMm, PT.widthMm + 2 * PT.bleedMm, 40 + PT.bleedMm, ink, 1),
          { ...dot(PT, dots, 4, 0.5), h: 40 + PT.bleedMm, z: 2 },
          tx('first', 'first', 6, 19, 43, { font: 'display', sizePt: 16, weight: 700, color: onInk, lineHeight: 1.1 }),
          tx('last', 'last', 6, 26, 43, { font: 'display', sizePt: 16, weight: 700, color: onInk, lineHeight: 1.1 }),
          rule('rule', 6, 29.5, 14, 0.5, softOnInk),
          tx('title', 'title', 6, 34, 43, { sizePt: 8.5, color: softOnInk }),
          tx('org', 'org', 6, 38.5, 43, { sizePt: 8, color: mutedOnInk }),
          qr(15.5, 50, 24, q),
          cap('cap', 15.5, 78, 24),
        ],
        back: [
          bg(PT, paper),
          tx('org', 'org', 6, 15, 43, { font: 'display', sizePt: 10, weight: 700, color: text }),
          rule('rule', 6, 18, 12, 0.5, ink),
          tx('first', 'first', 6, 28, 43, { font: 'display', sizePt: 15, weight: 700, color: text }),
          tx('last', 'last', 6, 34.5, 43, { font: 'display', sizePt: 15, weight: 700, color: text }),
          tx('title', 'title', 6, 39.5, 43, { sizePt: 8.5, color: muted }),
          ...rows(50, 6, 10.6),
        ],
      },
    }),
  },
  {
    id: 'vertical-clean',
    name: { id: 'Vertikal Rapi', en: 'Vertical Clean' },
    build: (q) => ({
      spec: PT,
      sides: {
        front: [
          bg(PT, paper),
          rect('mark', 23, 12, 9, 1.4, ink, 2),
          tx('first', 'first', 0, 26, 55, { font: 'display', sizePt: 19, weight: 700, color: text, align: 'center', lineHeight: 1.1 }),
          tx('last', 'last', 0, 34, 55, { font: 'display', sizePt: 19, weight: 700, color: text, align: 'center', lineHeight: 1.1 }),
          rule('rule', 20, 38, 15, 0.6, ink),
          tx('title', 'title', 0, 44, 55, { sizePt: 9, color: muted, align: 'center' }),
          tx('org', 'org', 0, 50, 55, { sizePt: 9, color: muted, align: 'center' }),
          qr(15.5, 56, 24, q),
          cap('cap', 0, 82, 55),
        ],
        back: [
          bg(PT, paper),
          tx('org', 'org', 0, 18, 55, { font: 'display', sizePt: 11, weight: 700, color: text, align: 'center' }),
          rule('rule', 20, 23, 15, 0.5, ink),
          tx('first', 'first', 0, 34, 55, { font: 'display', sizePt: 14, weight: 700, color: text, align: 'center' }),
          tx('last', 'last', 0, 40, 55, { font: 'display', sizePt: 14, weight: 700, color: text, align: 'center' }),
          tx('title', 'title', 0, 46, 55, { sizePt: 8.5, color: muted, align: 'center' }),
          tx('t0', 'phone', 0, 56, 55, { sizePt: 8.5, color: text, align: 'center' }),
          tx('t1', 'email', 0, 62, 55, { sizePt: 8.5, color: text, align: 'center' }),
          tx('t2', 'url', 0, 68, 55, { sizePt: 8.5, color: text, align: 'center' }),
          tri('corner', 45, 82, 10, 8, raise, 2),
        ],
      },
    }),
  },
];

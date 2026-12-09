/**
 * Editor helpers: hit-testing, snapping, resize, and element factories.
 * Pure (no DOM) so the maths can be reasoned about and tested separately.
 */
import type { CardElement, CardSpec, CardDesign, Side } from './card';

export type Handle = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';
export const HANDLES: Handle[] = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));
export const round1 = (v: number) => Math.round(v * 10) / 10;

let seq = 0;
export const nextId = (p: string) => `${p}-${(seq++).toString(36)}${Math.floor(Math.random() * 1e4).toString(36)}`;

const pointIn = (el: CardElement, x: number, y: number) => x >= el.x && x <= el.x + el.w && y >= el.y && y <= el.y + el.h;

/** Topmost selectable element under a point. Full-card fills are chosen from the layer list instead. */
export function hitTest(design: CardDesign, side: Side, x: number, y: number): CardElement | null {
  const W = design.spec.widthMm;
  const H = design.spec.heightMm;
  const els = design.sides[side].filter((e) => !e.hidden && !e.autoHidden && !e.locked).sort((a, b) => b.z - a.z);
  for (const el of els) {
    if (el.w >= W * 0.98 && el.h >= H * 0.98) continue;
    if (pointIn(el, x, y)) return el;
  }
  return null;
}

/** The tallest z on a side, so a new element sits on top. */
export function topZ(design: CardDesign, side: Side): number {
  return design.sides[side].reduce((m, e) => Math.max(m, e.z), 0);
}

export interface SnapResult {
  x: number;
  y: number;
  gx: number[];
  gy: number[];
}

/** Snap a moved element's edges to the card, its safe area, and other elements (within `thr` mm). */
export function snapMove(design: CardDesign, side: Side, moving: CardElement, x: number, y: number, thr = 1): SnapResult {
  const W = design.spec.widthMm;
  const H = design.spec.heightMm;
  const s = design.spec.safeMm;
  const tx = [0, W / 2, W, s, W - s];
  const ty = [0, H / 2, H, s, H - s];
  for (const el of design.sides[side]) {
    if (el.id === moving.id || el.hidden || el.autoHidden) continue;
    tx.push(el.x, el.x + el.w / 2, el.x + el.w);
    ty.push(el.y, el.y + el.h / 2, el.y + el.h);
  }
  const pick = (edges: number[], targets: number[]) => {
    let best: number | null = null;
    let bd = thr;
    for (const e of edges) for (const t of targets) {
      const d = Math.abs(e - t);
      if (d <= bd) {
        bd = d;
        best = t - e;
      }
    }
    return best;
  };
  const dx = pick([x, x + moving.w / 2, x + moving.w], tx);
  const dy = pick([y, y + moving.h / 2, y + moving.h], ty);
  const nx = x + (dx ?? 0);
  const ny = y + (dy ?? 0);
  const gx: number[] = [];
  const gy: number[] = [];
  if (dx != null) for (const t of tx) if ([nx, nx + moving.w / 2, nx + moving.w].some((v) => Math.abs(v - t) < 0.001)) gx.push(t);
  if (dy != null) for (const t of ty) if ([ny, ny + moving.h / 2, ny + moving.h].some((v) => Math.abs(v - t) < 0.001)) gy.push(t);
  return { x: nx, y: ny, gx, gy };
}

/** Resize a rect by dragging a handle to (x, y), with a minimum side length. */
export function resizeRect(rect: Rect, handle: Handle, x: number, y: number, min = 2): Rect {
  let { x: rx, y: ry, w: rw, h: rh } = rect;
  const right = rx + rw;
  const bottom = ry + rh;
  if (handle.includes('w')) {
    rx = x;
    rw = right - x;
  }
  if (handle.includes('e')) rw = x - rx;
  if (handle.includes('n')) {
    ry = y;
    rh = bottom - y;
  }
  if (handle.includes('s')) rh = y - ry;
  if (rw < min) {
    if (handle.includes('w')) rx = right - min;
    rw = min;
  }
  if (rh < min) {
    if (handle.includes('n')) ry = bottom - min;
    rh = min;
  }
  return { x: rx, y: ry, w: rw, h: rh };
}

/** A sensible default layer for each type, centred on the card. */
export function createElement(type: string, spec: CardSpec, z: number): CardElement {
  const cx = spec.widthMm / 2;
  const cy = spec.heightMm / 2;
  switch (type) {
    case 'text':
      return { id: nextId('tx'), type: 'text', value: 'Teks baru', font: 'body', sizePt: 10, weight: 500, color: '#8b8b91', align: 'left', x: cx - 25, y: cy + 2, w: 50, h: 6, lineHeight: 1.2, z };
    case 'shape':
      return { id: nextId('sh'), type: 'shape', kind: 'rect', fill: '#8b8b91', x: cx - 18, y: cy - 10, w: 36, h: 20, radius: 2, z };
    case 'pattern':
      return { id: nextId('pa'), type: 'pattern', kind: 'dots', color: '#c9c9ce', scale: 4, x: cx - 18, y: cy - 10, w: 36, h: 20, z };
    case 'icon':
      return { id: nextId('ic'), type: 'icon', source: 'set', name: 'globe', color: '#8b8b91', strokeWidth: 2, x: cx - 2, y: cy - 2, w: 4, h: 4, z };
    case 'divider':
      return { id: nextId('dv'), type: 'divider', color: '#8b8b91', style: 'solid', x: cx - 15, y: cy, w: 30, h: 0.5, z };
    case 'image':
      return { id: nextId('im'), type: 'image', href: '', fit: 'cover', shape: 'rect', x: cx - 12, y: cy - 12, w: 24, h: 24, z };
    case 'qr':
      return { id: nextId('qr'), type: 'qr', source: 'vcard', payload: '', fg: '#111113', bg: '#ffffff', margin: 2, moduleStyle: 'square', eyeStyle: 'square', x: cx - 11, y: cy - 11, w: 22, h: 22, z };
    default:
      return { id: nextId('tx'), type: 'text', value: '', sizePt: 10, color: '#17171a', x: cx, y: cy, w: 20, h: 5, z };
  }
}

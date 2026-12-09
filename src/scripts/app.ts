/**
 * Card Studio editor: template picker, select / move / resize / snap, zoom, full screen,
 * layer list, inspector, add palette, undo/redo.
 *
 * The card is only shown once the contact has some data (no sample card without a basis).
 * The QR element can be built from the contact (vCard) or an uploaded image (from QR Generator).
 */
import { buildPayload, type Fields } from '../lib/qr/payload';
import { bindContact, contactMap, ICON_NAMES, FONTS, FONT_LIST, type CardDesign, type CardElement, type ContactFields, type Side } from '../lib/card';
import { TEMPLATES } from '../lib/templates';
import { renderCanvas, renderSide } from '../lib/cardRender';
import { createElement, hitTest, nextId, resizeRect, round1, snapMove, topZ, type Handle, type Rect } from '../lib/editor';

/** Used only to render the template thumbnails, never the live card. */
const SAMPLE: ContactFields = {
  first: 'Fenton',
  last: 'Martin',
  title: 'Product Designer',
  org: 'Labs',
  phone: '+62 812 3456 7890',
  email: 'hello@fen.my.id',
  url: 'fen.my.id',
};

const MSG: Record<string, { id: string; en: string }> = {
  needName: { id: 'Isi minimal nama atau organisasi untuk kode QR.', en: 'Fill in at least a name or organisation for the QR.' },
  badEmail: { id: 'Alamat email tidak valid.', en: 'That email address is invalid.' },
  badPhone: { id: 'Nomor telepon tidak valid.', en: 'That phone number is invalid.' },
  badUrl: { id: 'Alamat web tidak valid.', en: 'That web address is invalid.' },
  unsafeUrl: { id: 'Alamat itu diblokir karena alasan keamanan.', en: 'That address is blocked for safety.' },
  empty: { id: 'Isi formulir dulu.', en: 'Fill in the form first.' },
  tooBig: { id: 'Berkas terlalu besar (maks 3 MB).', en: 'File too large (max 3 MB).' },
};

const UI: Record<string, string> = {
  up: 'M6 15l6-6 6 6',
  down: 'M6 9l6 6 6-6',
  eye: 'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  eyeOff: 'M3 3l18 18M10.6 10.6a3 3 0 0 0 4.2 4.2M9.9 5.1A10.5 10.5 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3.3 4M6.3 6.3A17 17 0 0 0 2 12s3.5 7 10 7c1 0 1.9-.1 2.7-.4',
  lock: 'M6 11V8a6 6 0 0 1 12 0v3M5 11h14v10H5z',
  unlock: 'M6 11V8a6 6 0 0 1 11.3-2.9M5 11h14v10H5z',
  trash: 'M4 7h16M9 7V5h6v2M6 7l1 13h10l1-13',
};

const icon = (d: string) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
const FULL_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/></svg>';
const EXIT_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/></svg>';

const $ = <T extends Element = HTMLElement>(s: string) => document.querySelector(s) as T | null;
const lang = () => (document.documentElement.lang === 'en' ? 'en' : 'id');
const t = (k: string) => (MSG[k] ? MSG[k][lang()] : k);
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// ---------- state ----------
let design: CardDesign;
let side: Side = 'front';
let selection: string | null = null;
let guides = true;
let zoom = 1;
let tplId = TEMPLATES[0].id;
let snapX: number[] = [];
let snapY: number[] = [];
let drag: { mode: 'move' | 'resize'; id: string; handle?: Handle; startX: number; startY: number; orig: Rect } | null = null;
let past: string[] = [];
let future: string[] = [];
let committed = '';
let qrText = '';
let replaceTarget: string | null = null;
let qrTarget: string | null = null;
let iconTarget: string | null = null;

let host: HTMLElement | null = null;
let inspectorEl: HTMLElement | null = null;
let layerList: HTMLElement | null = null;
let imageInput: HTMLInputElement | null = null;
let qrImageInput: HTMLInputElement | null = null;
let iconImageInput: HTMLInputElement | null = null;

const vcardText = (c: ContactFields) => {
  const r = buildPayload('vcard', c as Fields);
  return r.ok ? r.text : '';
};
const snapshot = () => JSON.stringify({ spec: design.spec, sides: design.sides });
const selEl = () => (selection ? design.sides[side].find((e) => e.id === selection) ?? null : null);
const byId = (id: string) => design.sides[side].find((e) => e.id === id) ?? null;

function readFields(): ContactFields {
  const c: ContactFields = {};
  document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('#contact-form [data-field]').forEach((el) => {
    (c as Record<string, string>)[el.dataset.field as string] = el.value;
  });
  return c;
}
const isBlank = (c: ContactFields) => Object.values(c).every((v) => !v || !String(v).trim());

// ---------- history ----------
function commit(): void {
  past.push(committed);
  if (past.length > 80) past.shift();
  committed = snapshot();
  future = [];
  autosave();
}
function applyState(s: string): void {
  const d = JSON.parse(s) as { spec: CardDesign['spec']; sides: CardDesign['sides'] };
  design.spec = d.spec;
  design.sides = d.sides;
  snapX = [];
  snapY = [];
  renderStage();
  renderLayers();
  renderInspector();
  updateInfo();
}
function undo(): void {
  if (!past.length) return;
  future.push(committed);
  committed = past.pop() as string;
  applyState(committed);
}
function redo(): void {
  if (!future.length) return;
  past.push(committed);
  committed = future.pop() as string;
  applyState(committed);
}

// ---------- rendering ----------
function renderCanvasOnly(): void {
  if (host) host.innerHTML = renderCanvas(design, side, { guides, selectedId: selection, snapX, snapY });
}
/** Show the card only when the contact has data; otherwise a quiet empty state. */
function renderStage(): void {
  const blank = isBlank(readFields());
  const empty = $('#stage-empty');
  if (host) host.hidden = blank;
  if (empty) empty.hidden = !blank;
  if (!blank) renderCanvasOnly();
}
function applyZoom(): void {
  if (host) host.style.width = `${zoom * 100}%`;
  const v = $('#zoom-val');
  if (v) v.textContent = `${Math.round(zoom * 100)}%`;
}
function setZoom(z: number): void {
  zoom = Math.min(4, Math.max(0.5, z));
  applyZoom();
}
/** Fit the canvas to the screen when full screen; otherwise honour the zoom. */
function fitStage(): void {
  if (!host) return;
  const st = $('#stage');
  const inFull = !!document.fullscreenElement || !!st?.classList.contains('stage-overlay');
  if (inFull && st) {
    const ratio = design.spec.widthMm / design.spec.heightMm;
    const availW = st.clientWidth - 48;
    const availH = st.clientHeight - 190;
    host.style.width = '100%';
    host.style.maxWidth = `${Math.max(120, Math.min(availW, availH * ratio))}px`;
  } else {
    host.style.maxWidth = '';
    applyZoom();
  }
}
function updateTabs(): void {
  document.querySelectorAll<HTMLButtonElement>('#seg-side button').forEach((b) => {
    b.setAttribute('aria-pressed', b.dataset.side === side ? 'true' : 'false');
  });
}
function updateInfo(): void {
  const info = $('#card-info');
  if (!info) return;
  const s = design.spec;
  const ori = s.widthMm >= s.heightMm ? 'Horizontal' : lang() === 'en' ? 'Vertical' : 'Vertikal';
  info.textContent = `${s.widthMm} \u00d7 ${s.heightMm} mm \u00b7 ${ori}`;
}
function labelFor(el: CardElement): string {
  switch (el.type) {
    case 'text':
      return el.value || 'Teks kosong';
    case 'shape':
      return `Bentuk: ${el.kind}`;
    case 'pattern':
      return `Pola: ${el.kind}`;
    case 'icon':
      return `Ikon: ${el.name}`;
    case 'divider':
      return 'Garis';
    case 'image':
      return 'Gambar';
    case 'qr':
      return el.source === 'image' ? 'Kode QR: Gambar' : 'Kode QR: vCard';
  }
}
function renderLayers(): void {
  if (!layerList) return;
  const els = [...design.sides[side]].sort((a, b) => b.z - a.z);
  layerList.innerHTML = '';
  for (const el of els) {
    const li = document.createElement('li');
    li.className = `layer${selection === el.id ? ' sel' : ''}${el.hidden ? ' off' : ''}`;
    li.setAttribute('data-id', el.id);
    li.innerHTML =
      `<span class="layer-name">${esc(labelFor(el))}</span>` +
      `<span class="layer-acts">` +
      `<button type="button" data-act="up" title="Naik">${icon(UI.up)}</button>` +
      `<button type="button" data-act="down" title="Turun">${icon(UI.down)}</button>` +
      `<button type="button" data-act="hide" title="Sembunyi">${icon(el.hidden ? UI.eyeOff : UI.eye)}</button>` +
      `<button type="button" data-act="lock" title="Kunci">${icon(el.locked ? UI.lock : UI.unlock)}</button>` +
      `<button type="button" data-act="del" title="Hapus">${icon(UI.trash)}</button>` +
      `</span>`;
    layerList.append(li);
  }
}
const fNum = (label: string, prop: string, v: number, step = 0.5) =>
  `<label class="fld"><span class="lbl">${label}</span><input type="number" step="${step}" data-prop="${prop}" data-kind="number" value="${round1(v)}"></label>`;
const fTxt = (label: string, prop: string, v: string) => `<label class="fld full"><span class="lbl">${label}</span><input type="text" data-prop="${prop}" data-kind="text" value="${esc(v)}"></label>`;
const fCol = (label: string, prop: string, v: string) => `<label class="fld"><span class="lbl">${label}</span><input type="color" data-prop="${prop}" data-kind="color" value="${v}"></label>`;
const fSel = (label: string, prop: string, opts: [string, string][], cur: string) =>
  `<label class="fld"><span class="lbl">${label}</span><select data-prop="${prop}" data-kind="select">${opts.map(([val, txt]) => `<option value="${val}"${val === cur ? ' selected' : ''}>${txt}</option>`).join('')}</select></label>`;

// ---------- visual pickers with live previews (same renderer as the card) ----------
const PV_SPEC = { widthMm: 24, heightMm: 24, bleedMm: 0, safeMm: 0 };
const previewCache = new Map<string, string>();
const PV_COLOR = '#8b8b91';
function preview(type: string, key: string, extra: Record<string, unknown>): string {
  const ck = `${type}:${key}`;
  const hit = previewCache.get(ck);
  if (hit) return hit;
  const el = { id: 'pv', type, x: 0, y: 0, w: 24, h: 24, z: 1, opacity: 1, ...extra };
  const design = { spec: PV_SPEC, sides: { front: [el], back: [] } } as unknown as CardDesign;
  const svg = renderSide(design, 'front', { guides: false, transparent: true });
  previewCache.set(ck, svg);
  return svg;
}
function pickerGrid(prop: string, items: { v: string; label: string; html: string }[], cur: string): string {
  return (
    `<div class="pick-grid">` +
    items
      .map((it) => `<button type="button" class="pick${it.v === cur ? ' sel' : ''}" data-pick="${prop}" data-value="${esc(it.v)}" title="${esc(it.label)}" aria-label="${esc(it.label)}" aria-pressed="${it.v === cur ? 'true' : 'false'}">${it.html}</button>`)
      .join('') +
    `</div>`
  );
}
function shapePicker(cur: string): string {
  const items = ([['rect', 'Kotak'], ['rounded', 'Kotak membulat'], ['circle', 'Lingkaran'], ['ellipse', 'Elips'], ['ring', 'Cincin'], ['triangle', 'Segitiga'], ['diamond', 'Berlian'], ['hexagon', 'Segi enam'], ['star', 'Bintang'], ['line', 'Garis tebal']] as [string, string][]).map(([v, l]) => {
    const extra: Record<string, unknown> = v === 'line' ? { kind: v, fill: PV_COLOR, y: 9, h: 6 } : v === 'ring' ? { kind: v, stroke: PV_COLOR, strokeWidth: 1.6 } : v === 'rounded' ? { kind: v, fill: PV_COLOR, radius: 6 } : { kind: v, fill: PV_COLOR };
    return { v, label: l, html: preview('shape', v, extra) };
  });
  return pickerGrid('kind', items, cur);
}
function patternPicker(cur: string): string {
  const items = ([['dots', 'Titik'], ['grid', 'Kisi'], ['hatch', 'Garis miring'], ['crosshatch', 'Silang'], ['waves', 'Gelombang'], ['zigzag', 'Zigzag'], ['hex', 'Sarang lebah'], ['lines', 'Garis horizontal'], ['vlines', 'Garis vertikal']] as [string, string][]).map(([v, l]) => ({ v, label: l, html: preview('pattern', v, { kind: v, scale: 4, color: PV_COLOR }) }));
  return pickerGrid('kind', items, cur);
}
function dividerPicker(cur: string): string {
  const items = ([['solid', 'Padat'], ['dashed', 'Putus-putus'], ['dotted', 'Titik-titik'], ['gradient', 'Gradasi']] as [string, string][]).map(([v, l]) => ({ v, label: l, html: preview('divider', v, { y: 10, h: 3, w: 24, color: PV_COLOR, style: v }) }));
  return pickerGrid('style', items, cur);
}
function iconPicker(cur: string): string {
  const items = ICON_NAMES.map((n) => ({ v: n, label: n, html: preview('icon', n, { source: 'set', name: n, color: PV_COLOR, strokeWidth: 2 }) }));
  return `<input type="search" class="icon-search" id="icon-search" placeholder="Cari ikon…" data-aria-id="Cari ikon" data-aria-en="Search icons" aria-label="Cari ikon" />` + pickerGrid('name', items, cur);
}
function fontPicker(cur: string): string {
  const current = FONT_LIST.find((f) => f.key === cur) ?? FONT_LIST[1];
  return (
    `<div class="dropdown">` +
    `<button type="button" class="dd-toggle" aria-haspopup="listbox" aria-expanded="false"><span class="font-sample" style="font-family:${FONTS[current.key]},sans-serif">${esc(current.name)}</span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></button>` +
    `<div class="dd-menu" role="listbox">` +
    FONT_LIST.map((f) => `<button type="button" class="dd-item${f.key === cur ? ' sel' : ''}" role="option" data-pick="font" data-value="${esc(f.key)}" aria-selected="${f.key === cur ? 'true' : 'false'}"><span class="font-sample" style="font-family:${FONTS[f.key]},sans-serif">${esc(f.name)}</span></button>`).join('') +
    `</div></div>`
  );
}
function qrStylePickers(el: { moduleStyle: string; eyeStyle: string }): string {
  const mk = (m: string, e: string) => preview('qr', `${m}-${e}`, { payload: 'CARD', moduleStyle: m, eyeStyle: e, fg: '#111113', bg: '#ffffff', margin: 1 });
  return (
    `<div class="igroup"><h3 class="igroup-h">Bentuk titik</h3>` +
    pickerGrid('moduleStyle', ([['square', 'Kotak'], ['rounded', 'Membulat'], ['dots', 'Titik'], ['hbar', 'Horizontal'], ['vbar', 'Vertikal'], ['diamond', 'Berlian']] as [string, string][]).map(([v, l]) => ({ v, label: l, html: mk(v, el.eyeStyle) })), el.moduleStyle) +
    `</div><div class="igroup"><h3 class="igroup-h">Bentuk mata</h3>` +
    pickerGrid('eyeStyle', ([['square', 'Kotak'], ['rounded', 'Membulat'], ['circle', 'Bulat']] as [string, string][]).map(([v, l]) => ({ v, label: l, html: mk(el.moduleStyle, v) })), el.eyeStyle) +
    `</div>`
  );
}

function renderInspector(): void {
  if (!inspectorEl) return;
  const el = selEl();
  if (!el) {
    inspectorEl.innerHTML = `<p class="hint">Pilih elemen di kanvas atau daftar lapisan.</p>`;
    return;
  }
  const pos =
    `<div class="igroup"><h3 class="igroup-h">Posisi &amp; Ukuran</h3><div class="grid2">` +
    fNum('X', 'x', el.x) + fNum('Y', 'y', el.y) + fNum('Lebar', 'w', el.w) + fNum('Tinggi', 'h', el.h) +
    fNum('Sudut', 'rot', el.rot ?? 0, 5) + fNum('Opasitas', 'opacity', el.opacity ?? 1, 0.1) +
    `</div></div>`;
  let body = '';
  if (el.type === 'text') {
    body =
      `<div class="igroup"><h3 class="igroup-h">Teks</h3>` + fTxt('Isi teks', 'value', el.value) + `<div class="grid2" style="margin-top:14px">` +
      fNum('Ukuran (pt)', 'sizePt', el.sizePt, 0.5) +
      fSel('Bobot', 'weight', [['400', '400'], ['500', '500'], ['600', '600'], ['700', '700']], String(el.weight ?? 400)) +
      fSel('Rata', 'align', [['left', 'Kiri'], ['center', 'Tengah'], ['right', 'Kanan']], el.align ?? 'left') +
      fNum('Jarak baris', 'lineHeight', el.lineHeight ?? 1.2, 0.05) +
      fNum('Jarak huruf', 'tracking', el.tracking ?? 0, 0.02) +
      fCol('Warna', 'color', el.color) +
      `</div>` +
      `<h3 class="igroup-h" style="margin-top:16px">Font</h3>` + fontPicker(el.font === 'display' ? 'jakarta' : el.font === 'body' ? 'inter' : el.font ?? 'inter') +
      `</div>`;
  } else if (el.type === 'shape') {
    body =
      `<div class="igroup"><h3 class="igroup-h">Jenis</h3>` + shapePicker(el.kind) +
      `<div class="grid2" style="margin-top:14px">` +
      fNum('Tumpul', 'radius', el.radius ?? 0, 0.5) +
      fCol('Isi', 'fill', el.fill ?? '#111113') +
      fCol('Garis', 'stroke', el.stroke ?? '#111113') +
      fNum('Tebal garis', 'strokeWidth', el.strokeWidth ?? 0, 0.1) +
      `</div></div>`;
  } else if (el.type === 'pattern') {
    body =
      `<div class="igroup"><h3 class="igroup-h">Jenis</h3>` + patternPicker(el.kind) +
      `<div class="grid2" style="margin-top:14px">` +
      fNum('Skala', 'scale', el.scale, 0.5) +
      fCol('Warna', 'color', el.color) +
      `</div></div>`;
  } else if (el.type === 'icon') {
    const src = el.source ?? 'set';
    body = `<div class="igroup"><h3 class="igroup-h">Sumber</h3><div class="grid2">` + fSel('Sumber', 'source', [['set', 'Set ikon'], ['image', 'Gambar (unggah)']], src) + (src === 'image' ? '' : fCol('Warna', 'color', el.color)) + `</div></div>`;
    if (src === 'image') {
      body += `<div class="igroup"><h3 class="igroup-h">Ikon</h3><button type="button" class="btn btn-ghost btn-sm" data-act="upload-icon">Unggah ikon (SVG/PNG)</button></div>`;
    } else {
      body += `<div class="igroup"><h3 class="igroup-h">Pilih ikon</h3>` + iconPicker(el.name) + `<div class="grid2" style="margin-top:14px">` + fNum('Tebal', 'strokeWidth', el.strokeWidth ?? 2, 0.1) + `</div></div>`;
    }
  } else if (el.type === 'divider') {
    body =
      `<div class="igroup"><h3 class="igroup-h">Gaya</h3>` + dividerPicker(el.style ?? 'solid') +
      `<div class="grid2" style="margin-top:14px">` +
      fCol('Warna', 'color', el.color) +
      `</div></div>`;
  } else if (el.type === 'qr') {
    const src = el.source ?? 'vcard';
    const fields =
      src === 'image'
        ? `<button type="button" class="btn btn-ghost btn-sm" data-act="upload-qr">Unggah QR (PNG/SVG)</button>` +
          `<div class="row" style="gap:8px"><button type="button" class="btn btn-ghost btn-sm" data-act="qr-from-contact">Ambil dari kontak (vCard)</button></div>`
        : `<div class="grid2">` +
          fCol('Warna kode', 'fg', el.fg) +
          fCol('Latar', 'bg', el.bg) +
          fNum('Tepi kosong', 'margin', el.margin, 1) +
          `</div>` + qrStylePickers(el);
    body =
      `<div class="igroup"><h3 class="igroup-h">Kode QR</h3><div class="grid2">` +
      fSel('Sumber', 'source', [['vcard', 'vCard dari kontak'], ['image', 'Gambar (unggah)']], src) +
      `</div><div style="margin-top:14px">${fields}</div></div>`;
  } else if (el.type === 'image') {
    body =
      `<div class="igroup"><h3 class="igroup-h">Gambar</h3><div class="grid2">` +
      fSel('Penyesuaian', 'fit', [['cover', 'Isi penuh'], ['contain', 'Muat semua']], el.fit ?? 'cover') +
      `</div><button type="button" class="btn btn-ghost btn-sm" data-act="replace-image">Ganti gambar</button></div>`;
  }
  inspectorEl.innerHTML = body + pos;
}
function updateInspectorValues(): void {
  const el = selEl();
  if (!el || !inspectorEl) return;
  const set = (prop: string, v: number) => {
    const i = inspectorEl?.querySelector<HTMLInputElement>(`[data-prop="${prop}"]`);
    if (i && document.activeElement !== i) i.value = String(round1(v));
  };
  set('x', el.x);
  set('y', el.y);
  set('w', el.w);
  set('h', el.h);
}
function renderAll(): void {
  renderStage();
  renderLayers();
  renderInspector();
  updateTabs();
  updateInfo();
  fitStage();
}
function buildThumbs(): void {
  const list = $('#template-list');
  if (!list) return;
  list.innerHTML = '';
  for (const tpl of TEMPLATES) {
    const d = tpl.build(vcardText(SAMPLE));
    bindContact(d, contactMap(SAMPLE), vcardText(SAMPLE));
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `tpl${tpl.id === tplId ? ' active' : ''}`;
    btn.setAttribute('data-tpl', tpl.id);
    btn.innerHTML = `<span class="thumb">${renderSide(d, 'front')}</span><span class="tpl-name">${tpl.name[lang()]}</span>`;
    list.append(btn);
  }
}
function updateTplLabel(): void {
  const el = $('#tpl-current');
  const tpl = TEMPLATES.find((t) => t.id === tplId);
  if (el && tpl) el.textContent = tpl.name[lang()];
}

// ---------- full screen ----------
function updateFullBtn(): void {
  const b = $('#cv-full');
  const st = $('#stage');
  const on = !!document.fullscreenElement || !!st?.classList.contains('stage-overlay');
  if (b) {
    b.innerHTML = on ? EXIT_ICON : FULL_ICON;
    const id = on ? 'Perkecil pratinjau' : 'Perbesar pratinjau';
    const en = on ? 'Shrink preview' : 'Enlarge preview';
    b.setAttribute('data-aria-id', id);
    b.setAttribute('data-aria-en', en);
    b.setAttribute('aria-label', lang() === 'en' ? en : id);
    b.classList.toggle('on', on);
  }
  fitStage();
}
function toggleFull(): void {
  const st = $('#stage');
  if (!st) return;
  if (document.fullscreenElement) {
    document.exitFullscreen?.();
    return;
  }
  if (st.classList.contains('stage-overlay')) {
    st.classList.remove('stage-overlay');
    updateFullBtn();
    return;
  }
  const req = (st as HTMLElement & { requestFullscreen?: () => Promise<void> }).requestFullscreen;
  if (req) req.call(st).catch(() => { st.classList.add('stage-overlay'); updateFullBtn(); });
  else {
    st.classList.add('stage-overlay');
    updateFullBtn();
  }
}

// ---------- pointer: select / move / resize ----------
function toMm(ev: PointerEvent): { x: number; y: number } {
  const svg = host?.querySelector('svg');
  if (!svg) return { x: 0, y: 0 };
  const pt = svg.createSVGPoint();
  pt.x = ev.clientX;
  pt.y = ev.clientY;
  const m = svg.getScreenCTM();
  if (!m) return { x: 0, y: 0 };
  const p = pt.matrixTransform(m.inverse());
  return { x: p.x - design.spec.bleedMm, y: p.y - design.spec.bleedMm };
}
function onDown(ev: PointerEvent): void {
  const target = ev.target as Element;
  const handle = target.closest('[data-handle]')?.getAttribute('data-handle') as Handle | undefined;
  const { x, y } = toMm(ev);
  const el = selEl();
  if (el && handle) {
    drag = { mode: 'resize', id: el.id, handle, startX: x, startY: y, orig: { x: el.x, y: el.y, w: el.w, h: el.h } };
    host?.setPointerCapture(ev.pointerId);
    ev.preventDefault();
    return;
  }
  const hit = hitTest(design, side, x, y);
  if (hit) {
    if (selection !== hit.id) {
      selection = hit.id;
      renderLayers();
      renderInspector();
    }
    drag = { mode: 'move', id: hit.id, startX: x, startY: y, orig: { x: hit.x, y: hit.y, w: hit.w, h: hit.h } };
    host?.setPointerCapture(ev.pointerId);
    ev.preventDefault();
    renderCanvasOnly();
  } else {
    selection = null;
    renderAll();
  }
}
function onMove(ev: PointerEvent): void {
  if (!drag) return;
  const el = byId(drag.id);
  if (!el) return;
  const { x, y } = toMm(ev);
  if (drag.mode === 'move') {
    const r = snapMove(design, side, el, drag.orig.x + (x - drag.startX), drag.orig.y + (y - drag.startY));
    el.x = round1(r.x);
    el.y = round1(r.y);
    snapX = r.gx;
    snapY = r.gy;
  } else {
    const r = resizeRect(drag.orig, drag.handle as Handle, x, y);
    el.x = round1(r.x);
    el.y = round1(r.y);
    el.w = round1(r.w);
    el.h = round1(r.h);
    snapX = [];
    snapY = [];
  }
  renderCanvasOnly();
  updateInspectorValues();
}
function onUp(ev: PointerEvent): void {
  if (!drag) return;
  drag = null;
  snapX = [];
  snapY = [];
  commit();
  renderCanvasOnly();
  try {
    host?.releasePointerCapture(ev.pointerId);
  } catch {
    /* ignore */
  }
}

// ---------- actions ----------
function addElement(type: string): void {
  if (type === 'image') {
    replaceTarget = null;
    imageInput?.click();
    return;
  }
  const el = createElement(type, design.spec, topZ(design, side) + 1);
  if (el.type === 'qr') {
    el.payload = qrText;
    el.source = 'vcard';
  }
  design.sides[side].push(el);
  selection = el.id;
  commit();
  renderAll();
}
function handleLayerAct(id: string, act: string): void {
  const el = byId(id);
  if (!el) return;
  if (act === 'del') {
    design.sides[side] = design.sides[side].filter((e) => e.id !== id);
    if (selection === id) selection = null;
  } else if (act === 'hide') {
    el.hidden = !el.hidden;
  } else if (act === 'lock') {
    el.locked = !el.locked;
  } else if (act === 'up' || act === 'down') {
    const arr = [...design.sides[side]].sort((a, b) => a.z - b.z);
    const i = arr.findIndex((e) => e.id === id);
    const j = i + (act === 'up' ? 1 : -1);
    if (j >= 0 && j < arr.length) {
      [arr[i], arr[j]] = [arr[j], arr[i]];
      arr.forEach((e, k) => (e.z = k));
    }
  }
  commit();
  renderAll();
}
function duplicateSelected(): void {
  const el = selEl();
  if (!el || el.locked) return;
  const copy = JSON.parse(JSON.stringify(el)) as CardElement;
  copy.id = nextId(el.type.slice(0, 2));
  copy.x = round1(copy.x + 3);
  copy.y = round1(copy.y + 3);
  copy.z = topZ(design, side) + 1;
  design.sides[side].push(copy);
  selection = copy.id;
  commit();
  renderAll();
}
function nudge(dx: number, dy: number): void {
  const el = selEl();
  if (!el || el.locked) return;
  el.x = round1(el.x + dx);
  el.y = round1(el.y + dy);
  commit();
  renderCanvasOnly();
  updateInspectorValues();
}

// ---------- contact binding ----------
function onContact(): void {
  const typed = readFields();
  const r = buildPayload('vcard', typed as Fields);
  qrText = r.ok ? r.text : '';
  bindContact(design, contactMap(typed), qrText);
  const msg = $('#qr-msg');
  if (msg) {
    if (!r.ok && !isBlank(typed)) {
      msg.textContent = t(r.error);
      msg.hidden = false;
    } else msg.hidden = true;
  }
  const box = $('#payload-box');
  const pre = $('#payload-text');
  if (pre) pre.textContent = qrText;
  if (box) box.hidden = !qrText;
  renderStage();
  renderLayers();
  renderInspector();
  autosave();
}

// ---------- templates ----------
function applyTemplate(id: string): void {
  const tpl = TEMPLATES.find((x) => x.id === id);
  if (!tpl || id === tplId) return;
  tplId = id;
  const typed = readFields();
  qrText = vcardText(typed);
  design = tpl.build(qrText);
  bindContact(design, contactMap(typed), qrText);
  selection = null;
  snapX = [];
  snapY = [];
  zoom = 1;
  commit();
  renderAll();
  buildThumbs();
  updateTplLabel();
  const sec = document.getElementById('tpl-sec') as HTMLDetailsElement | null;
  if (sec) sec.open = false;
}

// ---------- import from QR Generator (?vcard=<base64>) ----------
function unescapeVcard(v: string): string {
  return v.replace(/\\n/gi, '\n').replace(/\\,/g, ',').replace(/\\;/g, ';').replace(/\\\\/g, '\\');
}
function parseVcard(text: string): ContactFields {
  const out: ContactFields = {};
  for (const line of text.split(/\r?\n/)) {
    const idx = line.indexOf(':');
    if (idx < 0) continue;
    const key = line.slice(0, idx).split(';')[0].toUpperCase();
    const val = line.slice(idx + 1);
    if (key === 'N') {
      const p = val.split(';');
      out.last = unescapeVcard(p[0] ?? '');
      out.first = unescapeVcard(p[1] ?? '');
    } else if (key === 'ORG') out.org = unescapeVcard(val);
    else if (key === 'TITLE') out.title = unescapeVcard(val);
    else if (key === 'TEL' && !out.phone) out.phone = unescapeVcard(val);
    else if (key === 'EMAIL' && !out.email) out.email = unescapeVcard(val);
    else if (key === 'URL' && !out.url) out.url = unescapeVcard(val);
    else if (key === 'ADR' && !out.address) out.address = unescapeVcard(val.replace(/^;+|;+$/g, '').replace(/;+/g, ', '));
    else if (key === 'NOTE' && !out.note) out.note = unescapeVcard(val);
  }
  return out;
}
function importVcardParam(): boolean {
  const params = new URLSearchParams(location.search);
  const raw = params.get('vcard') || params.get('data');
  if (!raw) return false;
  let text = '';
  try {
    const bin = atob(raw.replace(/-/g, '+').replace(/_/g, '/'));
    text = new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
  } catch {
    return false;
  }
  if (!/BEGIN:VCARD/i.test(text)) return false;
  const f = parseVcard(text);
  const form = $('#contact-form');
  if (!form) return false;
  for (const [k, v] of Object.entries(f)) {
    const inp = form.querySelector<HTMLInputElement | HTMLTextAreaElement>(`[data-field="${k}"]`);
    if (inp && v) inp.value = v;
  }
  onContact();
  return true;
}

// ---------- storage, saved cards, export/import ----------
const KS = { active: 'card-studio:v1:active', saved: 'card-studio:v1:saved', ack: 'card-studio:v1:ack' };
interface SavedCard {
  id: string;
  name: string;
  contact: ContactFields;
  spec: CardDesign['spec'];
  sides: CardDesign['sides'];
  at: number;
}
const _get = (k: string) => {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
};
const _set = (k: string, v: string) => {
  try {
    localStorage.setItem(k, v);
  } catch {
    /* quota or blocked */
  }
};
const _del = (k: string) => {
  try {
    localStorage.removeItem(k);
  } catch {
    /* ignore */
  }
};
function toast(msg: string): void {
  (window as unknown as { csToast?: (m: string) => void }).csToast?.(msg);
}
function loadSaved(): SavedCard[] {
  try {
    const a = JSON.parse(_get(KS.saved) || '[]');
    return Array.isArray(a) ? (a as SavedCard[]) : [];
  } catch {
    return [];
  }
}
function persistSaved(list: SavedCard[]): void {
  _set(KS.saved, JSON.stringify(list.slice(0, 30)));
}
function currentRecord(): SavedCard {
  const c = readFields();
  const name = contactMap(c).name || 'Kartu tanpa nama';
  return { id: name, name, contact: c, spec: design.spec, sides: design.sides, at: Date.now() };
}
let saveTimer: number | undefined;
function autosave(): void {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = window.setTimeout(() => {
    if (isBlank(readFields())) return;
    const rec = currentRecord();
    _set(KS.active, JSON.stringify(rec));
    persistSaved([rec, ...loadSaved().filter((x) => x.name !== rec.name)]);
    renderSaved();
  }, 800);
}
function loadCard(it: SavedCard, quiet = false): void {
  try {
    design.spec = it.spec ?? design.spec;
    design.sides = JSON.parse(JSON.stringify(it.sides ?? design.sides));
  } catch {
    return;
  }
  const form = $('#contact-form');
  for (const [k, v] of Object.entries(it.contact ?? {})) {
    const inp = form?.querySelector<HTMLInputElement | HTMLTextAreaElement>(`[data-field="${k}"]`);
    if (inp) inp.value = v ?? '';
  }
  selection = null;
  zoom = 1;
  onContact();
  renderAll();
  commit();
  if (!quiet) toast('Kartu dimuat.');
}
function loadActive(): void {
  const raw = _get(KS.active);
  if (!raw) return;
  try {
    loadCard(JSON.parse(raw) as SavedCard, true);
  } catch {
    /* ignore */
  }
}
function renderSaved(): void {
  const list = $('#saved-list');
  const empty = $('#saved-empty');
  const clear = $('#data-clear');
  if (!list) return;
  const items = loadSaved();
  if (empty) empty.hidden = items.length > 0;
  if (clear) clear.hidden = items.length === 0;
  list.innerHTML = '';
  for (const it of items) {
    const li = document.createElement('li');
    li.className = 'item';
    li.setAttribute('data-id', it.id);
    li.innerHTML =
      `<span class="thumb">${renderSide({ spec: it.spec, sides: it.sides } as CardDesign, 'front', {})}</span>` +
      `<span class="item-body"><span class="item-type">Card Studio</span><span class="item-text"></span>` +
      `<span class="acts"><button type="button" class="btn btn-primary btn-sm" data-act="load" data-id="${esc(it.id)}">Gunakan</button><button type="button" class="btn btn-ghost btn-sm" data-act="del" data-id="${esc(it.id)}">Hapus</button></span></span>`;
    const text = li.querySelector('.item-text');
    if (text) text.textContent = it.name;
    list.append(li);
  }
}
function exportData(): void {
  const data = { schema: 'card-studio-data', version: 1, exportedAt: new Date().toISOString(), active: JSON.parse(_get(KS.active) || 'null'), saved: loadSaved() };
  downloadBlob(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }), `card-studio-${new Date().toISOString().slice(0, 10)}.json`);
  toast('Data diekspor.');
}
function importData(file: File): void {
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const d = JSON.parse(String(reader.result)) as { saved?: SavedCard[]; active?: SavedCard } | SavedCard[];
      const incoming = Array.isArray(d) ? d : Array.isArray(d.saved) ? d.saved : [];
      const byName = new Map<string, SavedCard>();
      for (const x of [...incoming, ...loadSaved()]) if (x && x.name) byName.set(x.name, x);
      persistSaved([...byName.values()]);
      if (!Array.isArray(d) && d.active) _set(KS.active, JSON.stringify(d.active));
      renderSaved();
      toast('Data diimpor.');
    } catch {
      toast('Berkas tidak valid.');
    }
  };
  reader.readAsText(file);
}
function clearData(): void {
  _del(KS.active);
  _del(KS.saved);
  renderSaved();
  toast('Data dihapus.');
}

// ---------- disclaimer gate ----------
function setGate(): void {
  const accepted = _get(KS.ack) === 'yes';
  const gate = $('#gate');
  const app = $('#app');
  if (gate) gate.hidden = accepted;
  if (app) app.hidden = !accepted;
  const cb = $<HTMLInputElement>('#ack');
  const btn = $<HTMLButtonElement>('#ack-btn');
  if (accepted && cb) {
    cb.checked = true;
    if (btn) btn.disabled = false;
  }
}

// ---------- export: PNG / SVG / print ----------
function downloadBlob(blob: Blob, name: string): void {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
const FONT_FILES: Record<string, string[]> = {
  "'Plus Jakarta Sans'": ['plus-jakarta-sans-latin-400-normal.woff2', 'plus-jakarta-sans-latin-500-normal.woff2', 'plus-jakarta-sans-latin-600-normal.woff2', 'plus-jakarta-sans-latin-700-normal.woff2'],
  "'Inter'": ['inter-latin-var.woff2'],
  "'Poppins'": ['poppins-latin-400-normal.woff2', 'poppins-latin-700-normal.woff2'],
  "'Playfair Display'": ['playfair-display-latin-400-normal.woff2', 'playfair-display-latin-700-normal.woff2'],
  "'Space Grotesk'": ['space-grotesk-latin-400-normal.woff2', 'space-grotesk-latin-700-normal.woff2'],
  "'Roboto Mono'": ['roboto-mono-latin-400-normal.woff2'],
};
/** Inline the used fonts into the SVG so a rasterised PNG matches the preview. */
async function withFonts(svg: string): Promise<string> {
  const used = new Set<string>();
  const re = /font-family="([^"]+)"/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(svg))) {
    const f = m[1].split(',')[0].trim();
    if (FONT_FILES[f]) used.add(f);
  }
  if (!used.size) return svg;
  let css = '';
  for (const fam of used) {
    for (const file of FONT_FILES[fam]) {
      try {
        const buf = await (await fetch(`fonts/${file}`)).arrayBuffer();
        const bytes = new Uint8Array(buf);
        let bin = '';
        for (let i = 0; i < bytes.length; i += 8192) bin += String.fromCharCode(...bytes.subarray(i, i + 8192));
        css += `@font-face{font-family:${fam};font-style:normal;font-weight:400 900;src:url(data:font/woff2;base64,${btoa(bin)}) format('woff2')}`;
      } catch {
        /* font not available offline */
      }
    }
  }
  return svg.replace('<defs>', `<defs><style>${css}</style>`);
}
async function sidePng(sd: Side, dpi = 300): Promise<Blob> {
  let svg = await withFonts(renderSide(design, sd, { guides: false }));
  const W = design.spec.widthMm + 2 * design.spec.bleedMm;
  const H = design.spec.heightMm + 2 * design.spec.bleedMm;
  const px = Math.round((W * dpi) / 25.4);
  const py = Math.round((H * dpi) / 25.4);
  svg = svg.replace('<svg ', `<svg width="${px}" height="${py}" `);
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }));
  const img = new Image();
  await new Promise((res, rej) => {
    img.onload = () => res(null);
    img.onerror = () => rej(new Error('svg'));
    img.src = url;
  });
  const cv = document.createElement('canvas');
  cv.width = px;
  cv.height = py;
  const ctx = cv.getContext('2d');
  if (ctx) ctx.drawImage(img, 0, 0, px, py);
  URL.revokeObjectURL(url);
  return await new Promise<Blob>((res) => cv.toBlob((b) => res(b as Blob), 'image/png'));
}
function printCard(): void {
  const area = document.getElementById('print-area');
  if (!area) return;
  area.innerHTML = `<div class="print-page">${renderSide(design, 'front', { guides: false })}</div><div class="print-page">${renderSide(design, 'back', { guides: false })}</div>`;
  window.print();
}

// ---------- export: PDF (pdf-lib, same library as Impose) ----------
const PDFLIB_SRI = 'sha384-weMABwrltA6jWR8DDe9Jp5blk+tZQh7ugpCsF3JwSA53WZM9/14PjS5LAJNHNjAI';
interface PdfImage {
  width: number;
  height: number;
}
interface PdfPage {
  drawImage(img: PdfImage, o: { x: number; y: number; width: number; height: number }): void;
}
interface PdfDoc {
  embedPng(bytes: Uint8Array): Promise<PdfImage>;
  addPage(size: [number, number]): PdfPage;
  save(): Promise<Uint8Array>;
}
interface PdfLib {
  PDFDocument: { create(): Promise<PdfDoc> };
}
async function loadPdfLib(): Promise<PdfLib> {
  const g = window as unknown as { PDFLib?: PdfLib };
  if (g.PDFLib) return g.PDFLib;
  await new Promise<void>((res, rej) => {
    const s = document.createElement('script');
    s.src = 'vendor/pdf-lib.min.js';
    s.integrity = PDFLIB_SRI;
    s.crossOrigin = 'anonymous';
    s.onload = () => res();
    s.onerror = () => rej(new Error('pdflib'));
    document.head.append(s);
  });
  const lib = (window as unknown as { PDFLib?: PdfLib }).PDFLib;
  if (!lib) throw new Error('pdflib');
  return lib;
}
/** Print-ready PDF at trim + bleed (94 x 59 mm), one page per side, for Impose. */
async function exportPdf(): Promise<void> {
  const P = await loadPdfLib();
  const doc = await P.PDFDocument.create();
  const mm = 72 / 25.4;
  const W = (design.spec.widthMm + 2 * design.spec.bleedMm) * mm;
  const H = (design.spec.heightMm + 2 * design.spec.bleedMm) * mm;
  for (const sd of ['front', 'back'] as Side[]) {
    const bytes = new Uint8Array(await (await sidePng(sd, 300)).arrayBuffer());
    const img = await doc.embedPng(bytes);
    const page = doc.addPage([W, H]);
    page.drawImage(img, { x: 0, y: 0, width: W, height: H });
  }
  const out = await doc.save();
  downloadBlob(new Blob([out as BlobPart], { type: 'application/pdf' }), `card-${new Date().toISOString().slice(0, 10)}.pdf`);
}

// ---------- init ----------
function init(): void {
  host = $('#canvas-host');
  inspectorEl = $('#inspector');
  layerList = $('#layer-list');
  imageInput = $('#add-image') as HTMLInputElement | null;
  qrImageInput = $('#qr-image') as HTMLInputElement | null;
  iconImageInput = $('#icon-image') as HTMLInputElement | null;

  design = TEMPLATES[0].build('');
  bindContact(design, contactMap({}), '');
  committed = snapshot();
  renderAll();
  buildThumbs();
  updateTplLabel();
  updateFullBtn();
  const urlImported = importVcardParam();
  setGate();
  renderSaved();
  if (!urlImported) loadActive();

  $('#contact-form')?.addEventListener('input', onContact);

  $('#ack')?.addEventListener('change', (e) => {
    const btn = $<HTMLButtonElement>('#ack-btn');
    if (btn) btn.disabled = !(e.target as HTMLInputElement).checked;
  });
  $('#ack-btn')?.addEventListener('click', () => {
    _set(KS.ack, 'yes');
    setGate();
    toast('Terima kasih.');
  });
  $('#disclaimer-link')?.addEventListener('click', (e) => {
    e.preventDefault();
    setGate();
    document.getElementById('gate')?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  });
  $('#dl-png')?.addEventListener('click', async () => {
    const b = $<HTMLButtonElement>('#dl-png');
    if (b) b.disabled = true;
    try {
      downloadBlob(await sidePng(side), `card-${side}.png`);
    } catch {
      toast('Gagal membuat PNG.');
    }
    if (b) b.disabled = false;
  });
  $('#dl-svg')?.addEventListener('click', () => downloadBlob(new Blob([renderSide(design, side, { guides: false })], { type: 'image/svg+xml' }), `card-${side}.svg`));
  $('#dl-pdf')?.addEventListener('click', async () => {
    const b = $<HTMLButtonElement>('#dl-pdf');
    if (b) b.disabled = true;
    try {
      await exportPdf();
    } catch {
      toast('Gagal membuat PDF.');
    }
    if (b) b.disabled = false;
  });
  $('#print-card')?.addEventListener('click', printCard);
  $('#data-export')?.addEventListener('click', exportData);
  $('#data-import')?.addEventListener('click', () => $<HTMLInputElement>('#data-file')?.click());
  $('#data-file')?.addEventListener('change', (e) => {
    const f = (e.target as HTMLInputElement).files?.[0];
    if (f) importData(f);
    (e.target as HTMLInputElement).value = '';
  });
  $('#data-clear')?.addEventListener('click', clearData);
  $('#saved-list')?.addEventListener('click', (e) => {
    const li = (e.target as Element).closest('.item');
    const act = (e.target as Element).closest('[data-act]');
    if (!li || !act) return;
    const id = li.getAttribute('data-id');
    const it = loadSaved().find((x) => x.id === id);
    if (!it) return;
    if (act.getAttribute('data-act') === 'load') loadCard(it);
    else if (act.getAttribute('data-act') === 'del') {
      persistSaved(loadSaved().filter((x) => x.id !== id));
      renderSaved();
    }
  });

  $('#template-list')?.addEventListener('click', (e) => {
    const btn = (e.target as Element).closest('[data-tpl]');
    if (btn) applyTemplate(btn.getAttribute('data-tpl') as string);
  });

  $('#seg-side')?.addEventListener('click', (e) => {
    const b = (e.target as Element).closest('button');
    if (!b) return;
    side = (b.getAttribute('data-side') as Side) ?? 'front';
    selection = null;
    renderAll();
  });

  $('#zoom-bar')?.addEventListener('click', (e) => {
    const b = (e.target as Element).closest('[data-zoom]');
    if (!b) return;
    const act = b.getAttribute('data-zoom');
    if (act === 'in') setZoom(zoom + 0.25);
    else if (act === 'out') setZoom(zoom - 0.25);
    else setZoom(1);
  });

  $('#cv-full')?.addEventListener('click', toggleFull);
  document.addEventListener('fullscreenchange', updateFullBtn);
  document.addEventListener('webkitfullscreenchange', updateFullBtn);
  window.addEventListener('resize', fitStage);

  const g = $<HTMLInputElement>('#toggle-guides');
  if (g) g.addEventListener('change', () => {
    guides = g.checked;
    renderCanvasOnly();
  });

  host?.addEventListener('pointerdown', onDown);
  host?.addEventListener('pointermove', onMove);
  host?.addEventListener('pointerup', onUp);
  host?.addEventListener('pointercancel', onUp);

  $('#palette')?.addEventListener('click', (e) => {
    const btn = (e.target as Element).closest('[data-add]');
    if (btn) addElement(btn.getAttribute('data-add') as string);
  });

  layerList?.addEventListener('click', (e) => {
    const li = (e.target as Element).closest('.layer');
    if (!li) return;
    const id = li.getAttribute('data-id') as string;
    const act = (e.target as Element).closest('[data-act]');
    if (act) handleLayerAct(id, act.getAttribute('data-act') as string);
    else {
      selection = id;
      renderAll();
    }
  });

  inspectorEl?.addEventListener('input', (e) => {
    const target = e.target as HTMLInputElement;
    if (target.id === 'icon-search') {
      const q = target.value.trim().toLowerCase();
      inspectorEl?.querySelectorAll('.pick[data-pick="name"]').forEach((b) => {
        const name = (b.getAttribute('data-value') || '').toLowerCase();
        (b as HTMLElement).hidden = q.length > 0 && !name.includes(q);
      });
      return;
    }
    const el = selEl();
    const prop = target.dataset.prop;
    if (!el || !prop) return;
    const v: string | number = target.dataset.kind === 'number' ? parseFloat(target.value) || 0 : target.value;
    (el as unknown as Record<string, unknown>)[prop] = v;
    if (prop === 'value' && el.type === 'text') el.link = undefined;
    if (prop === 'source') renderInspector();
    renderCanvasOnly();
    renderLayers();
  });
  inspectorEl?.addEventListener('change', () => commit());
  inspectorEl?.addEventListener('click', (e) => {
    const dd = (e.target as Element).closest('.dd-toggle');
    if (dd) {
      const wrap = dd.closest('.dropdown');
      const wasOpen = wrap?.classList.contains('open') ?? false;
      inspectorEl?.querySelectorAll('.dropdown.open').forEach((d) => d.classList.remove('open'));
      if (wrap && !wasOpen) wrap.classList.add('open');
      return;
    }
    const pick = (e.target as Element).closest('[data-pick]');
    if (pick) {
      const el = selEl();
      const prop = pick.getAttribute('data-pick');
      const value = pick.getAttribute('data-value');
      if (el && prop && value != null) {
        (el as unknown as Record<string, unknown>)[prop] = value;
        commit();
        renderInspector();
        renderLayers();
        renderCanvasOnly();
      }
      return;
    }
    const act = (e.target as Element).closest('[data-act]');
    if (!act) return;
    const a = act.getAttribute('data-act');
    if (a === 'replace-image') {
      replaceTarget = selection;
      imageInput?.click();
    } else if (a === 'upload-qr') {
      const el = selEl();
      if (el && el.type === 'qr') {
        qrTarget = el.id;
        qrImageInput?.click();
      }
    } else if (a === 'upload-icon') {
      const el = selEl();
      if (el && el.type === 'icon') {
        iconTarget = el.id;
        iconImageInput?.click();
      }
    } else if (a === 'qr-from-contact') {
      const el = selEl();
      if (el && el.type === 'qr') {
        el.source = 'vcard';
        el.payload = qrText;
        commit();
        renderInspector();
        renderLayers();
        renderCanvasOnly();
      }
    }
  });

  const readImage = (file: File, cb: (href: string) => void) => {
    if (file.size > 3 * 1024 * 1024) {
      const m = $('#qr-msg');
      if (m) {
        m.textContent = t('tooBig');
        m.hidden = false;
      }
      return;
    }
    const reader = new FileReader();
    reader.onload = () => cb(String(reader.result));
    reader.readAsDataURL(file);
  };

  imageInput?.addEventListener('change', () => {
    const file = imageInput?.files?.[0];
    if (!file) return;
    readImage(file, (href) => {
      if (replaceTarget) {
        const el = byId(replaceTarget);
        if (el && el.type === 'image') el.href = href;
      } else {
        const el = createElement('image', design.spec, topZ(design, side) + 1);
        if (el.type === 'image') el.href = href;
        design.sides[side].push(el);
        selection = el.id;
      }
      replaceTarget = null;
      commit();
      renderAll();
    });
    imageInput!.value = '';
  });

  qrImageInput?.addEventListener('change', () => {
    const file = qrImageInput?.files?.[0];
    if (!file) return;
    readImage(file, (href) => {
      const el = qrTarget ? byId(qrTarget) : null;
      if (el && el.type === 'qr') {
        el.source = 'image';
        el.href = href;
        commit();
        renderInspector();
        renderLayers();
        renderCanvasOnly();
      }
      qrTarget = null;
    });
    qrImageInput!.value = '';
  });

  iconImageInput?.addEventListener('change', () => {
    const file = iconImageInput?.files?.[0];
    if (!file) return;
    readImage(file, (href) => {
      const el = iconTarget ? byId(iconTarget) : null;
      if (el && el.type === 'icon') {
        el.source = 'image';
        el.href = href;
        commit();
        renderInspector();
        renderLayers();
        renderCanvasOnly();
      }
      iconTarget = null;
    });
    iconImageInput!.value = '';
  });

  document.addEventListener('keydown', (e) => {
    const tag = (e.target as HTMLElement)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || (e.target as HTMLElement)?.isContentEditable) return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      e.shiftKey ? redo() : undo();
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
      e.preventDefault();
      redo();
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd') {
      e.preventDefault();
      duplicateSelected();
      return;
    }
    if (e.key === 'Delete' || e.key === 'Backspace') {
      if (selection) {
        e.preventDefault();
        handleLayerAct(selection, 'del');
      }
      return;
    }
    const step = e.shiftKey ? 0.5 : 1;
    if (e.key === 'ArrowLeft') nudge(-step, 0);
    else if (e.key === 'ArrowRight') nudge(step, 0);
    else if (e.key === 'ArrowUp') nudge(0, -step);
    else if (e.key === 'ArrowDown') nudge(0, step);
    else return;
    e.preventDefault();
  });

  document.addEventListener('click', (e) => {
    if (!(e.target as Element).closest('.dropdown')) inspectorEl?.querySelectorAll('.dropdown.open').forEach((d) => d.classList.remove('open'));
  });

  document.addEventListener('cs:lang', () => {
    renderLayers();
    renderInspector();
    updateInfo();
    updateFullBtn();
    buildThumbs();
    updateTplLabel();
    onContact();
  });
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
else init();

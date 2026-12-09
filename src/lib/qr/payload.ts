/**
 * Payload builders: turn form fields into the exact string a QR code should carry.
 * Pure functions (no DOM) so they are unit-tested in tests/payload.test.ts.
 * Errors are returned as stable codes; the UI maps them to ID/EN messages.
 */

export type QrType = 'url' | 'text' | 'wifi' | 'vcard' | 'email' | 'phone' | 'sms' | 'whatsapp' | 'geo' | 'event' | 'instagram' | 'linkedin';

export const QR_TYPES: QrType[] = ['url', 'text', 'email', 'event', 'instagram', 'linkedin', 'geo', 'phone', 'sms', 'vcard', 'whatsapp', 'wifi'];

export type Fields = Record<string, string>;

export type ErrorCode =
  | 'empty'
  | 'badUrl'
  | 'unsafeUrl'
  | 'badEmail'
  | 'badPhone'
  | 'badGeo'
  | 'needSsid'
  | 'needPassword'
  | 'needName'
  | 'needTitle'
  | 'badDate'
  | 'badUser';

export type PayloadResult = { ok: true; text: string } | { ok: false; error: ErrorCode };

const ok = (text: string): PayloadResult => ({ ok: true, text });
const fail = (error: ErrorCode): PayloadResult => ({ ok: false, error });

const trim = (v: string | undefined) => (v ?? '').trim();

/** Schemes we refuse to encode in the URL type (script/data injection when scanned). */
const UNSAFE_SCHEME = /^(javascript|data|vbscript|file):/i;
const HAS_SCHEME = /^[a-z][a-z0-9+.-]*:/i;

/** Adds https:// to bare domains and blocks script-like schemes. */
export function normalizeUrl(input: string): PayloadResult {
  const v = trim(input);
  if (!v) return fail('empty');
  if (UNSAFE_SCHEME.test(v)) return fail('unsafeUrl');
  if (/\s/.test(v)) return fail('badUrl');
  // "localhost:3000" and "example.com:8080" look like a scheme but are host:port.
  const hostPort = /^[^/:]+:\d+(\/|$)/.test(v);
  if (HAS_SCHEME.test(v) && !hostPort) return ok(v);
  const withScheme = `https://${v}`;
  try {
    const u = new URL(withScheme);
    const host = u.hostname;
    if (!(host.includes('.') || host === 'localhost')) return fail('badUrl');
    return ok(withScheme);
  } catch {
    return fail('badUrl');
  }
}

/** Backslash-escape the characters the Wi-Fi QR syntax treats as delimiters. */
export function escapeWifi(v: string): string {
  return v.replace(/([\\;,:"])/g, '\\$1');
}

/** Hex-only SSIDs/passwords must be quoted or some phones read them as raw hex. */
function wifiValue(v: string): string {
  const e = escapeWifi(v);
  return /^[0-9a-f]+$/i.test(v) ? `"${e}"` : e;
}

function wifi(f: Fields): PayloadResult {
  const ssid = f.ssid ?? '';
  if (!trim(ssid)) return fail('needSsid');
  const sec = f.security === 'WEP' || f.security === 'nopass' ? f.security : 'WPA';
  const pass = f.password ?? '';
  if (sec !== 'nopass' && !pass) return fail('needPassword');
  const hidden = f.hidden === '1' ? 'H:true;' : '';
  const p = sec === 'nopass' ? '' : `P:${wifiValue(pass)};`;
  return ok(`WIFI:T:${sec};S:${wifiValue(ssid)};${p}${hidden};`);
}

/** vCard 3.0 text-value escaping. */
export function escapeVcard(v: string): string {
  return v.replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;');
}

function vcard(f: Fields): PayloadResult {
  const first = trim(f.first);
  const last = trim(f.last);
  const org = trim(f.org);
  if (!first && !last && !org) return fail('needName');
  const email = trim(f.email);
  if (email && !isEmail(email)) return fail('badEmail');
  const phone = trim(f.phone);
  if (phone && !normalizePhone(phone)) return fail('badPhone');
  const url = trim(f.url);
  let urlOut = '';
  if (url) {
    const r = normalizeUrl(url);
    if (!r.ok) return r;
    urlOut = r.text;
  }
  const fn = [first, last].filter(Boolean).join(' ') || org;
  const lines = ['BEGIN:VCARD', 'VERSION:3.0', `N:${escapeVcard(last)};${escapeVcard(first)};;;`, `FN:${escapeVcard(fn)}`];
  if (org) lines.push(`ORG:${escapeVcard(org)}`);
  if (trim(f.title)) lines.push(`TITLE:${escapeVcard(trim(f.title))}`);
  if (phone) lines.push(`TEL;TYPE=CELL:${normalizePhone(phone)}`);
  if (email) lines.push(`EMAIL:${escapeVcard(email)}`);
  if (urlOut) lines.push(`URL:${urlOut}`);
  if (trim(f.address)) lines.push(`ADR;TYPE=WORK:;;${escapeVcard(trim(f.address))};;;;`);
  if (trim(f.note)) lines.push(`NOTE:${escapeVcard(trim(f.note))}`);
  lines.push('END:VCARD');
  return ok(lines.join('\r\n'));
}

export function isEmail(v: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
}

/** Keeps a leading "+" and digits. Returns null unless 5-15 digits (E.164 upper bound). */
export function normalizePhone(v: string): string | null {
  const t = v.trim();
  const digits = t.replace(/\D/g, '');
  if (digits.length < 5 || digits.length > 15) return null;
  return (t.startsWith('+') ? '+' : '') + digits;
}

function email(f: Fields): PayloadResult {
  const to = trim(f.to);
  if (!to) return fail('empty');
  if (!isEmail(to)) return fail('badEmail');
  const q: string[] = [];
  if (trim(f.subject)) q.push(`subject=${encodeURIComponent(trim(f.subject))}`);
  if (f.body?.trim()) q.push(`body=${encodeURIComponent(f.body.trim())}`);
  return ok(`mailto:${to}${q.length ? '?' + q.join('&') : ''}`);
}

function phone(f: Fields): PayloadResult {
  if (!trim(f.number)) return fail('empty');
  const n = normalizePhone(f.number);
  return n ? ok(`tel:${n}`) : fail('badPhone');
}

function sms(f: Fields): PayloadResult {
  if (!trim(f.number)) return fail('empty');
  const n = normalizePhone(f.number);
  if (!n) return fail('badPhone');
  return ok(`SMSTO:${n}:${(f.message ?? '').trim()}`);
}

/**
 * wa.me link. "08123…" → country code + "8123…"; "+62 812…" and "62812…" are used as typed.
 * `cc` is the default country code (Indonesia = 62).
 */
export function whatsappNumber(raw: string, cc: string): string | null {
  const t = raw.trim();
  let digits = t.replace(/\D/g, '');
  const code = cc.replace(/\D/g, '') || '62';
  if (!digits) return null;
  if (!t.startsWith('+') && digits.startsWith('0')) digits = code + digits.replace(/^0+/, '');
  return digits.length >= 7 && digits.length <= 15 ? digits : null;
}

function whatsapp(f: Fields): PayloadResult {
  if (!trim(f.number)) return fail('empty');
  const n = whatsappNumber(f.number, f.cc ?? '62');
  if (!n) return fail('badPhone');
  const msg = (f.message ?? '').trim();
  return ok(`https://wa.me/${n}${msg ? '?text=' + encodeURIComponent(msg) : ''}`);
}

function geo(f: Fields): PayloadResult {
  if (!trim(f.lat) && !trim(f.lng)) return fail('empty');
  const lat = Number(trim(f.lat).replace(',', '.'));
  const lng = Number(trim(f.lng).replace(',', '.'));
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return fail('badGeo');
  return ok(`geo:${lat},${lng}`);
}

/** "2026-12-09T14:30" (datetime-local) → "20261209T143000" (iCalendar local time). */
export function icalDate(v: string): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(v.trim());
  return m ? `${m[1]}${m[2]}${m[3]}T${m[4]}${m[5]}${m[6] ?? '00'}` : null;
}

/** Calendar event (vEvent). Phone cameras offer "Add to calendar". End defaults to one hour after start. */
function event(f: Fields): PayloadResult {
  const title = trim(f.title);
  if (!title && !trim(f.start)) return fail('empty');
  if (!title) return fail('needTitle');
  const start = icalDate(f.start ?? '');
  if (!start) return fail('badDate');
  let end = trim(f.end) ? icalDate(f.end) : null;
  if (trim(f.end) && !end) return fail('badDate');
  if (!end) {
    // Calendar arithmetic in UTC so the local clock time is shifted by exactly one hour.
    const n = start.replace('T', '');
    const d = new Date(Date.UTC(+n.slice(0, 4), +n.slice(4, 6) - 1, +n.slice(6, 8), +n.slice(8, 10) + 1, +n.slice(10, 12), +n.slice(12, 14)));
    end = d.toISOString().replace(/[-:]/g, '').slice(0, 15);
  }
  if (end <= start) return fail('badDate');
  const lines = ['BEGIN:VEVENT', `SUMMARY:${escapeVcard(title)}`, `DTSTART:${start}`, `DTEND:${end}`];
  if (trim(f.location)) lines.push(`LOCATION:${escapeVcard(trim(f.location))}`);
  if (trim(f.notes)) lines.push(`DESCRIPTION:${escapeVcard(trim(f.notes))}`);
  lines.push('END:VEVENT');
  return ok(lines.join('\r\n'));
}

function instagram(f: Fields): PayloadResult {
  const v = trim(f.user);
  if (!v) return fail('empty');
  // "@name", "name" or a profile URL.
  const m = /^(?:https?:\/\/)?(?:www\.)?instagram\.com\/([^/?#]+)\/?/i.exec(v);
  const u = m ? m[1] : v.replace(/^@/, '');
  return /^[A-Za-z0-9._]{1,30}$/.test(u) ? ok(`https://instagram.com/${u}`) : fail('badUser');
}

function linkedin(f: Fields): PayloadResult {
  const v = trim(f.user);
  if (!v) return fail('empty');
  // A profile/company handle, or a full linkedin.com/in/… or /company/… URL (the URL's kind wins).
  const m = /^(?:https?:\/\/)?(?:[a-z]{2,3}\.)?linkedin\.com\/(in|company)\/([^/?#]+)\/?/i.exec(v);
  const kind = m ? m[1].toLowerCase() : f.page === 'company' ? 'company' : 'in';
  const u = m ? m[2] : v.replace(/^@/, '');
  return /^[A-Za-z0-9_%-]{2,100}$/.test(u) ? ok(`https://www.linkedin.com/${kind}/${u}`) : fail('badUser');
}

export function buildPayload(type: QrType, f: Fields): PayloadResult {
  switch (type) {
    case 'url':
      return normalizeUrl(f.url ?? '');
    case 'text':
      return (f.text ?? '').trim() ? ok(f.text) : fail('empty');
    case 'wifi':
      return wifi(f);
    case 'vcard':
      return vcard(f);
    case 'email':
      return email(f);
    case 'phone':
      return phone(f);
    case 'sms':
      return sms(f);
    case 'whatsapp':
      return whatsapp(f);
    case 'geo':
      return geo(f);
    case 'event':
      return event(f);
    case 'instagram':
      return instagram(f);
    case 'linkedin':
      return linkedin(f);
  }
}

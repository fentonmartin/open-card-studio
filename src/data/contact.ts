// Contact fields for the name card. One source drives both the printed lines and the vCard QR.
export interface Bi {
  id: string;
  en: string;
}

export interface ContactField {
  name: string;
  label: Bi;
  kind: 'text' | 'email' | 'tel' | 'url' | 'textarea';
  ph?: Bi | string;
  /** Render two fields side by side. */
  half?: boolean;
  inputmode?: string;
  autocomplete?: string;
}

export const CONTACT_FIELDS: ContactField[] = [
  { name: 'first', label: { id: 'Nama depan', en: 'First name' }, kind: 'text', half: true, autocomplete: 'given-name' },
  { name: 'last', label: { id: 'Nama belakang', en: 'Last name' }, kind: 'text', half: true, autocomplete: 'family-name' },
  { name: 'title', label: { id: 'Jabatan', en: 'Job title' }, kind: 'text', half: true, autocomplete: 'organization-title' },
  { name: 'org', label: { id: 'Organisasi', en: 'Organization' }, kind: 'text', half: true, autocomplete: 'organization' },
  { name: 'phone', label: { id: 'Telepon', en: 'Phone' }, kind: 'tel', half: true, inputmode: 'tel', autocomplete: 'tel', ph: '+62 812 3456 7890' },
  { name: 'email', label: { id: 'Email', en: 'Email' }, kind: 'email', half: true, inputmode: 'email', autocomplete: 'email', ph: 'nama@contoh.com' },
  { name: 'url', label: { id: 'Situs web', en: 'Website' }, kind: 'url', inputmode: 'url', autocomplete: 'url', ph: 'contoh.com' },
  { name: 'address', label: { id: 'Alamat', en: 'Address' }, kind: 'textarea', ph: { id: 'Jalan, kota, negara', en: 'Street, city, country' } },
  { name: 'note', label: { id: 'Catatan', en: 'Note' }, kind: 'textarea', ph: { id: 'Satu baris kecil di bawah kartu', en: 'A small line at the bottom of the card' } },
];

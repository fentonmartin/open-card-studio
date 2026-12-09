// Header menu (middle of the bar). Paths are app-relative; Base.astro prefixes them with BASE.
export interface NavLink {
  href: string;
  id: string;
  en: string;
}

export const mainNav: NavLink[] = [
  { href: '/#features', id: 'Fitur', en: 'Features' },
  { href: '/#faq', id: 'FAQ', en: 'FAQ' },
];

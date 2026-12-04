import { t } from '@/i18n/es-MX';

/**
 * Sections of the panel, the same for every panel design (A3).
 */
export const panelSections = [
  { href: '/admin', label: t.admin.nav.home },
  { href: '/admin/galleries', label: t.admin.nav.galleries },
  { href: '/admin/clients', label: t.admin.nav.clients },
] as const;

export type PanelSection = (typeof panelSections)[number];

/**
 * Whether a section is the one on screen. The home matches only itself, so it
 * stops being current inside /admin/galleries; other sections cover their pages.
 */
export function isCurrentSection(pathname: string, href: string): boolean {
  if (href === '/admin') return pathname === '/admin' || pathname === '/admin/';
  return pathname === href || pathname.startsWith(`${href}/`);
}

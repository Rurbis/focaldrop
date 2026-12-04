import { describe, expect, it } from 'vitest';

import { isCurrentSection, panelSections } from './nav';

describe('panelSections', () => {
  it('lists Inicio, Galerías and Clientes in order', () => {
    expect(panelSections.map((section) => section.href)).toEqual([
      '/admin',
      '/admin/galleries',
      '/admin/clients',
    ]);
  });
});

describe('isCurrentSection', () => {
  it('marks the home only on the home itself', () => {
    expect(isCurrentSection('/admin', '/admin')).toBe(true);
    expect(isCurrentSection('/admin/', '/admin')).toBe(true);
  });

  it('does not keep the home marked inside another section', () => {
    expect(isCurrentSection('/admin/galleries', '/admin')).toBe(false);
    expect(isCurrentSection('/admin/clients', '/admin')).toBe(false);
  });

  it('marks a section on its pages', () => {
    expect(isCurrentSection('/admin/galleries', '/admin/galleries')).toBe(true);
    expect(isCurrentSection('/admin/galleries/0199e0a4', '/admin/galleries')).toBe(true);
    expect(isCurrentSection('/admin/clients', '/admin/clients')).toBe(true);
    expect(isCurrentSection('/admin/clients/0199e0a4', '/admin/clients')).toBe(true);
  });

  it('does not confuse a section with another that starts with the same letters', () => {
    expect(isCurrentSection('/admin/galleries-archive', '/admin/galleries')).toBe(false);
  });
});

import { CLIENT_FULL_NAME_MAX_LENGTH, type Client } from '@focaldrop/shared';
import { describe, expect, it } from 'vitest';

import { t } from '@/i18n/es-MX';

import {
  buildClientUpdatePatch,
  draftFromFormData,
  findDuplicateEmailClients,
  mapClientZodIssues,
  matchesClientQuery,
  parseCreateClientDraft,
  parseUpdateClientDraft,
} from './client-form.model';

const baseClient: Client = {
  id: '0199e0a4-7c2b-7d3e-8f41-2a6b9c0d1e2f',
  fullName: 'María López',
  email: 'maria@example.invalid',
  phone: '+52 55 1234 5678',
  notes: 'Sesión civil',
  whatsappOptInAt: null,
  createdAt: '2026-12-04T10:00:00.000Z',
  updatedAt: '2026-12-04T10:00:00.000Z',
};

describe('client form model', () => {
  it('reads drafts safely from FormData', () => {
    const data = new FormData();
    data.set('fullName', '  Ana Pérez  ');
    data.set('email', 'ana@example.invalid');
    data.set('phone', '');

    expect(draftFromFormData(data)).toEqual({
      fullName: '  Ana Pérez  ',
      email: 'ana@example.invalid',
      phone: '',
      notes: '',
    });
  });

  it('builds a minimal PATCH payload ignoring unchanged values and whitespace-only edits to null', () => {
    expect(
      buildClientUpdatePatch(baseClient, {
        fullName: '  María López  ',
        email: '  MARIA@EXAMPLE.INVALID  ',
        phone: '+52 55 1234 5678',
        notes: '   ',
      }),
    ).toEqual({ notes: null });

    expect(
      buildClientUpdatePatch(baseClient, {
        fullName: '   ',
        email: 'maria@example.invalid',
        phone: '+52 55 1234 5678',
        notes: 'Sesión civil',
      }),
    ).toEqual({ fullName: '' });
  });

  it('maps Zod issue codes to field errors without confusing unknown issues for noChanges', () => {
    expect(parseCreateClientDraft({ fullName: '   ', email: 'bad', phone: '', notes: '' })).toEqual(
      {
        ok: false,
        fieldErrors: {
          fullName: t.admin.clients.validation.fullNameRequired,
          email: t.admin.clients.validation.emailInvalid,
        },
      },
    );

    expect(
      parseCreateClientDraft({
        fullName: 'a'.repeat(CLIENT_FULL_NAME_MAX_LENGTH + 1),
        email: '',
        phone: '',
        notes: '',
      }),
    ).toEqual({
      ok: false,
      fieldErrors: {
        fullName: t.admin.clients.validation.fullNameTooLong,
      },
    });

    expect(
      parseUpdateClientDraft(baseClient, {
        fullName: baseClient.fullName,
        email: baseClient.email ?? '',
        phone: baseClient.phone ?? '',
        notes: baseClient.notes ?? '',
      }),
    ).toEqual({
      ok: false,
      fieldErrors: { form: t.admin.clients.validation.noChanges },
    });

    expect(
      mapClientZodIssues([
        {
          code: 'invalid_type',
          expected: 'object',
          path: ['unknownField'],
          message: 'Invalid',
        },
      ]),
    ).toEqual({ form: t.admin.clients.errors.invalid });
  });

  it('detects duplicate emails using normalized lowercase comparison and excludes self', () => {
    const other: Client = {
      ...baseClient,
      id: '0199e0a4-7c2b-7d3e-8f41-2a6b9c0d1e99',
      fullName: 'Laura Gómez',
      email: 'familia@example.invalid',
    };

    expect(findDuplicateEmailClients([baseClient, other], '  FAMILIA@EXAMPLE.INVALID  ')).toEqual([
      other,
    ]);
    expect(
      findDuplicateEmailClients([baseClient, other], 'familia@example.invalid', other.id),
    ).toEqual([]);
    expect(findDuplicateEmailClients([baseClient], '   ')).toEqual([]);
  });

  it('filters clients by name, email, or phone', () => {
    expect(matchesClientQuery(baseClient, 'maría')).toBe(true);
    expect(matchesClientQuery(baseClient, '5678')).toBe(true);
    expect(matchesClientQuery(baseClient, 'inexistente')).toBe(false);
  });
});

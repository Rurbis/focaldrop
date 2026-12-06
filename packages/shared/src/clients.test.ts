import { describe, expect, it } from 'vitest';

import {
  type Client,
  CLIENT_EMAIL_MAX_LENGTH,
  CLIENT_FULL_NAME_MAX_LENGTH,
  CLIENT_NOTES_MAX_LENGTH,
  CLIENT_PHONE_MAX_LENGTH,
  ClientIdSchema,
  ClientListResponseSchema,
  ClientSchema,
  CreateClientSchema,
  DeletedClientResponseSchema,
  normalizeOptionalText,
  UpdateClientSchema,
} from './clients.js';

const validClient = {
  id: '0199e0a4-7c2b-7d3e-8f41-2a6b9c0d1e2f',
  fullName: 'María López',
  email: 'maria@example.invalid',
  phone: '+52 55 1234 5678',
  notes: 'Boda en noviembre',
  whatsappOptInAt: null,
  createdAt: '2026-12-04T10:00:00.000Z',
  updatedAt: '2026-12-04T10:00:00.000Z',
} satisfies Client;

describe('clients schemas', () => {
  it('validates a client response and list payload', () => {
    expect(ClientSchema.parse(validClient)).toEqual(validClient);
    expect(ClientListResponseSchema.parse({ items: [validClient] })).toEqual({
      items: [validClient],
    });
    expect(DeletedClientResponseSchema.parse({ id: validClient.id })).toEqual({
      id: validClient.id,
    });
  });

  it('validates client IDs as UUIDs', () => {
    expect(ClientIdSchema.safeParse(validClient.id).success).toBe(true);
    expect(ClientIdSchema.safeParse('not-a-uuid').success).toBe(false);
  });

  it('normalizes optional fields, lowercases email, and strips unknown keys on create', () => {
    const parsed = CreateClientSchema.parse({
      fullName: '  Ana Sofía Pérez  ',
      email: '  Ana.Perez@Example.INVALID  ',
      phone: '   ',
      notes: '',
      agencyId: '0199e0a4-7c2b-7d3e-8f41-2a6b9c0d1e99',
      role: 'owner',
    });

    expect(parsed).toEqual({
      fullName: 'Ana Sofía Pérez',
      email: 'ana.perez@example.invalid',
      phone: null,
      notes: null,
    });
    expect('agencyId' in parsed).toBe(false);
    expect('role' in parsed).toBe(false);
  });

  it('defaults omitted optional fields to null on create', () => {
    expect(CreateClientSchema.parse({ fullName: 'Carlos Ruiz' })).toEqual({
      fullName: 'Carlos Ruiz',
      email: null,
      phone: null,
      notes: null,
    });
  });

  it('rejects invalid create payloads', () => {
    expect(CreateClientSchema.safeParse({ fullName: '   ' }).success).toBe(false);
    expect(
      CreateClientSchema.safeParse({
        fullName: 'a'.repeat(CLIENT_FULL_NAME_MAX_LENGTH + 1),
      }).success,
    ).toBe(false);
    expect(
      CreateClientSchema.safeParse({
        fullName: 'Ana',
        email: 'correo-invalido',
      }).success,
    ).toBe(false);
    expect(
      CreateClientSchema.safeParse({
        fullName: 'Ana',
        email: `${'a'.repeat(CLIENT_EMAIL_MAX_LENGTH)}@example.invalid`,
      }).success,
    ).toBe(false);
    expect(
      CreateClientSchema.safeParse({
        fullName: 'Ana',
        phone: '1'.repeat(CLIENT_PHONE_MAX_LENGTH + 1),
      }).success,
    ).toBe(false);
    expect(
      CreateClientSchema.safeParse({
        fullName: 'Ana',
        notes: 'x'.repeat(CLIENT_NOTES_MAX_LENGTH + 1),
      }).success,
    ).toBe(false);
    expect(
      CreateClientSchema.safeParse({
        fullName: 'Ana',
        email: 123,
      }).success,
    ).toBe(false);
  });

  it('accepts partial updates including clearing fields with null or empty strings', () => {
    expect(
      UpdateClientSchema.parse({
        email: '  Nuevo@Example.INVALID  ',
        phone: '',
        notes: null,
      }),
    ).toEqual({
      email: 'nuevo@example.invalid',
      phone: null,
      notes: null,
    });

    expect(UpdateClientSchema.parse({ fullName: '  Nuevo Nombre  ' })).toEqual({
      fullName: 'Nuevo Nombre',
    });
  });

  it('normalizes optional text consistently for shared and web helpers', () => {
    expect(normalizeOptionalText('  Ana López  ')).toBe('Ana López');
    expect(normalizeOptionalText('  ANA@EXAMPLE.COM  ', true)).toBe('ana@example.com');
    expect(normalizeOptionalText('   ')).toBeNull();
    expect(normalizeOptionalText('')).toBeNull();
    expect(normalizeOptionalText(null)).toBeNull();
    expect(normalizeOptionalText(undefined)).toBeUndefined();
  });

  it('rejects empty update payloads and unknown-only updates', () => {
    expect(UpdateClientSchema.safeParse({}).success).toBe(false);
    expect(UpdateClientSchema.safeParse({ agencyId: validClient.id }).success).toBe(false);
  });
});

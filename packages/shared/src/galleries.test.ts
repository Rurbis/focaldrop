import { describe, expect, it } from 'vitest';

import {
  CreateGallerySchema,
  type Gallery,
  GALLERY_MAX_RECIPIENTS,
  GALLERY_RECIPIENT_EMAIL_MAX_LENGTH,
  GALLERY_RECIPIENT_NAME_MAX_LENGTH,
  GALLERY_STATUSES,
  GALLERY_TITLE_MAX_LENGTH,
  GalleryIdSchema,
  GalleryListQuerySchema,
  GalleryListResponseSchema,
  GallerySchema,
  GalleryStatusSchema,
  UpdateGallerySchema,
} from './galleries.js';

const validGallery = {
  id: '0199e0a4-7c2b-7d3e-8f41-2a6b9c0d1e2f',
  clientId: '0199e0a4-7c2b-7d3e-8f41-2a6b9c0d1e10',
  client: {
    id: '0199e0a4-7c2b-7d3e-8f41-2a6b9c0d1e10',
    fullName: 'María López',
  },
  title: 'Boda de María y Carlos',
  eventDate: '2026-11-14',
  status: 'draft',
  publishedAt: null,
  expiresAt: null,
  decisionDeadlineAt: null,
  purgeAfter: null,
  firstViewedAt: null,
  coverFileId: null,
  fileCount: 0,
  totalBytes: 0,
  downloadedFileCount: 0,
  downloadCount: 0,
  recipients: [
    {
      id: '0199e0a4-7c2b-7d3e-8f41-2a6b9c0d1e30',
      name: 'María López',
      email: 'maria@example.invalid',
    },
  ],
  createdBy: '3f0c8a52-6d1e-4b7a-9c2d-1e5f7a9b0c3d',
  createdAt: '2026-12-17T10:00:00.000Z',
  updatedAt: '2026-12-17T10:00:00.000Z',
} satisfies Gallery;

describe('galleries schemas', () => {
  it('validates gallery responses, IDs, statuses, and list queries', () => {
    expect(GallerySchema.parse(validGallery)).toEqual(validGallery);
    expect(GalleryListResponseSchema.parse({ items: [validGallery] })).toEqual({
      items: [validGallery],
    });
    expect(GalleryIdSchema.safeParse(validGallery.id).success).toBe(true);
    expect(GalleryIdSchema.safeParse('not-a-uuid').success).toBe(false);

    for (const status of GALLERY_STATUSES) {
      expect(GalleryStatusSchema.parse(status)).toBe(status);
      expect(GalleryListQuerySchema.parse({ status })).toEqual({ status });
    }
    expect(GalleryListQuerySchema.parse({})).toEqual({});
    expect(GalleryListQuerySchema.safeParse({ status: 'archived' }).success).toBe(false);
  });

  it('defaults optional fields, normalizes recipients, and strips unknown keys on create', () => {
    expect(
      CreateGallerySchema.parse({
        clientId: validGallery.clientId,
        title: '  Sesión preboda  ',
      }),
    ).toEqual({
      clientId: validGallery.clientId,
      title: 'Sesión preboda',
      eventDate: null,
      recipients: [],
    });

    const parsed = CreateGallerySchema.parse({
      clientId: validGallery.clientId,
      title: '  Boda Civil  ',
      eventDate: '  2026-11-14  ',
      recipients: [
        { name: '   ', email: '  ANA@EXAMPLE.INVALID  ' },
        { name: '  Carlos  ', email: 'carlos@example.invalid' },
      ],
      agencyId: '0199e0a4-7c2b-7d3e-8f41-2a6b9c0d1e99',
      status: 'active',
      purgeAfter: '2026-12-24T00:00:00.000Z',
    });

    expect(parsed).toEqual({
      clientId: validGallery.clientId,
      title: 'Boda Civil',
      eventDate: '2026-11-14',
      recipients: [
        { name: null, email: 'ana@example.invalid' },
        { name: 'Carlos', email: 'carlos@example.invalid' },
      ],
    });
    expect('agencyId' in parsed).toBe(false);
    expect('status' in parsed).toBe(false);
    expect('purgeAfter' in parsed).toBe(false);
  });

  it('normalizes empty eventDate strings to null on create', () => {
    expect(
      CreateGallerySchema.parse({
        clientId: validGallery.clientId,
        title: 'Sesión estudio',
        eventDate: '   ',
      }),
    ).toEqual({
      clientId: validGallery.clientId,
      title: 'Sesión estudio',
      eventDate: null,
      recipients: [],
    });
  });

  it('rejects invalid create payloads and duplicate recipients', () => {
    expect(
      CreateGallerySchema.safeParse({
        clientId: 'not-a-uuid',
        title: 'Boda',
      }).success,
    ).toBe(false);
    expect(
      CreateGallerySchema.safeParse({
        clientId: validGallery.clientId,
        title: '   ',
      }).success,
    ).toBe(false);
    expect(
      CreateGallerySchema.safeParse({
        clientId: validGallery.clientId,
        title: 'x'.repeat(GALLERY_TITLE_MAX_LENGTH + 1),
      }).success,
    ).toBe(false);
    expect(
      CreateGallerySchema.safeParse({
        clientId: validGallery.clientId,
        title: 'Boda',
        eventDate: '2026-02-30',
      }).success,
    ).toBe(false);
    expect(
      CreateGallerySchema.safeParse({
        clientId: validGallery.clientId,
        title: 'Boda',
        recipients: [{ email: 'correo-invalido' }],
      }).success,
    ).toBe(false);
    expect(
      CreateGallerySchema.safeParse({
        clientId: validGallery.clientId,
        title: 'Boda',
        recipients: [
          { name: 'x'.repeat(GALLERY_RECIPIENT_NAME_MAX_LENGTH + 1), email: 'a@example.invalid' },
        ],
      }).success,
    ).toBe(false);
    expect(
      CreateGallerySchema.safeParse({
        clientId: validGallery.clientId,
        title: 'Boda',
        recipients: [
          { email: `${'a'.repeat(GALLERY_RECIPIENT_EMAIL_MAX_LENGTH)}@example.invalid` },
        ],
      }).success,
    ).toBe(false);
    expect(
      CreateGallerySchema.safeParse({
        clientId: validGallery.clientId,
        title: 'Boda',
        recipients: [{ email: 'Ana@Example.invalid' }, { email: '  ana@example.invalid  ' }],
      }).success,
    ).toBe(false);
    expect(
      CreateGallerySchema.safeParse({
        clientId: validGallery.clientId,
        title: 'Boda',
        recipients: Array.from({ length: GALLERY_MAX_RECIPIENTS + 1 }, (_, i) => ({
          email: `guest-${i}@example.invalid`,
        })),
      }).success,
    ).toBe(false);
  });

  it('accepts partial updates including clearing eventDate and replacing recipients', () => {
    expect(
      UpdateGallerySchema.parse({
        title: '  Nuevo título  ',
        eventDate: '',
        recipients: [],
      }),
    ).toEqual({
      title: 'Nuevo título',
      eventDate: null,
      recipients: [],
    });

    expect(UpdateGallerySchema.parse({ eventDate: null })).toEqual({
      eventDate: null,
    });
  });

  it('rejects empty updates and unknown-only payloads', () => {
    expect(UpdateGallerySchema.safeParse({}).success).toBe(false);
    expect(
      UpdateGallerySchema.safeParse({
        agencyId: validGallery.id,
        status: 'active',
      }).success,
    ).toBe(false);
  });
});

import {
  GALLERY_MAX_RECIPIENTS,
  GALLERY_RECIPIENT_NAME_MAX_LENGTH,
  GALLERY_TITLE_MAX_LENGTH,
  type Gallery,
} from '@focaldrop/shared';
import { describe, expect, it } from 'vitest';

import { t } from '@/i18n/es-MX';

import {
  buildGalleryUpdatePatch,
  countGalleriesByStatus,
  draftFromFormData,
  formatEventDate,
  galleryStatusTone,
  mapGalleryHttpError,
  mapGalleryZodIssues,
  matchesGalleryFilters,
  parseCreateGalleryDraft,
  parseUpdateGalleryDraft,
} from './gallery-form.model';

const clientId = '0199e0a4-7c2b-7d3e-8f41-2a6b9c0d1e10';
const baseGallery: Gallery = {
  id: '0199e0a4-7c2b-7d3e-8f41-2a6b9c0d1e2f',
  clientId,
  client: {
    id: clientId,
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
      name: 'Ana',
      email: 'ana@example.invalid',
    },
  ],
  createdBy: '3f0c8a52-6d1e-4b7a-9c2d-1e5f7a9b0c3d',
  createdAt: '2026-12-17T10:00:00.000Z',
  updatedAt: '2026-12-17T10:00:00.000Z',
};

describe('gallery form model', () => {
  it('reads drafts safely from FormData, omits blank recipient rows, and handles malformed JSON', () => {
    const data = new FormData();
    data.set('clientId', clientId);
    data.set('title', '  Boda Civil  ');
    data.set('eventDate', '2026-11-14');
    data.set(
      'recipientsJson',
      JSON.stringify([
        { name: '   ', email: '' },
        { name: 'Ana', email: 'ana@example.invalid' },
        { name: 123, email: 'sin-nombre@example.invalid' },
      ]),
    );

    expect(draftFromFormData(data)).toEqual({
      clientId,
      title: '  Boda Civil  ',
      eventDate: '2026-11-14',
      recipients: [
        { name: 'Ana', email: 'ana@example.invalid' },
        { name: '', email: 'sin-nombre@example.invalid' },
      ],
    });

    const broken = new FormData();
    broken.set('clientId', clientId);
    broken.set('title', 'Test');
    broken.set('recipientsJson', '{not-json');
    expect(draftFromFormData(broken).recipients).toEqual([]);
  });

  it('builds a minimal PATCH payload ignoring unchanged values and recipient casing', () => {
    expect(
      buildGalleryUpdatePatch(baseGallery, {
        clientId,
        title: '  Boda de María y Carlos  ',
        eventDate: '2026-11-14',
        recipients: [{ name: '  Ana  ', email: '  ANA@EXAMPLE.INVALID  ' }],
      }),
    ).toEqual({});

    expect(
      buildGalleryUpdatePatch(baseGallery, {
        clientId,
        title: 'Boda de María y Carlos',
        eventDate: '   ',
        recipients: [{ name: 'Ana', email: 'ana@example.invalid' }],
      }),
    ).toEqual({ eventDate: null });
  });

  it('maps Zod validation errors for fields, recipient rows, duplicates, limits, and noChanges', () => {
    expect(
      parseCreateGalleryDraft({
        clientId: '',
        title: '   ',
        eventDate: '2026-02-30',
        recipients: [{ name: 'x'.repeat(GALLERY_RECIPIENT_NAME_MAX_LENGTH + 1), email: 'mal' }],
      }),
    ).toEqual({
      ok: false,
      fieldErrors: {
        clientId: t.admin.galleries.validation.clientRequired,
        title: t.admin.galleries.validation.titleRequired,
        eventDate: t.admin.galleries.validation.eventDateInvalid,
        recipientRows: {
          0: {
            name: t.admin.galleries.validation.recipientNameTooLong,
            email: t.admin.galleries.validation.recipientEmailInvalid,
          },
        },
      },
    });

    expect(
      parseCreateGalleryDraft({
        clientId,
        title: 'a'.repeat(GALLERY_TITLE_MAX_LENGTH + 1),
        eventDate: '',
        recipients: [
          { name: '', email: 'Ana@Example.invalid' },
          { name: '', email: 'ana@example.invalid' },
        ],
      }),
    ).toEqual({
      ok: false,
      fieldErrors: {
        title: t.admin.galleries.validation.titleTooLong,
        recipients: t.admin.galleries.validation.recipientDuplicate,
      },
    });

    expect(
      parseCreateGalleryDraft({
        clientId,
        title: 'Boda',
        eventDate: '',
        recipients: Array.from({ length: GALLERY_MAX_RECIPIENTS + 1 }, (_, i) => ({
          name: '',
          email: `guest-${i}@example.invalid`,
        })),
      }),
    ).toEqual({
      ok: false,
      fieldErrors: {
        recipients: t.admin.galleries.validation.recipientsTooMany,
      },
    });

    expect(
      parseUpdateGalleryDraft(baseGallery, {
        clientId,
        title: baseGallery.title,
        eventDate: baseGallery.eventDate ?? '',
        recipients: [{ name: 'Ana', email: 'ana@example.invalid' }],
      }),
    ).toEqual({
      ok: false,
      fieldErrors: { form: t.admin.galleries.validation.noChanges },
    });

    expect(
      mapGalleryZodIssues([
        {
          code: 'invalid_type',
          expected: 'object',
          path: ['unknownField'],
          message: 'Invalid',
        },
      ]),
    ).toEqual({ form: t.admin.galleries.errors.invalid });
  });

  it('maps HTTP status and domain codes accurately', () => {
    expect(mapGalleryHttpError(400, null)).toBe('invalid');
    expect(mapGalleryHttpError(401, null)).toBe('sessionEnded');
    expect(mapGalleryHttpError(403, null)).toBe('forbidden');
    expect(mapGalleryHttpError(404, 'CLIENT_NOT_FOUND')).toBe('clientNotFound');
    expect(mapGalleryHttpError(404, 'GALLERY_NOT_FOUND')).toBe('notFound');
    expect(mapGalleryHttpError(409, 'GALLERY_NOT_DRAFT')).toBe('notDraft');
    expect(mapGalleryHttpError(500, null)).toBe('unexpected');
  });

  it('filters galleries by status and search query and counts by status', () => {
    const activeGallery: Gallery = {
      ...baseGallery,
      id: '0199e0a4-7c2b-7d3e-8f41-2a6b9c0d1e99',
      title: 'XV Años Sofía',
      status: 'active',
      client: { id: clientId, fullName: 'Sofía Ruiz' },
      recipients: [],
    };
    const items = [baseGallery, activeGallery];

    expect(countGalleriesByStatus(items)).toEqual({
      all: 2,
      draft: 1,
      active: 1,
      pending_decision: 0,
      pending_deletion: 0,
      deleting: 0,
    });

    expect(matchesGalleryFilters(baseGallery, 'all', 'ana@example')).toBe(true);
    expect(matchesGalleryFilters(baseGallery, 'draft', 'maría')).toBe(true);
    expect(matchesGalleryFilters(baseGallery, 'active', 'maría')).toBe(false);
    expect(matchesGalleryFilters(activeGallery, 'active', 'sofía')).toBe(true);
  });

  it('formats calendar event dates in UTC without day-shift and maps badge tones', () => {
    expect(formatEventDate(null)).toBe(t.admin.galleries.table.emptyValue);
    const formatted = formatEventDate('2026-11-14');
    expect(formatted).toContain('14');
    expect(formatted).toContain('2026');

    expect(galleryStatusTone('draft')).toBe('neutral');
    expect(galleryStatusTone('active')).toBe('success');
    expect(galleryStatusTone('pending_decision')).toBe('warning');
    expect(galleryStatusTone('pending_deletion')).toBe('danger');
    expect(galleryStatusTone('deleting')).toBe('muted');
  });
});

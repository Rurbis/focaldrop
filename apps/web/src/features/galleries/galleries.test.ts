import type { Gallery } from '@focaldrop/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  token: vi.fn<() => Promise<string>>(),
  host: vi.fn<() => string | null>(),
  revalidatePath: vi.fn<(path: string) => void>(),
}));

vi.mock('server-only', () => ({}));
vi.mock('@/lib/api/session', () => ({ getApiAccessToken: mocks.token }));
vi.mock('next/cache', () => ({ revalidatePath: mocks.revalidatePath }));
vi.mock('next/headers', () => ({
  headers: () => Promise.resolve(new Headers(mocks.host() ? { host: mocks.host()! } : {})),
}));

import { t } from '@/i18n/es-MX';
import { ApiError } from '@/lib/api/errors';

import { createGalleryAction, trashGalleryAction, updateGalleryAction } from './actions';
import { createInitialGalleryFormState } from './gallery-form.model';
import { getAdminGalleries } from './server';

const clientId = '0199e0a4-7c2b-7d3e-8f41-2a6b9c0d1e10';
const sampleGallery: Gallery = {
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
      name: 'María López',
      email: 'maria@example.invalid',
    },
  ],
  createdBy: '3f0c8a52-6d1e-4b7a-9c2d-1e5f7a9b0c3d',
  createdAt: '2026-12-17T10:00:00.000Z',
  updatedAt: '2026-12-17T10:00:00.000Z',
};

const fetchMock = vi.fn<typeof fetch>();
const log = vi.fn();

function galleryForm(values: {
  clientId?: string;
  title?: string;
  eventDate?: string;
  recipients?: Array<{ name: string; email: string }>;
}) {
  const data = new FormData();
  if (values.clientId !== undefined) data.set('clientId', values.clientId);
  if (values.title !== undefined) data.set('title', values.title);
  if (values.eventDate !== undefined) data.set('eventDate', values.eventDate);
  if (values.recipients !== undefined) {
    data.set('recipientsJson', JSON.stringify(values.recipients));
  }
  return data;
}

function readJsonBody(body: BodyInit | null | undefined): unknown {
  if (typeof body !== 'string') throw new Error('Expected serialized JSON body.');
  return JSON.parse(body);
}

beforeEach(() => {
  mocks.token.mockReset().mockResolvedValue('verified-test-token');
  mocks.host.mockReset().mockReturnValue('AGENCY.example.test:3000');
  mocks.revalidatePath.mockReset();
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
  vi.stubEnv('API_URL', 'https://api.example.test');
  log.mockReset();
  vi.spyOn(console, 'error').mockImplementation(log);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('getAdminGalleries', () => {
  it('fetches and validates the gallery list with bearer token and normalized host', async () => {
    fetchMock.mockResolvedValue(Response.json({ items: [sampleGallery] }));

    await expect(getAdminGalleries('AGENCY.example.test:3000')).resolves.toEqual({
      status: 'ready',
      items: [sampleGallery],
    });

    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url instanceof URL ? url.href : url).toBe('https://api.example.test/admin/galleries');
    const headers = new Headers(init?.headers);
    expect(headers.get('authorization')).toBe('Bearer verified-test-token');
    expect(headers.get('x-tenant-host')).toBe('agency.example.test');
  });

  it.each([
    [401, 'signed-out'],
    [404, 'unknown-agency'],
  ] as const)('maps HTTP %s to %s without logging', async (status, expected) => {
    fetchMock.mockResolvedValue(Response.json({ statusCode: status }, { status }));
    await expect(getAdminGalleries('agency.example.test')).resolves.toEqual({ status: expected });
    expect(log).not.toHaveBeenCalled();
  });

  it('returns signed-out when session retrieval fails with 401', async () => {
    mocks.token.mockRejectedValue(new ApiError(401, 'AUTHENTICATION_REQUIRED'));
    await expect(getAdminGalleries('agency.example.test')).resolves.toEqual({
      status: 'signed-out',
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([
    ['500 from API', () => Promise.resolve(Response.json({}, { status: 500 }))],
    ['invalid response shape', () => Promise.resolve(Response.json({ items: [{ bad: true }] }))],
    ['non-JSON response', () => Promise.resolve(new Response('<html>'))],
    ['network error', () => Promise.reject(new TypeError('fetch failed'))],
  ])('returns unavailable on %s and logs', async (_label, responder) => {
    fetchMock.mockImplementation(responder);
    await expect(getAdminGalleries('agency.example.test')).resolves.toEqual({
      status: 'unavailable',
    });
    expect(log).toHaveBeenCalledTimes(1);
  });
});

describe('gallery server actions', () => {
  it('validates locally before calling Nest on create and preserves entered draft values', async () => {
    const result = await createGalleryAction(
      createInitialGalleryFormState(null),
      galleryForm({ clientId: '', title: '   ', eventDate: '' }),
    );

    expect(result).toEqual({
      status: 'error',
      attempt: 1,
      values: { clientId: '', title: '   ', eventDate: '', recipients: [] },
      fieldErrors: {
        clientId: t.admin.galleries.validation.clientRequired,
        title: t.admin.galleries.validation.titleRequired,
      },
    });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
  });

  it('creates and updates draft galleries via Nest server-to-server and revalidates /admin/galleries', async () => {
    fetchMock
      .mockResolvedValueOnce(Response.json(sampleGallery, { status: 201 }))
      .mockResolvedValueOnce(Response.json({ ...sampleGallery, title: 'Boda Actualizada' }));

    const created = await createGalleryAction(
      createInitialGalleryFormState(null),
      galleryForm({
        clientId,
        title: '  Boda de María y Carlos  ',
        eventDate: '2026-11-14',
        recipients: [{ name: '  María López  ', email: '  MARIA@EXAMPLE.INVALID  ' }],
      }),
    );
    expect(created).toMatchObject({ status: 'saved', mode: 'create', gallery: sampleGallery });
    const [createUrl, createInit] = fetchMock.mock.calls[0] ?? [];
    expect(createUrl instanceof URL ? createUrl.href : createUrl).toBe(
      'https://api.example.test/admin/galleries',
    );
    expect(new Headers(createInit?.headers).get('x-tenant-host')).toBe('agency.example.test');
    expect(readJsonBody(createInit?.body)).toEqual({
      clientId,
      title: 'Boda de María y Carlos',
      eventDate: '2026-11-14',
      recipients: [{ name: 'María López', email: 'maria@example.invalid' }],
    });

    const updated = await updateGalleryAction(
      sampleGallery,
      createInitialGalleryFormState(sampleGallery),
      galleryForm({
        clientId,
        title: 'Boda Actualizada',
        eventDate: sampleGallery.eventDate ?? '',
        recipients: [{ name: 'María López', email: 'maria@example.invalid' }],
      }),
    );
    expect(updated).toMatchObject({
      status: 'saved',
      mode: 'edit',
      gallery: { ...sampleGallery, title: 'Boda Actualizada' },
    });
    expect(readJsonBody(fetchMock.mock.calls[1]?.[1]?.body)).toEqual({
      title: 'Boda Actualizada',
    });
    expect(mocks.revalidatePath).toHaveBeenCalledTimes(2);
    expect(mocks.revalidatePath).toHaveBeenCalledWith('/admin/galleries');
  });

  it('rejects unchanged edits without calling Nest', async () => {
    const result = await updateGalleryAction(
      sampleGallery,
      createInitialGalleryFormState(sampleGallery),
      galleryForm({
        clientId,
        title: sampleGallery.title,
        eventDate: sampleGallery.eventDate ?? '',
        recipients: [{ name: 'María López', email: 'maria@example.invalid' }],
      }),
    );

    expect(result).toEqual({
      status: 'error',
      attempt: 1,
      values: {
        clientId,
        title: sampleGallery.title,
        eventDate: sampleGallery.eventDate ?? '',
        recipients: [{ name: 'María López', email: 'maria@example.invalid' }],
      },
      fieldErrors: { form: t.admin.galleries.validation.noChanges },
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('moves draft galleries to trash and revalidates /admin/galleries', async () => {
    const trashed = {
      ...sampleGallery,
      status: 'pending_deletion' as const,
      purgeAfter: '2026-12-24T10:00:00.000Z',
    };
    fetchMock.mockResolvedValueOnce(Response.json(trashed));

    await expect(trashGalleryAction(sampleGallery.id)).resolves.toEqual({
      ok: true,
      data: trashed,
    });
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url instanceof URL ? url.href : url).toBe(
      `https://api.example.test/admin/galleries/${sampleGallery.id}/trash`,
    );
    expect(init?.method).toBe('POST');
    expect(mocks.revalidatePath).toHaveBeenCalledWith('/admin/galleries');
  });

  it.each([
    [400, {}, 'invalid'],
    [401, {}, 'sessionEnded'],
    [403, {}, 'forbidden'],
    [404, { code: 'CLIENT_NOT_FOUND' }, 'clientNotFound'],
    [404, { code: 'GALLERY_NOT_FOUND' }, 'notFound'],
    [409, { code: 'GALLERY_NOT_DRAFT' }, 'notDraft'],
    [500, {}, 'unexpected'],
  ] as const)(
    'maps HTTP %s to errorKey %s without revalidating',
    async (status, body, expected) => {
      fetchMock.mockResolvedValueOnce(Response.json(body, { status }));
      await expect(trashGalleryAction(sampleGallery.id)).resolves.toEqual({
        ok: false,
        errorKey: expected,
        status,
        code: 'code' in body ? body.code : null,
      });
      expect(mocks.revalidatePath).not.toHaveBeenCalled();
    },
  );

  it('maps session 401 errors, invalid response shapes, and network errors cleanly', async () => {
    mocks.token.mockRejectedValueOnce(new ApiError(401, 'AUTHENTICATION_REQUIRED'));
    await expect(trashGalleryAction(sampleGallery.id)).resolves.toEqual({
      ok: false,
      errorKey: 'sessionEnded',
      status: 401,
      code: null,
    });

    fetchMock.mockResolvedValueOnce(Response.json({ broken: true }));
    await expect(trashGalleryAction(sampleGallery.id)).resolves.toEqual({
      ok: false,
      errorKey: 'unexpected',
      status: null,
      code: null,
    });

    fetchMock.mockRejectedValueOnce(new TypeError('offline'));
    await expect(trashGalleryAction(sampleGallery.id)).resolves.toEqual({
      ok: false,
      errorKey: 'unexpected',
      status: null,
      code: null,
    });
    expect(log).toHaveBeenCalledTimes(2);
  });
});

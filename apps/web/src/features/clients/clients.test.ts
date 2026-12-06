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

import { ApiError } from '@/lib/api/errors';
import { t } from '@/i18n/es-MX';

import { createClientAction, deleteClientAction, updateClientAction } from './actions';
import { createInitialClientFormState } from './client-form.model';
import { getAdminClients } from './server';

const sampleClient = {
  id: '0199e0a4-7c2b-7d3e-8f41-2a6b9c0d1e2f',
  fullName: 'María López',
  email: 'maria@example.invalid',
  phone: '+52 55 1234 5678',
  notes: 'Sesión civil',
  whatsappOptInAt: null,
  createdAt: '2026-12-04T10:00:00.000Z',
  updatedAt: '2026-12-04T10:00:00.000Z',
};

const fetchMock = vi.fn<typeof fetch>();
const log = vi.fn();

function clientForm(values: { fullName?: string; email?: string; phone?: string; notes?: string }) {
  const data = new FormData();
  if (values.fullName !== undefined) data.set('fullName', values.fullName);
  if (values.email !== undefined) data.set('email', values.email);
  if (values.phone !== undefined) data.set('phone', values.phone);
  if (values.notes !== undefined) data.set('notes', values.notes);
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

describe('getAdminClients', () => {
  it('fetches and validates the client list with bearer token and normalized host', async () => {
    fetchMock.mockResolvedValue(Response.json({ items: [sampleClient] }));

    await expect(getAdminClients('AGENCY.example.test:3000')).resolves.toEqual({
      status: 'ready',
      items: [sampleClient],
    });

    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url instanceof URL ? url.href : url).toBe('https://api.example.test/admin/clients');
    const headers = new Headers(init?.headers);
    expect(headers.get('authorization')).toBe('Bearer verified-test-token');
    expect(headers.get('x-tenant-host')).toBe('agency.example.test');
  });

  it.each([
    [401, 'signed-out'],
    [404, 'unknown-agency'],
  ] as const)('maps HTTP %s to %s without logging', async (status, expected) => {
    fetchMock.mockResolvedValue(Response.json({ statusCode: status }, { status }));
    await expect(getAdminClients('agency.example.test')).resolves.toEqual({ status: expected });
    expect(log).not.toHaveBeenCalled();
  });

  it('returns signed-out when session retrieval fails with 401', async () => {
    mocks.token.mockRejectedValue(new ApiError(401, 'AUTHENTICATION_REQUIRED'));
    await expect(getAdminClients('agency.example.test')).resolves.toEqual({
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
    await expect(getAdminClients('agency.example.test')).resolves.toEqual({
      status: 'unavailable',
    });
    expect(log).toHaveBeenCalledTimes(1);
  });
});

describe('client server actions', () => {
  it('validates locally before calling Nest on create and preserves entered draft values', async () => {
    const result = await createClientAction(
      createInitialClientFormState(null),
      clientForm({ fullName: '   ', email: 'not-an-email', phone: '551234', notes: '' }),
    );

    expect(result).toEqual({
      status: 'error',
      attempt: 1,
      values: { fullName: '   ', email: 'not-an-email', phone: '551234', notes: '' },
      fieldErrors: {
        fullName: t.admin.clients.validation.fullNameRequired,
        email: t.admin.clients.validation.emailInvalid,
      },
    });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
  });

  it('creates and updates clients via Nest server-to-server and revalidates /admin/clients', async () => {
    fetchMock
      .mockResolvedValueOnce(Response.json(sampleClient, { status: 201 }))
      .mockResolvedValueOnce(Response.json({ ...sampleClient, fullName: 'María Actualizada' }));

    const created = await createClientAction(
      createInitialClientFormState(null),
      clientForm({
        fullName: '  María López  ',
        email: '  MARIA@EXAMPLE.INVALID  ',
        phone: '+52 55 1234 5678',
        notes: 'Sesión civil',
      }),
    );
    expect(created).toMatchObject({ status: 'saved', mode: 'create', client: sampleClient });
    const [createUrl, createInit] = fetchMock.mock.calls[0] ?? [];
    expect(createUrl instanceof URL ? createUrl.href : createUrl).toBe(
      'https://api.example.test/admin/clients',
    );
    expect(new Headers(createInit?.headers).get('x-tenant-host')).toBe('agency.example.test');
    expect(readJsonBody(createInit?.body)).toEqual({
      fullName: 'María López',
      email: 'maria@example.invalid',
      phone: '+52 55 1234 5678',
      notes: 'Sesión civil',
    });

    const updated = await updateClientAction(
      sampleClient,
      createInitialClientFormState(sampleClient),
      clientForm({
        fullName: 'María Actualizada',
        email: sampleClient.email,
        phone: sampleClient.phone,
        notes: sampleClient.notes,
      }),
    );
    expect(updated).toMatchObject({
      status: 'saved',
      mode: 'edit',
      client: { ...sampleClient, fullName: 'María Actualizada' },
    });
    expect(readJsonBody(fetchMock.mock.calls[1]?.[1]?.body)).toEqual({
      fullName: 'María Actualizada',
    });
    expect(mocks.revalidatePath).toHaveBeenCalledTimes(2);
    expect(mocks.revalidatePath).toHaveBeenCalledWith('/admin/clients');
  });

  it('rejects unchanged edits without calling Nest', async () => {
    const result = await updateClientAction(
      sampleClient,
      createInitialClientFormState(sampleClient),
      clientForm({
        fullName: sampleClient.fullName,
        email: sampleClient.email,
        phone: sampleClient.phone,
        notes: sampleClient.notes,
      }),
    );

    expect(result).toEqual({
      status: 'error',
      attempt: 1,
      values: {
        fullName: sampleClient.fullName,
        email: sampleClient.email,
        phone: sampleClient.phone,
        notes: sampleClient.notes,
      },
      fieldErrors: { form: t.admin.clients.validation.noChanges },
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('deletes clients and revalidates /admin/clients', async () => {
    fetchMock.mockResolvedValueOnce(Response.json({ id: sampleClient.id }));

    await expect(deleteClientAction(sampleClient.id)).resolves.toEqual({
      ok: true,
      data: { id: sampleClient.id },
    });
    expect(mocks.revalidatePath).toHaveBeenCalledWith('/admin/clients');
  });

  it.each([
    [400, {}, 'invalid'],
    [401, {}, 'sessionEnded'],
    [403, {}, 'forbidden'],
    [404, {}, 'notFound'],
    [409, { code: 'CLIENT_HAS_GALLERIES' }, 'hasGalleries'],
    [500, {}, 'unexpected'],
  ] as const)(
    'maps HTTP %s to errorKey %s without revalidating',
    async (status, body, expected) => {
      fetchMock.mockResolvedValueOnce(Response.json(body, { status }));
      await expect(deleteClientAction(sampleClient.id)).resolves.toEqual({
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
    await expect(deleteClientAction(sampleClient.id)).resolves.toEqual({
      ok: false,
      errorKey: 'sessionEnded',
      status: 401,
      code: null,
    });

    fetchMock.mockResolvedValueOnce(Response.json({ broken: true }));
    await expect(deleteClientAction(sampleClient.id)).resolves.toEqual({
      ok: false,
      errorKey: 'unexpected',
      status: null,
      code: null,
    });

    fetchMock.mockRejectedValueOnce(new TypeError('offline'));
    await expect(deleteClientAction(sampleClient.id)).resolves.toEqual({
      ok: false,
      errorKey: 'unexpected',
      status: null,
      code: null,
    });
    expect(log).toHaveBeenCalledTimes(2);
  });
});

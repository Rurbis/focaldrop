import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ token: vi.fn<() => Promise<string>>() }));
vi.mock('server-only', () => ({}));
vi.mock('@/lib/api/session', () => ({ getApiAccessToken: mocks.token }));

import { ApiError } from '@/lib/api/errors';

import { createClient, deleteClient, updateClient } from './api';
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

beforeEach(() => {
  mocks.token.mockReset().mockResolvedValue('verified-test-token');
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

describe('browser client mutations', () => {
  it('creates, updates, and deletes clients through /api/admin/clients', async () => {
    fetchMock
      .mockResolvedValueOnce(Response.json(sampleClient, { status: 201 }))
      .mockResolvedValueOnce(Response.json({ ...sampleClient, fullName: 'María Actualizada' }))
      .mockResolvedValueOnce(Response.json({ id: sampleClient.id }));

    await expect(
      createClient({
        fullName: 'María López',
        email: 'maria@example.invalid',
        phone: '+52 55 1234 5678',
        notes: 'Sesión civil',
      }),
    ).resolves.toEqual({ ok: true, data: sampleClient });

    await expect(updateClient(sampleClient.id, { fullName: 'María Actualizada' })).resolves.toEqual(
      {
        ok: true,
        data: { ...sampleClient, fullName: 'María Actualizada' },
      },
    );

    await expect(deleteClient(sampleClient.id)).resolves.toEqual({
      ok: true,
      data: { id: sampleClient.id },
    });
  });

  it.each([
    [400, {}, 'invalid'],
    [401, {}, 'sessionEnded'],
    [403, {}, 'forbidden'],
    [404, {}, 'notFound'],
    [409, { code: 'CLIENT_HAS_GALLERIES' }, 'hasGalleries'],
    [500, {}, 'unexpected'],
  ] as const)('maps HTTP %s to errorKey %s', async (status, body, expectedKey) => {
    fetchMock.mockResolvedValue(Response.json(body, { status }));
    await expect(deleteClient(sampleClient.id)).resolves.toEqual({
      ok: false,
      errorKey: expectedKey,
      status,
      code: 'code' in body ? body.code : null,
    });
  });

  it('returns unexpected when response fails schema check or network throws', async () => {
    fetchMock.mockResolvedValueOnce(Response.json({ broken: true }));
    await expect(
      createClient({ fullName: 'Ana', email: null, phone: null, notes: null }),
    ).resolves.toEqual({
      ok: false,
      errorKey: 'unexpected',
      status: 502,
      code: 'INVALID_CLIENT_RESPONSE',
    });

    fetchMock.mockRejectedValueOnce(new TypeError('offline'));
    await expect(deleteClient(sampleClient.id)).resolves.toEqual({
      ok: false,
      errorKey: 'unexpected',
      status: null,
      code: null,
    });
  });
});

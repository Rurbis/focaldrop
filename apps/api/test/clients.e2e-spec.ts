import type { PublicTenant } from '@focaldrop/shared';
import type { INestApplication } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';

import { AppModule } from '../src/app.module.js';
import { AUTH_OPTIONS, readAuthOptions } from '../src/auth/auth.options.js';
import { AuthRepository } from '../src/auth/auth.repository.js';
import { configureApp } from '../src/bootstrap.js';
import { CLIENT_ERROR_CODES } from '../src/clients/clients.constants.js';
import type {
  ClientRecord,
  ClientsRepositoryPort,
} from '../src/clients/client-record.interface.js';
import { ClientsRepository } from '../src/clients/clients.repository.js';
import { PG_FOREIGN_KEY_VIOLATION } from '../src/common/pg-error.js';
import { DatabaseService } from '../src/db/database.service.js';
import { readTenancyOptions, TENANCY_OPTIONS } from '../src/tenancy/tenancy.options.js';
import { TenancyRepository } from '../src/tenancy/tenancy.repository.js';
import { createSigningKey, signToken, startJwksServer, type SigningKey } from './helpers/jwks.js';

const ownerId = '3f0c8a52-6d1e-4b7a-9c2d-1e5f7a9b0c3d';
const staffId = '1199e0a4-7c2b-4d3e-8f41-2a6b9c0d1e2f';
const outsiderId = '2199e0a4-7c2b-4d3e-8f41-2a6b9c0d1e2f';
const clientId = '0199e0a4-7c2b-7d3e-8f41-2a6b9c0d1e10';

const alpha = {
  id: '0199e0a4-7c2b-7d3e-8f41-2a6b9c0d1e2f',
  slug: 'alpha',
  name: 'Alpha',
  status: 'active',
  timezone: 'America/Mexico_City',
  locale: 'es-MX',
  currency: 'MXN',
} satisfies PublicTenant;

const now = new Date('2026-12-04T12:00:00.000Z');
const sampleClient: ClientRecord = {
  id: clientId,
  fullName: 'María López',
  email: 'maria@example.invalid',
  phone: '+52 55 1234 5678',
  notes: 'Boda civil',
  whatsappOptInAt: null,
  createdAt: now,
  updatedAt: now,
};

describe('/admin/clients (e2e)', () => {
  let app: INestApplication<App>;
  let key: SigningKey;
  let jwks: Awaited<ReturnType<typeof startJwksServer>>;
  const findMember = vi.fn<AuthRepository['findMember']>();
  const repository = {
    list: vi.fn<ClientsRepositoryPort['list']>(),
    findById: vi.fn<ClientsRepositoryPort['findById']>(),
    create: vi.fn<ClientsRepositoryPort['create']>(),
    update: vi.fn<ClientsRepositoryPort['update']>(),
    remove: vi.fn<ClientsRepositoryPort['remove']>(),
  };

  const tokenFor = (sub: string) =>
    signToken(key, {
      sub,
      aud: 'authenticated',
      iss: jwks.issuer,
      exp: Math.floor(Date.now() / 1000) + 3600,
    });

  const call = async (
    method: 'get' | 'post' | 'patch' | 'delete',
    path: string,
    userId: string | null = ownerId,
    body?: Record<string, unknown>,
  ) => {
    const req = request(app.getHttpServer())
      [method](path)
      .set('X-Tenant-Host', 'alpha.example.com');
    if (userId) req.set('Authorization', `Bearer ${await tokenFor(userId)}`);
    return body ? req.send(body) : req;
  };

  beforeAll(async () => {
    key = await createSigningKey('clients-e2e');
    jwks = await startJwksServer([key.jwk]);
    const fixture = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(DatabaseService)
      .useValue({})
      .overrideProvider(TENANCY_OPTIONS)
      .useValue(readTenancyOptions({ NODE_ENV: 'production', APP_ENV: 'production' }))
      .overrideProvider(TenancyRepository)
      .useValue({
        findByHostname: (host: string) =>
          Promise.resolve(host === 'alpha.example.com' ? alpha : undefined),
        findBySlug: () => Promise.resolve(undefined),
      })
      .overrideProvider(AUTH_OPTIONS)
      .useValue(readAuthOptions({ NODE_ENV: 'test', SUPABASE_JWKS_URL: jwks.url }))
      .overrideProvider(AuthRepository)
      .useValue({ findMember })
      .overrideProvider(ClientsRepository)
      .useValue(repository)
      .compile();

    const nestApp = fixture.createNestApplication<NestExpressApplication>({ logger: false });
    configureApp(nestApp);
    app = nestApp;
    await app.init();
  });

  beforeEach(() => {
    findMember.mockReset().mockImplementation((id) => {
      if (id === ownerId) return Promise.resolve({ id, role: 'owner', fullName: 'Alpha Owner' });
      if (id === staffId) return Promise.resolve({ id, role: 'staff', fullName: 'Alpha Staff' });
      return Promise.resolve(undefined);
    });
    repository.list.mockReset().mockResolvedValue([sampleClient]);
    repository.findById.mockReset().mockResolvedValue(sampleClient);
    repository.create.mockReset().mockResolvedValue(sampleClient);
    repository.update.mockReset().mockResolvedValue(sampleClient);
    repository.remove.mockReset().mockResolvedValue({ id: clientId });
  });

  afterAll(async () => {
    if (app) await app.close();
    if (jwks) await jwks.close();
  });

  it('rejects unauthenticated requests with 401', async () => {
    const response = await call('get', '/admin/clients', null);
    expect(response.status).toBe(401);
    expect(repository.list).not.toHaveBeenCalled();
  });

  it('hides clients from non-members with 404 before calling the repository', async () => {
    const response = await call('get', '/admin/clients', outsiderId);
    expect(response.status).toBe(404);
    expect(repository.list).not.toHaveBeenCalled();
  });

  it.each([ownerId, staffId])(
    'allows %s to list, get, create, and update clients',
    async (userId) => {
      const list = await call('get', '/admin/clients', userId);
      expect(list.status).toBe(200);
      expect(list.headers['cache-control']).toBe('no-store');
      expect(list.body).toEqual({
        items: [
          {
            ...sampleClient,
            createdAt: now.toISOString(),
            updatedAt: now.toISOString(),
          },
        ],
      });

      const single = await call('get', `/admin/clients/${clientId}`, userId);
      expect(single.status).toBe(200);

      const created = await call('post', '/admin/clients', userId, {
        fullName: '  María López  ',
        email: '  MARIA@EXAMPLE.INVALID  ',
        phone: '   ',
        agencyId: '0199e0a4-7c2b-7d3e-8f41-2a6b9c0d1e99',
      });
      expect(created.status).toBe(201);
      expect(repository.create).toHaveBeenCalledWith({
        fullName: 'María López',
        email: 'maria@example.invalid',
        phone: null,
        notes: null,
      });

      const updated = await call('patch', `/admin/clients/${clientId}`, userId, {
        notes: '  Actualizado  ',
      });
      expect(updated.status).toBe(200);
      expect(repository.update).toHaveBeenCalledWith(clientId, { notes: 'Actualizado' });
    },
  );

  it('allows only owner to delete and blocks staff with 403', async () => {
    const staffDelete = await call('delete', `/admin/clients/${clientId}`, staffId);
    expect(staffDelete.status).toBe(403);
    expect(repository.remove).not.toHaveBeenCalled();

    const ownerDelete = await call('delete', `/admin/clients/${clientId}`, ownerId);
    expect(ownerDelete.status).toBe(200);
    expect(ownerDelete.body).toEqual({ id: clientId });
  });

  it('returns 400 for invalid UUID params and invalid payloads', async () => {
    expect((await call('get', '/admin/clients/not-a-uuid')).status).toBe(400);
    expect((await call('post', '/admin/clients', ownerId, { fullName: '   ' })).status).toBe(400);
    expect((await call('patch', `/admin/clients/${clientId}`, ownerId, {})).status).toBe(400);
    expect(repository.findById).not.toHaveBeenCalled();
    expect(repository.create).not.toHaveBeenCalled();
    expect(repository.update).not.toHaveBeenCalled();
  });

  it('returns 409 when deleting a client referenced by galleries', async () => {
    repository.remove.mockRejectedValueOnce({ cause: { code: PG_FOREIGN_KEY_VIOLATION } });
    const response = await call('delete', `/admin/clients/${clientId}`, ownerId);
    expect(response.status).toBe(409);
    expect(response.body).toMatchObject({ code: CLIENT_ERROR_CODES.HAS_GALLERIES });
  });
});

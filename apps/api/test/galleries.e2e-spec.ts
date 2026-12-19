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
import { DatabaseService } from '../src/db/database.service.js';
import { GALLERY_ERROR_CODES } from '../src/galleries/galleries.constants.js';
import { GalleriesRepository } from '../src/galleries/galleries.repository.js';
import type {
  GalleriesRepositoryPort,
  GalleryRecord,
} from '../src/galleries/gallery-record.interface.js';
import { readTenancyOptions, TENANCY_OPTIONS } from '../src/tenancy/tenancy.options.js';
import { TenancyRepository } from '../src/tenancy/tenancy.repository.js';
import { createSigningKey, signToken, startJwksServer, type SigningKey } from './helpers/jwks.js';

const ownerId = '3f0c8a52-6d1e-4b7a-9c2d-1e5f7a9b0c3d';
const staffId = '1199e0a4-7c2b-4d3e-8f41-2a6b9c0d1e2f';
const outsiderId = '2199e0a4-7c2b-4d3e-8f41-2a6b9c0d1e2f';
const clientId = '0199e0a4-7c2b-7d3e-8f41-2a6b9c0d1e10';
const galleryId = '0199e0a4-7c2b-7d3e-8f41-2a6b9c0d1e20';

const alpha = {
  id: '0199e0a4-7c2b-7d3e-8f41-2a6b9c0d1e2f',
  slug: 'alpha',
  name: 'Alpha',
  status: 'active',
  timezone: 'America/Mexico_City',
  locale: 'es-MX',
  currency: 'MXN',
} satisfies PublicTenant;

const now = new Date('2026-12-17T12:00:00.000Z');
const sampleGallery: GalleryRecord = {
  id: galleryId,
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
  createdBy: staffId,
  createdAt: now,
  updatedAt: now,
};

describe('/admin/galleries (e2e)', () => {
  let app: INestApplication<App>;
  let key: SigningKey;
  let jwks: Awaited<ReturnType<typeof startJwksServer>>;
  const findMember = vi.fn<AuthRepository['findMember']>();
  const repository = {
    list: vi.fn<GalleriesRepositoryPort['list']>(),
    findById: vi.fn<GalleriesRepositoryPort['findById']>(),
    create: vi.fn<GalleriesRepositoryPort['create']>(),
    updateDraft: vi.fn<GalleriesRepositoryPort['updateDraft']>(),
    trashDraft: vi.fn<GalleriesRepositoryPort['trashDraft']>(),
  };

  const tokenFor = (sub: string) =>
    signToken(key, {
      sub,
      aud: 'authenticated',
      iss: jwks.issuer,
      exp: Math.floor(Date.now() / 1000) + 3600,
    });

  const call = async (
    method: 'get' | 'post' | 'patch',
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
    key = await createSigningKey('galleries-e2e');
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
      .overrideProvider(GalleriesRepository)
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
    repository.list.mockReset().mockResolvedValue([sampleGallery]);
    repository.findById.mockReset().mockResolvedValue(sampleGallery);
    repository.create.mockReset().mockResolvedValue({ status: 'created', record: sampleGallery });
    repository.updateDraft
      .mockReset()
      .mockResolvedValue({ status: 'updated', record: sampleGallery });
    repository.trashDraft.mockReset().mockResolvedValue({
      status: 'trashed',
      record: {
        ...sampleGallery,
        status: 'pending_deletion',
        purgeAfter: new Date('2026-12-24T12:00:00.000Z'),
      },
    });
  });

  afterAll(async () => {
    if (app) await app.close();
    if (jwks) await jwks.close();
  });

  it('rejects unauthenticated requests with 401', async () => {
    const response = await call('get', '/admin/galleries', null);
    expect(response.status).toBe(401);
    expect(repository.list).not.toHaveBeenCalled();
  });

  it('hides galleries from non-members with 404 before calling the repository', async () => {
    const response = await call('get', '/admin/galleries', outsiderId);
    expect(response.status).toBe(404);
    expect(repository.list).not.toHaveBeenCalled();
  });

  it.each([ownerId, staffId])(
    'allows %s to list, filter by status, get, create, and update draft galleries',
    async (userId) => {
      const list = await call('get', '/admin/galleries', userId);
      expect(list.status).toBe(200);
      expect(list.headers['cache-control']).toBe('no-store');
      expect(list.body).toEqual({
        items: [
          {
            ...sampleGallery,
            createdAt: now.toISOString(),
            updatedAt: now.toISOString(),
          },
        ],
      });
      expect(repository.list).toHaveBeenLastCalledWith(undefined);

      const filtered = await call('get', '/admin/galleries?status=draft', userId);
      expect(filtered.status).toBe(200);
      expect(repository.list).toHaveBeenLastCalledWith('draft');

      const single = await call('get', `/admin/galleries/${galleryId}`, userId);
      expect(single.status).toBe(200);
      expect(single.headers['cache-control']).toBe('no-store');

      const created = await call('post', '/admin/galleries', userId, {
        clientId,
        title: '  Boda de María y Carlos  ',
        eventDate: '   ',
        recipients: [{ name: '  María  ', email: '  MARIA@EXAMPLE.INVALID  ' }],
        agencyId: '0199e0a4-7c2b-7d3e-8f41-2a6b9c0d1e99',
        status: 'active',
      });
      expect(created.status).toBe(201);
      expect(created.headers['cache-control']).toBe('no-store');
      expect(repository.create).toHaveBeenCalledWith({
        clientId,
        title: 'Boda de María y Carlos',
        eventDate: null,
        recipients: [{ name: 'María', email: 'maria@example.invalid' }],
        createdBy: userId,
      });

      const updated = await call('patch', `/admin/galleries/${galleryId}`, userId, {
        title: '  Nuevo título  ',
        recipients: [],
      });
      expect(updated.status).toBe(200);
      expect(updated.headers['cache-control']).toBe('no-store');
      expect(repository.updateDraft).toHaveBeenCalledWith(galleryId, {
        title: 'Nuevo título',
        recipients: [],
      });
    },
  );

  it('allows only owner to move a draft to trash and blocks staff with 403', async () => {
    const staffTrash = await call('post', `/admin/galleries/${galleryId}/trash`, staffId);
    expect(staffTrash.status).toBe(403);
    expect(repository.trashDraft).not.toHaveBeenCalled();

    const ownerTrash = await call('post', `/admin/galleries/${galleryId}/trash`, ownerId);
    expect(ownerTrash.status).toBe(200);
    expect(ownerTrash.headers['cache-control']).toBe('no-store');
    expect(ownerTrash.body).toMatchObject({
      id: galleryId,
      status: 'pending_deletion',
      purgeAfter: '2026-12-24T12:00:00.000Z',
    });
  });

  it('returns 400 for invalid params, queries, and payloads', async () => {
    expect((await call('get', '/admin/galleries/not-a-uuid')).status).toBe(400);
    expect((await call('get', '/admin/galleries?status=unknown')).status).toBe(400);
    expect(
      (await call('post', '/admin/galleries', ownerId, { clientId, title: '   ' })).status,
    ).toBe(400);
    expect(
      (
        await call('post', '/admin/galleries', ownerId, {
          clientId,
          title: 'Boda',
          recipients: [{ email: 'ana@example.invalid' }, { email: 'ANA@example.invalid' }],
        })
      ).status,
    ).toBe(400);
    expect((await call('patch', `/admin/galleries/${galleryId}`, ownerId, {})).status).toBe(400);
    expect(repository.list).not.toHaveBeenCalled();
    expect(repository.findById).not.toHaveBeenCalled();
    expect(repository.create).not.toHaveBeenCalled();
    expect(repository.updateDraft).not.toHaveBeenCalled();
  });

  it('maps missing client/gallery to 404 and non-draft edits or trash to 409', async () => {
    repository.create.mockResolvedValueOnce({ status: 'client_not_found' });
    const missingClient = await call('post', '/admin/galleries', ownerId, {
      clientId,
      title: 'Boda',
    });
    expect(missingClient.status).toBe(404);
    expect(missingClient.body).toMatchObject({ code: GALLERY_ERROR_CODES.CLIENT_NOT_FOUND });

    repository.updateDraft.mockResolvedValueOnce({ status: 'not_draft' });
    const nonDraftEdit = await call('patch', `/admin/galleries/${galleryId}`, ownerId, {
      title: 'Editada',
    });
    expect(nonDraftEdit.status).toBe(409);
    expect(nonDraftEdit.body).toMatchObject({ code: GALLERY_ERROR_CODES.NOT_DRAFT });

    repository.trashDraft.mockResolvedValueOnce({ status: 'not_draft' });
    const nonDraftTrash = await call('post', `/admin/galleries/${galleryId}/trash`, ownerId);
    expect(nonDraftTrash.status).toBe(409);
    expect(nonDraftTrash.body).toMatchObject({ code: GALLERY_ERROR_CODES.NOT_DRAFT });
  });
});

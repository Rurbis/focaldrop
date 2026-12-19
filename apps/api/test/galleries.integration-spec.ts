import { randomUUID } from 'node:crypto';

import type { INestApplication } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { sql } from 'drizzle-orm';
import request from 'supertest';
import type { App } from 'supertest/types.js';

import { AppModule } from '../src/app.module.js';
import { AUTH_OPTIONS, readAuthOptions } from '../src/auth/auth.options.js';
import { configureApp } from '../src/bootstrap.js';
import { CLIENT_ERROR_CODES } from '../src/clients/clients.constants.js';
import { createDatabase } from '../src/db/database.js';
import { DatabaseService } from '../src/db/database.service.js';
import { migrateDatabase } from '../src/db/migrate.js';
import {
  agencies,
  agencyDomains,
  agencyMembers,
  clients,
  profiles,
} from '../src/db/schema/index.js';
import { GALLERY_ERROR_CODES } from '../src/galleries/galleries.constants.js';
import { readTenancyOptions, TENANCY_OPTIONS } from '../src/tenancy/tenancy.options.js';
import { createTestDatabase } from './helpers/database.js';
import { createSigningKey, signToken, startJwksServer, type SigningKey } from './helpers/jwks.js';

const describeWithDatabase = describe.skipIf(!process.env.TEST_DATABASE_URL && !process.env.CI);

describeWithDatabase('galleries API with real PostgreSQL, app_api and tenant isolation', () => {
  const alphaOwner = randomUUID();
  const alphaStaff = randomUUID();
  const betaOwner = randomUUID();
  let fixture: Awaited<ReturnType<typeof createTestDatabase>>;
  let database: ReturnType<typeof createDatabase>;
  let jwks: Awaited<ReturnType<typeof startJwksServer>>;
  let key: SigningKey;
  let alphaId: string;
  let betaId: string;

  const tokenFor = (sub: string) =>
    signToken(key, {
      sub,
      aud: 'authenticated',
      iss: jwks.issuer,
      exp: Math.floor(Date.now() / 1000) + 3600,
    });

  beforeAll(async () => {
    key = await createSigningKey('galleries-integration');
    jwks = await startJwksServer([key.jwk]);
    fixture = await createTestDatabase();
    await migrateDatabase(fixture.url);
    database = createDatabase(fixture.url, 1);

    const tenants = await database.db
      .insert(agencies)
      .values([
        { slug: 'alpha', name: 'Alpha', notificationEmail: 'alpha@example.invalid' },
        { slug: 'beta', name: 'Beta', notificationEmail: 'beta@example.invalid' },
      ])
      .returning({ id: agencies.id });
    if (!tenants[0] || !tenants[1]) throw new Error('Expected two synthetic agencies.');
    alphaId = tenants[0].id;
    betaId = tenants[1].id;

    await database.db.insert(agencyDomains).values([
      { agencyId: alphaId, hostname: 'alpha.example.com', kind: 'custom' },
      { agencyId: betaId, hostname: 'beta.example.com', kind: 'custom' },
    ]);

    for (const id of [alphaOwner, alphaStaff, betaOwner]) {
      await fixture.client`INSERT INTO auth.users (id) VALUES (${id})`;
    }
    await database.db.insert(profiles).values([
      { id: alphaOwner, fullName: 'Alpha Owner' },
      { id: alphaStaff, fullName: 'Alpha Staff' },
      { id: betaOwner, fullName: 'Beta Owner' },
    ]);
    await database.db.insert(agencyMembers).values([
      { agencyId: alphaId, userId: alphaOwner, role: 'owner' },
      { agencyId: alphaId, userId: alphaStaff, role: 'staff' },
      { agencyId: betaId, userId: betaOwner, role: 'owner' },
    ]);
  });

  afterAll(async () => {
    if (database) await database.client.end();
    if (fixture) await fixture.close();
    if (jwks) await jwks.close();
  });

  async function withApp(
    setupAsAdmin:
      ((tx: Parameters<Parameters<typeof database.db.transaction>[0]>[0]) => Promise<void>) | null,
    check: (
      app: INestApplication<App>,
      tx: Parameters<Parameters<typeof database.db.transaction>[0]>[0],
    ) => Promise<void>,
  ) {
    const rollback = new Error('Rollback galleries integration test.');
    await expect(
      database.db.transaction(async (tx) => {
        if (setupAsAdmin) await setupAsAdmin(tx);
        await tx.execute(sql.raw('GRANT app_api TO CURRENT_USER WITH INHERIT FALSE, SET TRUE'));
        await tx.execute(sql.raw('SET LOCAL ROLE app_api'));

        const module = await Test.createTestingModule({ imports: [AppModule] })
          .overrideProvider(DatabaseService)
          .useValue({ db: tx })
          .overrideProvider(TENANCY_OPTIONS)
          .useValue(readTenancyOptions({ NODE_ENV: 'production', APP_ENV: 'production' }))
          .overrideProvider(AUTH_OPTIONS)
          .useValue(readAuthOptions({ NODE_ENV: 'test', SUPABASE_JWKS_URL: jwks.url }))
          .compile();

        const app = module.createNestApplication<NestExpressApplication>({ logger: false });
        try {
          configureApp(app);
          await app.init();
          await check(app, tx);
        } finally {
          await app.close();
        }
        throw rollback;
      }),
    ).rejects.toBe(rollback);
  }

  async function call(
    app: INestApplication<App>,
    method: 'get' | 'post' | 'patch' | 'delete',
    host: string,
    userId: string,
    path = '/admin/galleries',
    body?: Record<string, unknown>,
  ) {
    const req = request(app.getHttpServer())
      [method](path)
      .set('X-Tenant-Host', host)
      .set('Authorization', `Bearer ${await tokenFor(userId)}`);
    return body ? req.send(body) : req;
  }

  it('handles draft CRUD, optional fields, status filtering, cross-agency 404, and trash transition', async () => {
    let alphaClientId = '';
    let betaClientId = '';

    await withApp(
      async (tx) => {
        const [alphaClient] = await tx
          .insert(clients)
          .values({ agencyId: alphaId, fullName: 'María López' })
          .returning({ id: clients.id });
        const [betaClient] = await tx
          .insert(clients)
          .values({ agencyId: betaId, fullName: 'Pedro Beta' })
          .returning({ id: clients.id });
        if (!alphaClient || !betaClient) throw new Error('Expected seeded clients.');
        alphaClientId = alphaClient.id;
        betaClientId = betaClient.id;
      },
      async (app) => {
        // Cross-agency client assignment on create returns 404 CLIENT_NOT_FOUND.
        const crossClient = await call(
          app,
          'post',
          'alpha.example.com',
          alphaStaff,
          '/admin/galleries',
          {
            clientId: betaClientId,
            title: 'Boda cruzada',
          },
        );
        expect(crossClient.status).toBe(404);
        expect(crossClient.body).toMatchObject({ code: GALLERY_ERROR_CODES.CLIENT_NOT_FOUND });

        // Create draft without eventDate or recipients (both optional).
        const minimal = await call(
          app,
          'post',
          'alpha.example.com',
          alphaStaff,
          '/admin/galleries',
          {
            clientId: alphaClientId,
            title: '  Sesión rápida  ',
            agencyId: betaId,
          },
        );
        expect(minimal.status).toBe(201);
        expect(minimal.body).toMatchObject({
          clientId: alphaClientId,
          client: { id: alphaClientId, fullName: 'María López' },
          title: 'Sesión rápida',
          eventDate: null,
          status: 'draft',
          recipients: [],
          createdBy: alphaStaff,
        });

        const createdId = (minimal.body as { id: string }).id;

        // Cross-agency read, update, and trash return the exact same 404 as absent IDs.
        for (const [method, suffix, body] of [
          ['get', '', undefined],
          ['patch', '', { title: 'Interceptado' }],
          ['post', '/trash', undefined],
        ] as const) {
          const foreign = await call(
            app,
            method,
            'beta.example.com',
            betaOwner,
            `/admin/galleries/${createdId}${suffix}`,
            body,
          );
          const absent = await call(
            app,
            method,
            'beta.example.com',
            betaOwner,
            `/admin/galleries/${randomUUID()}${suffix}`,
            body,
          );
          expect(foreign.status).toBe(404);
          expect(foreign.body).toEqual(absent.body);
        }

        // Cross-agency client assignment on update also fails with 404 CLIENT_NOT_FOUND.
        const crossUpdate = await call(
          app,
          'patch',
          'alpha.example.com',
          alphaStaff,
          `/admin/galleries/${createdId}`,
          { clientId: betaClientId },
        );
        expect(crossUpdate.status).toBe(404);
        expect(crossUpdate.body).toMatchObject({ code: GALLERY_ERROR_CODES.CLIENT_NOT_FOUND });

        // Update draft with eventDate and recipients.
        const updated = await call(
          app,
          'patch',
          'alpha.example.com',
          alphaStaff,
          `/admin/galleries/${createdId}`,
          {
            title: 'Boda de María y Carlos',
            eventDate: '2026-11-14',
            recipients: [
              { name: 'Carlos', email: 'CARLOS@EXAMPLE.INVALID' },
              { name: 'Ana', email: 'ana@example.invalid' },
            ],
          },
        );
        expect(updated.status).toBe(200);
        expect(updated.body).toMatchObject({
          id: createdId,
          title: 'Boda de María y Carlos',
          eventDate: '2026-11-14',
          recipients: [
            { name: 'Ana', email: 'ana@example.invalid' },
            { name: 'Carlos', email: 'carlos@example.invalid' },
          ],
        });

        // Filter list by status.
        const drafts = await call(
          app,
          'get',
          'alpha.example.com',
          alphaStaff,
          '/admin/galleries?status=draft',
        );
        expect(drafts.status).toBe(200);
        expect((drafts.body as { items: unknown[] }).items).toHaveLength(1);

        const pendingTrashBefore = await call(
          app,
          'get',
          'alpha.example.com',
          alphaStaff,
          '/admin/galleries?status=pending_deletion',
        );
        expect(pendingTrashBefore.status).toBe(200);
        expect(pendingTrashBefore.body).toEqual({ items: [] });

        // Staff cannot trash (403); owner transitions draft -> pending_deletion with ~7-day purgeAfter.
        const staffTrash = await call(
          app,
          'post',
          'alpha.example.com',
          alphaStaff,
          `/admin/galleries/${createdId}/trash`,
        );
        expect(staffTrash.status).toBe(403);

        const beforeTrashMs = Date.now();
        const ownerTrash = await call(
          app,
          'post',
          'alpha.example.com',
          alphaOwner,
          `/admin/galleries/${createdId}/trash`,
        );
        const afterTrashMs = Date.now();
        expect(ownerTrash.status).toBe(200);
        const trashedBody = ownerTrash.body as { status: string; purgeAfter: string };
        expect(trashedBody.status).toBe('pending_deletion');
        const purgeAfterMs = Date.parse(trashedBody.purgeAfter);
        const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;
        expect(purgeAfterMs).toBeGreaterThanOrEqual(beforeTrashMs + sevenDaysMs - 5000);
        expect(purgeAfterMs).toBeLessThanOrEqual(afterTrashMs + sevenDaysMs + 5000);

        const pendingTrashAfter = await call(
          app,
          'get',
          'alpha.example.com',
          alphaOwner,
          '/admin/galleries?status=pending_deletion',
        );
        expect(pendingTrashAfter.status).toBe(200);
        expect((pendingTrashAfter.body as { items: unknown[] }).items).toHaveLength(1);

        // Once trashed, editing or trashing again returns 409 GALLERY_NOT_DRAFT.
        const editAfterTrash = await call(
          app,
          'patch',
          'alpha.example.com',
          alphaOwner,
          `/admin/galleries/${createdId}`,
          { title: 'Después de papelera' },
        );
        expect(editAfterTrash.status).toBe(409);
        expect(editAfterTrash.body).toMatchObject({ code: GALLERY_ERROR_CODES.NOT_DRAFT });

        const trashAgain = await call(
          app,
          'post',
          'alpha.example.com',
          alphaOwner,
          `/admin/galleries/${createdId}/trash`,
        );
        expect(trashAgain.status).toBe(409);
        expect(trashAgain.body).toMatchObject({ code: GALLERY_ERROR_CODES.NOT_DRAFT });
      },
    );
  });

  it('blocks deleting a client with a real gallery via DELETE /admin/clients/:id', async () => {
    let clientId = '';
    await withApp(
      async (tx) => {
        const [inserted] = await tx
          .insert(clients)
          .values({ agencyId: alphaId, fullName: 'Cliente con galería real' })
          .returning({ id: clients.id });
        if (!inserted) throw new Error('Expected seeded client.');
        clientId = inserted.id;
      },
      async (app, tx) => {
        const created = await call(
          app,
          'post',
          'alpha.example.com',
          alphaOwner,
          '/admin/galleries',
          {
            clientId,
            title: 'Galería que bloquea borrado',
          },
        );
        expect(created.status).toBe(201);

        await tx.execute(sql.raw('SAVEPOINT before_restrict_client_delete'));
        const deleted = await call(
          app,
          'delete',
          'alpha.example.com',
          alphaOwner,
          `/admin/clients/${clientId}`,
        );
        expect(deleted.status).toBe(409);
        expect(deleted.body).toMatchObject({ code: CLIENT_ERROR_CODES.HAS_GALLERIES });
        await tx.execute(sql.raw('ROLLBACK TO SAVEPOINT before_restrict_client_delete'));
      },
    );
  });
});

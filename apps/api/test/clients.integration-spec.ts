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
import { CLIENT_ERROR_CODES } from '../src/clients/constants/clients.constants.js';
import { createDatabase } from '../src/db/database.js';
import { DatabaseService } from '../src/db/database.module.js';
import { migrateDatabase } from '../src/db/migrate.js';
import {
  agencies,
  agencyDomains,
  agencyMembers,
  clients,
  profiles,
} from '../src/db/schema/index.js';
import { readTenancyOptions, TENANCY_OPTIONS } from '../src/tenancy/tenancy.options.js';
import { createTestDatabase } from './helpers/database.js';
import { createSigningKey, signToken, startJwksServer, type SigningKey } from './helpers/jwks.js';

const describeWithDatabase = describe.skipIf(!process.env.TEST_DATABASE_URL && !process.env.CI);

describeWithDatabase('clients API with real PostgreSQL, app_api and tenant isolation', () => {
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
    key = await createSigningKey('clients-integration');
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
    const rollback = new Error('Rollback clients integration test.');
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
    path = '/admin/clients',
    body?: Record<string, unknown>,
  ) {
    const req = request(app.getHttpServer())
      [method](path)
      .set('X-Tenant-Host', host)
      .set('Authorization', `Bearer ${await tokenFor(userId)}`);
    return body ? req.send(body) : req;
  }

  it('isolates CRUD across agencies, pins agencyId to context, and enforces delete role', async () => {
    await withApp(null, async (app) => {
      const created = await call(app, 'post', 'alpha.example.com', alphaStaff, '/admin/clients', {
        fullName: 'María López',
        email: 'MARIA@EXAMPLE.INVALID',
        phone: '+52 55 1234 5678',
        notes: 'Primera entrega',
        agencyId: betaId,
      });
      expect(created.status).toBe(201);
      const createdBody = created.body as { id: string; fullName: string; email: string | null };
      expect(createdBody.fullName).toBe('María López');
      expect(createdBody.email).toBe('maria@example.invalid');

      const betaList = await call(app, 'get', 'beta.example.com', betaOwner);
      expect(betaList.status).toBe(200);
      expect(betaList.body).toEqual({ items: [] });

      for (const method of ['get', 'patch', 'delete'] as const) {
        const foreign = await call(
          app,
          method,
          'beta.example.com',
          betaOwner,
          `/admin/clients/${createdBody.id}`,
          method === 'patch' ? { fullName: 'Interceptado' } : undefined,
        );
        const absent = await call(
          app,
          method,
          'beta.example.com',
          betaOwner,
          `/admin/clients/${randomUUID()}`,
          method === 'patch' ? { fullName: 'Interceptado' } : undefined,
        );
        expect(foreign.status).toBe(404);
        expect(foreign.body).toEqual(absent.body);
      }

      const updated = await call(
        app,
        'patch',
        'alpha.example.com',
        alphaStaff,
        `/admin/clients/${createdBody.id}`,
        { notes: 'Actualizado por staff', email: '' },
      );
      expect(updated.status).toBe(200);
      expect(updated.body).toMatchObject({
        id: createdBody.id,
        notes: 'Actualizado por staff',
        email: null,
      });

      const staffDelete = await call(
        app,
        'delete',
        'alpha.example.com',
        alphaStaff,
        `/admin/clients/${createdBody.id}`,
      );
      expect(staffDelete.status).toBe(403);

      const ownerDelete = await call(
        app,
        'delete',
        'alpha.example.com',
        alphaOwner,
        `/admin/clients/${createdBody.id}`,
      );
      expect(ownerDelete.status).toBe(200);
      expect(ownerDelete.body).toEqual({ id: createdBody.id });

      const afterDelete = await call(
        app,
        'get',
        'alpha.example.com',
        alphaOwner,
        `/admin/clients/${createdBody.id}`,
      );
      expect(afterDelete.status).toBe(404);
    });
  });

  it('returns 409 CLIENT_HAS_GALLERIES when a RESTRICT child references the client', async () => {
    let clientId = '';
    await withApp(
      async (tx) => {
        const [inserted] = await tx
          .insert(clients)
          .values({ agencyId: alphaId, fullName: 'Cliente con galería' })
          .returning({ id: clients.id });
        if (!inserted) throw new Error('Expected seeded client.');
        clientId = inserted.id;

        await tx.execute(sql`
          CREATE TABLE public.test_client_galleries_probe (
            id uuid PRIMARY KEY,
            agency_id uuid NOT NULL,
            client_id uuid NOT NULL,
            CONSTRAINT test_probe_client_fk FOREIGN KEY (client_id, agency_id)
              REFERENCES public.clients (id, agency_id) ON DELETE RESTRICT
          )
        `);
        await tx.execute(sql`
          INSERT INTO public.test_client_galleries_probe (id, agency_id, client_id)
          VALUES (${randomUUID()}, ${alphaId}, ${clientId})
        `);
      },
      async (app, tx) => {
        // Keep the enclosing test transaction usable after the expected 23503 error.
        await tx.execute(sql.raw('SAVEPOINT before_restrict_delete'));
        const deleted = await call(
          app,
          'delete',
          'alpha.example.com',
          alphaOwner,
          `/admin/clients/${clientId}`,
        );
        expect(deleted.status).toBe(409);
        expect(deleted.body).toMatchObject({ code: CLIENT_ERROR_CODES.HAS_GALLERIES });
        await tx.execute(sql.raw('ROLLBACK TO SAVEPOINT before_restrict_delete'));

        const stillPresent = await call(
          app,
          'get',
          'alpha.example.com',
          alphaOwner,
          `/admin/clients/${clientId}`,
        );
        expect(stillPresent.status).toBe(200);
      },
    );
  });
});

import { drizzle } from 'drizzle-orm/postgres-js';
import { v7 as uuidv7 } from 'uuid';

import { migrateDatabase } from '../src/db/migrate.js';
import {
  agencies,
  agencyDomains,
  clients,
  galleries,
  galleryRecipients,
} from '../src/db/schema/index.js';
import { createTestDatabase } from './helpers/database.js';

const describeWithDatabase = describe.skipIf(!process.env.TEST_DATABASE_URL && !process.env.CI);

describeWithDatabase('platform migrations on a fresh PostgreSQL database', () => {
  let fixture: Awaited<ReturnType<typeof createTestDatabase>>;

  beforeAll(async () => {
    fixture = await createTestDatabase();
    await migrateDatabase(fixture.url);
  });

  afterAll(async () => {
    if (fixture) await fixture.close();
  });

  async function insertAgency() {
    const [agency] = await drizzle(fixture.client)
      .insert(agencies)
      .values({
        slug: `demo-${uuidv7()}`,
        name: 'Synthetic agency',
        notificationEmail: 'demo@example.invalid',
      })
      .returning();
    if (!agency) throw new Error('Expected an inserted agency.');
    return agency;
  }

  it('creates the milestone-0 tables, clients, and galleries with RLS and prepared columns', async () => {
    const tables = await fixture.client<{ tablename: string; rowsecurity: boolean }[]>`
      SELECT tablename, rowsecurity FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename
    `;
    expect(tables).toEqual([
      { tablename: 'agencies', rowsecurity: true },
      { tablename: 'agency_domains', rowsecurity: true },
      { tablename: 'agency_members', rowsecurity: true },
      { tablename: 'clients', rowsecurity: true },
      { tablename: 'galleries', rowsecurity: true },
      { tablename: 'gallery_recipients', rowsecurity: true },
      { tablename: 'profiles', rowsecurity: true },
    ]);
    const columns = await fixture.client<{ column_name: string; data_type: string }[]>`
      SELECT column_name, data_type FROM information_schema.columns
      WHERE table_schema = 'public' AND column_name IN ('verified_at', 'storage_policy_accepted_at', 'whatsapp_opt_in_at')
      ORDER BY column_name
    `;
    expect(columns).toEqual([
      { column_name: 'storage_policy_accepted_at', data_type: 'timestamp with time zone' },
      { column_name: 'verified_at', data_type: 'timestamp with time zone' },
      { column_name: 'whatsapp_opt_in_at', data_type: 'timestamp with time zone' },
    ]);
  });

  it('generates application UUID v7 IDs and applies the platform defaults', async () => {
    const agency = await insertAgency();
    expect(agency.id).toMatch(/^[\da-f]{8}-[\da-f]{4}-7[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/);
    expect(agency).toMatchObject({
      status: 'active',
      locale: 'es-MX',
      currency: 'MXN',
      retentionDays: 60,
      notificationPreferences: {},
    });
    expect(agency.createdAt).toBeInstanceOf(Date);
  });

  it('enforces enum checks, positive retention and hostname normalization', async () => {
    const agency = await insertAgency();
    await expect(
      fixture.client`UPDATE agencies SET status = 'deleted' WHERE id = ${agency.id}`,
    ).rejects.toMatchObject({ code: '23514' });
    await expect(
      fixture.client`UPDATE agencies SET retention_days = 0 WHERE id = ${agency.id}`,
    ).rejects.toMatchObject({ code: '23514' });
    await expect(
      fixture.client`INSERT INTO agency_domains (id, agency_id, hostname, kind) VALUES (${uuidv7()}, ${agency.id}, 'UPPER.example', 'custom')`,
    ).rejects.toMatchObject({ code: '23514' });
  });

  it('allows one primary domain per agency and no duplicate hostnames', async () => {
    const agency = await insertAgency();
    const other = await insertAgency();
    const hostname = `${agency.id}.example.invalid`;
    const db = drizzle(fixture.client);
    await db
      .insert(agencyDomains)
      .values({ agencyId: agency.id, hostname, kind: 'custom', isPrimary: true });
    await expect(
      fixture.client`INSERT INTO agency_domains (id, agency_id, hostname, kind, is_primary) VALUES (${uuidv7()}, ${agency.id}, 'other.example.invalid', 'custom', true)`,
    ).rejects.toMatchObject({ code: '23505' });
    await expect(
      fixture.client`INSERT INTO agency_domains (id, agency_id, hostname, kind) VALUES (${uuidv7()}, ${other.id}, ${hostname}, 'custom')`,
    ).rejects.toMatchObject({ code: '23505' });
  });

  it('keeps profile IDs tied to Auth and cascades account deletion through membership', async () => {
    const agency = await insertAgency();
    const userId = uuidv7();
    await expect(
      fixture.client`INSERT INTO profiles (id, full_name) VALUES (${userId}, 'Synthetic owner')`,
    ).rejects.toMatchObject({ code: '23503' });
    await fixture.client`INSERT INTO auth.users (id) VALUES (${userId})`;
    await fixture.client`INSERT INTO profiles (id, full_name) VALUES (${userId}, 'Synthetic owner')`;
    await fixture.client`INSERT INTO agency_members (agency_id, user_id, role) VALUES (${agency.id}, ${userId}, 'owner')`;
    await expect(
      fixture.client`INSERT INTO agency_members (agency_id, user_id, role) VALUES (${agency.id}, ${userId}, 'owner')`,
    ).rejects.toMatchObject({ code: '23505' });
    await expect(
      fixture.client`UPDATE agency_members SET role = 'admin' WHERE user_id = ${userId}`,
    ).rejects.toMatchObject({ code: '23514' });
    await fixture.client`DELETE FROM auth.users WHERE id = ${userId}`;
    expect(await fixture.client`SELECT id FROM profiles WHERE id = ${userId}`).toHaveLength(0);
    expect(
      await fixture.client`SELECT user_id FROM agency_members WHERE user_id = ${userId}`,
    ).toHaveLength(0);
  });

  it.each(['anon', 'authenticated', 'service_role'])(
    'revokes every table privilege from %s',
    async (role) => {
      const privileges = await fixture.client<{ tablename: string; accessible: boolean }[]>`
      SELECT tablename,
        has_table_privilege(${role}, format('%I.%I', schemaname, tablename),
          'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') AS accessible
      FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename
    `;
      expect(privileges).toHaveLength(7);
      expect(privileges.every(({ accessible }) => !accessible)).toBe(true);
    },
  );

  it('grants app_api CRUD through layer-0 policies without superuser or RLS bypass', async () => {
    const [role] = await fixture.client<
      {
        rolsuper: boolean;
        rolbypassrls: boolean;
        rolcreaterole: boolean;
        rolcreatedb: boolean;
        rolreplication: boolean;
        rolcanlogin: boolean;
      }[]
    >`
      SELECT rolsuper, rolbypassrls, rolcreaterole, rolcreatedb, rolreplication, rolcanlogin FROM pg_roles WHERE rolname = 'app_api'
    `;
    expect(role).toEqual({
      rolsuper: false,
      rolbypassrls: false,
      rolcreaterole: false,
      rolcreatedb: false,
      rolreplication: false,
      rolcanlogin: true,
    });
    const id = uuidv7();
    const memberships = () => fixture.client`
      SELECT * FROM pg_auth_members
      WHERE roleid = 'app_api'::regrole AND member = current_user::regrole
      ORDER BY grantor
    `;
    const before = await memberships();
    const rollback = new Error('Roll back temporary role membership and test data.');
    await expect(
      fixture.client.begin(async (tx) => {
        // Postgres 16+ gives a non-superuser role creator ADMIN, but not SET.
        // Roll back this grant together with the CRUD exercise, even on failure.
        await tx.unsafe('GRANT app_api TO CURRENT_USER WITH INHERIT FALSE, SET TRUE');
        await tx.unsafe('SET LOCAL ROLE app_api');
        await tx`INSERT INTO agencies (id, slug, name, notification_email) VALUES (${id}, ${`api-${id}`}, 'API test', 'api@example.invalid')`;
        expect(await tx`SELECT id FROM agencies WHERE id = ${id}`).toHaveLength(1);
        await tx`UPDATE agencies SET name = 'Updated' WHERE id = ${id}`;
        const clientId = uuidv7();
        await tx`INSERT INTO clients (id, agency_id, full_name, email) VALUES (${clientId}, ${id}, 'Cliente prueba', 'cliente@example.invalid')`;
        expect(await tx`SELECT id FROM clients WHERE id = ${clientId}`).toHaveLength(1);
        await tx`UPDATE clients SET full_name = 'Cliente actualizado' WHERE id = ${clientId}`;
        const galleryId = uuidv7();
        await tx`INSERT INTO galleries (id, agency_id, client_id, title) VALUES (${galleryId}, ${id}, ${clientId}, 'Galería prueba')`;
        expect(await tx`SELECT id FROM galleries WHERE id = ${galleryId}`).toHaveLength(1);
        await tx`UPDATE galleries SET title = 'Galería actualizada' WHERE id = ${galleryId}`;
        const recipientId = uuidv7();
        await tx`INSERT INTO gallery_recipients (id, gallery_id, agency_id, name, email) VALUES (${recipientId}, ${galleryId}, ${id}, 'Invitado', 'invitado@example.invalid')`;
        expect(await tx`SELECT id FROM gallery_recipients WHERE id = ${recipientId}`).toHaveLength(
          1,
        );
        await tx`UPDATE gallery_recipients SET name = 'Invitado 2' WHERE id = ${recipientId}`;
        await tx`DELETE FROM gallery_recipients WHERE id = ${recipientId}`;
        await tx`DELETE FROM galleries WHERE id = ${galleryId}`;
        await tx`DELETE FROM clients WHERE id = ${clientId}`;
        await tx`DELETE FROM agencies WHERE id = ${id}`;
        throw rollback;
      }),
    ).rejects.toBe(rollback);
    expect(await memberships()).toEqual(before);
    const policies =
      await fixture.client`SELECT tablename FROM pg_policies WHERE schemaname = 'public' AND roles = ARRAY['app_api']::name[]`;
    expect(policies).toHaveLength(7);
  });

  it('enforces client constraints, composite unique key, and allows shared emails in one agency', async () => {
    const agency = await insertAgency();
    const db = drizzle(fixture.client);
    const sharedEmail = 'familia@example.invalid';
    const inserted = await db
      .insert(clients)
      .values([
        { agencyId: agency.id, fullName: 'Cliente Uno', email: sharedEmail },
        { agencyId: agency.id, fullName: 'Cliente Dos', email: sharedEmail },
      ])
      .returning();
    expect(inserted).toHaveLength(2);
    expect(inserted[0]?.id).toMatch(
      /^[\da-f]{8}-[\da-f]{4}-7[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/,
    );

    await expect(
      fixture.client`INSERT INTO clients (id, agency_id, full_name) VALUES (${uuidv7()}, ${agency.id}, '   ')`,
    ).rejects.toMatchObject({ code: '23514' });
    await expect(
      fixture.client`INSERT INTO clients (id, agency_id, full_name, email) VALUES (${uuidv7()}, ${agency.id}, 'Cliente Upper', 'UPPER@EXAMPLE.INVALID')`,
    ).rejects.toMatchObject({ code: '23514' });
    await expect(
      fixture.client`INSERT INTO clients (id, agency_id, full_name, phone) VALUES (${uuidv7()}, ${agency.id}, 'Cliente Tel', '   ')`,
    ).rejects.toMatchObject({ code: '23514' });
  });

  it('enforces gallery constraints, composite cross-agency FKs, client RESTRICT, and unique recipient email', async () => {
    const agencyA = await insertAgency();
    const agencyB = await insertAgency();
    const db = drizzle(fixture.client);

    const [clientA] = await db
      .insert(clients)
      .values({ agencyId: agencyA.id, fullName: 'Cliente A' })
      .returning();
    const [clientB] = await db
      .insert(clients)
      .values({ agencyId: agencyB.id, fullName: 'Cliente B' })
      .returning();
    if (!clientA || !clientB) throw new Error('Expected inserted clients.');

    const [galleryA] = await db
      .insert(galleries)
      .values({ agencyId: agencyA.id, clientId: clientA.id, title: 'Boda A' })
      .returning();
    if (!galleryA) throw new Error('Expected inserted gallery.');
    expect(galleryA.status).toBe('draft');

    // Cross-agency client link must fail composite FK (23503).
    await expect(
      fixture.client`INSERT INTO galleries (id, agency_id, client_id, title) VALUES (${uuidv7()}, ${agencyA.id}, ${clientB.id}, 'Cruzada')`,
    ).rejects.toMatchObject({ code: '23503' });

    // Deleting client with galleries must fail RESTRICT (23503).
    await expect(
      fixture.client`DELETE FROM clients WHERE id = ${clientA.id}`,
    ).rejects.toMatchObject({ code: '23503' });

    // State timestamp and counter CHECKs (23514).
    await expect(
      fixture.client`UPDATE galleries SET status = 'active' WHERE id = ${galleryA.id}`,
    ).rejects.toMatchObject({ code: '23514' });
    await expect(
      fixture.client`UPDATE galleries SET status = 'pending_decision' WHERE id = ${galleryA.id}`,
    ).rejects.toMatchObject({ code: '23514' });
    await expect(
      fixture.client`UPDATE galleries SET status = 'pending_deletion' WHERE id = ${galleryA.id}`,
    ).rejects.toMatchObject({ code: '23514' });
    await expect(
      fixture.client`UPDATE galleries SET file_count = 1, downloaded_file_count = 2 WHERE id = ${galleryA.id}`,
    ).rejects.toMatchObject({ code: '23514' });

    // Recipient unique email per gallery (23505), cross-agency FK (23503), and lowercase CHECK (23514).
    await db
      .insert(galleryRecipients)
      .values({ agencyId: agencyA.id, galleryId: galleryA.id, email: 'ana@example.invalid' });
    await expect(
      fixture.client`INSERT INTO gallery_recipients (id, gallery_id, agency_id, email) VALUES (${uuidv7()}, ${galleryA.id}, ${agencyA.id}, 'ana@example.invalid')`,
    ).rejects.toMatchObject({ code: '23505' });
    await expect(
      fixture.client`INSERT INTO gallery_recipients (id, gallery_id, agency_id, email) VALUES (${uuidv7()}, ${galleryA.id}, ${agencyB.id}, 'otro@example.invalid')`,
    ).rejects.toMatchObject({ code: '23503' });
    await expect(
      fixture.client`INSERT INTO gallery_recipients (id, gallery_id, agency_id, email) VALUES (${uuidv7()}, ${galleryA.id}, ${agencyA.id}, 'UPPER@EXAMPLE.INVALID')`,
    ).rejects.toMatchObject({ code: '23514' });
  });

  it('can rerun the migration command without changing the applied history', async () => {
    await migrateDatabase(fixture.url);
    expect(await fixture.client`SELECT id FROM drizzle.__drizzle_migrations`).toHaveLength(3);
  });
});

import { sql } from 'drizzle-orm';
import { check, index, pgTable, text, timestamp, unique, uuid } from 'drizzle-orm/pg-core';
import { v7 as uuidv7 } from 'uuid';

import { agencies } from './platform.js';

export const clients = pgTable(
  'clients',
  {
    id: uuid('id').primaryKey().$defaultFn(uuidv7),
    agencyId: uuid('agency_id')
      .notNull()
      .references(() => agencies.id, { onDelete: 'cascade' }),
    fullName: text('full_name').notNull(),
    email: text('email'),
    phone: text('phone'),
    notes: text('notes'),
    whatsappOptInAt: timestamp('whatsapp_opt_in_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    unique('clients_id_agency_id_unique').on(table.id, table.agencyId),
    index('clients_agency_id_created_at_idx').on(table.agencyId, table.createdAt),
    index('clients_agency_id_lower_email_idx').on(table.agencyId, sql`lower(${table.email})`),
    check('clients_full_name_check', sql`char_length(trim(${table.fullName})) BETWEEN 1 AND 120`),
    check(
      'clients_email_check',
      sql`${table.email} IS NULL OR (char_length(trim(${table.email})) BETWEEN 3 AND 254 AND ${table.email} = lower(trim(${table.email})))`,
    ),
    check(
      'clients_phone_check',
      sql`${table.phone} IS NULL OR char_length(trim(${table.phone})) BETWEEN 1 AND 40`,
    ),
    check(
      'clients_notes_check',
      sql`${table.notes} IS NULL OR char_length(trim(${table.notes})) BETWEEN 1 AND 2000`,
    ),
  ],
).enableRLS();

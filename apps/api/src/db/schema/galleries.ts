import { GALLERY_STATUSES } from '@focaldrop/shared';
import { sql } from 'drizzle-orm';
import {
  bigint,
  check,
  date,
  foreignKey,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { v7 as uuidv7 } from 'uuid';

import { clients } from './clients.js';
import { agencies, profiles } from './platform.js';

export const galleries = pgTable(
  'galleries',
  {
    id: uuid('id').primaryKey().$defaultFn(uuidv7),
    agencyId: uuid('agency_id')
      .notNull()
      .references(() => agencies.id, { onDelete: 'cascade' }),
    clientId: uuid('client_id').notNull(),
    title: text('title').notNull(),
    eventDate: date('event_date'),
    status: text('status', { enum: GALLERY_STATUSES }).notNull().default('draft'),
    publishedAt: timestamp('published_at', { withTimezone: true }),
    expiresAt: timestamp('expires_at', { withTimezone: true }),
    decisionDeadlineAt: timestamp('decision_deadline_at', { withTimezone: true }),
    purgeAfter: timestamp('purge_after', { withTimezone: true }),
    firstViewedAt: timestamp('first_viewed_at', { withTimezone: true }),
    // Column prepared for H1-11; its FK to gallery_files is added when that table exists (D89).
    coverFileId: uuid('cover_file_id'),
    fileCount: integer('file_count').notNull().default(0),
    totalBytes: bigint('total_bytes', { mode: 'number' }).notNull().default(0),
    downloadedFileCount: integer('downloaded_file_count').notNull().default(0),
    downloadCount: integer('download_count').notNull().default(0),
    createdBy: uuid('created_by').references(() => profiles.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    unique('galleries_id_agency_id_unique').on(table.id, table.agencyId),
    foreignKey({
      name: 'galleries_client_id_agency_id_clients_fk',
      columns: [table.clientId, table.agencyId],
      foreignColumns: [clients.id, clients.agencyId],
    }).onDelete('restrict'),
    index('galleries_agency_id_status_created_at_idx').on(
      table.agencyId,
      table.status,
      table.createdAt.desc(),
    ),
    index('galleries_agency_id_client_id_idx').on(table.agencyId, table.clientId),
    index('galleries_status_expires_at_idx').on(table.status, table.expiresAt),
    index('galleries_status_decision_deadline_at_idx').on(table.status, table.decisionDeadlineAt),
    index('galleries_status_purge_after_idx').on(table.status, table.purgeAfter),
    check('galleries_title_check', sql`char_length(trim(${table.title})) BETWEEN 1 AND 120`),
    check(
      'galleries_status_check',
      sql`${table.status} IN ('draft', 'active', 'pending_decision', 'pending_deletion', 'deleting')`,
    ),
    check(
      'galleries_active_timestamps_check',
      sql`${table.status} <> 'active' OR (${table.publishedAt} IS NOT NULL AND ${table.expiresAt} IS NOT NULL)`,
    ),
    check(
      'galleries_pending_decision_check',
      sql`${table.status} <> 'pending_decision' OR ${table.decisionDeadlineAt} IS NOT NULL`,
    ),
    check(
      'galleries_pending_deletion_check',
      sql`${table.status} <> 'pending_deletion' OR ${table.purgeAfter} IS NOT NULL`,
    ),
    check(
      'galleries_counters_check',
      sql`${table.fileCount} >= 0 AND ${table.totalBytes} >= 0 AND ${table.downloadedFileCount} >= 0 AND ${table.downloadedFileCount} <= ${table.fileCount} AND ${table.downloadCount} >= 0`,
    ),
  ],
).enableRLS();

export const galleryRecipients = pgTable(
  'gallery_recipients',
  {
    id: uuid('id').primaryKey().$defaultFn(uuidv7),
    galleryId: uuid('gallery_id').notNull(),
    agencyId: uuid('agency_id')
      .notNull()
      .references(() => agencies.id, { onDelete: 'cascade' }),
    name: text('name'),
    email: text('email').notNull(),
  },
  (table) => [
    foreignKey({
      name: 'gallery_recipients_gallery_id_agency_id_galleries_fk',
      columns: [table.galleryId, table.agencyId],
      foreignColumns: [galleries.id, galleries.agencyId],
    }).onDelete('cascade'),
    uniqueIndex('gallery_recipients_gallery_id_lower_email_idx').on(
      table.galleryId,
      sql`lower(${table.email})`,
    ),
    index('gallery_recipients_agency_id_gallery_id_idx').on(table.agencyId, table.galleryId),
    check(
      'gallery_recipients_name_check',
      sql`${table.name} IS NULL OR char_length(trim(${table.name})) BETWEEN 1 AND 120`,
    ),
    check(
      'gallery_recipients_email_check',
      sql`char_length(trim(${table.email})) BETWEEN 3 AND 254 AND ${table.email} = lower(trim(${table.email}))`,
    ),
  ],
).enableRLS();

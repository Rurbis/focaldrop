import type { GalleryStatus } from '@focaldrop/shared';
import { Inject, Injectable } from '@nestjs/common';
import { and, asc, desc, eq, inArray } from 'drizzle-orm';

import { DatabaseService } from '../db/database.service.js';
import { clients, galleries, galleryRecipients } from '../db/schema/index.js';
import { TenantContext } from '../tenancy/tenant.context.js';
import { TenantRepository, type TenantTransaction } from '../tenancy/tenant.repository.js';
import type {
  CreateGalleryRecordInput,
  CreateGalleryResult,
  GalleriesRepositoryPort,
  GalleryClientSummaryRecord,
  GalleryRecipientRecord,
  GalleryRecipientRecordInput,
  GalleryRecord,
  TrashGalleryResult,
  UpdateGalleryRecordInput,
  UpdateGalleryResult,
} from './gallery-record.interface.js';

const GALLERY_ROW_COLUMNS = {
  id: galleries.id,
  clientId: galleries.clientId,
  title: galleries.title,
  eventDate: galleries.eventDate,
  status: galleries.status,
  publishedAt: galleries.publishedAt,
  expiresAt: galleries.expiresAt,
  decisionDeadlineAt: galleries.decisionDeadlineAt,
  purgeAfter: galleries.purgeAfter,
  firstViewedAt: galleries.firstViewedAt,
  coverFileId: galleries.coverFileId,
  fileCount: galleries.fileCount,
  totalBytes: galleries.totalBytes,
  downloadedFileCount: galleries.downloadedFileCount,
  downloadCount: galleries.downloadCount,
  createdBy: galleries.createdBy,
  createdAt: galleries.createdAt,
  updatedAt: galleries.updatedAt,
};

const CLIENT_SUMMARY_COLUMNS = {
  id: clients.id,
  fullName: clients.fullName,
};

type GalleryRow = typeof galleries.$inferSelect;
type SelectedGalleryRow = Omit<GalleryRow, 'agencyId'>;

@Injectable()
export class GalleriesRepository
  extends TenantRepository<typeof galleries>
  implements GalleriesRepositoryPort
{
  constructor(
    @Inject(DatabaseService) database: DatabaseService,
    @Inject(TenantContext) context: TenantContext,
  ) {
    super(database, context, galleries);
  }

  async list(status?: GalleryStatus): Promise<GalleryRecord[]> {
    return this.transactionForTenant(async (tx, agencyId) => {
      const rows = await tx
        .select({ gallery: GALLERY_ROW_COLUMNS, client: CLIENT_SUMMARY_COLUMNS })
        .from(galleries)
        .innerJoin(
          clients,
          and(eq(galleries.clientId, clients.id), eq(galleries.agencyId, clients.agencyId)),
        )
        .where(
          and(eq(galleries.agencyId, agencyId), status ? eq(galleries.status, status) : undefined),
        )
        .orderBy(desc(galleries.createdAt), desc(galleries.id));

      const recipientsByGallery = await this.listRecipientsByGalleryIds(
        tx,
        agencyId,
        rows.map((row) => row.gallery.id),
      );

      return rows.map((row) =>
        this.mergeGalleryRow(
          row.gallery,
          row.client,
          recipientsByGallery.get(row.gallery.id) ?? [],
        ),
      );
    });
  }

  async findById(id: string): Promise<GalleryRecord | undefined> {
    return this.transactionForTenant(async (tx, agencyId) => {
      const [row] = await tx
        .select({ gallery: GALLERY_ROW_COLUMNS, client: CLIENT_SUMMARY_COLUMNS })
        .from(galleries)
        .innerJoin(
          clients,
          and(eq(galleries.clientId, clients.id), eq(galleries.agencyId, clients.agencyId)),
        )
        .where(and(eq(galleries.agencyId, agencyId), eq(galleries.id, id)))
        .limit(1);

      if (!row) return undefined;

      const recipientsByGallery = await this.listRecipientsByGalleryIds(tx, agencyId, [id]);
      return this.mergeGalleryRow(row.gallery, row.client, recipientsByGallery.get(id) ?? []);
    });
  }

  async create(input: CreateGalleryRecordInput): Promise<CreateGalleryResult> {
    return this.transactionForTenant(async (tx, agencyId) => {
      const client = await this.findClientSummary(tx, agencyId, input.clientId);
      if (!client) return { status: 'client_not_found' };

      const [created] = await tx
        .insert(galleries)
        .values({
          agencyId,
          clientId: input.clientId,
          title: input.title,
          eventDate: input.eventDate,
          status: 'draft',
          createdBy: input.createdBy,
        })
        .returning(GALLERY_ROW_COLUMNS);
      if (!created) throw new Error('Expected inserted gallery row.');

      await this.insertRecipients(tx, agencyId, created.id, input.recipients);
      const recipientsByGallery = await this.listRecipientsByGalleryIds(tx, agencyId, [created.id]);

      return {
        status: 'created',
        record: this.mergeGalleryRow(created, client, recipientsByGallery.get(created.id) ?? []),
      };
    });
  }

  async updateDraft(id: string, input: UpdateGalleryRecordInput): Promise<UpdateGalleryResult> {
    return this.transactionForTenant(async (tx, agencyId) => {
      const existing = await this.findGalleryState(tx, agencyId, id);
      if (!existing) return { status: 'not_found' };
      if (existing.status !== 'draft') return { status: 'not_draft' };

      const nextClientId = input.clientId ?? existing.clientId;
      const client = await this.findClientSummary(tx, agencyId, nextClientId);
      if (!client) return { status: 'client_not_found' };

      const changes: Partial<typeof galleries.$inferInsert> = {
        agencyId,
        updatedAt: new Date(),
      };
      if (input.clientId !== undefined) changes.clientId = input.clientId;
      if (input.title !== undefined) changes.title = input.title;
      if (input.eventDate !== undefined) changes.eventDate = input.eventDate;

      const [updated] = await tx
        .update(galleries)
        .set(changes)
        .where(
          and(
            eq(galleries.agencyId, agencyId),
            eq(galleries.id, id),
            eq(galleries.status, 'draft'),
          ),
        )
        .returning(GALLERY_ROW_COLUMNS);

      if (!updated) {
        const current = await this.findGalleryState(tx, agencyId, id);
        return current ? { status: 'not_draft' } : { status: 'not_found' };
      }

      if (input.recipients !== undefined) {
        await tx
          .delete(galleryRecipients)
          .where(
            and(eq(galleryRecipients.agencyId, agencyId), eq(galleryRecipients.galleryId, id)),
          );
        await this.insertRecipients(tx, agencyId, id, input.recipients);
      }

      const recipientsByGallery = await this.listRecipientsByGalleryIds(tx, agencyId, [id]);
      return {
        status: 'updated',
        record: this.mergeGalleryRow(updated, client, recipientsByGallery.get(id) ?? []),
      };
    });
  }

  async trashDraft(id: string, purgeAfter: Date): Promise<TrashGalleryResult> {
    return this.transactionForTenant(async (tx, agencyId) => {
      const [trashed] = await tx
        .update(galleries)
        .set({
          agencyId,
          status: 'pending_deletion',
          purgeAfter,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(galleries.agencyId, agencyId),
            eq(galleries.id, id),
            eq(galleries.status, 'draft'),
          ),
        )
        .returning(GALLERY_ROW_COLUMNS);

      if (!trashed) {
        const current = await this.findGalleryState(tx, agencyId, id);
        return current ? { status: 'not_draft' } : { status: 'not_found' };
      }

      const client = await this.findClientSummary(tx, agencyId, trashed.clientId);
      if (!client) throw new Error('Expected gallery client summary.');

      const recipientsByGallery = await this.listRecipientsByGalleryIds(tx, agencyId, [id]);
      return {
        status: 'trashed',
        record: this.mergeGalleryRow(trashed, client, recipientsByGallery.get(id) ?? []),
      };
    });
  }

  private async findClientSummary(
    tx: TenantTransaction,
    agencyId: string,
    clientId: string,
  ): Promise<GalleryClientSummaryRecord | undefined> {
    const [client] = await tx
      .select(CLIENT_SUMMARY_COLUMNS)
      .from(clients)
      .where(and(eq(clients.agencyId, agencyId), eq(clients.id, clientId)))
      .limit(1);
    return client;
  }

  private async findGalleryState(
    tx: TenantTransaction,
    agencyId: string,
    id: string,
  ): Promise<{ id: string; status: GalleryRow['status']; clientId: string } | undefined> {
    const [row] = await tx
      .select({ id: galleries.id, status: galleries.status, clientId: galleries.clientId })
      .from(galleries)
      .where(and(eq(galleries.agencyId, agencyId), eq(galleries.id, id)))
      .limit(1);
    return row;
  }

  private async insertRecipients(
    tx: TenantTransaction,
    agencyId: string,
    galleryId: string,
    recipients: readonly GalleryRecipientRecordInput[],
  ): Promise<void> {
    if (recipients.length === 0) return;
    await tx.insert(galleryRecipients).values(
      recipients.map((recipient) => ({
        agencyId,
        galleryId,
        name: recipient.name,
        email: recipient.email,
      })),
    );
  }

  private async listRecipientsByGalleryIds(
    tx: TenantTransaction,
    agencyId: string,
    galleryIds: readonly string[],
  ): Promise<Map<string, GalleryRecipientRecord[]>> {
    const grouped = new Map<string, GalleryRecipientRecord[]>();
    if (galleryIds.length === 0) return grouped;

    const rows = await tx
      .select({
        galleryId: galleryRecipients.galleryId,
        id: galleryRecipients.id,
        name: galleryRecipients.name,
        email: galleryRecipients.email,
      })
      .from(galleryRecipients)
      .where(
        and(
          eq(galleryRecipients.agencyId, agencyId),
          inArray(galleryRecipients.galleryId, [...galleryIds]),
        ),
      )
      .orderBy(asc(galleryRecipients.email), asc(galleryRecipients.id));

    for (const row of rows) {
      const list = grouped.get(row.galleryId) ?? [];
      list.push({ id: row.id, name: row.name, email: row.email });
      grouped.set(row.galleryId, list);
    }
    return grouped;
  }

  private mergeGalleryRow(
    row: SelectedGalleryRow,
    client: GalleryClientSummaryRecord,
    recipients: GalleryRecipientRecord[],
  ): GalleryRecord {
    return {
      ...row,
      client,
      recipients,
    };
  }
}

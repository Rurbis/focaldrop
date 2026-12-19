import type { Gallery, UpdateGalleryInput } from '@focaldrop/shared';

import type { GalleryRecord, UpdateGalleryRecordInput } from './gallery-record.interface.js';

export function toGalleryDto(record: GalleryRecord): Gallery {
  return {
    id: record.id,
    clientId: record.clientId,
    client: record.client,
    title: record.title,
    eventDate: record.eventDate,
    status: record.status,
    publishedAt: record.publishedAt ? record.publishedAt.toISOString() : null,
    expiresAt: record.expiresAt ? record.expiresAt.toISOString() : null,
    decisionDeadlineAt: record.decisionDeadlineAt ? record.decisionDeadlineAt.toISOString() : null,
    purgeAfter: record.purgeAfter ? record.purgeAfter.toISOString() : null,
    firstViewedAt: record.firstViewedAt ? record.firstViewedAt.toISOString() : null,
    coverFileId: record.coverFileId,
    fileCount: record.fileCount,
    totalBytes: record.totalBytes,
    downloadedFileCount: record.downloadedFileCount,
    downloadCount: record.downloadCount,
    recipients: record.recipients,
    createdBy: record.createdBy,
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
  };
}

export function buildGalleryUpdatePayload(input: UpdateGalleryInput): UpdateGalleryRecordInput {
  const payload: UpdateGalleryRecordInput = {};
  if (input.clientId !== undefined) payload.clientId = input.clientId;
  if (input.title !== undefined) payload.title = input.title;
  if (input.eventDate !== undefined) payload.eventDate = input.eventDate;
  if (input.recipients !== undefined) payload.recipients = input.recipients;
  return payload;
}

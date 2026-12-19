import type { GalleryStatus } from '@focaldrop/shared';

export interface GalleryRecipientRecord {
  id: string;
  name: string | null;
  email: string;
}

export interface GalleryClientSummaryRecord {
  id: string;
  fullName: string;
}

export interface GalleryRecord {
  id: string;
  clientId: string;
  client: GalleryClientSummaryRecord;
  title: string;
  eventDate: string | null;
  status: GalleryStatus;
  publishedAt: Date | null;
  expiresAt: Date | null;
  decisionDeadlineAt: Date | null;
  purgeAfter: Date | null;
  firstViewedAt: Date | null;
  coverFileId: string | null;
  fileCount: number;
  totalBytes: number;
  downloadedFileCount: number;
  downloadCount: number;
  recipients: GalleryRecipientRecord[];
  createdBy: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface GalleryRecipientRecordInput {
  name: string | null;
  email: string;
}

export interface CreateGalleryRecordInput {
  clientId: string;
  title: string;
  eventDate: string | null;
  recipients: GalleryRecipientRecordInput[];
  createdBy: string;
}

export interface UpdateGalleryRecordInput {
  clientId?: string;
  title?: string;
  eventDate?: string | null;
  recipients?: GalleryRecipientRecordInput[];
}

export type CreateGalleryResult =
  { status: 'created'; record: GalleryRecord } | { status: 'client_not_found' };

export type UpdateGalleryResult =
  | { status: 'updated'; record: GalleryRecord }
  | { status: 'not_found' }
  | { status: 'not_draft' }
  | { status: 'client_not_found' };

export type TrashGalleryResult =
  { status: 'trashed'; record: GalleryRecord } | { status: 'not_found' } | { status: 'not_draft' };

export interface GalleriesRepositoryPort {
  list(status?: GalleryStatus): Promise<GalleryRecord[]>;
  findById(id: string): Promise<GalleryRecord | undefined>;
  create(input: CreateGalleryRecordInput): Promise<CreateGalleryResult>;
  updateDraft(id: string, input: UpdateGalleryRecordInput): Promise<UpdateGalleryResult>;
  trashDraft(id: string, purgeAfter: Date): Promise<TrashGalleryResult>;
}

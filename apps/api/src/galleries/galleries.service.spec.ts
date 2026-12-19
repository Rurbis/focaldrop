import { ConflictException, NotFoundException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';

import { GALLERY_ERROR_CODES, GALLERY_TRASH_RETENTION_DAYS } from './galleries.constants.js';
import { GalleriesService } from './galleries.service.js';
import type { GalleriesRepositoryPort, GalleryRecord } from './gallery-record.interface.js';

const now = new Date('2026-12-17T12:00:00.000Z');
const clientId = '0199e0a4-7c2b-7d3e-8f41-2a6b9c0d1e10';
const memberId = '3f0c8a52-6d1e-4b7a-9c2d-1e5f7a9b0c3d';

const sampleRecord: GalleryRecord = {
  id: '0199e0a4-7c2b-7d3e-8f41-2a6b9c0d1e2f',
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
  createdBy: memberId,
  createdAt: now,
  updatedAt: now,
};

function createRepositoryMock(): {
  [K in keyof GalleriesRepositoryPort]: ReturnType<typeof vi.fn<GalleriesRepositoryPort[K]>>;
} {
  return {
    list: vi.fn<GalleriesRepositoryPort['list']>(),
    findById: vi.fn<GalleriesRepositoryPort['findById']>(),
    create: vi.fn<GalleriesRepositoryPort['create']>(),
    updateDraft: vi.fn<GalleriesRepositoryPort['updateDraft']>(),
    trashDraft: vi.fn<GalleriesRepositoryPort['trashDraft']>(),
  };
}

describe('GalleriesService', () => {
  it('lists galleries with optional status filter and serializes Date columns', async () => {
    const repository = createRepositoryMock();
    const publishedAt = new Date('2026-12-01T10:00:00.000Z');
    const expiresAt = new Date('2026-12-31T23:59:00.000Z');
    repository.list.mockResolvedValue([
      {
        ...sampleRecord,
        status: 'active',
        publishedAt,
        expiresAt,
      },
    ]);
    const service = new GalleriesService(repository);

    await expect(service.list({ status: 'active' })).resolves.toEqual({
      items: [
        {
          ...sampleRecord,
          status: 'active',
          publishedAt: '2026-12-01T10:00:00.000Z',
          expiresAt: '2026-12-31T23:59:00.000Z',
          decisionDeadlineAt: null,
          purgeAfter: null,
          firstViewedAt: null,
          createdAt: '2026-12-17T12:00:00.000Z',
          updatedAt: '2026-12-17T12:00:00.000Z',
        },
      ],
    });
    expect(repository.list).toHaveBeenCalledWith('active');
  });

  it('finds one gallery and throws GALLERY_NOT_FOUND when absent', async () => {
    const repository = createRepositoryMock();
    repository.findById.mockResolvedValueOnce(sampleRecord).mockResolvedValueOnce(undefined);
    const service = new GalleriesService(repository);

    await expect(service.findById(sampleRecord.id)).resolves.toMatchObject({
      id: sampleRecord.id,
      title: sampleRecord.title,
    });
    await service.findById(sampleRecord.id).catch((caught: unknown) => {
      expect(caught).toBeInstanceOf(NotFoundException);
      expect((caught as NotFoundException).getResponse()).toMatchObject({
        code: GALLERY_ERROR_CODES.NOT_FOUND,
      });
    });
  });

  it('creates draft galleries and maps missing client to CLIENT_NOT_FOUND', async () => {
    const repository = createRepositoryMock();
    repository.create
      .mockResolvedValueOnce({ status: 'created', record: sampleRecord })
      .mockResolvedValueOnce({ status: 'client_not_found' });
    const service = new GalleriesService(repository);

    const created = await service.create(
      {
        clientId,
        title: 'Boda de María y Carlos',
        eventDate: '2026-11-14',
        recipients: [{ name: 'María López', email: 'maria@example.invalid' }],
      },
      memberId,
    );
    expect(created.id).toBe(sampleRecord.id);
    expect(repository.create).toHaveBeenCalledWith({
      clientId,
      title: 'Boda de María y Carlos',
      eventDate: '2026-11-14',
      recipients: [{ name: 'María López', email: 'maria@example.invalid' }],
      createdBy: memberId,
    });

    await service
      .create({ clientId, title: 'Otro', eventDate: null, recipients: [] }, memberId)
      .catch((caught: unknown) => {
        expect(caught).toBeInstanceOf(NotFoundException);
        expect((caught as NotFoundException).getResponse()).toMatchObject({
          code: GALLERY_ERROR_CODES.CLIENT_NOT_FOUND,
        });
      });
  });

  it('updates draft galleries and maps missing or non-draft errors', async () => {
    const repository = createRepositoryMock();
    repository.updateDraft
      .mockResolvedValueOnce({
        status: 'updated',
        record: { ...sampleRecord, eventDate: null },
      })
      .mockResolvedValueOnce({ status: 'not_found' })
      .mockResolvedValueOnce({ status: 'client_not_found' })
      .mockResolvedValueOnce({ status: 'not_draft' });
    const service = new GalleriesService(repository);

    const updated = await service.update(sampleRecord.id, { eventDate: null });
    expect(repository.updateDraft).toHaveBeenNthCalledWith(1, sampleRecord.id, {
      eventDate: null,
    });
    expect(updated.eventDate).toBeNull();

    await service.update(sampleRecord.id, { title: 'Editada' }).catch((caught: unknown) => {
      expect(caught).toBeInstanceOf(NotFoundException);
      expect((caught as NotFoundException).getResponse()).toMatchObject({
        code: GALLERY_ERROR_CODES.NOT_FOUND,
      });
    });

    await service.update(sampleRecord.id, { clientId }).catch((caught: unknown) => {
      expect(caught).toBeInstanceOf(NotFoundException);
      expect((caught as NotFoundException).getResponse()).toMatchObject({
        code: GALLERY_ERROR_CODES.CLIENT_NOT_FOUND,
      });
    });

    await service.update(sampleRecord.id, { title: 'Editada' }).catch((caught: unknown) => {
      expect(caught).toBeInstanceOf(ConflictException);
      expect((caught as ConflictException).getResponse()).toMatchObject({
        code: GALLERY_ERROR_CODES.NOT_DRAFT,
      });
    });
  });

  it('moves draft galleries to trash with a 7-day purge window and rejects invalid states', async () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(now);
      const expectedPurgeAfter = new Date(
        now.getTime() + GALLERY_TRASH_RETENTION_DAYS * 24 * 60 * 60 * 1000,
      );
      const repository = createRepositoryMock();
      repository.trashDraft
        .mockResolvedValueOnce({
          status: 'trashed',
          record: {
            ...sampleRecord,
            status: 'pending_deletion',
            purgeAfter: expectedPurgeAfter,
          },
        })
        .mockResolvedValueOnce({ status: 'not_found' })
        .mockResolvedValueOnce({ status: 'not_draft' });
      const service = new GalleriesService(repository);

      const trashed = await service.trash(sampleRecord.id);
      expect(repository.trashDraft).toHaveBeenNthCalledWith(1, sampleRecord.id, expectedPurgeAfter);
      expect(trashed.status).toBe('pending_deletion');
      expect(trashed.purgeAfter).toBe(expectedPurgeAfter.toISOString());

      await expect(service.trash(sampleRecord.id)).rejects.toBeInstanceOf(NotFoundException);

      await service.trash(sampleRecord.id).catch((caught: unknown) => {
        expect(caught).toBeInstanceOf(ConflictException);
        expect((caught as ConflictException).getResponse()).toMatchObject({
          code: GALLERY_ERROR_CODES.NOT_DRAFT,
        });
      });
    } finally {
      vi.useRealTimers();
    }
  });
});

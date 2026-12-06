import { ConflictException, NotFoundException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';

import { PG_FOREIGN_KEY_VIOLATION } from '../common/pg-error.js';
import type { ClientRecord, ClientsRepositoryPort } from './client-record.interface.js';
import { CLIENT_ERROR_CODES } from './clients.constants.js';
import { ClientsService } from './clients.service.js';

const now = new Date('2026-12-04T12:00:00.000Z');
const sampleRecord: ClientRecord = {
  id: '0199e0a4-7c2b-7d3e-8f41-2a6b9c0d1e2f',
  fullName: 'María López',
  email: 'maria@example.invalid',
  phone: '+52 55 1234 5678',
  notes: 'Sesión familiar',
  whatsappOptInAt: null,
  createdAt: now,
  updatedAt: now,
};

function createRepositoryMock(): {
  [K in keyof ClientsRepositoryPort]: ReturnType<typeof vi.fn<ClientsRepositoryPort[K]>>;
} {
  return {
    list: vi.fn<ClientsRepositoryPort['list']>(),
    findById: vi.fn<ClientsRepositoryPort['findById']>(),
    create: vi.fn<ClientsRepositoryPort['create']>(),
    update: vi.fn<ClientsRepositoryPort['update']>(),
    remove: vi.fn<ClientsRepositoryPort['remove']>(),
  };
}

describe('ClientsService', () => {
  it('lists clients and serializes Date columns to ISO strings', async () => {
    const repository = createRepositoryMock();
    repository.list.mockResolvedValue([sampleRecord]);
    const service = new ClientsService(repository);

    await expect(service.list()).resolves.toEqual({
      items: [
        {
          id: sampleRecord.id,
          fullName: sampleRecord.fullName,
          email: sampleRecord.email,
          phone: sampleRecord.phone,
          notes: sampleRecord.notes,
          whatsappOptInAt: null,
          createdAt: '2026-12-04T12:00:00.000Z',
          updatedAt: '2026-12-04T12:00:00.000Z',
        },
      ],
    });
  });

  it('returns one client and throws NotFoundException when absent', async () => {
    const repository = createRepositoryMock();
    repository.findById.mockResolvedValueOnce(sampleRecord).mockResolvedValueOnce(undefined);
    const service = new ClientsService(repository);

    await expect(service.findById(sampleRecord.id)).resolves.toMatchObject({
      id: sampleRecord.id,
      fullName: sampleRecord.fullName,
    });
    await expect(service.findById(sampleRecord.id)).rejects.toBeInstanceOf(NotFoundException);
  });

  it('creates and updates clients while stripping undefined fields on update', async () => {
    const repository = createRepositoryMock();
    repository.create.mockResolvedValue(sampleRecord);
    repository.update
      .mockResolvedValueOnce({ ...sampleRecord, email: null })
      .mockResolvedValueOnce(undefined);
    const service = new ClientsService(repository);

    const created = await service.create({
      fullName: 'María López',
      email: 'maria@example.invalid',
      phone: '+52 55 1234 5678',
      notes: 'Sesión familiar',
    });
    expect(created.id).toBe(sampleRecord.id);

    const updated = await service.update(sampleRecord.id, { email: null });
    expect(repository.update).toHaveBeenNthCalledWith(1, sampleRecord.id, { email: null });
    expect(updated.email).toBeNull();

    await expect(service.update(sampleRecord.id, { fullName: 'Otro' })).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('removes an unreferenced client and throws NotFoundException when absent', async () => {
    const repository = createRepositoryMock();
    repository.remove
      .mockResolvedValueOnce({ id: sampleRecord.id })
      .mockResolvedValueOnce(undefined);
    const service = new ClientsService(repository);

    await expect(service.remove(sampleRecord.id)).resolves.toEqual({ id: sampleRecord.id });
    await expect(service.remove(sampleRecord.id)).rejects.toBeInstanceOf(NotFoundException);
  });

  it.each([
    ['direct pg error', { code: PG_FOREIGN_KEY_VIOLATION }],
    ['drizzle wrapped cause error', { cause: { code: PG_FOREIGN_KEY_VIOLATION } }],
  ])('throws ConflictException when removal fails due to %s', async (_label, error) => {
    const repository = createRepositoryMock();
    repository.remove.mockRejectedValue(error);
    const service = new ClientsService(repository);

    await expect(service.remove(sampleRecord.id)).rejects.toThrow(ConflictException);
    await service.remove(sampleRecord.id).catch((caught: unknown) => {
      expect(caught).toBeInstanceOf(ConflictException);
      expect((caught as ConflictException).getResponse()).toMatchObject({
        code: CLIENT_ERROR_CODES.HAS_GALLERIES,
      });
    });
  });

  it('rethrows unexpected repository errors on remove', async () => {
    const repository = createRepositoryMock();
    const unexpected = new Error('connection lost');
    repository.remove.mockRejectedValue(unexpected);
    const service = new ClientsService(repository);

    await expect(service.remove(sampleRecord.id)).rejects.toBe(unexpected);
  });
});

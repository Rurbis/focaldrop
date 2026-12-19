import type {
  CreateGalleryInput,
  Gallery,
  GalleryListQuery,
  GalleryListResponse,
  UpdateGalleryInput,
} from '@focaldrop/shared';
import { ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';

import { GALLERY_ERROR_CODES, GALLERY_TRASH_RETENTION_DAYS } from './galleries.constants.js';
import { GalleriesRepository } from './galleries.repository.js';
import type { GalleriesRepositoryPort } from './gallery-record.interface.js';
import { buildGalleryUpdatePayload, toGalleryDto } from './gallery.mapper.js';

const MS_PER_DAY = 24 * 60 * 60 * 1000;

@Injectable()
export class GalleriesService {
  constructor(@Inject(GalleriesRepository) private readonly repository: GalleriesRepositoryPort) {}

  async list(query: GalleryListQuery): Promise<GalleryListResponse> {
    const rows = await this.repository.list(query.status);
    return { items: rows.map(toGalleryDto) };
  }

  async findById(id: string): Promise<Gallery> {
    const row = await this.repository.findById(id);
    if (!row) {
      throw new NotFoundException({
        code: GALLERY_ERROR_CODES.NOT_FOUND,
        message: 'Gallery not found.',
      });
    }
    return toGalleryDto(row);
  }

  async create(input: CreateGalleryInput, createdBy: string): Promise<Gallery> {
    const result = await this.repository.create({
      clientId: input.clientId,
      title: input.title,
      eventDate: input.eventDate,
      recipients: input.recipients,
      createdBy,
    });
    if (result.status === 'client_not_found') {
      throw new NotFoundException({
        code: GALLERY_ERROR_CODES.CLIENT_NOT_FOUND,
        message: 'Client not found.',
      });
    }
    return toGalleryDto(result.record);
  }

  async update(id: string, input: UpdateGalleryInput): Promise<Gallery> {
    const result = await this.repository.updateDraft(id, buildGalleryUpdatePayload(input));
    if (result.status === 'not_found') {
      throw new NotFoundException({
        code: GALLERY_ERROR_CODES.NOT_FOUND,
        message: 'Gallery not found.',
      });
    }
    if (result.status === 'client_not_found') {
      throw new NotFoundException({
        code: GALLERY_ERROR_CODES.CLIENT_NOT_FOUND,
        message: 'Client not found.',
      });
    }
    if (result.status === 'not_draft') {
      throw new ConflictException({
        code: GALLERY_ERROR_CODES.NOT_DRAFT,
        message: 'Only draft galleries can be edited.',
      });
    }
    return toGalleryDto(result.record);
  }

  async trash(id: string): Promise<Gallery> {
    const purgeAfter = new Date(Date.now() + GALLERY_TRASH_RETENTION_DAYS * MS_PER_DAY);
    const result = await this.repository.trashDraft(id, purgeAfter);
    if (result.status === 'not_found') {
      throw new NotFoundException({
        code: GALLERY_ERROR_CODES.NOT_FOUND,
        message: 'Gallery not found.',
      });
    }
    if (result.status === 'not_draft') {
      throw new ConflictException({
        code: GALLERY_ERROR_CODES.NOT_DRAFT,
        message: 'Only draft galleries can be moved to trash.',
      });
    }
    return toGalleryDto(result.record);
  }
}

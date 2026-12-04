import type {
  Client,
  ClientListResponse,
  CreateClientInput,
  DeletedClientResponse,
  UpdateClientInput,
} from '@focaldrop/shared';
import { ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';

import { CLIENT_ERROR_CODES, PG_FOREIGN_KEY_VIOLATION } from '../constants/clients.constants.js';
import { hasPgErrorCode } from '../helpers/pg-error.helper.js';
import type { ClientsRepositoryPort } from '../interfaces/client-record.interface.js';
import { buildUpdatePayload, toClientDto } from '../mappers/client.mapper.js';
import { ClientsRepository } from '../repositories/clients.repository.js';

@Injectable()
export class ClientsService {
  constructor(@Inject(ClientsRepository) private readonly repository: ClientsRepositoryPort) {}

  async list(): Promise<ClientListResponse> {
    const rows = await this.repository.list();
    return { items: rows.map(toClientDto) };
  }

  async findById(id: string): Promise<Client> {
    const row = await this.repository.findById(id);
    if (!row) {
      throw new NotFoundException({
        code: CLIENT_ERROR_CODES.NOT_FOUND,
        message: 'Client not found.',
      });
    }
    return toClientDto(row);
  }

  async create(input: CreateClientInput): Promise<Client> {
    const row = await this.repository.create(input);
    return toClientDto(row);
  }

  async update(id: string, input: UpdateClientInput): Promise<Client> {
    const row = await this.repository.update(id, buildUpdatePayload(input));
    if (!row) {
      throw new NotFoundException({
        code: CLIENT_ERROR_CODES.NOT_FOUND,
        message: 'Client not found.',
      });
    }
    return toClientDto(row);
  }

  async remove(id: string): Promise<DeletedClientResponse> {
    let deleted: { id: string } | undefined;
    try {
      deleted = await this.repository.remove(id);
    } catch (error) {
      if (hasPgErrorCode(error, PG_FOREIGN_KEY_VIOLATION)) {
        throw new ConflictException({
          code: CLIENT_ERROR_CODES.HAS_GALLERIES,
          message: 'Client has galleries and cannot be deleted.',
        });
      }
      throw error;
    }
    if (!deleted) {
      throw new NotFoundException({
        code: CLIENT_ERROR_CODES.NOT_FOUND,
        message: 'Client not found.',
      });
    }
    return deleted;
  }
}

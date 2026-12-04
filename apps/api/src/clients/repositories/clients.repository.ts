import { Inject, Injectable } from '@nestjs/common';
import { desc, eq } from 'drizzle-orm';

import { DatabaseService } from '../../db/database.module.js';
import { clients } from '../../db/schema/index.js';
import { TenantContext } from '../../tenancy/tenant.context.js';
import { TenantRepository } from '../../tenancy/tenant.repository.js';
import type {
  ClientRecord,
  ClientsRepositoryPort,
  CreateClientRecordInput,
  UpdateClientRecordInput,
} from '../interfaces/client-record.interface.js';

const CLIENT_COLUMNS = {
  id: clients.id,
  fullName: clients.fullName,
  email: clients.email,
  phone: clients.phone,
  notes: clients.notes,
  whatsappOptInAt: clients.whatsappOptInAt,
  createdAt: clients.createdAt,
  updatedAt: clients.updatedAt,
};

@Injectable()
export class ClientsRepository
  extends TenantRepository<typeof clients>
  implements ClientsRepositoryPort
{
  constructor(
    @Inject(DatabaseService) database: DatabaseService,
    @Inject(TenantContext) context: TenantContext,
  ) {
    super(database, context, clients);
  }

  async list(): Promise<ClientRecord[]> {
    return this.selectForTenant(CLIENT_COLUMNS).orderBy(desc(clients.createdAt), desc(clients.id));
  }

  async findById(id: string): Promise<ClientRecord | undefined> {
    const [row] = await this.selectForTenant(CLIENT_COLUMNS, eq(clients.id, id)).limit(1);
    return row;
  }

  async create(input: CreateClientRecordInput): Promise<ClientRecord> {
    const [row] = await this.insertForTenant(input).returning(CLIENT_COLUMNS);
    if (!row) throw new Error('Expected inserted client row.');
    return row;
  }

  async update(id: string, input: UpdateClientRecordInput): Promise<ClientRecord | undefined> {
    const [row] = await this.updateForTenant(
      { ...input, updatedAt: new Date() },
      eq(clients.id, id),
    ).returning(CLIENT_COLUMNS);
    return row;
  }

  async remove(id: string): Promise<{ id: string } | undefined> {
    const [row] = await this.deleteForTenant(eq(clients.id, id)).returning({ id: clients.id });
    return row;
  }
}

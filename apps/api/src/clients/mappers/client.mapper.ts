import type { Client, UpdateClientInput } from '@focaldrop/shared';

import type {
  ClientRecord,
  UpdateClientRecordInput,
} from '../interfaces/client-record.interface.js';

export function toClientDto(record: ClientRecord): Client {
  return {
    id: record.id,
    fullName: record.fullName,
    email: record.email,
    phone: record.phone,
    notes: record.notes,
    whatsappOptInAt: record.whatsappOptInAt ? record.whatsappOptInAt.toISOString() : null,
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
  };
}

export function buildUpdatePayload(input: UpdateClientInput): UpdateClientRecordInput {
  const payload: UpdateClientRecordInput = {};
  if (input.fullName !== undefined) payload.fullName = input.fullName;
  if (input.email !== undefined) payload.email = input.email;
  if (input.phone !== undefined) payload.phone = input.phone;
  if (input.notes !== undefined) payload.notes = input.notes;
  return payload;
}

import {
  CreateClientSchema,
  normalizeOptionalText,
  UpdateClientSchema,
  type Client,
  type CreateClientInput,
  type UpdateClientInput,
} from '@focaldrop/shared';
import type { z } from 'zod';

import { t } from '@/i18n/es-MX';

export type ClientFormField = 'fullName' | 'email' | 'phone' | 'notes';
export type ClientFieldErrors = Partial<Record<ClientFormField | 'form', string>>;

export interface ClientDraftValues {
  fullName: string;
  email: string;
  phone: string;
  notes: string;
}

export type ClientMutationErrorKey =
  'invalid' | 'sessionEnded' | 'forbidden' | 'notFound' | 'hasGalleries' | 'unexpected';

export type ClientMutationResult<T> =
  | { ok: true; data: T }
  | {
      ok: false;
      errorKey: ClientMutationErrorKey;
      status: number | null;
      code: string | null;
    };

export type ClientFormState =
  | { status: 'idle'; values: ClientDraftValues; attempt: number }
  | {
      status: 'error';
      values: ClientDraftValues;
      attempt: number;
      fieldErrors: ClientFieldErrors;
      serverErrorKey?: ClientMutationErrorKey;
    }
  | {
      status: 'saved';
      values: ClientDraftValues;
      attempt: number;
      client: Client;
      mode: 'create' | 'edit';
    };

export function createInitialClientFormState(client: Client | null): ClientFormState {
  return { status: 'idle', values: draftFromClient(client), attempt: 0 };
}

export function draftFromClient(client: Client | null): ClientDraftValues {
  return {
    fullName: client?.fullName ?? '',
    email: client?.email ?? '',
    phone: client?.phone ?? '',
    notes: client?.notes ?? '',
  };
}

function readFormText(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === 'string' ? value : '';
}

export function draftFromFormData(formData: FormData): ClientDraftValues {
  return {
    fullName: readFormText(formData, 'fullName'),
    email: readFormText(formData, 'email'),
    phone: readFormText(formData, 'phone'),
    notes: readFormText(formData, 'notes'),
  };
}

export function buildClientUpdatePatch(
  initial: Client,
  draft: ClientDraftValues,
): Record<string, string | null> {
  const patch: Record<string, string | null> = {};
  const nextFullName = draft.fullName.trim();
  const nextEmail = normalizeOptionalText(draft.email, true);
  const nextPhone = normalizeOptionalText(draft.phone);
  const nextNotes = normalizeOptionalText(draft.notes);

  if (nextFullName !== initial.fullName) patch.fullName = nextFullName;
  if (nextEmail !== initial.email) patch.email = nextEmail;
  if (nextPhone !== initial.phone) patch.phone = nextPhone;
  if (nextNotes !== initial.notes) patch.notes = nextNotes;
  return patch;
}

export function mapClientZodIssues(issues: readonly z.core.$ZodIssue[]): ClientFieldErrors {
  const mapped: ClientFieldErrors = {};
  for (const issue of issues) {
    const field = issue.path[0];
    if (field === 'fullName') {
      mapped.fullName =
        issue.code === 'too_small'
          ? t.admin.clients.validation.fullNameRequired
          : t.admin.clients.validation.fullNameTooLong;
    } else if (field === 'email') {
      mapped.email = t.admin.clients.validation.emailInvalid;
    } else if (field === 'phone') {
      mapped.phone = t.admin.clients.validation.phoneTooLong;
    } else if (field === 'notes') {
      mapped.notes = t.admin.clients.validation.notesTooLong;
    } else if (issue.path.length === 0 && issue.code === 'custom' && !mapped.form) {
      mapped.form = t.admin.clients.validation.noChanges;
    } else if (!mapped.form) {
      mapped.form = t.admin.clients.errors.invalid;
    }
  }
  return mapped;
}

export function parseCreateClientDraft(
  draft: ClientDraftValues,
): { ok: true; data: CreateClientInput } | { ok: false; fieldErrors: ClientFieldErrors } {
  const parsed = CreateClientSchema.safeParse(draft);
  if (!parsed.success) return { ok: false, fieldErrors: mapClientZodIssues(parsed.error.issues) };
  return { ok: true, data: parsed.data };
}

export function parseUpdateClientDraft(
  initial: Client,
  draft: ClientDraftValues,
): { ok: true; data: UpdateClientInput } | { ok: false; fieldErrors: ClientFieldErrors } {
  const parsed = UpdateClientSchema.safeParse(buildClientUpdatePatch(initial, draft));
  if (!parsed.success) return { ok: false, fieldErrors: mapClientZodIssues(parsed.error.issues) };
  return { ok: true, data: parsed.data };
}

export function findDuplicateEmailClients(
  clients: readonly Client[],
  emailDraft: string,
  excludeId?: string,
): Client[] {
  const normalized = normalizeOptionalText(emailDraft, true);
  if (normalized === null) return [];
  return clients.filter((client) => client.id !== excludeId && client.email === normalized);
}

export function matchesClientQuery(client: Client, query: string): boolean {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return true;
  return (
    client.fullName.toLowerCase().includes(normalized) ||
    (client.email?.toLowerCase().includes(normalized) ?? false) ||
    (client.phone?.toLowerCase().includes(normalized) ?? false)
  );
}

export function readClientErrorCode(payload: unknown): string | null {
  if (!payload || typeof payload !== 'object' || !('code' in payload)) return null;
  return typeof payload.code === 'string' ? payload.code : null;
}

export function mapClientHttpError(status: number, code: string | null): ClientMutationErrorKey {
  if (status === 400) return 'invalid';
  if (status === 401) return 'sessionEnded';
  if (status === 403) return 'forbidden';
  if (status === 404) return 'notFound';
  if (status === 409 && code === 'CLIENT_HAS_GALLERIES') return 'hasGalleries';
  return 'unexpected';
}

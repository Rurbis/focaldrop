import {
  ClientSchema,
  DeletedClientResponseSchema,
  type Client,
  type CreateClientInput,
  type DeletedClientResponse,
  type UpdateClientInput,
} from '@focaldrop/shared';
import type { ZodType } from 'zod';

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

function readErrorCode(payload: unknown): string | null {
  if (!payload || typeof payload !== 'object' || !('code' in payload)) return null;
  return typeof payload.code === 'string' ? payload.code : null;
}

function mapHttpError(status: number, code: string | null): ClientMutationErrorKey {
  if (status === 400) return 'invalid';
  if (status === 401) return 'sessionEnded';
  if (status === 403) return 'forbidden';
  if (status === 404) return 'notFound';
  if (status === 409 && code === 'CLIENT_HAS_GALLERIES') return 'hasGalleries';
  return 'unexpected';
}

async function requestClientMutation<T>(
  path: string,
  init: RequestInit,
  schema: ZodType<T>,
): Promise<ClientMutationResult<T>> {
  let response: Response;
  try {
    response = await fetch(path, {
      ...init,
      headers: {
        Accept: 'application/json',
        ...(init.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...init.headers,
      },
    });
  } catch {
    return { ok: false, errorKey: 'unexpected', status: null, code: null };
  }

  const payload: unknown = await response.json().catch(() => undefined);
  if (!response.ok) {
    const code = readErrorCode(payload);
    return {
      ok: false,
      errorKey: mapHttpError(response.status, code),
      status: response.status,
      code,
    };
  }

  const parsed = schema.safeParse(payload);
  if (!parsed.success) {
    return {
      ok: false,
      errorKey: 'unexpected',
      status: 502,
      code: 'INVALID_CLIENT_RESPONSE',
    };
  }

  return { ok: true, data: parsed.data };
}

export function createClient(input: CreateClientInput): Promise<ClientMutationResult<Client>> {
  return requestClientMutation(
    '/api/admin/clients',
    { method: 'POST', body: JSON.stringify(input) },
    ClientSchema,
  );
}

export function updateClient(
  id: string,
  input: UpdateClientInput,
): Promise<ClientMutationResult<Client>> {
  return requestClientMutation(
    `/api/admin/clients/${encodeURIComponent(id)}`,
    { method: 'PATCH', body: JSON.stringify(input) },
    ClientSchema,
  );
}

export function deleteClient(id: string): Promise<ClientMutationResult<DeletedClientResponse>> {
  return requestClientMutation(
    `/api/admin/clients/${encodeURIComponent(id)}`,
    { method: 'DELETE' },
    DeletedClientResponseSchema,
  );
}

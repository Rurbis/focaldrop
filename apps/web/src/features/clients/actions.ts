'use server';

import {
  ClientSchema,
  DeletedClientResponseSchema,
  type Client,
  type DeletedClientResponse,
} from '@focaldrop/shared';
import { revalidatePath } from 'next/cache';
import { headers } from 'next/headers';
import type { ZodType } from 'zod';

import { normalizeTenantHost } from '@/features/tenancy/host';
import { ApiError, reportApiError } from '@/lib/api/errors';
import { fetchFromApi } from '@/lib/api/fetch';
import { getApiUrl } from '@/lib/api/server-env';
import { getApiAccessToken } from '@/lib/api/session';

import {
  draftFromFormData,
  mapClientHttpError,
  parseCreateClientDraft,
  parseUpdateClientDraft,
  readClientErrorCode,
  type ClientFormState,
  type ClientMutationResult,
} from './client-form.model';

async function callClientsApi<T>(
  path: string,
  init: RequestInit,
  schema: ZodType<T>,
): Promise<ClientMutationResult<T>> {
  try {
    const hostname = normalizeTenantHost((await headers()).get('host'));
    const token = await getApiAccessToken();
    const response = await fetchFromApi(new URL(path, getApiUrl()), {
      ...init,
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
        'X-Tenant-Host': hostname,
        ...(init.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...init.headers,
      },
    });
    const payload: unknown = await response.json().catch(() => undefined);
    if (!response.ok) {
      const code = readClientErrorCode(payload);
      return {
        ok: false,
        errorKey: mapClientHttpError(response.status, code),
        status: response.status,
        code,
      };
    }

    const parsed = schema.safeParse(payload);
    if (!parsed.success) {
      throw new ApiError(502, 'INVALID_CLIENT_RESPONSE');
    }

    revalidatePath('/admin/clients');
    return { ok: true, data: parsed.data };
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) {
      return { ok: false, errorKey: 'sessionEnded', status: 401, code: null };
    }
    reportApiError(error);
    return { ok: false, errorKey: 'unexpected', status: null, code: null };
  }
}

export async function createClientAction(
  previous: ClientFormState,
  formData: FormData,
): Promise<ClientFormState> {
  const attempt = previous.attempt + 1;
  const values = draftFromFormData(formData);
  const parsed = parseCreateClientDraft(values);
  if (!parsed.ok) {
    return { status: 'error', values, attempt, fieldErrors: parsed.fieldErrors };
  }

  const result = await callClientsApi(
    '/admin/clients',
    { method: 'POST', body: JSON.stringify(parsed.data) },
    ClientSchema,
  );
  if (!result.ok) {
    return {
      status: 'error',
      values,
      attempt,
      fieldErrors: {},
      serverErrorKey: result.errorKey,
    };
  }
  return { status: 'saved', values, attempt, client: result.data, mode: 'create' };
}

export async function updateClientAction(
  initial: Client,
  previous: ClientFormState,
  formData: FormData,
): Promise<ClientFormState> {
  const attempt = previous.attempt + 1;
  const values = draftFromFormData(formData);
  const parsed = parseUpdateClientDraft(initial, values);
  if (!parsed.ok) {
    return { status: 'error', values, attempt, fieldErrors: parsed.fieldErrors };
  }

  const result = await callClientsApi(
    `/admin/clients/${encodeURIComponent(initial.id)}`,
    { method: 'PATCH', body: JSON.stringify(parsed.data) },
    ClientSchema,
  );
  if (!result.ok) {
    return {
      status: 'error',
      values,
      attempt,
      fieldErrors: {},
      serverErrorKey: result.errorKey,
    };
  }
  return { status: 'saved', values, attempt, client: result.data, mode: 'edit' };
}

export async function deleteClientAction(
  id: string,
): Promise<ClientMutationResult<DeletedClientResponse>> {
  return callClientsApi(
    `/admin/clients/${encodeURIComponent(id)}`,
    { method: 'DELETE' },
    DeletedClientResponseSchema,
  );
}

'use server';

import { GallerySchema, type Gallery } from '@focaldrop/shared';
import { revalidatePath } from 'next/cache';
import { headers } from 'next/headers';

import { normalizeTenantHost } from '@/features/tenancy/host';
import { ApiError, reportApiError } from '@/lib/api/errors';
import { fetchFromApi } from '@/lib/api/fetch';
import { getApiUrl } from '@/lib/api/server-env';
import { getApiAccessToken } from '@/lib/api/session';

import {
  draftFromFormData,
  mapGalleryHttpError,
  parseCreateGalleryDraft,
  parseUpdateGalleryDraft,
  readGalleryErrorCode,
  type GalleryFormState,
  type GalleryMutationResult,
} from './gallery-form.model';

async function callGalleriesApi(
  path: string,
  init: RequestInit,
): Promise<GalleryMutationResult<Gallery>> {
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
      const code = readGalleryErrorCode(payload);
      return {
        ok: false,
        errorKey: mapGalleryHttpError(response.status, code),
        status: response.status,
        code,
      };
    }

    const parsed = GallerySchema.safeParse(payload);
    if (!parsed.success) {
      throw new ApiError(502, 'INVALID_GALLERY_RESPONSE');
    }

    revalidatePath('/admin/galleries');
    return { ok: true, data: parsed.data };
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) {
      return { ok: false, errorKey: 'sessionEnded', status: 401, code: null };
    }
    reportApiError(error);
    return { ok: false, errorKey: 'unexpected', status: null, code: null };
  }
}

export async function createGalleryAction(
  previous: GalleryFormState,
  formData: FormData,
): Promise<GalleryFormState> {
  const attempt = previous.attempt + 1;
  const values = draftFromFormData(formData);
  const parsed = parseCreateGalleryDraft(values);
  if (!parsed.ok) {
    return { status: 'error', values, attempt, fieldErrors: parsed.fieldErrors };
  }

  const result = await callGalleriesApi('/admin/galleries', {
    method: 'POST',
    body: JSON.stringify(parsed.data),
  });
  if (!result.ok) {
    return {
      status: 'error',
      values,
      attempt,
      fieldErrors: {},
      serverErrorKey: result.errorKey,
    };
  }
  return { status: 'saved', values, attempt, gallery: result.data, mode: 'create' };
}

export async function updateGalleryAction(
  initial: Gallery,
  previous: GalleryFormState,
  formData: FormData,
): Promise<GalleryFormState> {
  const attempt = previous.attempt + 1;
  const values = draftFromFormData(formData);
  const parsed = parseUpdateGalleryDraft(initial, values);
  if (!parsed.ok) {
    return { status: 'error', values, attempt, fieldErrors: parsed.fieldErrors };
  }

  const result = await callGalleriesApi(`/admin/galleries/${encodeURIComponent(initial.id)}`, {
    method: 'PATCH',
    body: JSON.stringify(parsed.data),
  });
  if (!result.ok) {
    return {
      status: 'error',
      values,
      attempt,
      fieldErrors: {},
      serverErrorKey: result.errorKey,
    };
  }
  return { status: 'saved', values, attempt, gallery: result.data, mode: 'edit' };
}

export async function trashGalleryAction(id: string): Promise<GalleryMutationResult<Gallery>> {
  return callGalleriesApi(`/admin/galleries/${encodeURIComponent(id)}/trash`, {
    method: 'POST',
  });
}

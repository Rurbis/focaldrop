import 'server-only';

import { GalleryListResponseSchema, type Gallery } from '@focaldrop/shared';

import { normalizeTenantHost } from '@/features/tenancy/host';
import { ApiError, reportApiError } from '@/lib/api/errors';
import { fetchFromApi } from '@/lib/api/fetch';
import { getApiUrl } from '@/lib/api/server-env';
import { getApiAccessToken } from '@/lib/api/session';

export type AdminGalleriesResult =
  | { status: 'ready'; items: Gallery[] }
  | { status: 'signed-out' }
  | { status: 'unknown-agency' }
  | { status: 'unavailable' };

/** Reads the agency's gallery list from Nest server-to-server using the caller's host and token. */
export async function getAdminGalleries(host: string | null): Promise<AdminGalleriesResult> {
  try {
    const hostname = normalizeTenantHost(host);
    const token = await getApiAccessToken();
    const response = await fetchFromApi(new URL('/admin/galleries', getApiUrl()), {
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
        'X-Tenant-Host': hostname,
      },
    });
    if (response.status !== 200) {
      await response.body?.cancel();
      if (response.status === 401) return { status: 'signed-out' };
      if (response.status === 404) return { status: 'unknown-agency' };
      throw new ApiError(
        response.status >= 500 ? response.status : 502,
        'INVALID_GALLERIES_RESPONSE',
      );
    }
    const payload: unknown = await response.json().catch(() => undefined);
    const parsed = GalleryListResponseSchema.safeParse(payload);
    if (!parsed.success) throw new ApiError(502, 'INVALID_GALLERIES_RESPONSE');
    return { status: 'ready', items: parsed.data.items };
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) return { status: 'signed-out' };
    reportApiError(error);
    return { status: 'unavailable' };
  }
}

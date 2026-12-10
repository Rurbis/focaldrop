import type { PublicTenant } from '@focaldrop/shared';

import type { TenancyRepository } from './tenancy.repository.js';

export const CACHE_TTL_MS = 5 * 60 * 1000;

export const MAX_CACHE_ENTRIES = 1000;

export const MISSING_HOST_CACHE_KEY = '__missing_host__';

export type TenantLookup = Pick<TenancyRepository, 'findByHostname' | 'findBySlug'>;

export interface CacheEntry {
  tenant: PublicTenant;
  expiresAt: number;
}

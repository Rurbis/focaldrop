import type { PublicTenant } from '@focaldrop/shared';

import type { TenancyRepository } from '../repositories/tenancy.repository.js';

export type TenantLookup = Pick<TenancyRepository, 'findByHostname' | 'findBySlug'>;

export interface CacheEntry {
  tenant: PublicTenant;
  expiresAt: number;
}

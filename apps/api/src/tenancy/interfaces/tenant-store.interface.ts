import type { PublicTenant } from '@focaldrop/shared';
import type { ClsStore } from 'nestjs-cls';

export interface TenantStore extends ClsStore {
  tenant?: PublicTenant;
}

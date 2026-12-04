import type { PublicTenant } from '@focaldrop/shared';
import { Inject, Injectable, InternalServerErrorException } from '@nestjs/common';
import { ClsService } from 'nestjs-cls';

import type { TenantStore } from '../interfaces/tenant-store.interface.js';

@Injectable()
export class TenantContext {
  constructor(@Inject(ClsService) private readonly cls: ClsService<TenantStore>) {}

  run(tenant: PublicTenant, callback: () => void): void {
    this.cls.runWith({ tenant }, callback);
  }

  get(): PublicTenant {
    const tenant = this.cls.get('tenant');
    if (!tenant) throw new InternalServerErrorException('Tenant context is unavailable.');
    return tenant;
  }
}

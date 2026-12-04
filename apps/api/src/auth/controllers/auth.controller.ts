import type { AdminMe } from '@focaldrop/shared';
import { Controller, Get, Inject, UseGuards } from '@nestjs/common';

import { CurrentMember } from '../decorators/current-member.decorator.js';
import { Roles } from '../decorators/roles.decorator.js';
import { TenantAccess } from '../decorators/tenant-access.decorator.js';
import { AuthGuard } from '../guards/auth.guard.js';
import { RolesGuard } from '../guards/roles.guard.js';
import { TenantGuard } from '../guards/tenant.guard.js';
import type { Member } from '../interfaces/member.interface.js';
import { AuthService } from '../services/auth.service.js';

@Controller('admin')
@UseGuards(AuthGuard, TenantGuard, RolesGuard)
@Roles('owner', 'staff')
export class AuthController {
  constructor(@Inject(AuthService) private readonly auth: AuthService) {}

  @Get('me')
  @TenantAccess({ onMissingMembership: 'forbidden' })
  getMe(@CurrentMember() member: Member): AdminMe {
    return this.auth.getMe(member);
  }
}

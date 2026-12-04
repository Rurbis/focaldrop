import { Module } from '@nestjs/common';

import { DatabaseModule } from '../db/database.module.js';
import { TenancyModule } from '../tenancy/tenancy.module.js';
import { AUTH_OPTIONS } from './constants/auth.constants.js';
import { AuthController } from './controllers/auth.controller.js';
import { AuthGuard } from './guards/auth.guard.js';
import { RolesGuard } from './guards/roles.guard.js';
import { TenantGuard } from './guards/tenant.guard.js';
import { AccessTokenVerifier } from './providers/access-token.verifier.js';
import { readAuthOptions } from './providers/auth.options.js';
import { AuthRepository } from './repositories/auth.repository.js';
import { AuthService } from './services/auth.service.js';

@Module({
  imports: [DatabaseModule, TenancyModule],
  controllers: [AuthController],
  providers: [
    AccessTokenVerifier,
    AuthGuard,
    TenantGuard,
    RolesGuard,
    AuthRepository,
    AuthService,
    { provide: AUTH_OPTIONS, useFactory: () => readAuthOptions() },
  ],
  // Nest instantiates controller guards in the consuming module too, so their
  // injected dependencies must be exported alongside them.
  exports: [AuthGuard, TenantGuard, RolesGuard, AccessTokenVerifier, AuthRepository],
})
export class AuthModule {}

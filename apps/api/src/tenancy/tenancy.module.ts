import { Module, RequestMethod, type MiddlewareConsumer, type NestModule } from '@nestjs/common';
import { ClsModule } from 'nestjs-cls';

import { DatabaseModule } from '../db/database.module.js';
import { TENANCY_OPTIONS } from './constants/tenancy.constants.js';
import { TenancyController } from './controllers/tenancy.controller.js';
import { TenantMiddleware } from './middlewares/tenant.middleware.js';
import { readTenancyOptions } from './providers/tenancy.options.js';
import { TenantContext } from './providers/tenant.context.js';
import { TenancyRepository } from './repositories/tenancy.repository.js';
import { TenancyService } from './services/tenancy.service.js';

@Module({
  imports: [DatabaseModule, ClsModule.forRoot()],
  controllers: [TenancyController],
  providers: [
    TenancyRepository,
    TenancyService,
    TenantContext,
    TenantMiddleware,
    { provide: TENANCY_OPTIONS, useFactory: readTenancyOptions },
  ],
  exports: [TenantContext],
})
export class TenancyModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer
      .apply(TenantMiddleware)
      .forRoutes(
        { path: 'public', method: RequestMethod.ALL },
        { path: 'public/*path', method: RequestMethod.ALL },
        { path: 'admin', method: RequestMethod.ALL },
        { path: 'admin/*path', method: RequestMethod.ALL },
      );
  }
}

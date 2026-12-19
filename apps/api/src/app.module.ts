import { Module, StandardSchemaValidationPipe } from '@nestjs/common';
import { APP_FILTER, APP_PIPE } from '@nestjs/core';
import { SentryGlobalFilter, SentryModule } from '@sentry/nestjs/setup';

import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { AuthModule } from './auth/auth.module.js';
import { ClientsModule } from './clients/clients.module.js';
import { GalleriesModule } from './galleries/galleries.module.js';
import { TenancyModule } from './tenancy/tenancy.module.js';

@Module({
  imports: [SentryModule.forRoot(), TenancyModule, AuthModule, ClientsModule, GalleriesModule],
  controllers: [AppController],
  providers: [
    { provide: APP_FILTER, useClass: SentryGlobalFilter },
    { provide: APP_PIPE, useFactory: () => new StandardSchemaValidationPipe() },
    AppService,
  ],
})
export class AppModule {}

import { Module } from '@nestjs/common';

import { AuthModule } from '../auth/auth.module.js';
import { DatabaseModule } from '../db/database.module.js';
import { TenancyModule } from '../tenancy/tenancy.module.js';
import { GalleriesController } from './galleries.controller.js';
import { GalleriesRepository } from './galleries.repository.js';
import { GalleriesService } from './galleries.service.js';

@Module({
  imports: [DatabaseModule, TenancyModule, AuthModule],
  controllers: [GalleriesController],
  providers: [GalleriesRepository, GalleriesService],
  exports: [GalleriesService],
})
export class GalleriesModule {}

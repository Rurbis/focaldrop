import { Module } from '@nestjs/common';

import { AuthModule } from '../auth/auth.module.js';
import { DatabaseModule } from '../db/database.module.js';
import { TenancyModule } from '../tenancy/tenancy.module.js';
import { ClientsController } from './controllers/clients.controller.js';
import { ClientsRepository } from './repositories/clients.repository.js';
import { ClientsService } from './services/clients.service.js';

@Module({
  imports: [DatabaseModule, TenancyModule, AuthModule],
  controllers: [ClientsController],
  providers: [ClientsRepository, ClientsService],
  exports: [ClientsService, ClientsRepository],
})
export class ClientsModule {}

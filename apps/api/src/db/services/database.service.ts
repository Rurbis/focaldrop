import { Injectable, type OnModuleDestroy } from '@nestjs/common';

import { runtimeDatabaseUrl } from '../config/config.js';
import { createDatabase } from '../providers/database.js';

@Injectable()
export class DatabaseService implements OnModuleDestroy {
  private readonly connection = createDatabase(runtimeDatabaseUrl());

  get db() {
    return this.connection.db;
  }

  async onModuleDestroy(): Promise<void> {
    await this.connection.client.end();
  }
}

import { Module } from '@nestjs/common';

import { DatabaseService } from './services/database.service.js';

export { DatabaseService };

@Module({
  providers: [DatabaseService],
  exports: [DatabaseService],
})
export class DatabaseModule {}

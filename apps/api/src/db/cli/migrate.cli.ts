import { loadApiEnvFile } from '../../config/load-env.js';
import { migrationsDatabaseUrl } from '../config/config.js';
import { migrateDatabase } from '../services/migrate.js';

try {
  loadApiEnvFile();
  await migrateDatabase(migrationsDatabaseUrl());
  console.info('Database migrations applied.');
} catch (error) {
  console.error(error instanceof Error ? error.message : 'Database migration failed.');
  if (error instanceof Error && error.cause instanceof Error) console.error(error.cause.message);
  process.exitCode = 1;
}

import { loadLocalSeedConfig } from '../config/local-config.js';
import { LOCAL_DEMO } from '../constants/demo.js';
import { seedLocalDatabase } from '../services/seed-local.js';

try {
  await seedLocalDatabase(loadLocalSeedConfig());
  console.info(
    `Local demo ready: agency ${LOCAL_DEMO.slug}, owner ${LOCAL_DEMO.ownerEmail}. Credentials: apps/api/README.md.`,
  );
} catch (error) {
  console.error(error instanceof Error ? error.message : 'Local seed failed.');
  process.exitCode = 1;
}

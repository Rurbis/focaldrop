import { validateEnv } from '../../config/env.js';
import type { TenancyOptions } from '../interfaces/tenancy-options.interface.js';

export function readTenancyOptions(input: NodeJS.ProcessEnv = process.env): TenancyOptions {
  const env = validateEnv(input);

  return {
    environment: env.APP_ENV,
    defaultSlug: env.DEFAULT_AGENCY_SLUG,
  };
}

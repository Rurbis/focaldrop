import type { Env } from '../../config/env.js';

export interface TenancyOptions {
  environment: Env['APP_ENV'];
  defaultSlug?: string;
}

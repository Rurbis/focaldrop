import { validateServerEnv } from '../config/env.js';
import type { R2Options } from './r2-object-storage.js';

/**
 * The R2 credentials, read only here and only by the storage module (#118).
 * null outside deployments when R2 isn't set: the API still starts.
 */
export function readStorageOptions(input: NodeJS.ProcessEnv = process.env): R2Options | null {
  const env = validateServerEnv(input);
  const {
    R2_ACCOUNT_ID: accountId,
    R2_BUCKET: bucket,
    R2_ACCESS_KEY_ID: accessKeyId,
    R2_SECRET_ACCESS_KEY: secretAccessKey,
  } = env;

  if (!accountId || !bucket || !accessKeyId || !secretAccessKey) {
    return null;
  }
  return { accountId, bucket, accessKeyId, secretAccessKey };
}

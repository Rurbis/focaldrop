import { v7 as uuidv7 } from 'uuid';

import { loadApiEnvFile } from '../config/load-env.js';
import { SafeError, safeErrorMessage } from '../db/safe-error.js';
import { R2ObjectStorage, type R2Options } from './r2-object-storage.js';
import { readStorageOptions } from './storage.options.js';

// Checks a bucket by hand (#118): a presigned PUT, a PUT with another
// Content-Type that R2 must refuse, HeadObject with the same size, and the
// delete. It writes only under smoke/ and deletes what it wrote. Variables set
// in the terminal win over apps/api/.env, so the same command checks
// focaldrop-dev, staging or production. It prints no URL, key or credential.
loadApiEnvFile();

// A typo in .env must say which variable, not look like a network error. The
// env validator names variables and never echoes their values.
function readSmokeOptions(): R2Options {
  let options: R2Options | null;
  try {
    options = readStorageOptions(process.env);
  } catch (error) {
    throw new SafeError(
      error instanceof Error ? error.message : 'Invalid environment configuration.',
    );
  }
  if (!options) {
    throw new SafeError(
      'Set R2_ACCOUNT_ID, R2_BUCKET, R2_ACCESS_KEY_ID and R2_SECRET_ACCESS_KEY first.',
    );
  }
  return options;
}

const KNOWN_BUCKETS = ['focaldrop-dev', 'focaldrop-staging', 'focaldrop-production'] as const;

let storage: R2ObjectStorage | undefined;
const key = `smoke/${uuidv7()}.txt`;

try {
  const options = readSmokeOptions();
  storage = new R2ObjectStorage(options);
  const body = new TextEncoder().encode(`Focal Drop storage smoke ${new Date().toISOString()}\n`);
  const put = await storage.presignPut({ key, contentType: 'text/plain', expiresInSeconds: 300 });

  const wrongType = await fetch(put.url, {
    method: 'PUT',
    headers: { 'content-type': 'image/jpeg' },
    body,
  });
  if (wrongType.status !== 403) {
    throw new SafeError(`A PUT with another Content-Type got ${wrongType.status}, not 403.`);
  }

  const uploaded = await fetch(put.url, { method: put.method, headers: put.headers, body });
  if (!uploaded.ok) {
    throw new SafeError(`The presigned PUT got ${uploaded.status}.`);
  }

  const head = await storage.head(key);
  if (head?.size !== body.byteLength) {
    throw new SafeError(
      `HeadObject saw ${head?.size ?? 'no object'}, not ${body.byteLength} bytes.`,
    );
  }

  await storage.delete(key);
  if ((await storage.head(key)) !== null) {
    throw new SafeError('The object is still there after the delete.');
  }

  // The name printed comes from this list, never from the environment, so
  // nothing read next to the credentials reaches the log (CodeQL).
  const bucketLabel =
    KNOWN_BUCKETS.find((name) => name === options.bucket) ?? 'a bucket outside the known three';
  console.info(
    `OK · ${bucketLabel}: presigned PUT, another Content-Type refused, HeadObject ${body.byteLength} bytes, deleted.`,
  );
} catch (error) {
  console.error(safeErrorMessage(error, 'Storage smoke failed: unexpected network error.'));
  process.exitCode = 1;
  // Best effort: never leave the test object behind.
  await storage?.delete(key).catch(() => undefined);
}

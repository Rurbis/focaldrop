import { StorageError } from './object-storage.js';

// A conservative cap: keys are built from IDs and stay far below it.
const MAX_KEY_LENGTH = 512;
// Letters, digits, dots, hyphens and underscores, never starting with a dot,
// so "." and ".." can't appear and nothing needs percent-encoding.
const SEGMENT = /^[A-Za-z0-9_-][A-Za-z0-9._-]*$/;

/**
 * Object keys are built by the server from IDs, never taken from a request.
 * This check is the last line: segments separated by single slashes, with no
 * leading or trailing slash.
 */
export function assertObjectKey(key: string): string {
  if (key.length === 0 || key.length > MAX_KEY_LENGTH) {
    throw new StorageError('Invalid object key.');
  }
  if (!key.split('/').every((segment) => SEGMENT.test(segment))) {
    throw new StorageError('Invalid object key.');
  }
  return key;
}

import { SafeError } from '../db/safe-error.js';

/** Nest token for the object storage (R2 in deployments, a double in tests). */
export const OBJECT_STORAGE = Symbol('OBJECT_STORAGE');

/** Presigned URLs in R2 last from 1 second to 7 days. */
export const MAX_PRESIGN_SECONDS = 604_800;

export interface PresignPutInput {
  /** Built by the server, never taken from a request (see object-key.ts). */
  key: string;
  /** Signed: R2 refuses an upload that sends another Content-Type. */
  contentType: string;
  expiresInSeconds: number;
}

/** What the browser needs to upload straight to R2. The URL is a bearer token. */
export interface PresignedRequest {
  method: 'PUT';
  url: string;
  headers: Record<string, string>;
  expiresAt: Date;
}

export interface ObjectHead {
  size: number;
  etag: string | null;
}

/** The only door to R2: no other module holds its credentials. */
export interface ObjectStorage {
  presignPut(input: PresignPutInput): Promise<PresignedRequest>;
  /** null when the object does not exist. */
  head(key: string): Promise<ObjectHead | null>;
  /** Succeeds when the object is already gone. */
  delete(key: string): Promise<void>;
}

/** Its message is safe for public logs: never URLs, keys or credentials. */
export class StorageError extends SafeError {
  override name = 'StorageError';
}

export class StorageNotConfiguredError extends StorageError {
  override name = 'StorageNotConfiguredError';

  constructor() {
    super(
      'R2 is not configured: set R2_ACCOUNT_ID, R2_BUCKET, R2_ACCESS_KEY_ID and R2_SECRET_ACCESS_KEY (apps/api/README.md).',
    );
  }
}

// type/subtype, with no parameters or spaces, so it can never smuggle another header.
const CONTENT_TYPE = /^[a-z0-9][a-z0-9!#$&^_.+-]*\/[a-z0-9][a-z0-9!#$&^_.+-]*$/i;

export function assertPresignPut({ contentType, expiresInSeconds }: PresignPutInput): void {
  if (!CONTENT_TYPE.test(contentType)) {
    throw new StorageError('Invalid Content-Type for a presigned upload.');
  }
  if (
    !Number.isInteger(expiresInSeconds) ||
    expiresInSeconds < 1 ||
    expiresInSeconds > MAX_PRESIGN_SECONDS
  ) {
    throw new StorageError(
      `A presigned URL must last from 1 to ${MAX_PRESIGN_SECONDS} seconds (whole seconds).`,
    );
  }
}

/**
 * Local and test runs without R2: the API starts, and any use of storage fails
 * with a clear message. Deployments never get here: validateServerEnv requires R2.
 */
export class UnconfiguredObjectStorage implements ObjectStorage {
  presignPut(): Promise<PresignedRequest> {
    return Promise.reject(new StorageNotConfiguredError());
  }

  head(): Promise<ObjectHead | null> {
    return Promise.reject(new StorageNotConfiguredError());
  }

  delete(): Promise<void> {
    return Promise.reject(new StorageNotConfiguredError());
  }
}

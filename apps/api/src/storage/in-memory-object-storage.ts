import { assertObjectKey } from './object-key.js';
import {
  assertPresignPut,
  type ObjectHead,
  type ObjectStorage,
  type PresignedRequest,
  type PresignPutInput,
} from './object-storage.js';

interface StoredObject {
  bytes: Uint8Array;
  contentType: string;
}

/**
 * The double the tests and the CI use in place of R2 (#118). It applies the
 * same key, Content-Type and expiry rules as R2ObjectStorage; `upload` plays
 * the browser that uses a presigned URL.
 */
export class InMemoryObjectStorage implements ObjectStorage {
  private readonly objects = new Map<string, StoredObject>();
  private readonly presigned = new Map<string, PresignPutInput & { expiresAt: Date }>();

  constructor(private readonly now: () => Date = () => new Date()) {}

  presignPut(input: PresignPutInput): Promise<PresignedRequest> {
    return settle(() => {
      assertPresignPut(input);
      const key = assertObjectKey(input.key);
      const expiresAt = new Date(this.now().getTime() + input.expiresInSeconds * 1000);
      const url = `memory://objects/${key}?expires=${expiresAt.getTime()}`;
      this.presigned.set(url, { ...input, expiresAt });
      return { method: 'PUT', url, headers: { 'content-type': input.contentType }, expiresAt };
    });
  }

  /** What R2 would answer to a PUT on a presigned URL: 200 or 403. */
  upload(url: string, contentType: string, bytes: Uint8Array): 200 | 403 {
    const grant = this.presigned.get(url);
    if (!grant || grant.contentType !== contentType || this.now() > grant.expiresAt) {
      return 403;
    }
    this.objects.set(grant.key, { bytes, contentType });
    return 200;
  }

  head(key: string): Promise<ObjectHead | null> {
    return settle(() => {
      const object = this.objects.get(assertObjectKey(key));
      return object
        ? { size: object.bytes.byteLength, etag: `"memory-${object.bytes.byteLength}"` }
        : null;
    });
  }

  delete(key: string): Promise<void> {
    return settle(() => {
      this.objects.delete(assertObjectKey(key));
    });
  }

  keys(): string[] {
    return [...this.objects.keys()];
  }
}

/** Runs work like an async method does: a throw becomes a rejection, as with R2. */
function settle<T>(work: () => T): Promise<T> {
  return new Promise((resolve) => resolve(work()));
}

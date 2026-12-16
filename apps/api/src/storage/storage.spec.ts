import { InMemoryObjectStorage } from './in-memory-object-storage.js';
import { StorageError, StorageNotConfiguredError } from './object-storage.js';
import { R2ObjectStorage } from './r2-object-storage.js';
import { createObjectStorage } from './storage.module.js';
import { readStorageOptions } from './storage.options.js';

// Fake values with the right shape; none of them opens anything.
const r2 = {
  R2_ACCOUNT_ID: '0123456789abcdef0123456789abcdef',
  R2_BUCKET: 'focaldrop-dev',
  R2_ACCESS_KEY_ID: 'test-access-key-id',
  R2_SECRET_ACCESS_KEY: 'test-secret-access-key',
};

describe('readStorageOptions', () => {
  it('reads all four R2 variables', () => {
    expect(readStorageOptions({ NODE_ENV: 'development', ...r2 })).toEqual({
      accountId: r2.R2_ACCOUNT_ID,
      bucket: r2.R2_BUCKET,
      accessKeyId: r2.R2_ACCESS_KEY_ID,
      secretAccessKey: r2.R2_SECRET_ACCESS_KEY,
    });
  });

  it('answers null locally without R2, so the API still starts', () => {
    expect(readStorageOptions({ NODE_ENV: 'development' })).toBeNull();
  });

  it('refuses half a configuration', () => {
    expect(() => readStorageOptions({ NODE_ENV: 'development', R2_BUCKET: r2.R2_BUCKET })).toThrow(
      /Set all four R2 variables or none/,
    );
  });
});

describe('createObjectStorage', () => {
  it('builds the R2 client when it has options', () => {
    expect(
      createObjectStorage({
        accountId: r2.R2_ACCOUNT_ID,
        bucket: r2.R2_BUCKET,
        accessKeyId: r2.R2_ACCESS_KEY_ID,
        secretAccessKey: r2.R2_SECRET_ACCESS_KEY,
      }),
    ).toBeInstanceOf(R2ObjectStorage);
  });

  it('fails every call with a clear message when R2 is not configured', async () => {
    const storage = createObjectStorage(null);

    await expect(
      storage.presignPut({ key: 'a', contentType: 'text/plain', expiresInSeconds: 60 }),
    ).rejects.toThrow(StorageNotConfiguredError);
    await expect(storage.head('a')).rejects.toThrow(/R2 is not configured/);
    await expect(storage.delete('a')).rejects.toThrow(/R2 is not configured/);
  });
});

describe('InMemoryObjectStorage', () => {
  const key = 'smoke/a.txt';
  const bytes = new TextEncoder().encode('hello');
  let now: Date;
  let storage: InMemoryObjectStorage;

  beforeEach(() => {
    now = new Date('2026-12-02T15:30:00.000Z');
    storage = new InMemoryObjectStorage(() => now);
  });

  it('stores what a presigned PUT uploads, then deletes it', async () => {
    const put = await storage.presignPut({ key, contentType: 'text/plain', expiresInSeconds: 60 });

    expect(storage.upload(put.url, 'text/plain', bytes)).toBe(200);
    await expect(storage.head(key)).resolves.toEqual({ size: 5, etag: '"memory-5"' });
    expect(storage.keys()).toEqual([key]);

    await storage.delete(key);
    await expect(storage.head(key)).resolves.toBeNull();
    await expect(storage.delete(key)).resolves.toBeUndefined();
  });

  it('refuses another Content-Type, like R2', async () => {
    const put = await storage.presignPut({ key, contentType: 'text/plain', expiresInSeconds: 60 });

    expect(storage.upload(put.url, 'image/jpeg', bytes)).toBe(403);
    await expect(storage.head(key)).resolves.toBeNull();
  });

  it('refuses an expired URL and one it never signed', async () => {
    const put = await storage.presignPut({ key, contentType: 'text/plain', expiresInSeconds: 60 });
    now = new Date(now.getTime() + 61_000);

    expect(storage.upload(put.url, 'text/plain', bytes)).toBe(403);
    expect(storage.upload('memory://objects/smoke/b.txt', 'text/plain', bytes)).toBe(403);
  });

  it('applies the same key and expiry rules as R2', async () => {
    await expect(
      storage.presignPut({ key: '../a', contentType: 'text/plain', expiresInSeconds: 60 }),
    ).rejects.toThrow(StorageError);
    await expect(
      storage.presignPut({ key, contentType: 'text/plain', expiresInSeconds: 0 }),
    ).rejects.toThrow(StorageError);
  });
});

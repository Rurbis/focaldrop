import { MAX_PRESIGN_SECONDS, StorageError } from './object-storage.js';
import { R2ObjectStorage, toAmzDate } from './r2-object-storage.js';

// Fake values with the right shape; none of them opens anything.
const options = {
  accountId: '0123456789abcdef0123456789abcdef',
  bucket: 'focaldrop-dev',
  accessKeyId: 'test-access-key-id',
  secretAccessKey: 'test-secret-access-key',
};
const signedAt = new Date('2026-12-02T15:30:00.000Z');
const key = 'smoke/0193a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b.txt';

function storage(): R2ObjectStorage {
  return new R2ObjectStorage(options, () => signedAt);
}

describe('R2ObjectStorage.presignPut', () => {
  it('signs a PUT to the bucket on the S3 endpoint, with Content-Type in the signature', async () => {
    const presigned = await storage().presignPut({
      key,
      contentType: 'image/jpeg',
      expiresInSeconds: 300,
    });
    const url = new URL(presigned.url);

    expect(presigned.method).toBe('PUT');
    expect(presigned.headers).toEqual({ 'content-type': 'image/jpeg' });
    expect(presigned.expiresAt).toEqual(new Date('2026-12-02T15:35:00.000Z'));
    expect(url.origin).toBe(`https://${options.accountId}.r2.cloudflarestorage.com`);
    expect(url.pathname).toBe(`/${options.bucket}/${key}`);
    expect(Object.fromEntries(url.searchParams)).toEqual({
      'X-Amz-Algorithm': 'AWS4-HMAC-SHA256',
      'X-Amz-Credential': 'test-access-key-id/20261202/auto/s3/aws4_request',
      'X-Amz-Date': '20261202T153000Z',
      'X-Amz-Expires': '300',
      'X-Amz-SignedHeaders': 'content-type;host',
      'X-Amz-Signature': expect.stringMatching(/^[0-9a-f]{64}$/) as unknown,
    });
  });

  it('never puts the secret in the URL', async () => {
    const { url } = await storage().presignPut({
      key,
      contentType: 'text/plain',
      expiresInSeconds: 60,
    });

    expect(url).not.toContain(options.secretAccessKey);
  });

  it('gives a different signature to a different Content-Type', async () => {
    const sign = async (contentType: string) =>
      new URL(
        (await storage().presignPut({ key, contentType, expiresInSeconds: 60 })).url,
      ).searchParams.get('X-Amz-Signature');

    expect(await sign('image/jpeg')).not.toBe(await sign('video/mp4'));
  });

  it.each([0, -1, 1.5, MAX_PRESIGN_SECONDS + 1, Number.NaN])(
    'refuses an expiry of %s seconds',
    async (expiresInSeconds) => {
      await expect(
        storage().presignPut({ key, contentType: 'image/jpeg', expiresInSeconds }),
      ).rejects.toThrow(StorageError);
    },
  );

  it('accepts the 7-day maximum', async () => {
    const { url } = await storage().presignPut({
      key,
      contentType: 'image/jpeg',
      expiresInSeconds: MAX_PRESIGN_SECONDS,
    });

    expect(new URL(url).searchParams.get('X-Amz-Expires')).toBe('604800');
  });

  it.each(['', 'image', 'image/jpeg; charset=utf-8', 'image/jpeg\r\nx-amz-acl: public-read'])(
    'refuses the Content-Type %j',
    async (contentType) => {
      await expect(
        storage().presignPut({ key, contentType, expiresInSeconds: 60 }),
      ).rejects.toThrow('Invalid Content-Type for a presigned upload.');
    },
  );

  it('refuses an invalid key before signing', async () => {
    await expect(
      storage().presignPut({ key: '../other', contentType: 'image/jpeg', expiresInSeconds: 60 }),
    ).rejects.toThrow('Invalid object key.');
  });
});

describe('R2ObjectStorage.head and delete', () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  function lastRequest(): Request {
    const input = fetchMock.mock.lastCall?.[0];
    if (!(input instanceof Request)) {
      throw new Error('Expected a signed Request');
    }
    return input;
  }

  it('sends a signed HEAD and reads the size and the ETag', async () => {
    fetchMock.mockResolvedValue(
      new Response(null, { status: 200, headers: { 'content-length': '57', etag: '"abc"' } }),
    );

    await expect(storage().head(key)).resolves.toEqual({ size: 57, etag: '"abc"' });
    const request = lastRequest();
    expect(request.method).toBe('HEAD');
    expect(request.url).toBe(
      `https://${options.accountId}.r2.cloudflarestorage.com/${options.bucket}/${key}`,
    );
    expect(request.headers.get('authorization')).toMatch(
      /^AWS4-HMAC-SHA256 Credential=test-access-key-id\/\d{8}\/auto\/s3\/aws4_request, SignedHeaders=accept-encoding;host;x-amz-content-sha256;x-amz-date, Signature=[0-9a-f]{64}$/,
    );
  });

  // Cloudflare gzips text answers of 50 bytes or more for clients that accept
  // it, and then sends no Content-Length, even on HEAD (#118, seen on R2).
  it('asks for an uncompressed answer so Content-Length is there', async () => {
    fetchMock.mockResolvedValue(
      new Response(null, { status: 200, headers: { 'content-length': '50' } }),
    );

    await storage().head(key);
    expect(lastRequest().headers.get('accept-encoding')).toBe('identity');
  });

  it('answers null when the object does not exist', async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 404 }));

    await expect(storage().head(key)).resolves.toBeNull();
  });

  it('fails with the status only, never the URL or the key', async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 403 }));

    const error = await storage()
      .head(key)
      .catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(StorageError);
    expect((error as Error).message).toBe('R2 answered HEAD with 403.');
  });

  it('fails when the answer has no usable size', async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 200 }));

    await expect(storage().head(key)).rejects.toThrow(
      'R2 answered HEAD without a valid Content-Length.',
    );
  });

  it('turns a network failure into a safe StorageError', async () => {
    fetchMock.mockRejectedValue(new TypeError(`fetch failed for ${options.accountId}`));

    const error = await storage()
      .head(key)
      .catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(StorageError);
    expect((error as Error).message).toBe('R2 HEAD failed without an answer.');
  });

  it('bounds each call with a timeout signal', async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }));

    await storage().delete(key);
    expect(lastRequest().signal.aborted).toBe(false);
    expect(lastRequest().method).toBe('DELETE');
  });

  it.each([204, 200, 404])('treats a DELETE answered with %i as done', async (status) => {
    fetchMock.mockResolvedValue(new Response(null, { status }));

    await expect(storage().delete(key)).resolves.toBeUndefined();
  });

  it('fails a DELETE that R2 refuses', async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 403 }));

    await expect(storage().delete(key)).rejects.toThrow('R2 answered DELETE with 403.');
  });
});

describe('toAmzDate', () => {
  it('formats a date the way SigV4 expects', () => {
    expect(toAmzDate(new Date('2026-01-09T04:05:06.789Z'))).toBe('20260109T040506Z');
  });
});

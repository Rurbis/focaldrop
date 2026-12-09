import { AwsClient } from 'aws4fetch';

import { assertObjectKey } from './object-key.js';
import {
  assertPresignPut,
  type ObjectHead,
  type ObjectStorage,
  type PresignedRequest,
  type PresignPutInput,
  StorageError,
} from './object-storage.js';

export interface R2Options {
  accountId: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
}

// Bounds HEAD and DELETE, retries included, so a slow R2 never hangs a request.
const REQUEST_TIMEOUT_MS = 10_000;

/**
 * R2 through its S3-compatible API, signed with aws4fetch (SigV4).
 * Sources:
 * - https://developers.cloudflare.com/r2/examples/aws/aws4fetch/
 * - https://developers.cloudflare.com/r2/api/s3/presigned-urls/
 */
export class R2ObjectStorage implements ObjectStorage {
  readonly bucket: string;
  private readonly client: AwsClient;
  private readonly endpoint: string;

  constructor(
    options: R2Options,
    private readonly now: () => Date = () => new Date(),
  ) {
    this.bucket = options.bucket;
    this.endpoint = `https://${options.accountId}.r2.cloudflarestorage.com`;
    this.client = new AwsClient({
      accessKeyId: options.accessKeyId,
      secretAccessKey: options.secretAccessKey,
      service: 's3',
      // Required by the signer, ignored by R2.
      region: 'auto',
      // aws4fetch retries 5xx and 429 ten times by default; two keep it short.
      retries: 2,
    });
  }

  async presignPut(input: PresignPutInput): Promise<PresignedRequest> {
    assertPresignPut(input);
    const url = this.objectUrl(input.key);
    url.searchParams.set('X-Amz-Expires', String(input.expiresInSeconds));
    const signedAt = this.now();
    const headers = { 'content-type': input.contentType };
    // aws4fetch leaves Content-Type out of the signature unless allHeaders is
    // set. Signed, R2 refuses an upload with another type (403).
    const signed = await this.client.sign(url.toString(), {
      method: 'PUT',
      headers,
      aws: { signQuery: true, allHeaders: true, datetime: toAmzDate(signedAt) },
    });

    return {
      method: 'PUT',
      url: signed.url,
      headers,
      expiresAt: new Date(signedAt.getTime() + input.expiresInSeconds * 1000),
    };
  }

  async head(key: string): Promise<ObjectHead | null> {
    // Node's fetch accepts gzip by default. Cloudflare then gzips text answers
    // of 50 bytes or more and drops Content-Length, even on HEAD (#118, seen on
    // R2). identity keeps the size.
    const response = await this.send('HEAD', key, { 'accept-encoding': 'identity' });
    if (response.status === 404) {
      return null;
    }
    if (!response.ok) {
      throw new StorageError(`R2 answered HEAD with ${response.status}.`);
    }
    const size = Number(response.headers.get('content-length') ?? Number.NaN);
    if (!Number.isSafeInteger(size) || size < 0) {
      throw new StorageError('R2 answered HEAD without a valid Content-Length.');
    }
    return { size, etag: response.headers.get('etag') };
  }

  async delete(key: string): Promise<void> {
    const response = await this.send('DELETE', key);
    if (!response.ok && response.status !== 404) {
      throw new StorageError(`R2 answered DELETE with ${response.status}.`);
    }
  }

  private objectUrl(key: string): URL {
    return new URL(`${this.endpoint}/${this.bucket}/${assertObjectKey(key)}`);
  }

  private async send(
    method: 'HEAD' | 'DELETE',
    key: string,
    headers: Record<string, string> = {},
  ): Promise<Response> {
    const url = this.objectUrl(key).toString();
    try {
      return await this.client.fetch(url, {
        method,
        headers,
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch (error) {
      throw new StorageError(`R2 ${method} failed without an answer.`, { cause: error });
    }
  }
}

/** The X-Amz-Date format, 20261202T153000Z, as aws4fetch builds it by default. */
export function toAmzDate(date: Date): string {
  return date.toISOString().replace(/[:-]|\.\d{3}/g, '');
}

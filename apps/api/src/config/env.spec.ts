import { validateEnv, validateServerEnv } from './env.js';

describe('validateEnv', () => {
  it('converts PORT from a string to a number', () => {
    const env = validateEnv({
      NODE_ENV: 'development',
      PORT: '4000',
    });

    expect(env).toEqual({
      NODE_ENV: 'development',
      APP_ENV: 'development',
      PORT: 4000,
    });
  });

  it('defaults to port 3001 when PORT is missing', () => {
    const env = validateEnv({
      NODE_ENV: 'development',
    });

    expect(env.PORT).toBe(3001);
  });

  it('rejects a missing NODE_ENV', () => {
    expect(() => validateEnv({ PORT: '3001' })).toThrow(/NODE_ENV/);
  });

  it('rejects an invalid NODE_ENV', () => {
    expect(() =>
      validateEnv({
        NODE_ENV: 'developmnt',
        PORT: '3001',
      }),
    ).toThrow(/NODE_ENV/);
  });

  it.each(['papas', '0', '65536', '3001.5', ''])('rejects invalid PORT "%s"', (PORT) => {
    expect(() =>
      validateEnv({
        NODE_ENV: 'development',
        PORT,
      }),
    ).toThrow(/PORT/);
  });

  it('allows empty Sentry settings for local development', () => {
    const env = validateEnv({
      NODE_ENV: 'development',
      SENTRY_DSN: '',
      SENTRY_ENVIRONMENT: '',
    });

    expect(env.SENTRY_DSN).toBeUndefined();
    expect(env.SENTRY_ENVIRONMENT).toBeUndefined();
  });

  it('accepts a Sentry DSN and a separate deployment environment', () => {
    const env = validateEnv({
      NODE_ENV: 'production',
      SENTRY_DSN: 'https://public@example.invalid/1',
      SENTRY_ENVIRONMENT: 'staging',
    });

    expect(env.SENTRY_DSN).toBe('https://public@example.invalid/1');
    expect(env.SENTRY_ENVIRONMENT).toBe('staging');
  });

  it.each(['test', 'production'])('defaults APP_ENV to NODE_ENV=%s', (NODE_ENV) => {
    expect(validateEnv({ NODE_ENV }).APP_ENV).toBe(NODE_ENV);
  });

  it('allows a staging fallback with the production Node runtime', () => {
    const env = validateEnv({
      NODE_ENV: 'production',
      APP_ENV: 'staging',
      DEFAULT_AGENCY_SLUG: 'demo',
    });

    expect(env.APP_ENV).toBe('staging');
    expect(env.DEFAULT_AGENCY_SLUG).toBe('demo');
  });

  it.each([
    { NODE_ENV: 'production' },
    { NODE_ENV: 'production', APP_ENV: 'production' },
    { NODE_ENV: 'development', APP_ENV: 'production' },
    { NODE_ENV: 'production', SENTRY_ENVIRONMENT: 'staging' },
  ])('rejects a production default agency before startup (%j)', (input) => {
    expect(() => validateEnv({ ...input, DEFAULT_AGENCY_SLUG: 'demo' })).toThrow(
      /DEFAULT_AGENCY_SLUG: Must be unset when APP_ENV is production/,
    );
  });

  it.each([undefined, ''])(
    'allows production without a default agency (%s)',
    (DEFAULT_AGENCY_SLUG) => {
      expect(
        validateEnv({ NODE_ENV: 'production', APP_ENV: 'production', DEFAULT_AGENCY_SLUG })
          .DEFAULT_AGENCY_SLUG,
      ).toBeUndefined();
    },
  );

  it.each(['preview', 'stagin', '', 'Production'])('rejects invalid APP_ENV "%s"', (APP_ENV) => {
    expect(() => validateEnv({ NODE_ENV: 'production', APP_ENV })).toThrow(/APP_ENV/);
  });

  it.each(['not-a-url', 'ftp://public@example.invalid/1', 'https://example.invalid/1'])(
    'rejects an invalid Sentry DSN: %s',
    (SENTRY_DSN) => {
      expect(() => validateEnv({ NODE_ENV: 'production', SENTRY_DSN })).toThrow(/SENTRY_DSN/);
    },
  );

  it.each([
    'not-a-url',
    'ftp://abc.supabase.co/auth/v1/.well-known/jwks.json',
    // The issuer comes from this URL, so it must be the Auth one.
    'https://abc.supabase.co/rest/v1/keys.json',
  ])('rejects an invalid JWKS URL: %s', (SUPABASE_JWKS_URL) => {
    expect(() => validateEnv({ NODE_ENV: 'development', SUPABASE_JWKS_URL })).toThrow(
      /SUPABASE_JWKS_URL/,
    );
  });
});

// Fake values with the right shape; none of them opens anything.
const r2 = {
  R2_ACCOUNT_ID: '0123456789abcdef0123456789abcdef',
  R2_BUCKET: 'focaldrop-staging',
  R2_ACCESS_KEY_ID: 'test-access-key-id',
  R2_SECRET_ACCESS_KEY: 'test-secret-access-key',
};

describe('validateEnv · R2', () => {
  it('accepts all four R2 variables', () => {
    expect(validateEnv({ NODE_ENV: 'development', ...r2 })).toMatchObject(r2);
  });

  it('accepts none of them, or all four empty, outside deployments', () => {
    expect(validateEnv({ NODE_ENV: 'development' }).R2_BUCKET).toBeUndefined();
    expect(
      validateEnv({
        NODE_ENV: 'development',
        R2_ACCOUNT_ID: '',
        R2_BUCKET: '',
        R2_ACCESS_KEY_ID: '',
        R2_SECRET_ACCESS_KEY: '',
      }).R2_BUCKET,
    ).toBeUndefined();
  });

  it('rejects half a configuration and names what is missing', () => {
    const { R2_SECRET_ACCESS_KEY: _secret, R2_ACCESS_KEY_ID: _id, ...partial } = r2;

    expect(() => validateEnv({ NODE_ENV: 'development', ...partial })).toThrow(
      /R2_ACCESS_KEY_ID: Set all four R2 variables or none..*R2_SECRET_ACCESS_KEY/,
    );
  });

  it.each(['0123456789ABCDEF0123456789ABCDEF', '0123', 'not-an-account-id-not-an-acco'])(
    'rejects the account ID "%s"',
    (R2_ACCOUNT_ID) => {
      expect(() => validateEnv({ NODE_ENV: 'development', ...r2, R2_ACCOUNT_ID })).toThrow(
        /R2_ACCOUNT_ID: Expected a 32-character Cloudflare account ID/,
      );
    },
  );

  it.each(['Focaldrop', 'fd', '-focaldrop', 'focaldrop-', 'focal_drop', 'a'.repeat(64)])(
    'rejects the bucket name "%s"',
    (R2_BUCKET) => {
      expect(() => validateEnv({ NODE_ENV: 'development', ...r2, R2_BUCKET })).toThrow(
        /R2_BUCKET: Expected an R2 bucket name/,
      );
    },
  );

  // zod runs the all-or-none rule only once every field has a valid shape, so
  // each case below fails a different way.
  it.each([
    ['half a configuration', { R2_BUCKET: 'focaldrop-dev' }, /R2_ACCOUNT_ID/],
    ['a malformed value', { R2_BUCKET: 'Bad_Bucket' }, /R2_BUCKET/],
  ])('never echoes a value when it finds %s', (_case, values, field) => {
    const R2_SECRET_ACCESS_KEY = 'a-secret-that-must-not-leak';
    let message = '';
    try {
      validateEnv({ NODE_ENV: 'development', R2_SECRET_ACCESS_KEY, ...values });
    } catch (error) {
      message = (error as Error).message;
    }

    expect(message).toMatch(field);
    expect(message).not.toContain(R2_SECRET_ACCESS_KEY);
    expect(message).not.toContain(values.R2_BUCKET);
  });
});

describe('validateServerEnv', () => {
  const SUPABASE_JWKS_URL = 'https://abc.supabase.co/auth/v1/.well-known/jwks.json';

  it.each(['staging', 'production'])('requires the JWKS URL when APP_ENV is %s', (APP_ENV) => {
    expect(() => validateServerEnv({ NODE_ENV: 'production', APP_ENV, ...r2 })).toThrow(
      /Invalid environment configuration: SUPABASE_JWKS_URL/,
    );
  });

  it.each(['staging', 'production'])('requires R2 when APP_ENV is %s', (APP_ENV) => {
    expect(() => validateServerEnv({ NODE_ENV: 'production', APP_ENV, SUPABASE_JWKS_URL })).toThrow(
      /Invalid environment configuration: R2_ACCOUNT_ID, R2_BUCKET, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY: Required/,
    );
  });

  it('accepts a deployed environment with a JWKS URL and R2', () => {
    const env = validateServerEnv({
      NODE_ENV: 'production',
      APP_ENV: 'staging',
      SUPABASE_JWKS_URL,
      ...r2,
    });

    expect(env.SUPABASE_JWKS_URL).toBe(SUPABASE_JWKS_URL);
    expect(env.R2_BUCKET).toBe('focaldrop-staging');
  });

  it.each(['development', 'test'])('requires neither in %s', (NODE_ENV) => {
    const env = validateServerEnv({ NODE_ENV });

    expect(env.SUPABASE_JWKS_URL).toBeUndefined();
    expect(env.R2_BUCKET).toBeUndefined();
  });
});

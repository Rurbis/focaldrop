import { AgencySlugSchema } from '@focaldrop/shared';
import { z } from 'zod';

const R2_VARIABLES = [
  'R2_ACCOUNT_ID',
  'R2_BUCKET',
  'R2_ACCESS_KEY_ID',
  'R2_SECRET_ACCESS_KEY',
] as const;

const EnvSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']),
    APP_ENV: z.enum(['development', 'test', 'staging', 'production']).optional(),
    DEFAULT_AGENCY_SLUG: z.preprocess(
      (value) => (value === '' ? undefined : value),
      AgencySlugSchema.optional(),
    ),
    PORT: z.coerce.number().int().min(1).max(65535).default(3001),
    SENTRY_DSN: z.preprocess(
      (value) => (value === '' ? undefined : value),
      z
        .url({ protocol: /^https?$/ })
        .pipe(
          z.string().refine((value) => {
            const dsn = new URL(value);
            return Boolean(dsn.username) && /\/\d+$/.test(dsn.pathname);
          }, 'Expected a Sentry DSN with a public key and project ID'),
        )
        .optional(),
    ),
    SENTRY_ENVIRONMENT: z.preprocess(
      (value) => (value === '' ? undefined : value),
      z.string().trim().min(1).optional(),
    ),
    SUPABASE_JWKS_URL: z.preprocess(
      (value) => (value === '' ? undefined : value),
      z
        .url({ protocol: /^https?$/ })
        .refine(
          (value) => value.endsWith('/auth/v1/.well-known/jwks.json'),
          'Expected the Auth JWKS URL of a Supabase project',
        )
        .optional(),
    ),
    SUPABASE_JWT_AUDIENCE: z.preprocess(
      (value) => (value === '' ? undefined : value),
      z.string().trim().min(1).optional(),
    ),
    // R2 through its S3-compatible API (#118). Messages never echo the values.
    R2_ACCOUNT_ID: z.preprocess(
      (value) => (value === '' ? undefined : value),
      z
        .string()
        .regex(/^[0-9a-f]{32}$/, 'Expected a 32-character Cloudflare account ID')
        .optional(),
    ),
    // R2 bucket names: 3 to 63 lowercase letters, digits or hyphens, with no
    // hyphen at either end (https://developers.cloudflare.com/r2/buckets/create-buckets/).
    R2_BUCKET: z.preprocess(
      (value) => (value === '' ? undefined : value),
      z
        .string()
        .regex(/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/, 'Expected an R2 bucket name')
        .optional(),
    ),
    R2_ACCESS_KEY_ID: z.preprocess(
      (value) => (value === '' ? undefined : value),
      z.string().trim().min(1).optional(),
    ),
    // R2 keys are hexadecimal: a space or newline can only come from pasting.
    R2_SECRET_ACCESS_KEY: z.preprocess(
      (value) => (value === '' ? undefined : value),
      z.string().trim().min(1).optional(),
    ),
  })
  .transform((env) => ({ ...env, APP_ENV: env.APP_ENV ?? env.NODE_ENV }))
  .superRefine((env, context) => {
    if (env.APP_ENV === 'production' && env.DEFAULT_AGENCY_SLUG !== undefined) {
      context.addIssue({
        code: 'custom',
        path: ['DEFAULT_AGENCY_SLUG'],
        message: 'Must be unset when APP_ENV is production.',
      });
    }

    // Half a configuration is a typo, not a choice: set all four or none.
    const missing = R2_VARIABLES.filter((name) => env[name] === undefined);
    if (missing.length > 0 && missing.length < R2_VARIABLES.length) {
      for (const name of missing) {
        context.addIssue({
          code: 'custom',
          path: [name],
          message: 'Set all four R2 variables or none.',
        });
      }
    }
  });

export type Env = z.infer<typeof EnvSchema>;

export function validateEnv(input: Record<string, unknown>): Env {
  const result = EnvSchema.safeParse(input);

  if (!result.success) {
    const details = result.error.issues
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
      .join('; ');

    throw new Error(`Invalid environment configuration: ${details}`);
  }

  return result.data;
}

/** What a running server also needs; outside deployments it has local defaults. */
export function validateServerEnv(input: Record<string, unknown>): Env {
  const env = validateEnv(input);

  const deployed = env.APP_ENV === 'staging' || env.APP_ENV === 'production';

  if (deployed && !env.SUPABASE_JWKS_URL) {
    throw new Error(
      'Invalid environment configuration: SUPABASE_JWKS_URL: Required when APP_ENV is staging or production.',
    );
  }

  // validateEnv already guarantees all four or none, so one is enough to check.
  if (deployed && !env.R2_BUCKET) {
    throw new Error(
      `Invalid environment configuration: ${R2_VARIABLES.join(', ')}: Required when APP_ENV is staging or production.`,
    );
  }

  return env;
}

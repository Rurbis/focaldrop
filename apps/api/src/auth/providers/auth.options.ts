import { validateServerEnv } from '../../config/env.js';
import { DEFAULT_JWT_AUDIENCE, LOCAL_JWKS_URL } from '../constants/auth.constants.js';
import type { AuthOptions } from '../interfaces/auth-options.interface.js';

export function readAuthOptions(input: NodeJS.ProcessEnv = process.env): AuthOptions {
  const env = validateServerEnv(input);
  const jwksUrl = env.SUPABASE_JWKS_URL ?? LOCAL_JWKS_URL;

  return {
    jwksUrl,
    issuer: jwksUrl.replace('/.well-known/jwks.json', ''),
    audience: env.SUPABASE_JWT_AUDIENCE ?? DEFAULT_JWT_AUDIENCE,
  };
}

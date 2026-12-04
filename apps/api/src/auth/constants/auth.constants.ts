import { errors } from 'jose';
import { z } from 'zod';

export const AUTH_OPTIONS = Symbol('AUTH_OPTIONS');

// The Supabase CLI's default port, so a local checkout needs no extra setting.
export const LOCAL_JWKS_URL = 'http://127.0.0.1:54321/auth/v1/.well-known/jwks.json';

export const DEFAULT_JWT_AUDIENCE = 'authenticated';

export const AGENCY_ROLES = Symbol('agency-roles');

export const BEARER_TOKEN_PATTERN = /^Bearer (\S+)$/i;

export const UserIdSchema = z.uuid();

// What a bad token can cause. Anything else means the keys could not be read
// (Supabase down, wrong URL). That is not the user's fault, so it must not send
// them to the login page, and as an unexpected error it reaches Sentry.
export const TOKEN_ERRORS = [
  errors.JOSEAlgNotAllowed,
  errors.JOSENotSupported,
  errors.JWKSMultipleMatchingKeys,
  errors.JWKSNoMatchingKey,
  errors.JWSInvalid,
  errors.JWSSignatureVerificationFailed,
  errors.JWTClaimValidationFailed,
  errors.JWTExpired,
  errors.JWTInvalid,
] as const;

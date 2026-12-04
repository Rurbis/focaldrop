import { Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import { createRemoteJWKSet, jwtVerify, type JWTPayload } from 'jose';

import { AUTH_OPTIONS, TOKEN_ERRORS, UserIdSchema } from '../constants/auth.constants.js';
import type { AuthOptions } from '../interfaces/auth-options.interface.js';

@Injectable()
export class AccessTokenVerifier {
  // jose caches the keys for 10 minutes. A token naming an unknown key makes it
  // fetch them again, at most once every 30 seconds, so rotation needs no restart.
  private readonly keys: ReturnType<typeof createRemoteJWKSet>;

  constructor(@Inject(AUTH_OPTIONS) private readonly options: AuthOptions) {
    this.keys = createRemoteJWKSet(new URL(options.jwksUrl));
  }

  /** Returns the user ID of a valid Supabase access token. */
  async verify(token: string): Promise<string> {
    const userId = UserIdSchema.safeParse((await this.readClaims(token)).sub);
    if (!userId.success) throw new UnauthorizedException();
    return userId.data;
  }

  private async readClaims(token: string): Promise<JWTPayload> {
    try {
      const { payload } = await jwtVerify(token, this.keys, {
        algorithms: ['ES256'],
        audience: this.options.audience,
        issuer: this.options.issuer,
        // jose only checks `exp` when the token has it.
        requiredClaims: ['exp', 'sub'],
      });
      return payload;
    } catch (error) {
      if (TOKEN_ERRORS.some((type) => error instanceof type)) throw new UnauthorizedException();
      throw error;
    }
  }
}

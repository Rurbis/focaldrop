import {
  Inject,
  Injectable,
  UnauthorizedException,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';

import { AccessTokenVerifier } from '../access-token.verifier.js';
import type { AuthenticatedRequest } from '../interfaces/tenant-request.interface.js';

const BEARER_TOKEN_PATTERN = /^Bearer (\S+)$/i;

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    @Inject(AccessTokenVerifier) private readonly tokens: Pick<AccessTokenVerifier, 'verify'>,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const token = BEARER_TOKEN_PATTERN.exec(request.headers.authorization ?? '')?.[1];
    if (!token) throw new UnauthorizedException();

    request.userId = await this.tokens.verify(token);
    return true;
  }
}

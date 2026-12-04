import {
  Inject,
  Injectable,
  UnauthorizedException,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';

import { BEARER_TOKEN_PATTERN } from '../constants/auth.constants.js';
import type { AuthenticatedRequest } from '../interfaces/tenant-request.interface.js';
import { AccessTokenVerifier } from '../providers/access-token.verifier.js';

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

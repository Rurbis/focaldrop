import {
  createParamDecorator,
  InternalServerErrorException,
  type ExecutionContext,
} from '@nestjs/common';

import type { AuthenticatedRequest } from '../interfaces/tenant-request.interface.js';

/** The user that `AuthGuard` verified. Without the guard it fails instead of being empty. */
export const CurrentUserId = createParamDecorator(
  (_data: unknown, context: ExecutionContext): string => {
    const { userId } = context.switchToHttp().getRequest<AuthenticatedRequest>();
    if (!userId) throw new InternalServerErrorException('Authenticated user is unavailable.');
    return userId;
  },
);

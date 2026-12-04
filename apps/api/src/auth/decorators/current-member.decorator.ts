import {
  createParamDecorator,
  InternalServerErrorException,
  type ExecutionContext,
} from '@nestjs/common';

import type { Member } from '../interfaces/member.interface.js';
import type { TenantRequest } from '../interfaces/tenant-request.interface.js';

/** Fails closed if a controller forgets TenantGuard or runs the guards out of order. */
export function requestMember(context: ExecutionContext): Member {
  const { member } = context.switchToHttp().getRequest<TenantRequest>();
  if (!member) throw new InternalServerErrorException('Agency membership is unavailable.');
  return member;
}

export const CurrentMember = createParamDecorator((_data: unknown, context: ExecutionContext) =>
  requestMember(context),
);

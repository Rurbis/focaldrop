import type { Request } from 'express';

import type { Member } from './member.interface.js';

export interface AuthenticatedRequest extends Request {
  userId?: string;
}

export interface TenantRequest extends AuthenticatedRequest {
  member?: Member;
}

import type { AgencyMemberRole } from '@focaldrop/shared';

export interface Member {
  id: string;
  fullName: string;
  role: AgencyMemberRole;
}

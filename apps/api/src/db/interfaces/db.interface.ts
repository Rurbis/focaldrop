import type { createDatabase } from '../providers/database.js';

export type Database = ReturnType<typeof createDatabase>['db'];

export type AuthAdmin = {
  ensureOwner(): Promise<{ id: string }>;
};

export interface AgencySpec {
  slug: string;
  agencyName: string;
  hostname: string;
  domainKind: 'platform_subdomain' | 'custom';
  ownerEmail: string;
  ownerName: string;
}

export interface ProvisionConfig {
  target: 'staging' | 'production';
  databaseUrl: string;
  authUrl: string;
  secretKey: string;
  spec: AgencySpec;
}

export type AuthAdminRequest = (path: string, method?: string, body?: object) => Promise<unknown>;

import type { AnyPgColumn, PgTable } from 'drizzle-orm/pg-core';

export type AgencyTable = PgTable & { agencyId: AnyPgColumn<{ data: string }> };

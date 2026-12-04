import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { notFound, redirect } from 'next/navigation';

import { Message } from '@/components/ui/message';
import { RetryButton } from '@/features/admin/components/retry-button';
import { getAdminHome } from '@/features/admin/me';
import { ClientsPanel } from '@/features/clients/components/clients-panel';
import { getAdminClients } from '@/features/clients/server';
import { t } from '@/i18n/es-MX';

export const metadata: Metadata = {
  title: t.admin.clients.title,
};

export default async function AdminClientsPage() {
  const host = (await headers()).get('host');
  const [home, clientsResult] = await Promise.all([getAdminHome(host), getAdminClients(host)]);

  if (home.status === 'signed-out' || clientsResult.status === 'signed-out') {
    redirect('/admin/login?error=session');
  }
  if (home.status === 'unknown-agency') notFound();

  if (home.status !== 'ready') {
    return (
      <section aria-labelledby="clients-title" className="max-w-[40rem]">
        <h1 id="clients-title" className="text-page font-semibold tracking-tight text-ink">
          {t.admin.clients.title}
        </h1>
        <div className="mt-7 flex flex-col items-start gap-4">
          {home.status === 'no-access' ? (
            <Message tone="info">{t.admin.home.noAccess}</Message>
          ) : (
            <>
              <Message tone="warning">{t.admin.clients.errors.unavailable}</Message>
              <RetryButton />
            </>
          )}
        </div>
      </section>
    );
  }

  if (clientsResult.status === 'unknown-agency') notFound();

  if (clientsResult.status !== 'ready') {
    return (
      <section aria-labelledby="clients-title" className="max-w-[40rem]">
        <h1 id="clients-title" className="text-page font-semibold tracking-tight text-ink">
          {t.admin.clients.title}
        </h1>
        <div className="mt-7 flex flex-col items-start gap-4">
          <Message tone="warning">{t.admin.clients.errors.unavailable}</Message>
          <RetryButton />
        </div>
      </section>
    );
  }

  return <ClientsPanel initialClients={clientsResult.items} role={home.me.role} />;
}

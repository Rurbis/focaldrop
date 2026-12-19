import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { notFound, redirect } from 'next/navigation';
import type { ReactNode } from 'react';

import { Message } from '@/components/ui/message';
import { RetryButton } from '@/features/admin/components/retry-button';
import { getAdminHome } from '@/features/admin/me';
import { getAdminClients } from '@/features/clients/server';
import { GalleriesPanel } from '@/features/galleries/components/galleries-panel';
import { getAdminGalleries } from '@/features/galleries/server';
import { t } from '@/i18n/es-MX';

export const metadata: Metadata = {
  title: t.admin.galleries.title,
};

function GalleriesFallback({ children }: { children: ReactNode }) {
  return (
    <section aria-labelledby="galleries-title" className="max-w-[40rem]">
      <h1 id="galleries-title" className="text-page font-semibold tracking-tight text-ink">
        {t.admin.galleries.title}
      </h1>
      <div className="mt-7 flex flex-col items-start gap-4">{children}</div>
    </section>
  );
}

export default async function AdminGalleriesPage() {
  const host = (await headers()).get('host');
  const [home, galleriesResult, clientsResult] = await Promise.all([
    getAdminHome(host),
    getAdminGalleries(host),
    getAdminClients(host),
  ]);

  if (
    home.status === 'signed-out' ||
    galleriesResult.status === 'signed-out' ||
    clientsResult.status === 'signed-out'
  ) {
    redirect('/admin/login?error=session');
  }
  if (home.status === 'unknown-agency') notFound();

  if (home.status !== 'ready') {
    return (
      <GalleriesFallback>
        {home.status === 'no-access' ? (
          <Message tone="info">{t.admin.home.noAccess}</Message>
        ) : (
          <>
            <Message tone="warning">{t.admin.galleries.errors.unavailable}</Message>
            <RetryButton />
          </>
        )}
      </GalleriesFallback>
    );
  }

  if (galleriesResult.status === 'unknown-agency' || clientsResult.status === 'unknown-agency') {
    notFound();
  }

  if (galleriesResult.status !== 'ready' || clientsResult.status !== 'ready') {
    return (
      <GalleriesFallback>
        <Message tone="warning">{t.admin.galleries.errors.unavailable}</Message>
        <RetryButton />
      </GalleriesFallback>
    );
  }

  return (
    <GalleriesPanel
      galleries={galleriesResult.items}
      clients={clientsResult.items}
      role={home.me.role}
    />
  );
}

import type { Metadata } from 'next';

import { Message } from '@/components/ui/message';
import { t } from '@/i18n/es-MX';

export const metadata: Metadata = {
  title: t.admin.galleries.title,
};

/** Temporary placeholder until H1-08 (#125) adds gallery drafts and listing. */
export default function AdminGalleriesPage() {
  return (
    <section aria-labelledby="galleries-title" className="max-w-[40rem]">
      <h1 id="galleries-title" className="text-page font-semibold tracking-tight text-ink">
        {t.admin.galleries.title}
      </h1>
      <div className="mt-7">
        <Message tone="info">{t.admin.galleries.soonBody}</Message>
      </div>
    </section>
  );
}

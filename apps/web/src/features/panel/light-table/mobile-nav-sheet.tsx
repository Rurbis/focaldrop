'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { Dialog, DialogTrigger, Modal, ModalOverlay } from 'react-aria-components';

import { Logo } from '@/components/brand/logo';
import { Button } from '@/components/ui/button';
import { t } from '@/i18n/es-MX';

import { isCurrentSection, panelSections } from '../nav';

const iconClass =
  'size-5 fill-none stroke-current stroke-[2] [stroke-linecap:round] [stroke-linejoin:round]';

function MenuIcon() {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true" className={iconClass}>
      <path d="M3.5 5.5h13M3.5 10h13M3.5 14.5h13" />
    </svg>
  );
}

function CloseIcon() {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true" className={iconClass}>
      <path d="M5.5 5.5l9 9M14.5 5.5l-9 9" />
    </svg>
  );
}

/**
 * Sheet menu for the "Mesa de luz" phone bar (A3, #120): opens from the top bar
 * over a dimmed backdrop and holds the panel sections, agency name and sign-out.
 */
export function MobileNavSheet({
  agency,
  signOut,
  pathnameOverride,
}: {
  agency?: ReactNode;
  signOut?: ReactNode;
  pathnameOverride?: string;
}) {
  const realPathname = usePathname();
  const pathname = pathnameOverride ?? realPathname;

  return (
    <DialogTrigger>
      <Button
        variant="quiet"
        aria-label={t.admin.nav.openMenu}
        className="min-h-11 min-w-11 px-2.5"
      >
        <MenuIcon />
      </Button>
      <ModalOverlay isDismissable className="fixed inset-0 z-50 bg-black/50 p-2.5">
        <Modal className="mx-auto w-full max-w-md">
          <Dialog aria-label={t.admin.nav.label} className="outline-none">
            {({ close }) => (
              <div className="light-table rounded-ui p-4 pb-5 text-ink shadow-xl">
                <div className="flex items-center justify-between gap-3">
                  <Logo className="h-6 w-auto" />
                  <Button
                    variant="quiet"
                    aria-label={t.admin.nav.closeMenu}
                    autoFocus
                    onPress={close}
                    className="min-h-11 min-w-11 px-2.5"
                  >
                    <CloseIcon />
                  </Button>
                </div>

                <nav aria-label={t.admin.nav.label} className="my-4 flex flex-col">
                  {panelSections.map((section) => {
                    const current = isCurrentSection(pathname, section.href);
                    return (
                      <Link
                        key={section.href}
                        href={section.href}
                        aria-current={current ? 'page' : undefined}
                        onClick={close}
                        className={`flex min-h-[52px] items-center rounded-ui px-2 text-title font-semibold ${
                          current
                            ? 'text-ink underline decoration-accent decoration-2 underline-offset-8'
                            : 'text-ink-muted hover:text-ink'
                        }`}
                      >
                        {section.label}
                      </Link>
                    );
                  })}
                </nav>

                {(agency || signOut) && (
                  <div className="flex flex-col gap-3 border-t border-line pt-4">
                    {agency && <div className="flex min-w-0 items-center">{agency}</div>}
                    {signOut}
                  </div>
                )}
              </div>
            )}
          </Dialog>
        </Modal>
      </ModalOverlay>
    </DialogTrigger>
  );
}

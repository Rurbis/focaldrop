'use client';

import { useRouter } from 'next/navigation';
import { useTransition } from 'react';

import { Button, type ButtonProps } from '@/components/ui/button';
import { t } from '@/i18n/es-MX';

import { signOut } from '../actions';

/**
 * «Salir»: ends the session on the server and opens the login from the
 * browser, so the login renders for the browser's real host and names its
 * agency, the same reason the forms open the panel themselves (see open-panel).
 */
export function SignOutButton({
  variant = 'quiet',
  size = 'sm',
  className,
}: {
  variant?: ButtonProps['variant'];
  size?: ButtonProps['size'];
  className?: string;
} = {}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  return (
    <Button
      variant={variant}
      size={size}
      className={className}
      isPending={isPending}
      onPress={() =>
        startTransition(async () => {
          await signOut();
          router.replace('/admin/login');
        })
      }
    >
      {t.admin.signOut}
    </Button>
  );
}

import { Link2 } from 'lucide-react';

import { Button } from './ui/button';
import { useToast } from './ui/toast-provider';
import { t } from '../lib/i18n';

// Copies this page's address so an organizer can share it in the group chat.
export const CopyLink = () => {
  const { showToast } = useToast();

  return (
    <Button
      className="gap-2"
      onClick={() => {
        navigator.clipboard.writeText(window.location.href).then(
          () => showToast({ title: t('Link copied.'), variant: 'success' }),
          () =>
            showToast({
              title: t('Could not copy the link.'),
              description: t('Copy it from the address bar instead.'),
              variant: 'error',
            }),
        );
      }}
      type="button"
      variant="secondary"
    >
      <Link2 aria-hidden className="h-4 w-4" />
      {t('Copy link to share')}
    </Button>
  );
};

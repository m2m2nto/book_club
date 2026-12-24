import { MessageCircle } from 'lucide-react';

import { Button } from './ui/button';
import { useToast } from './ui/toast-provider';
import { t } from '../lib/i18n';

// Copies a ready-made text for the group chat, link included.
export const CopyMessage = ({ text }: { text: string }) => {
  const { showToast } = useToast();

  return (
    <Button
      className="gap-2"
      onClick={() => {
        navigator.clipboard.writeText(text).then(
          () =>
            showToast({
              title: t('Message copied.'),
              description: t('Paste it in the group chat.'),
              variant: 'success',
            }),
          () =>
            showToast({
              title: t('Could not copy the message.'),
              variant: 'error',
            }),
        );
      }}
      type="button"
      variant="secondary"
    >
      <MessageCircle aria-hidden className="h-4 w-4" />
      {t('Copy message for the chat')}
    </Button>
  );
};

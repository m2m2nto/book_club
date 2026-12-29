import { MessageCircle, Share2 } from 'lucide-react';

import { Button } from './ui/button';
import { useToast } from './ui/toast-provider';
import { t } from '../lib/i18n';

// Copies a ready-made text for the group chat, link included, or opens the
// phone's own share menu with it.
export const CopyMessage = ({ text }: { text: string }) => {
  const { showToast } = useToast();

  return (
    <>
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
      {'share' in navigator ? (
        <Button
          className="gap-2"
          onClick={() => {
            navigator.share({ text }).catch((error: Error) => {
              // Closing the share menu is not a failure.
              if (error.name === 'AbortError') return;
              showToast({
                title: t('Could not share the message.'),
                variant: 'error',
              });
            });
          }}
          type="button"
          variant="secondary"
        >
          <Share2 aria-hidden className="h-4 w-4" />
          {t('Share message')}
        </Button>
      ) : null}
    </>
  );
};

import { useMutation, useQueryClient } from '@tanstack/react-query';

import { useToast } from '../components/ui/toast-provider';
import { t, type Text } from '../lib/i18n';

// Saves something, refreshes what is on screen, and reports a failure.
export const useSave = <Input, Result>(
  save: (input: Input) => Promise<Result>,
  failureTitle: Text,
) => {
  const queryClient = useQueryClient();
  const { showToast } = useToast();

  return useMutation({
    mutationFn: save,
    // Not awaited: refreshing can remove the form that asked for the save,
    // and then its own next step, such as opening the new page, is skipped.
    onSuccess: (result) => {
      void queryClient.invalidateQueries();

      // Set only when members were to be emailed; null means that failed.
      const emailed = (result as { emailed?: number | null } | null)?.emailed;
      if (emailed === null) {
        showToast({
          title: t('Saved, but the email to members failed.'),
          description: t('Copy the message into the group chat instead.'),
          variant: 'error',
          durationMs: 10_000,
        });
      } else if (emailed !== undefined) {
        showToast({
          title:
            emailed === 1
              ? t('Emailed 1 member.')
              : t('Emailed {count} members.', { count: emailed }),
          variant: 'success',
        });
      }
    },
    onError: (error) =>
      showToast({
        title: t(failureTitle),
        description: error.message,
        variant: 'error',
      }),
  });
};

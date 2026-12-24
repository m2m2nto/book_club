import { useMutation, useQueryClient } from '@tanstack/react-query';

import { useToast } from '../components/ui/toast-provider';

// Saves something, refreshes what is on screen, and reports a failure.
export const useSave = <Input, Result>(
  save: (input: Input) => Promise<Result>,
  failureTitle: string,
) => {
  const queryClient = useQueryClient();
  const { showToast } = useToast();

  return useMutation({
    mutationFn: save,
    // Not awaited: refreshing can remove the form that asked for the save,
    // and then its own next step, such as opening the new page, is skipped.
    onSuccess: () => {
      void queryClient.invalidateQueries();
    },
    onError: (error) =>
      showToast({
        title: failureTitle,
        description: error.message,
        variant: 'error',
      }),
  });
};

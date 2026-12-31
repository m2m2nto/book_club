import type { Language } from '@book-club/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';

import { apiFetch } from '../lib/api';
import { useSave } from './use-save';

export type Settings = {
  emailsOn: boolean;
  dayBeforeOn: boolean;
  language: Language;
  calendarUrl: string;
  suggestionsOn: boolean;
};

export const useSettings = () =>
  useQuery({
    queryKey: ['settings'],
    queryFn: () => apiFetch<Settings>('/api/settings'),
  });

export const useSaveSettings = () => {
  const queryClient = useQueryClient();

  return useSave(async (settings: Settings) => {
    const saved = await apiFetch<Settings>('/api/settings', {
      method: 'PATCH',
      body: JSON.stringify(settings),
    });
    // A new language draws the page again, which must not show the old choice.
    queryClient.setQueryData(['settings'], saved);
    return saved;
  }, 'Could not save your choice.');
};

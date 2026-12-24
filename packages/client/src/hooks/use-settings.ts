import { useQuery } from '@tanstack/react-query';

import { apiFetch } from '../lib/api';
import { useSave } from './use-save';

export type Settings = { emailsOn: boolean };

export const useSettings = () =>
  useQuery({
    queryKey: ['settings'],
    queryFn: () => apiFetch<Settings>('/api/settings'),
  });

export const useSaveSettings = () =>
  useSave(
    (settings: Settings) =>
      apiFetch<Settings>('/api/settings', {
        method: 'PATCH',
        body: JSON.stringify(settings),
      }),
    'Could not save your choice.',
  );

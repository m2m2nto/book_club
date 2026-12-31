import type { Language, SuggestionStatus } from '@book-club/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';

import { apiFetch } from '../lib/api';
import type { Text } from '../lib/i18n';
import { useSave } from './use-save';

type Translated = Record<Language, string>;

export type ListedSuggestion = {
  id: number;
  status: SuggestionStatus;
  title: Translated | null;
  summary: Translated | null;
};

export type OwnSuggestion = ListedSuggestion & {
  opening: string;
  declineReason: string | null;
  question: string | null;
};

export type ChatMessage = {
  id: number;
  author: 'member' | 'assistant' | 'admin';
  text: string;
};

export type Suggestion = {
  id: number;
  status: SuggestionStatus;
  declineReason: string | null;
  messages: ChatMessage[];
  summary: {
    type: 'idea' | 'problem';
    title: Translated;
    wanted: string;
    why: string;
    worksWhen: string;
  } | null;
  // Why the assistant did not answer the last message.
  problem: string | null;
};

const listKey = ['suggestions'];
const chatKey = (id: number) => ['suggestion', id];

export const useSuggestions = () =>
  useQuery({
    queryKey: listKey,
    queryFn: () =>
      apiFetch<{
        own: OwnSuggestion[];
        club: ListedSuggestion[];
      }>('/api/suggestions'),
  });

export const useSuggestion = (id: number | null) => {
  const queryClient = useQueryClient();

  return useQuery({
    queryKey: chatKey(id ?? 0),
    queryFn: async () => {
      const saved = await apiFetch<Suggestion>(`/api/suggestions/${id}`);
      // Only the failed request itself says why there is no answer, so keep
      // that until the chat moves on.
      const shown = queryClient.getQueryData<Suggestion>(chatKey(saved.id));
      const isSame = saved.messages.at(-1)?.id === shown?.messages.at(-1)?.id;
      return isSame && shown ? { ...saved, problem: shown.problem } : saved;
    },
    enabled: id !== null,
  });
};

const usePost = <Input>(
  request: (input: Input) => { path: string; body?: object },
  failureTitle: Text,
) => {
  const queryClient = useQueryClient();

  return useSave(async (input: Input) => {
    const { path, body = {} } = request(input);
    const saved = await apiFetch<Suggestion>(`/api/suggestions${path}`, {
      method: 'POST',
      body: JSON.stringify(body),
    });
    // An older copy still on its way must not replace this one.
    await queryClient.cancelQueries({ queryKey: chatKey(saved.id) });
    queryClient.setQueryData(chatKey(saved.id), saved);
    return saved;
  }, failureTitle);
};

export const useSendMessage = (id: number | null) =>
  usePost(
    (text: string) => ({
      path: id === null ? '' : `/${id}/messages`,
      body: { text },
    }),
    'Could not send your message.',
  );

export const useAskAgain = (id: number) =>
  usePost<void>(
    () => ({ path: `/${id}/answer` }),
    'Could not send your message.',
  );

export const useSendSuggestion = (id: number) =>
  usePost<void>(
    () => ({ path: `/${id}/send` }),
    'Could not send your suggestion.',
  );

export const useDeleteDraft = (id: number) =>
  useSave(
    () =>
      apiFetch<{ success: boolean }>(`/api/suggestions/${id}`, {
        method: 'DELETE',
      }),
    'Could not delete the draft.',
  );

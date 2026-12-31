import type { Language, SuggestionStatus } from '@book-club/shared';
import { useQuery } from '@tanstack/react-query';

import { ApiError, apiFetch } from '../lib/api';
import { t, type Text } from '../lib/i18n';
import { useSave } from './use-save';
import type { ChatMessage } from './use-suggestions';

type Translated = Record<Language, string>;

export type SentSuggestion = {
  id: number;
  status: Exclude<SuggestionStatus, 'draft'>;
  type: 'idea' | 'problem' | null;
  author: string;
  sentAt: string;
  title: Translated | null;
  opening: string;
};

export type Review = SentSuggestion & {
  summary: Translated | null;
  // What the public issue says, or will say.
  text: string | null;
  declineReason: string | null;
  issueNumber: number | null;
  issueUrl: string | null;
  messages: ChatMessage[];
};

export type PublicText = {
  title: Translated;
  summary: Translated;
  text: string;
};

const url = '/api/admin/suggestions';

export const useSentSuggestions = (enabled = true) =>
  useQuery({
    queryKey: ['review'],
    queryFn: () => apiFetch<SentSuggestion[]>(url),
    enabled,
  });

export const useReview = (id: number) =>
  useQuery({
    queryKey: ['review', id],
    queryFn: () => apiFetch<Review>(`${url}/${id}`),
  });

const usePost = <Input extends object>(path: string, failureTitle: Text) =>
  useSave(
    (input: Input) =>
      apiFetch<Review>(`${url}/${path}`, {
        method: 'POST',
        body: JSON.stringify(input),
      }),
    failureTitle,
  );

export const useAskMember = (id: number) =>
  usePost<{ text: string }>(`${id}/question`, 'Could not send your question.');

export const useDecline = (id: number) =>
  usePost<{ reason: string }>(
    `${id}/decline`,
    'Could not decline the suggestion.',
  );

export const useApprove = (id: number) =>
  useSave(async (text: PublicText) => {
    const approve = (allowNames: boolean) =>
      apiFetch<Review>(`${url}/${id}/approve`, {
        method: 'POST',
        body: JSON.stringify({ ...text, allowNames }),
      });
    try {
      return await approve(false);
    } catch (error) {
      if (
        error instanceof ApiError &&
        error.code === 'NAMES_FOUND' &&
        window.confirm(`${error.message} ${t('Publish it anyway?')}`)
      ) {
        return approve(true);
      }
      throw error;
    }
  }, 'Could not approve the suggestion.');

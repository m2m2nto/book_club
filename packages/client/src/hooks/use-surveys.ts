import { useQuery } from '@tanstack/react-query';

import { apiFetch } from '../lib/api';
import type { BookDetails } from './use-books';
import { useSave } from './use-save';

export type SessionStatus =
  | 'suggesting'
  | 'open'
  | 'tie-break-required'
  | 'closed';

export type SessionOption = {
  id: number;
  bookId: number;
  title: string;
  author: string;
  coverUrl: string | null;
  description: string | null;
  suggestedByUserId: number | null;
  chosen: boolean;
  score: number | null;
};

export type Vote = { optionId: number; points: number };

export type YearlySession = {
  id: number;
  title: string;
  status: SessionStatus;
  closesAt: string;
  maxVotes: number;
  winnerCount: number;
  voterCount: number;
  myVotes: Vote[];
  options: SessionOption[];
  tieBreak: { seats: number; bookIds: number[] } | null;
};

const path = '/api/book-surveys';
const send = (url: string, method: string, body?: unknown) =>
  apiFetch<YearlySession>(url, {
    method,
    ...(body ? { body: JSON.stringify(body) } : {}),
  });

export const useSessions = () =>
  useQuery({
    queryKey: ['sessions'],
    queryFn: () => apiFetch<YearlySession[]>(path),
  });

export const useSession = (id: number) =>
  useQuery({
    queryKey: ['sessions', id],
    queryFn: () => apiFetch<YearlySession>(`${path}/${id}`),
  });

export const useStartSession = () =>
  useSave(
    (body: {
      title: string;
      closesAt: string;
      bookIds: number[];
      notify: boolean;
    }) => send(path, 'POST', body),
    'Could not start the session.',
  );

export const useSuggestBook = (id: number) =>
  useSave(
    (book: BookDetails) => send(`${path}/${id}/suggestions`, 'POST', book),
    'Could not add your suggestion.',
  );

export const useRemoveSuggestion = (id: number) =>
  useSave(
    (optionId: number) =>
      send(`${path}/${id}/suggestions/${optionId}`, 'DELETE'),
    'Could not remove the suggestion.',
  );

export const useOpenVoting = (id: number) =>
  useSave(
    (body: { closesAt: string; notify: boolean }) =>
      send(`${path}/${id}/open-voting`, 'PATCH', body),
    'Could not open voting.',
  );

export const useVote = (id: number) =>
  useSave(
    (votes: Vote[]) => send(`${path}/${id}/vote`, 'POST', { votes }),
    'Could not save your points.',
  );

export const useCloseVoting = (id: number) =>
  useSave(
    (notify: boolean) => send(`${path}/${id}/close`, 'PATCH', { notify }),
    'Could not close voting.',
  );

export const useSettleTie = (id: number) =>
  useSave(
    (body: { bookIds: number[]; notify: boolean }) =>
      send(`${path}/${id}/resolve-tie`, 'PATCH', body),
    'Could not save the list.',
  );

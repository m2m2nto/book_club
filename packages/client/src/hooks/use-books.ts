import type { BookStatus } from '@book-club/shared';
import { useQuery } from '@tanstack/react-query';

import { apiFetch } from '../lib/api';
import { useSave } from './use-save';

export type BookDetails = {
  title: string;
  author: string;
  coverUrl: string;
  description: string;
  openLibraryId: string;
};

// Edited by admins once the book exists.
export type BookFacts = {
  publishedYear: number | null;
  pages: number | null;
  plannedMonth: string | null;
  proposer: string | null;
};

export type BookInput = BookDetails & { status: BookStatus; dateRead: string };

export type BookUpdate = BookInput &
  Omit<BookFacts, 'proposer'> & { proposer: string };

export type Book = {
  id: number;
  title: string;
  author: string;
  coverUrl: string | null;
  description: string | null;
  openLibraryId: string | null;
  status: BookStatus;
  dateRead: string | null;
} & BookFacts;

export type SearchResult = {
  openLibraryId: string | null;
  title: string;
  author: string;
  coverUrl: string | null;
  description: string | null;
};

export const useBooks = () =>
  useQuery({
    queryKey: ['books'],
    queryFn: () => apiFetch<Book[]>('/api/books'),
  });

export const useBook = (id: number) =>
  useQuery({
    queryKey: ['books', id],
    queryFn: () => apiFetch<Book>(`/api/books/${id}`),
  });

export const useSearchBooks = (query: string) =>
  useQuery({
    queryKey: ['book-search', query],
    queryFn: () =>
      apiFetch<SearchResult[]>(
        `/api/books/search?q=${encodeURIComponent(query)}`,
      ),
    enabled: query.trim().length >= 3,
    staleTime: Infinity,
    retry: false,
  });

export const useCreateBook = () =>
  useSave(
    (book: BookInput) =>
      apiFetch<Book>('/api/books', {
        method: 'POST',
        body: JSON.stringify(book),
      }),
    'Could not add the book.',
  );

export const useUpdateBook = (id: number) =>
  useSave(
    (book: BookUpdate) =>
      apiFetch<Book>(`/api/books/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(book),
      }),
    'Could not save the book.',
  );

export const useDeleteBook = (id: number) =>
  useSave(
    () => apiFetch(`/api/books/${id}`, { method: 'DELETE' }),
    'Could not delete the book.',
  );

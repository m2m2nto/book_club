import { useQuery } from '@tanstack/react-query';

import type { BookSummary } from '../components/book-cover';
import { apiFetch } from '../lib/api';
import { useSave } from './use-save';

export type Member = { id: number; name: string };

export type Order = {
  id: number;
  title: string;
  closesAt: string;
  createdByUserId: number;
  coordinator: Member;
};

export type OrderBook = BookSummary & { id: number; members: Member[] };

export type OrderDetail = Order & { answered: boolean; books: OrderBook[] };

const path = '/api/orders';
const json = (method: string, body: unknown) => ({
  method,
  body: JSON.stringify(body),
});

export const useOrders = () =>
  useQuery({
    queryKey: ['orders'],
    queryFn: () => apiFetch<Order[]>(path),
  });

export const useOrder = (id: number) =>
  useQuery({
    queryKey: ['orders', id],
    queryFn: () => apiFetch<OrderDetail>(`${path}/${id}`),
  });

export const useOrderMembers = () =>
  useQuery({
    queryKey: ['orders', 'members'],
    queryFn: () => apiFetch<Member[]>(`${path}/members`),
  });

export const useStartOrder = () =>
  useSave(
    (order: {
      title: string;
      closesAt: string;
      coordinatorUserId: number;
      books: BookSummary[];
    }) => apiFetch<OrderDetail>(path, json('POST', order)),
    'Could not start the order.',
  );

export const useUpdateOrder = (id: number) =>
  useSave(
    (changes: { closesAt?: string; coordinatorUserId?: number }) =>
      apiFetch<OrderDetail>(`${path}/${id}`, json('PATCH', changes)),
    'Could not save the order.',
  );

export const useDeleteOrder = (id: number) =>
  useSave(
    () => apiFetch(`${path}/${id}`, { method: 'DELETE' }),
    'Could not delete the order.',
  );

export const useChooseBooks = (id: number) =>
  useSave(
    (bookIds: number[]) =>
      apiFetch<OrderDetail>(`${path}/${id}/choices`, json('PUT', { bookIds })),
    'Could not save your choice.',
  );

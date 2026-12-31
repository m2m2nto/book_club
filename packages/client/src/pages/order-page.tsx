import { orderStarted } from '@book-club/shared';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { BookSummaryLine } from '../components/book-row';
import { CopyMessage } from '../components/copy-message';
import { OrderFields } from '../components/order-fields';
import { Page, PageStatus } from '../components/page';
import { Button } from '../components/ui/button';
import { useToast } from '../components/ui/toast-provider';
import { useAuth } from '../hooks/use-auth';
import {
  useChooseBooks,
  useDeleteOrder,
  useOrder,
  useOrderMembers,
  useUpdateOrder,
  type OrderBook,
  type OrderDetail,
} from '../hooks/use-orders';
import { dayOf, endOfDay, formatDeadline, isPast, today } from '../lib/format';
import { getLanguage, t } from '../lib/i18n';
import { sameItems } from '../lib/utils';

const ChangeOrder = ({ order }: { order: OrderDetail }) => {
  const navigate = useNavigate();
  const { showToast } = useToast();
  const updateOrder = useUpdateOrder(order.id);
  const deleteOrder = useDeleteOrder(order.id);
  const members = useOrderMembers().data ?? [];
  const savedDay = dayOf(order.closesAt);
  const [lastDay, setLastDay] = useState(savedDay);
  const [coordinatorId, setCoordinatorId] = useState(order.coordinator.id);
  const isSaved =
    lastDay === savedDay && coordinatorId === order.coordinator.id;

  return (
    <form
      className="surface-tint space-y-4 p-5"
      onSubmit={(event) => {
        event.preventDefault();
        updateOrder.mutate(
          {
            // Only what changed: a deadline that has passed is refused.
            ...(lastDay === savedDay ? {} : { closesAt: endOfDay(lastDay) }),
            ...(coordinatorId === order.coordinator.id
              ? {}
              : { coordinatorUserId: coordinatorId }),
          },
          {
            onSuccess: () =>
              showToast({ title: t('Saved the order.'), variant: 'success' }),
          },
        );
      }}
    >
      <h2 className="font-bold">{t('Change this order')}</h2>
      {isPast(order.closesAt) ? null : (
        <div className="flex flex-wrap gap-2">
          <CopyMessage
            text={
              orderStarted(order, window.location.origin, getLanguage()).text
            }
          />
        </div>
      )}
      <OrderFields
        coordinatorId={coordinatorId}
        earliest={savedDay < today() ? savedDay : today()}
        lastDay={lastDay}
        // A coordinator who left the club is still shown until replaced.
        members={
          members.some(({ id }) => id === order.coordinator.id)
            ? members
            : [order.coordinator, ...members]
        }
        onChange={(change) => {
          if (change.lastDay !== undefined) setLastDay(change.lastDay);
          if (change.coordinatorId) setCoordinatorId(change.coordinatorId);
        }}
      />
      <div className="flex flex-wrap gap-2">
        <Button disabled={isSaved || updateOrder.isPending} type="submit">
          {t('Save')}
        </Button>
        <Button
          disabled={deleteOrder.isPending}
          onClick={() => {
            if (
              !window.confirm(
                t('Delete “{title}” and everyone’s choices?', {
                  title: order.title,
                }),
              )
            )
              return;
            deleteOrder.mutate(undefined, {
              onSuccess: () => navigate('/books'),
            });
          }}
          type="button"
          variant="ghost"
        >
          {t('Delete the order')}
        </Button>
      </div>
    </form>
  );
};

const WhoWants = ({ book }: { book: OrderBook }) => (
  <span className="mt-1 block text-sm [overflow-wrap:anywhere]">
    {book.members.length ? (
      <>
        <span className="block font-semibold">
          {t('Copies: {count}', { count: book.members.length })}
        </span>
        {book.members.map(({ name }) => name).join(', ')}
      </>
    ) : (
      t('Nobody yet')
    )}
  </span>
);

export const OrderPage = () => {
  const orderId = Number(useParams().id);
  const { data: order, error } = useOrder(orderId);
  const { data: user } = useAuth();
  const { showToast } = useToast();
  const chooseBooks = useChooseBooks(orderId);
  // Null until something is ticked, so earlier choices are kept.
  const [changed, setChanged] = useState<number[] | null>(null);
  if (!order || !user) return <PageStatus error={error} />;

  const isOver = isPast(order.closesAt);
  const saved = order.books
    .filter((book) => book.members.some(({ id }) => id === user.id))
    .map((book) => book.id);
  const selected = changed ?? saved;
  const isSaved = order.answered && sameItems(selected, saved);
  const wantsNothing = order.answered && !saved.length;
  const values = {
    date: formatDeadline(order.closesAt),
    name: order.coordinator.name,
  };
  const save = (bookIds: number[]) =>
    chooseBooks.mutate(bookIds, {
      onSuccess: () => {
        // Keeps the ticks in place until the saved order is loaded.
        setChanged(bookIds);
        showToast({ title: t('Saved your choice.'), variant: 'success' });
      },
    });

  return (
    <Page
      intro={
        isOver
          ? t('Choices closed on {date}. {name} places the order.', values)
          : t(
              'Tick the books you want until {date}, one copy each. {name} places the order.',
              values,
            )
      }
      title={order.title}
      tone={isOver ? 'sky' : 'sun'}
    >
      <ul className="divide-y divide-[color:var(--color-border-soft)]">
        {order.books.map((book) => {
          const line = (
            <BookSummaryLine book={book} note={<WhoWants book={book} />} />
          );
          return (
            <li key={book.id}>
              {isOver ? (
                <div className="flex py-3">{line}</div>
              ) : (
                <label className="flex items-center gap-3 py-3">
                  <input
                    checked={selected.includes(book.id)}
                    className="h-5 w-5 flex-none"
                    disabled={chooseBooks.isPending}
                    onChange={(event) =>
                      setChanged(
                        event.target.checked
                          ? [...selected, book.id]
                          : selected.filter((id) => id !== book.id),
                      )
                    }
                    type="checkbox"
                  />
                  {line}
                </label>
              )}
            </li>
          );
        })}
      </ul>
      {isOver ? null : (
        <div className="space-y-3">
          {wantsNothing && isSaved ? (
            <p>{t('You said you want nothing from this order.')}</p>
          ) : null}
          <div className="flex flex-wrap gap-2">
            <Button
              disabled={isSaved || !selected.length || chooseBooks.isPending}
              onClick={() => save(selected)}
              type="button"
            >
              {chooseBooks.isPending
                ? t('Saving…')
                : isSaved && selected.length
                  ? t('Your choice is saved')
                  : t('Save my choice')}
            </Button>
            {wantsNothing ? null : (
              <Button
                disabled={chooseBooks.isPending}
                onClick={() => save([])}
                type="button"
                variant="secondary"
              >
                {t('Nothing for me')}
              </Button>
            )}
          </div>
        </div>
      )}
      {user.role === 'admin' || order.createdByUserId === user.id ? (
        <ChangeOrder key={order.id} order={order} />
      ) : null}
    </Page>
  );
};

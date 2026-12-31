import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import type { BookSummary } from '../components/book-cover';
import { BookForm } from '../components/book-form';
import { BookSummaryLine } from '../components/book-row';
import { OrderFields } from '../components/order-fields';
import { Page, PageStatus, Section } from '../components/page';
import { Button } from '../components/ui/button';
import { useAuth } from '../hooks/use-auth';
import { useBooks } from '../hooks/use-books';
import { useOrderMembers, useStartOrder } from '../hooks/use-orders';
import { endOfDay } from '../lib/format';
import { t } from '../lib/i18n';

const keyOf = ({ title, author }: BookSummary) =>
  JSON.stringify([title.trim().toLowerCase(), author.trim().toLowerCase()]);

const Checklist = ({
  books,
  selected,
  onChange,
}: {
  books: BookSummary[];
  selected: string[];
  onChange: (selected: string[]) => void;
}) => (
  <div className="divide-y divide-[color:var(--color-border-soft)]">
    {books.map((book) => {
      const key = keyOf(book);
      return (
        <label className="flex items-center gap-3 py-2" key={key}>
          <input
            checked={selected.includes(key)}
            className="h-5 w-5 flex-none"
            onChange={(event) =>
              onChange(
                event.target.checked
                  ? [...selected, key]
                  : selected.filter((item) => item !== key),
              )
            }
            type="checkbox"
          />
          <BookSummaryLine book={book} />
        </label>
      );
    })}
  </div>
);

export const StartOrderPage = () => {
  const navigate = useNavigate();
  const { data: user } = useAuth();
  const books = useBooks();
  const members = useOrderMembers();
  const startOrder = useStartOrder();
  const [added, setAdded] = useState<BookSummary[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [isAdding, setIsAdding] = useState(false);
  const [title, setTitle] = useState('');
  const [lastDay, setLastDay] = useState('');
  const [coordinatorId, setCoordinatorId] = useState<number | null>(null);
  if (!books.data || !members.data || !user) {
    return <PageStatus error={books.error ?? members.error} />;
  }

  // The club's list can hold the same book twice, but an order cannot.
  const listed = new Map<string, BookSummary>();
  const listOnce = (items: BookSummary[]) =>
    items.filter((book) => {
      const key = keyOf(book);
      if (listed.has(key)) return false;
      listed.set(key, book);
      return true;
    });
  const readingList = listOnce(
    books.data.filter(
      ({ status }) => status === 'reading' || status === 'pipeline',
    ),
  );
  const read = listOnce(books.data.filter(({ status }) => status === 'read'));
  const others = listOnce(added);
  const checklist = { selected, onChange: setSelected };

  return (
    <Page
      intro={t(
        'Choose the books. Members then say which ones they want, one copy each.',
      )}
      title={t('Start an order')}
    >
      <Section title={t('Books')}>
        <Checklist books={[...others, ...readingList]} {...checklist} />
        {read.length ? (
          <details>
            <summary className="text-link cursor-pointer">
              {t('Books already read')}
            </summary>
            <Checklist books={read} {...checklist} />
          </details>
        ) : null}
        {isAdding ? (
          <BookForm
            isSaving={false}
            onSubmit={({ title, author, coverUrl }) => {
              const book = {
                title: title.trim(),
                author: author.trim(),
                coverUrl,
              };
              const key = keyOf(book);
              if (!listed.has(key)) setAdded([...added, book]);
              if (!selected.includes(key)) setSelected([...selected, key]);
              setIsAdding(false);
            }}
            submitLabel={t('Add book')}
          />
        ) : (
          <Button
            onClick={() => setIsAdding(true)}
            type="button"
            variant="secondary"
          >
            {t('Add another book')}
          </Button>
        )}
      </Section>

      <form
        className="surface-base space-y-4 p-5"
        onSubmit={(event) => {
          event.preventDefault();
          startOrder.mutate(
            {
              title,
              closesAt: endOfDay(lastDay),
              coordinatorUserId: coordinatorId ?? user.id,
              books: selected.map((key) => {
                const { title, author, coverUrl } = listed.get(key)!;
                return { title, author, coverUrl };
              }),
            },
            { onSuccess: (order) => navigate(`/orders/${order.id}`) },
          );
        }}
      >
        <label className="field-shell">
          {t('Name')}
          <input
            className="field-input"
            maxLength={200}
            onChange={(event) => setTitle(event.target.value)}
            required
            value={title}
          />
        </label>
        <OrderFields
          coordinatorId={coordinatorId ?? user.id}
          lastDay={lastDay}
          members={members.data}
          onChange={(change) => {
            if (change.lastDay !== undefined) setLastDay(change.lastDay);
            if (change.coordinatorId) setCoordinatorId(change.coordinatorId);
          }}
        />
        <p className="text-sm">
          {selected.length
            ? t('Books chosen: {count}', { count: selected.length })
            : t('Choose at least one book above.')}
        </p>
        <Button
          disabled={!selected.length || startOrder.isPending}
          type="submit"
        >
          {t('Start the order')}
        </Button>
      </form>
    </Page>
  );
};

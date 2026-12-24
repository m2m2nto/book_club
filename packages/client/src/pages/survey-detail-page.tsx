import {
  booksChosen,
  suggestionsOpened,
  votingOpened,
} from '@book-club/shared';
import { useState } from 'react';
import { useParams } from 'react-router-dom';

import { BookCover } from '../components/book-cover';
import { BookForm } from '../components/book-form';
import { BookRow, BookSummaryLine } from '../components/book-row';
import { CopyLink } from '../components/copy-link';
import { CopyMessage } from '../components/copy-message';
import { NotifyCheckbox } from '../components/notify-checkbox';
import { Page, PageStatus, Section } from '../components/page';
import { Button } from '../components/ui/button';
import { useToast } from '../components/ui/toast-provider';
import { useAuth, type CurrentUser } from '../hooks/use-auth';
import {
  useCloseVoting,
  useOpenVoting,
  useRemoveSuggestion,
  useSession,
  useSettleTie,
  useSuggestBook,
  useVote,
  type SessionOption,
  type Vote,
  type YearlySession,
} from '../hooks/use-surveys';
import { endOfDay, formatDeadline, isPast, today } from '../lib/format';
import { getLanguage, t } from '../lib/i18n';
import { cn } from '../lib/utils';

type StageProps = { session: YearlySession; user: CurrentUser };

const listClass = 'divide-y divide-[color:var(--color-border-soft)]';
const pointsLabel = (count: number | null) =>
  !count
    ? t('0 points')
    : count === 1
      ? t('1 point')
      : t('{count} points', { count });

const Suggesting = ({ session, user }: StageProps) => {
  const { showToast } = useToast();
  const suggestBook = useSuggestBook(session.id);
  const removeSuggestion = useRemoveSuggestion(session.id);
  const isAdmin = user.role === 'admin';
  const isOver = isPast(session.closesAt);

  return (
    <Page
      intro={
        isOver
          ? t('Suggestions are closed. Voting will open soon.')
          : t(
              'Suggest books until {date}. Then everyone gives points to {count} of them.',
              {
                date: formatDeadline(session.closesAt),
                count: session.maxVotes,
              },
            )
      }
      title={session.title}
      tone="sun"
    >
      {isAdmin ? <OpenVoting session={session} /> : null}
      {!isOver || isAdmin ? (
        <Section title={t('Suggest a book')}>
          <BookForm
            isSaving={suggestBook.isPending}
            // A new suggestion starts the form again.
            key={session.options.length}
            onSubmit={(book) =>
              suggestBook.mutate(book, {
                onSuccess: () =>
                  showToast({
                    title: t('Suggested “{title}”.', { title: book.title }),
                    variant: 'success',
                  }),
              })
            }
            submitLabel={t('Suggest this book')}
          />
        </Section>
      ) : null}
      <Section
        title={t('Suggestions so far ({count})', {
          count: session.options.length,
        })}
      >
        {session.options.length ? (
          <ul className={listClass}>
            {session.options.map((option) => (
              <BookRow
                aside={
                  isAdmin || option.suggestedByUserId === user.id ? (
                    <Button
                      aria-label={t('Remove {title}', { title: option.title })}
                      onClick={() => removeSuggestion.mutate(option.id)}
                      type="button"
                      variant="ghost"
                    >
                      {t('Remove')}
                    </Button>
                  ) : null
                }
                book={option}
                bookId={option.bookId}
                key={option.id}
              />
            ))}
          </ul>
        ) : (
          <p>{t('No suggestions yet. Be the first.')}</p>
        )}
      </Section>
    </Page>
  );
};

const OpenVoting = ({ session }: { session: YearlySession }) => {
  const openVoting = useOpenVoting(session.id);
  const [lastDay, setLastDay] = useState('');
  const [notify, setNotify] = useState(true);

  return (
    <form
      className="surface-tint space-y-4 p-5"
      onSubmit={(event) => {
        event.preventDefault();
        openVoting.mutate({ closesAt: endOfDay(lastDay), notify });
      }}
    >
      <h2 className="font-bold">{t('For organizers')}</h2>
      <div className="flex flex-wrap gap-2">
        <CopyLink />
        <CopyMessage
          text={
            suggestionsOpened(session, window.location.origin, getLanguage())
              .text
          }
        />
      </div>
      <label className="field-shell">
        {t('Last day to vote')}
        <input
          className="field-input"
          min={today()}
          onChange={(event) => setLastDay(event.target.value)}
          required
          type="date"
          value={lastDay}
        />
      </label>
      <p className="text-sm">
        {t('Opening the vote closes suggestions.')}{' '}
        {session.options.length <= session.winnerCount
          ? t('With {count} suggestions or fewer, every book makes the list.', {
              count: session.winnerCount,
            })
          : t('The {count} books with the most points make the list.', {
              count: session.winnerCount,
            })}
      </p>
      <NotifyCheckbox checked={notify} onChange={setNotify} />
      <Button
        disabled={!session.options.length || openVoting.isPending}
        type="submit"
      >
        {t('Open voting')}
      </Button>
    </form>
  );
};

const Voting = ({ session, user }: StageProps) => {
  const { showToast } = useToast();
  const vote = useVote(session.id);
  const closeVoting = useCloseVoting(session.id);
  const [notify, setNotify] = useState(true);
  // Null until something is changed, so saved points stay in view.
  const [changed, setChanged] = useState<Vote[] | null>(null);
  const given = changed ?? session.myVotes;
  const pointsFor = (optionId: number) =>
    given.find((item) => item.optionId === optionId)?.points ?? 0;
  const isSaved =
    given.length === session.myVotes.length &&
    session.myVotes.every((item) => pointsFor(item.optionId) === item.points);
  // Highest first: 5, 4, 3, 2, 1.
  const pointValues = Array.from(
    { length: session.maxVotes },
    (_, index) => session.maxVotes - index,
  );
  // Each number is used once, so giving it to a book takes it from another.
  const givePoints = (optionId: number, points: number) =>
    setChanged([
      ...given.filter(
        (item) => item.optionId !== optionId && item.points !== points,
      ),
      ...(points ? [{ optionId, points }] : []),
    ]);
  const isOver = isPast(session.closesAt);

  return (
    <Page
      intro={
        isOver
          ? t('Voting has ended. The results will be here soon.')
          : t(
              'Choose up to {count} books until {date}. Give {count} points to your favourite, then {next}, down to 1. Use each number once. You can change your points until then.',
              {
                count: session.maxVotes,
                next: session.maxVotes - 1,
                date: formatDeadline(session.closesAt),
              },
            )
      }
      title={session.title}
      tone="sun"
    >
      {user.role === 'admin' ? (
        <div className="surface-tint space-y-4 p-5">
          <h2 className="font-bold">{t('For organizers')}</h2>
          <p className="text-sm">
            {session.voterCount === 1
              ? t('1 member has voted.')
              : t('{count} members have voted.', {
                  count: session.voterCount,
                })}{' '}
            {t('Results stay hidden until you close the vote.')}
          </p>
          <div className="flex flex-wrap gap-2">
            <CopyLink />
            <CopyMessage
              text={
                votingOpened(session, window.location.origin, getLanguage())
                  .text
              }
            />
          </div>
          <NotifyCheckbox
            checked={notify}
            label={t('Email members the result')}
            onChange={setNotify}
          />
          <Button
            disabled={closeVoting.isPending}
            onClick={() => {
              if (window.confirm(t('Close the vote? It cannot be reopened.'))) {
                closeVoting.mutate(notify);
              }
            }}
            type="button"
            variant="secondary"
          >
            {t('Close voting')}
          </Button>
        </div>
      ) : null}
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {session.options.map((option) => {
          const points = pointsFor(option.id);
          return (
            // An open description needs the full width to be readable.
            <li
              className="min-w-0 has-[details[open]]:col-span-full"
              key={option.id}
            >
              <div
                className={cn(
                  'choice flex-col justify-start gap-2 border-transparent px-2 pb-3 pt-4 text-center',
                  points
                    ? 'choice--on'
                    : 'bg-[color:var(--color-canvas-subtle)]',
                )}
              >
                <BookCover book={option} className="w-28" />
                <span className="max-w-full font-bold leading-tight [overflow-wrap:anywhere]">
                  {option.title}
                  <span className="mt-0.5 block text-sm font-normal">
                    {option.author}
                  </span>
                </span>
                {option.suggestedByUserId === user.id ? (
                  <span className="mt-auto py-2 text-sm">
                    {t('Your suggestion')}
                  </span>
                ) : (
                  <select
                    aria-label={t('Points for {title}', {
                      title: option.title,
                    })}
                    className="field-input mt-auto"
                    disabled={isOver}
                    onChange={(event) =>
                      givePoints(option.id, Number(event.target.value))
                    }
                    value={points}
                  >
                    <option value={0}>{t('No points')}</option>
                    {pointValues.map((value) => {
                      const holder = session.options.find(
                        (other) =>
                          other.id !== option.id &&
                          pointsFor(other.id) === value,
                      );
                      return (
                        <option key={value} value={value}>
                          {holder
                            ? t('{points} (now on {title})', {
                                points: pointsLabel(value),
                                title: holder.title,
                              })
                            : pointsLabel(value)}
                        </option>
                      );
                    })}
                  </select>
                )}
              </div>
              {option.description ? (
                <details className="px-2 py-2 text-sm">
                  <summary className="cursor-pointer py-1">
                    {t('About this book')}
                  </summary>
                  <p className="mt-1 text-base">{option.description}</p>
                </details>
              ) : null}
            </li>
          );
        })}
      </ul>
      {isOver ? null : (
        <div className="field field--pink sticky bottom-[var(--menu-height)] flex items-center justify-between gap-3 py-3 sm:bottom-4 sm:py-3">
          <p aria-live="polite" className="text-lg font-bold">
            {isSaved && given.length
              ? t('Your points are saved')
              : t('{chosen} of {count} books chosen', {
                  chosen: given.length,
                  count: session.maxVotes,
                })}
          </p>
          <Button
            disabled={isSaved || !given.length || vote.isPending}
            onClick={() =>
              vote.mutate(given, {
                onSuccess: () =>
                  showToast({
                    title: t('Saved your points.'),
                    variant: 'success',
                  }),
              })
            }
            type="button"
          >
            {vote.isPending ? t('Saving…') : t('Save my points')}
          </Button>
        </div>
      )}
    </Page>
  );
};

const SettleTie = ({ session, user }: StageProps) => {
  const settleTie = useSettleTie(session.id);
  const [picked, setPicked] = useState<number[]>([]);
  const [notify, setNotify] = useState(true);
  const seats = session.tieBreak?.seats ?? 0;
  const tied = session.tieBreak?.bookIds ?? [];

  if (user.role !== 'admin') {
    return (
      <Page
        intro={t(
          'Voting has ended with a tie for the last places. The organizer is completing the list.',
        )}
        title={session.title}
      />
    );
  }

  return (
    <Page
      intro={
        seats === 1
          ? t(
              'These books tied for the last place. Choose 1 to complete the list.',
            )
          : t(
              'These books tied for the last {count} places. Choose {count} to complete the list.',
              { count: seats },
            )
      }
      title={session.title}
      tone="sun"
    >
      <ul className="space-y-2">
        {session.options
          .filter((option) => tied.includes(option.bookId))
          .map((option) => {
            const isPicked = picked.includes(option.bookId);
            return (
              <li key={option.id}>
                <button
                  aria-pressed={isPicked}
                  className={cn('choice', { 'choice--on': isPicked })}
                  disabled={picked.length >= seats && !isPicked}
                  onClick={() =>
                    setPicked(
                      isPicked
                        ? picked.filter((id) => id !== option.bookId)
                        : [...picked, option.bookId],
                    )
                  }
                  type="button"
                >
                  <BookSummaryLine book={option} />
                  <span className="flex-none text-sm">
                    {pointsLabel(option.score)}
                  </span>
                </button>
              </li>
            );
          })}
      </ul>
      <NotifyCheckbox
        checked={notify}
        label={t('Email members the result')}
        onChange={setNotify}
      />
      <Button
        disabled={picked.length !== seats || settleTie.isPending}
        onClick={() => settleTie.mutate({ bookIds: picked, notify })}
        type="button"
      >
        {t('Complete the list ({picked} of {count})', {
          picked: picked.length,
          count: seats,
        })}
      </Button>
    </Page>
  );
};

const Results = ({ session, user }: StageProps) => {
  const renderList = (options: SessionOption[]) => (
    <ul className={listClass}>
      {options.map((option) => (
        <BookRow
          aside={<span className="text-sm">{pointsLabel(option.score)}</span>}
          book={option}
          bookId={option.bookId}
          key={option.id}
        />
      ))}
    </ul>
  );
  const others = session.options.filter((option) => !option.chosen);

  return (
    <Page
      intro={t('Voting has ended. Here is the result.')}
      title={session.title}
    >
      {user.role === 'admin' ? (
        <CopyMessage
          text={
            booksChosen(session, window.location.origin, getLanguage()).text
          }
        />
      ) : null}
      <Section title={t('On the reading list')}>
        {renderList(session.options.filter((option) => option.chosen))}
      </Section>
      {others.length ? (
        <Section title={t('Not chosen this time')}>
          {renderList(others)}
        </Section>
      ) : null}
    </Page>
  );
};

export const SurveyDetailPage = () => {
  const { data: session, error } = useSession(Number(useParams().id));
  const { data: user } = useAuth();
  if (!session || !user) return <PageStatus error={error} />;

  if (session.status === 'suggesting') {
    return <Suggesting session={session} user={user} />;
  }
  if (session.status === 'open') {
    return <Voting session={session} user={user} />;
  }
  if (session.status === 'tie-break-required') {
    return <SettleTie session={session} user={user} />;
  }
  return <Results session={session} user={user} />;
};

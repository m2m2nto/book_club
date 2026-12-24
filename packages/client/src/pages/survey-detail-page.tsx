import { useState } from 'react';
import { Check } from 'lucide-react';
import { useParams } from 'react-router-dom';

import { BookCover } from '../components/book-cover';
import { BookForm } from '../components/book-form';
import { BookRow, BookSummaryLine } from '../components/book-row';
import { CopyLink } from '../components/copy-link';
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
  type YearlySession,
} from '../hooks/use-surveys';
import { endOfDay, formatDeadline, isPast, today } from '../lib/format';
import { cn, sameItems } from '../lib/utils';

type StageProps = { session: YearlySession; user: CurrentUser };

const listClass = 'divide-y divide-[color:var(--color-border-soft)]';
const votes = (count: number | null) =>
  count === 1 ? '1 vote' : `${count ?? 0} votes`;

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
          ? 'Suggestions are closed. Voting will open soon.'
          : `Suggest books until ${formatDeadline(session.closesAt)}. Then everyone picks ${session.maxVotes}.`
      }
      title={session.title}
      tone="sun"
    >
      {isAdmin ? <OpenVoting session={session} /> : null}
      {!isOver || isAdmin ? (
        <Section title="Suggest a book">
          <BookForm
            isSaving={suggestBook.isPending}
            // A new suggestion starts the form again.
            key={session.options.length}
            onSubmit={(book) =>
              suggestBook.mutate(book, {
                onSuccess: () =>
                  showToast({
                    title: `Suggested “${book.title}”.`,
                    variant: 'success',
                  }),
              })
            }
            submitLabel="Suggest this book"
          />
        </Section>
      ) : null}
      <Section title={`Suggestions so far (${session.options.length})`}>
        {session.options.length ? (
          <ul className={listClass}>
            {session.options.map((option) => (
              <BookRow
                aside={
                  isAdmin || option.suggestedByUserId === user.id ? (
                    <Button
                      aria-label={`Remove ${option.title}`}
                      onClick={() => removeSuggestion.mutate(option.id)}
                      type="button"
                      variant="ghost"
                    >
                      Remove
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
          <p>No suggestions yet. Be the first.</p>
        )}
      </Section>
    </Page>
  );
};

const OpenVoting = ({ session }: { session: YearlySession }) => {
  const openVoting = useOpenVoting(session.id);
  const [lastDay, setLastDay] = useState('');

  return (
    <form
      className="surface-tint space-y-4 p-5"
      onSubmit={(event) => {
        event.preventDefault();
        openVoting.mutate(endOfDay(lastDay));
      }}
    >
      <h2 className="font-bold">For organizers</h2>
      <CopyLink />
      <label className="field-shell">
        Last day to vote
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
        Opening the vote closes suggestions.
        {session.options.length <= session.winnerCount
          ? ` With ${session.winnerCount} suggestions or fewer, every book makes the list.`
          : ` The ${session.winnerCount} most voted books make the list.`}
      </p>
      <Button
        disabled={!session.options.length || openVoting.isPending}
        type="submit"
      >
        Open voting
      </Button>
    </form>
  );
};

const Voting = ({ session, user }: StageProps) => {
  const { showToast } = useToast();
  const vote = useVote(session.id);
  const closeVoting = useCloseVoting(session.id);
  // Null until something is tapped, so saved picks stay in view.
  const [changed, setChanged] = useState<number[] | null>(null);
  const picks = changed ?? session.myOptionIds;
  const isSaved = sameItems(picks, session.myOptionIds);
  const isFull = picks.length >= session.maxVotes;
  const isOver = isPast(session.closesAt);

  return (
    <Page
      intro={
        isOver
          ? 'Voting has ended. The results will be here soon.'
          : `Pick up to ${session.maxVotes} books until ${formatDeadline(session.closesAt)}. You can change your picks until then.`
      }
      title={session.title}
      tone="sun"
    >
      {user.role === 'admin' ? (
        <div className="surface-tint space-y-4 p-5">
          <h2 className="font-bold">For organizers</h2>
          <p className="text-sm">
            {session.voterCount === 1
              ? '1 member has voted.'
              : `${session.voterCount} members have voted.`}{' '}
            Results stay hidden until you close the vote.
          </p>
          <div className="flex flex-wrap gap-2">
            <CopyLink />
            <Button
              disabled={closeVoting.isPending}
              onClick={() => {
                if (window.confirm('Close the vote? It cannot be reopened.')) {
                  closeVoting.mutate(undefined);
                }
              }}
              type="button"
              variant="secondary"
            >
              Close voting
            </Button>
          </div>
        </div>
      ) : null}
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {session.options.map((option) => {
          const isPicked = picks.includes(option.id);
          return (
            // An open description needs the full width to be readable.
            <li
              className="min-w-0 has-[details[open]]:col-span-full"
              key={option.id}
            >
              <button
                aria-pressed={isPicked}
                className={cn(
                  'choice relative flex-col justify-start gap-2 border-transparent px-2 pb-3 pt-4 text-center',
                  isPicked
                    ? 'choice--on'
                    : 'bg-[color:var(--color-canvas-subtle)]',
                )}
                disabled={isOver || (isFull && !isPicked)}
                onClick={() =>
                  setChanged(
                    isPicked
                      ? picks.filter((id) => id !== option.id)
                      : [...picks, option.id],
                  )
                }
                type="button"
              >
                <BookCover book={option} className="w-28" />
                <span className="max-w-full font-bold leading-tight [overflow-wrap:anywhere]">
                  {option.title}
                  <span className="mt-0.5 block text-sm font-normal">
                    {option.author}
                  </span>
                </span>
                {isPicked ? (
                  <span className="absolute right-2 top-2 flex h-10 w-10 items-center justify-center rounded-full bg-[color:var(--color-field-sun)] text-[color:var(--color-text-primary)]">
                    <Check aria-hidden className="h-6 w-6" strokeWidth={4} />
                  </span>
                ) : null}
              </button>
              {option.description ? (
                <details className="px-2 py-2 text-sm">
                  <summary className="cursor-pointer py-1">
                    About this book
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
            {isSaved && picks.length
              ? 'Your picks are saved'
              : `${picks.length} of ${session.maxVotes} picked`}
          </p>
          <Button
            disabled={isSaved || !picks.length || vote.isPending}
            onClick={() =>
              vote.mutate(picks, {
                onSuccess: () =>
                  showToast({ title: 'Saved your picks.', variant: 'success' }),
              })
            }
            type="button"
          >
            {vote.isPending ? 'Saving…' : 'Save my picks'}
          </Button>
        </div>
      )}
    </Page>
  );
};

const SettleTie = ({ session, user }: StageProps) => {
  const settleTie = useSettleTie(session.id);
  const [picked, setPicked] = useState<number[]>([]);
  const seats = session.tieBreak?.seats ?? 0;
  const tied = session.tieBreak?.bookIds ?? [];

  if (user.role !== 'admin') {
    return (
      <Page
        intro="Voting has ended with a tie for the last places. The organizer is completing the list."
        title={session.title}
      />
    );
  }

  return (
    <Page
      intro={`These books tied for the last ${seats === 1 ? 'place' : `${seats} places`}. Choose ${seats} to complete the list.`}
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
                    {votes(option.score)}
                  </span>
                </button>
              </li>
            );
          })}
      </ul>
      <Button
        disabled={picked.length !== seats || settleTie.isPending}
        onClick={() => settleTie.mutate(picked)}
        type="button"
      >
        Complete the list ({picked.length} of {seats})
      </Button>
    </Page>
  );
};

const Results = ({ session }: { session: YearlySession }) => {
  const renderList = (options: SessionOption[]) => (
    <ul className={listClass}>
      {options.map((option) => (
        <BookRow
          aside={<span className="text-sm">{votes(option.score)}</span>}
          book={option}
          bookId={option.bookId}
          key={option.id}
        />
      ))}
    </ul>
  );
  const others = session.options.filter((option) => !option.chosen);

  return (
    <Page intro="Voting has ended. Here is the result." title={session.title}>
      <Section title="On the reading list">
        {renderList(session.options.filter((option) => option.chosen))}
      </Section>
      {others.length ? (
        <Section title="Not chosen this time">{renderList(others)}</Section>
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
  return <Results session={session} />;
};

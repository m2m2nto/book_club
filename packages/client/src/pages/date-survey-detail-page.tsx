import { datesAsked } from '@book-club/shared';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';

import { BookChecklist } from '../components/book-row';
import { CopyLink } from '../components/copy-link';
import { CopyMessage } from '../components/copy-message';
import { NotifyCheckbox } from '../components/notify-checkbox';
import { Page, PageStatus } from '../components/page';
import { Button } from '../components/ui/button';
import { useToast } from '../components/ui/toast-provider';
import { useAuth } from '../hooks/use-auth';
import { useBooks } from '../hooks/use-books';
import {
  useAnswerDatePoll,
  useConfirmDate,
  useDatePoll,
  type DatePoll,
} from '../hooks/use-meetings';
import { formatDate, formatDeadline, isPast } from '../lib/format';
import { cn, sameItems } from '../lib/utils';

const ConfirmDate = ({ poll }: { poll: DatePoll }) => {
  const navigate = useNavigate();
  const confirmDate = useConfirmDate(poll.id);
  const books = (useBooks().data ?? []).filter(
    (book) => book.status === 'pipeline' || book.id === poll.bookId,
  );
  const [optionId, setOptionId] = useState<number | null>(null);
  const [bookIds, setBookIds] = useState(poll.bookId ? [poll.bookId] : []);
  const [notify, setNotify] = useState(true);

  return (
    <form
      className="surface-tint space-y-5 p-5"
      onSubmit={(event) => {
        event.preventDefault();
        if (optionId === null) return;
        confirmDate.mutate(
          { optionId, bookIds, notify },
          {
            onSuccess: (closed) => navigate(`/meetings/${closed.meetingId}`),
          },
        );
      }}
    >
      <h2 className="font-bold">For organizers</h2>
      <div className="flex flex-wrap gap-2">
        <CopyLink />
        <CopyMessage text={datesAsked(poll, window.location.origin).text} />
      </div>
      <fieldset>
        <legend className="field-shell">Confirm a date</legend>
        {poll.options.map((option) => (
          <label className="flex min-h-11 items-center gap-3" key={option.id}>
            <input
              checked={optionId === option.id}
              className="h-5 w-5"
              name="confirmed-date"
              onChange={() => setOptionId(option.id)}
              required
              type="radio"
            />
            {formatDate(option.proposedDate)} · suits {option.votes}
          </label>
        ))}
      </fieldset>
      <BookChecklist books={books} onChange={setBookIds} selected={bookIds} />
      <NotifyCheckbox checked={notify} onChange={setNotify} />
      <Button disabled={confirmDate.isPending} type="submit">
        Confirm the meeting
      </Button>
    </form>
  );
};

export const DateSurveyDetailPage = () => {
  const pollId = Number(useParams().id);
  const { data: poll, error } = useDatePoll(pollId);
  const { data: user } = useAuth();
  const { showToast } = useToast();
  const answerPoll = useAnswerDatePoll(pollId);
  // Null until something is tapped, so earlier answers are kept.
  const [changed, setChanged] = useState<number[] | null>(null);
  if (!poll || !user) return <PageStatus error={error} />;

  if (poll.status === 'closed') {
    const confirmed = poll.options.find(
      (option) => option.id === poll.confirmedOptionId,
    );
    return (
      <Page
        intro={
          confirmed
            ? `The meeting is on ${formatDate(confirmed.proposedDate)}.`
            : 'This is no longer open.'
        }
        title="The date is set"
      >
        <Link
          className="text-link"
          to={poll.meetingId ? `/meetings/${poll.meetingId}` : '/'}
        >
          See the meeting
        </Link>
      </Page>
    );
  }

  const saved = poll.votes
    .filter((vote) => vote.userId === user.id)
    .map((vote) => vote.dateSurveyOptionId);
  const selected = changed ?? saved;
  const isSaved = sameItems(selected, saved);
  const isOver = isPast(poll.closesAt);

  return (
    <Page
      intro={
        isOver
          ? 'Answers are closed. The organizer will confirm the date soon.'
          : `${poll.time} · ${poll.location}. Choose every date you could come, until ${formatDeadline(poll.closesAt)}.`
      }
      title="Which dates suit you?"
      tone="sun"
    >
      <ul className="space-y-2">
        {poll.options.map((option) => {
          const isSelected = selected.includes(option.id);
          return (
            <li key={option.id}>
              <button
                aria-pressed={isSelected}
                className={cn('choice justify-between', {
                  'choice--on': isSelected,
                })}
                disabled={isOver}
                onClick={() =>
                  setChanged(
                    isSelected
                      ? selected.filter((id) => id !== option.id)
                      : [...selected, option.id],
                  )
                }
                type="button"
              >
                {formatDate(option.proposedDate)}
                <span className="text-sm font-normal">
                  {isSelected ? 'Suits me' : ''}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      {isOver ? null : (
        <Button
          disabled={isSaved || !selected.length || answerPoll.isPending}
          onClick={() =>
            answerPoll.mutate(selected, {
              onSuccess: () =>
                showToast({ title: 'Saved your dates.', variant: 'success' }),
            })
          }
          type="button"
        >
          {answerPoll.isPending
            ? 'Saving…'
            : isSaved && selected.length
              ? 'Your dates are saved'
              : 'Save my dates'}
        </Button>
      )}
      {user.role === 'admin' ? <ConfirmDate poll={poll} /> : null}
    </Page>
  );
};

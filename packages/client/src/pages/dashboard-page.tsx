import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';

import { BookRow } from '../components/book-row';
import { PageStatus, Section } from '../components/page';
import { RsvpButtons } from '../components/rsvp-buttons';
import { useAuth } from '../hooks/use-auth';
import { useDashboard, type DashboardData } from '../hooks/use-dashboard';
import { formatDate, formatDeadline, isPast } from '../lib/format';

type Prompt = { to: string; title: string; detail: string };

// What the club needs from this member now, and answers they can still change.
const getPrompts = ({ session, datePolls }: DashboardData) => {
  const waiting: Prompt[] = [];
  const answered: Prompt[] = [];

  if (session && !isPast(session.closesAt)) {
    const to = `/surveys/${session.id}`;
    const until = `Until ${formatDeadline(session.closesAt)}`;
    if (session.status === 'suggesting') {
      waiting.push({
        to,
        title: `Suggest books for the ${session.title}`,
        detail: until,
      });
    } else if (session.status === 'open') {
      (session.voted ? answered : waiting).push({
        to,
        title: session.voted
          ? 'Change your book picks'
          : `Vote for the ${session.title}`,
        detail: until,
      });
    }
  }
  for (const poll of datePolls) {
    (poll.answered ? answered : waiting).push({
      to: `/date-surveys/${poll.id}`,
      title: poll.answered
        ? 'Change the dates that suit you'
        : 'Which dates suit you for the next meeting?',
      detail: `Until ${formatDeadline(poll.closesAt)}`,
    });
  }
  return { waiting, answered };
};

export const DashboardPage = () => {
  const isAdmin = useAuth().data?.role === 'admin';
  const { data, error } = useDashboard();
  if (!data) return <PageStatus error={error} />;

  const { nextMeeting, laterMeetings, laterBooks } = data;
  const { waiting, answered } = getPrompts(data);

  return (
    <div className="space-y-8">
      {waiting.map((prompt) => (
        <Link
          className="flex items-center justify-between gap-3 rounded-[var(--radius-lg)] bg-[color:var(--color-accent-primary)] px-5 py-4 text-white hover:bg-[color:var(--color-accent-primary-hover)]"
          key={prompt.to}
          to={prompt.to}
        >
          <span>
            <span className="block font-semibold">{prompt.title}</span>
            <span className="block text-sm">{prompt.detail}</span>
          </span>
          <ArrowRight aria-hidden className="h-5 w-5 flex-none" />
        </Link>
      ))}

      {nextMeeting ? (
        <section className="surface-base space-y-5 p-5 sm:p-6">
          <div>
            <p className="text-sm font-semibold">Next meeting</p>
            <h1 className="page-title mt-1">{formatDate(nextMeeting.date)}</h1>
            <p className="mt-2">
              {nextMeeting.time} · {nextMeeting.location}
            </p>
          </div>
          {nextMeeting.books.length ? (
            <ul className="divide-y divide-[color:var(--color-border-soft)]">
              {nextMeeting.books.map((book) => (
                <BookRow book={book} bookId={book.id} key={book.id} />
              ))}
            </ul>
          ) : (
            <p>The books haven&apos;t been chosen yet.</p>
          )}
          <RsvpButtons answer={nextMeeting.myRsvp} meetingId={nextMeeting.id} />
          <Link
            className="text-link inline-block"
            to={`/meetings/${nextMeeting.id}`}
          >
            See who&apos;s coming
          </Link>
        </section>
      ) : (
        <section className="surface-base space-y-2 p-5 sm:p-6">
          <h1 className="page-title">No meeting planned yet</h1>
          <p>The next date and books will appear here.</p>
          {isAdmin ? (
            <Link className="text-link" to="/manage/meetings/new">
              Plan a meeting
            </Link>
          ) : null}
        </section>
      )}

      {laterMeetings.length ? (
        <Section title="Later meetings">
          <ul className="divide-y divide-[color:var(--color-border-soft)]">
            {laterMeetings.map((meeting) => (
              <li key={meeting.id}>
                <Link className="block py-3" to={`/meetings/${meeting.id}`}>
                  <span className="block font-semibold">
                    {formatDate(meeting.date)}
                  </span>
                  <span className="block text-sm text-[color:var(--color-text-secondary)]">
                    {meeting.books.map((book) => book.title).join(', ') ||
                      'Books to be chosen'}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </Section>
      ) : null}

      {laterBooks.length ? (
        <Section title="Books for later">
          <ul className="divide-y divide-[color:var(--color-border-soft)]">
            {laterBooks.map((book) => (
              <BookRow book={book} bookId={book.id} key={book.id} />
            ))}
          </ul>
        </Section>
      ) : null}

      {answered.length ? (
        <ul className="space-y-2">
          {answered.map((prompt) => (
            <li className="text-sm" key={prompt.to}>
              <Link className="text-link" to={prompt.to}>
                {prompt.title}
              </Link>{' '}
              ({prompt.detail.replace('Until', 'until')})
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
};

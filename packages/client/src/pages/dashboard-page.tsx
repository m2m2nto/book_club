import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';

import { BookCover } from '../components/book-cover';
import { SuggestedMonth } from '../components/book-facts';
import { BookGrid } from '../components/book-row';
import { PageStatus, Section } from '../components/page';
import { RsvpButtons } from '../components/rsvp-buttons';
import { useAuth } from '../hooks/use-auth';
import { useDashboard, type DashboardData } from '../hooks/use-dashboard';
import { capitalize, formatDate, formatDeadline, isPast } from '../lib/format';
import { getLanguage, t } from '../lib/i18n';

type Prompt = { to: string; title: string; date?: string };

// What the club needs from this member now, and answers they can still change.
const getPrompts = ({
  session,
  datePolls,
  orders,
  suggestionQuestions,
}: DashboardData) => {
  const waiting: Prompt[] = [];
  const answered: Prompt[] = [];

  if (session && !isPast(session.closesAt)) {
    const to = `/surveys/${session.id}`;
    const date = formatDeadline(session.closesAt);
    if (session.status === 'suggesting') {
      waiting.push({
        to,
        title: t('Suggest books for the {title}', { title: session.title }),
        date,
      });
    } else if (session.status === 'open') {
      (session.voted ? answered : waiting).push({
        to,
        title: session.voted
          ? t('Change your book points')
          : t('Vote for the {title}', { title: session.title }),
        date,
      });
    }
  }
  for (const poll of datePolls) {
    (poll.answered ? answered : waiting).push({
      to: `/date-surveys/${poll.id}`,
      title: poll.answered
        ? t('Change the dates that suit you')
        : t('Which dates suit you for the next meeting?'),
      date: formatDeadline(poll.closesAt),
    });
  }
  for (const { id, title, closesAt, answered: hasAnswered } of orders) {
    (hasAnswered ? answered : waiting).push({
      to: `/orders/${id}`,
      title: hasAnswered
        ? t('Change your books: {title}', { title })
        : t('Which books do you want? {title}', { title }),
      date: formatDeadline(closesAt),
    });
  }
  for (const { id, title, opening } of suggestionQuestions) {
    waiting.push({
      to: `/suggestions/${id}`,
      title: t('A question about your suggestion: {title}', {
        title: title?.[getLanguage()] ?? opening,
      }),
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
      <div className="field field--pink space-y-6">
        {waiting.map((prompt) => (
          <Link
            className="flex items-center justify-between gap-3 rounded-[var(--radius-xl)] bg-[color:var(--color-accent-primary)] px-5 py-3.5 text-white hover:bg-[color:var(--color-accent-primary-hover)]"
            key={prompt.to}
            to={prompt.to}
          >
            <span>
              <span className="block text-lg font-bold leading-tight">
                {prompt.title}
              </span>
              {prompt.date ? (
                <span className="block">
                  {t('Until {date}', { date: prompt.date })}
                </span>
              ) : null}
            </span>
            <ArrowRight
              aria-hidden
              className="h-6 w-6 flex-none text-[color:var(--color-field-sun)]"
              strokeWidth={3}
            />
          </Link>
        ))}

        {nextMeeting ? (
          <section className="space-y-5">
            {nextMeeting.books.length ? (
              <div>
                <div className="flex items-end justify-center gap-3 px-3">
                  {nextMeeting.books.map((book) => (
                    <BookCover
                      book={book}
                      className="w-40 min-w-0 shrink"
                      key={book.id}
                    />
                  ))}
                </div>
                <div className="shelf-board" />
              </div>
            ) : null}
            <div>
              <p className="font-semibold">{t('Next meeting')}</p>
              <h1 className="page-title mt-1">
                {capitalize(formatDate(nextMeeting.date))}
              </h1>
              <p className="mt-2 text-lg">
                {nextMeeting.time} · {nextMeeting.location}
              </p>
              {nextMeeting.books.length ? (
                <ul className="mt-2 space-y-1 text-lg leading-snug">
                  {nextMeeting.books.map((book) => (
                    <li key={book.id}>
                      <Link
                        className="hover:underline"
                        to={`/books/${book.id}`}
                      >
                        <span className="font-bold">{book.title}</span>{' '}
                        <span>{t('by {author}', { author: book.author })}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-2">
                  {t("The books haven't been chosen yet.")}
                </p>
              )}
            </div>
            <RsvpButtons
              answer={nextMeeting.myRsvp}
              meetingId={nextMeeting.id}
            />
            <Link
              className="text-link inline-block"
              to={`/meetings/${nextMeeting.id}`}
            >
              {t("See who's coming")}
            </Link>
          </section>
        ) : (
          <section className="space-y-2">
            <h1 className="page-title">{t('No meeting planned yet')}</h1>
            <p>{t('The next date and books will appear here.')}</p>
            {isAdmin ? (
              <Link
                className="text-link inline-block"
                to="/manage/meetings/new"
              >
                {t('Plan a meeting')}
              </Link>
            ) : null}
          </section>
        )}
      </div>

      {laterMeetings.length ? (
        <Section title={t('Later meetings')}>
          <ul className="space-y-3">
            {laterMeetings.map((meeting) => (
              <li key={meeting.id}>
                <Link
                  className="flex items-center gap-4"
                  to={`/meetings/${meeting.id}`}
                >
                  {meeting.books[0] ? (
                    <BookCover book={meeting.books[0]} className="w-16" />
                  ) : null}
                  <span className="min-w-0">
                    <span className="block text-lg font-bold">
                      {capitalize(formatDate(meeting.date))}
                    </span>
                    <span className="block">
                      {meeting.books.map((book) => book.title).join(', ') ||
                        t('Books to be chosen')}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </Section>
      ) : null}

      {laterBooks.length ? (
        <Section title={t('Books for later')}>
          <BookGrid
            books={laterBooks}
            note={(book) => <SuggestedMonth month={book.plannedMonth} />}
          />
        </Section>
      ) : null}

      {answered.length ? (
        <ul className="space-y-2">
          {answered.map((prompt) => (
            <li key={prompt.to}>
              <Link className="text-link" to={prompt.to}>
                {prompt.title}
              </Link>{' '}
              ({t('until {date}', { date: prompt.date! })})
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
};

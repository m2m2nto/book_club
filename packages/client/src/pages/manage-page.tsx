import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';

import { NotifyCheckbox } from '../components/notify-checkbox';
import { Page, PageStatus, Section } from '../components/page';
import { Button } from '../components/ui/button';
import { useBooks } from '../hooks/use-books';
import { useDatePolls, useMeetings } from '../hooks/use-meetings';
import { useSentSuggestions } from '../hooks/use-review';
import { useSettings } from '../hooks/use-settings';
import {
  useSessions,
  useStartSession,
  type SessionStatus,
} from '../hooks/use-surveys';
import {
  capitalize,
  endOfDay,
  formatDate,
  formatDeadline,
  today,
} from '../lib/format';
import { t, type Text } from '../lib/i18n';
import { SentSuggestions } from './review-list-page';

const sessionStages: Record<SessionStatus, Text> = {
  suggesting: 'Collecting suggestions',
  open: 'Voting is open',
  'tie-break-required': 'A tie needs your decision',
  closed: 'Finished',
};

const ManageRow = ({
  to,
  title,
  detail,
}: {
  to: string;
  title: string;
  detail: string;
}) => (
  <li>
    <Link className="block py-3" to={to}>
      <span className="block font-semibold text-[color:var(--color-text-accent)]">
        {title}
      </span>
      <span className="block text-sm text-[color:var(--color-text-secondary)]">
        {detail}
      </span>
    </Link>
  </li>
);

const listClass = 'divide-y divide-[color:var(--color-border-soft)]';

const StartSession = () => {
  const navigate = useNavigate();
  const startSession = useStartSession();
  const earlier = (useBooks().data ?? []).filter(
    (book) => book.status === 'wishlist',
  );
  // From July on, the club is choosing books for the year to come.
  const [title, setTitle] = useState(() => {
    const now = new Date();
    return t('{year} reading list', {
      year: now.getFullYear() + (now.getMonth() >= 6 ? 1 : 0),
    });
  });
  const [lastDay, setLastDay] = useState('');
  const [includeEarlier, setIncludeEarlier] = useState(false);
  const [notify, setNotify] = useState(true);

  return (
    <form
      className="surface-base space-y-4 p-5"
      onSubmit={(event) => {
        event.preventDefault();
        startSession.mutate(
          {
            title,
            closesAt: endOfDay(lastDay),
            bookIds: includeEarlier ? earlier.map((book) => book.id) : [],
            notify,
          },
          { onSuccess: (session) => navigate(`/surveys/${session.id}`) },
        );
      }}
    >
      <p className="text-sm">
        {t(
          'Members suggest books, then each gives 1 to 5 points to 5 books suggested by others. The 12 books with the most points become the reading list.',
        )}
      </p>
      <label className="field-shell">
        {t('Name')}
        <input
          className="field-input"
          onChange={(event) => setTitle(event.target.value)}
          required
          value={title}
        />
      </label>
      <label className="field-shell">
        {t('Last day to suggest books')}
        <input
          className="field-input"
          min={today()}
          onChange={(event) => setLastDay(event.target.value)}
          required
          type="date"
          value={lastDay}
        />
      </label>
      {earlier.length ? (
        <label className="flex min-h-11 items-center gap-3 text-sm">
          <input
            checked={includeEarlier}
            className="h-5 w-5 flex-none"
            onChange={(event) => setIncludeEarlier(event.target.checked)}
            type="checkbox"
          />
          {t("Include earlier suggestions that weren't chosen ({count})", {
            count: earlier.length,
          })}
        </label>
      ) : null}
      <NotifyCheckbox checked={notify} onChange={setNotify} />
      <Button disabled={startSession.isPending} type="submit">
        {t('Start the session')}
      </Button>
    </form>
  );
};

const SuggestionsSection = () => {
  const isOn = useSettings().data?.suggestionsOn ?? false;
  const { data } = useSentSuggestions(isOn);
  if (!isOn || !data) return null;
  const waiting = data.filter(({ status }) => status === 'sent');

  return (
    <Section title={t('Suggestions')}>
      {waiting.length ? (
        <SentSuggestions suggestions={waiting} />
      ) : (
        <p>{t('No suggestion is waiting for you.')}</p>
      )}
      <Link className="text-link inline-block" to="/manage/suggestions">
        {t('All suggestions')}
      </Link>
    </Section>
  );
};

export const ManagePage = () => {
  const sessions = useSessions();
  const meetings = useMeetings();
  const polls = useDatePolls();
  if (!sessions.data || !meetings.data || !polls.data) {
    return (
      <PageStatus error={sessions.error ?? meetings.error ?? polls.error} />
    );
  }

  const active = sessions.data.find((session) => session.status !== 'closed');
  const past = sessions.data.filter((session) => session.status === 'closed');
  const scheduled = meetings.data.filter(
    (meeting) => meeting.status === 'scheduled',
  );
  const openPolls = polls.data.filter((poll) => poll.status === 'open');

  return (
    <Page title={t('Manage')}>
      <Section title={t('Meetings')}>
        <ul className={listClass}>
          {openPolls.map((poll) => (
            <ManageRow
              detail={t('Answers until {date}', {
                date: formatDeadline(poll.closesAt),
              })}
              key={poll.id}
              title={t('Date still open: see answers and confirm')}
              to={`/date-surveys/${poll.id}`}
            />
          ))}
          {scheduled.map((meeting) => (
            <ManageRow
              detail={
                meeting.date < today()
                  ? t('Already happened: mark its books as read')
                  : meeting.books.map((book) => book.title).join(', ') ||
                    t('Books to be chosen')
              }
              key={meeting.id}
              title={capitalize(formatDate(meeting.date))}
              to={`/meetings/${meeting.id}`}
            />
          ))}
        </ul>
        <Link className="text-link inline-block" to="/manage/meetings/new">
          {t('Plan a meeting')}
        </Link>
      </Section>

      <Section title={t('Choose the year’s books')}>
        {active ? (
          <ul className={listClass}>
            <ManageRow
              detail={t(sessionStages[active.status])}
              title={active.title}
              to={`/surveys/${active.id}`}
            />
          </ul>
        ) : (
          <StartSession />
        )}
        {past.length ? (
          <ul className={listClass}>
            {past.map((session) => (
              <ManageRow
                detail={t('See the result')}
                key={session.id}
                title={session.title}
                to={`/surveys/${session.id}`}
              />
            ))}
          </ul>
        ) : null}
      </Section>

      <SuggestionsSection />

      <Section title={t('Club')}>
        <ul className={listClass}>
          <ManageRow
            detail={t('Invite people, reset passwords, remove access')}
            title={t('Members')}
            to="/admin/users"
          />
          <ManageRow
            detail={t('Download a copy of all the club’s data')}
            title={t('Backup')}
            to="/admin/export"
          />
        </ul>
      </Section>
    </Page>
  );
};

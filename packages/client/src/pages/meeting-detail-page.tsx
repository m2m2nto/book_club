import { meetingCancelled, meetingPlanned } from '@book-club/shared';
import { CalendarPlus } from 'lucide-react';
import { useState } from 'react';
import { useParams } from 'react-router-dom';

import { BookRow } from '../components/book-row';
import { CopyLink } from '../components/copy-link';
import { CopyMessage } from '../components/copy-message';
import { MeetingForm } from '../components/meeting-form';
import { MemberAnswers } from '../components/member-answers';
import { NotifyCheckbox } from '../components/notify-checkbox';
import { Page, PageStatus, Section } from '../components/page';
import { RsvpButtons, rsvpLabels } from '../components/rsvp-buttons';
import { Button } from '../components/ui/button';
import { useToast } from '../components/ui/toast-provider';
import { useAuth } from '../hooks/use-auth';
import {
  useCancelMeeting,
  useMeeting,
  useUpdateMeeting,
  type MeetingDetail,
} from '../hooks/use-meetings';
import { capitalize, formatDate, today } from '../lib/format';
import { getLanguage, t } from '../lib/i18n';

const ManageMeeting = ({ meeting }: { meeting: MeetingDetail }) => {
  const { showToast } = useToast();
  const updateMeeting = useUpdateMeeting(meeting.id);
  const cancelMeeting = useCancelMeeting(meeting.id);
  const [isEditing, setIsEditing] = useState(false);
  const [isCancelling, setIsCancelling] = useState(false);
  const [isChangingAnswers, setIsChangingAnswers] = useState(false);
  const [notify, setNotify] = useState(true);
  // Cancelling a meeting whose day has passed is not news.
  const canNotify = meeting.date >= today();

  if (isEditing) {
    return (
      <MeetingForm
        initial={{
          date: meeting.date,
          time: meeting.time,
          location: meeting.location,
          bookIds: meeting.books.map((book) => book.id),
        }}
        isSaving={updateMeeting.isPending}
        onCancel={() => setIsEditing(false)}
        onSubmit={(changes) =>
          updateMeeting.mutate(changes, {
            onSuccess: () => {
              setIsEditing(false);
              showToast({ title: t('Saved the meeting.'), variant: 'success' });
            },
          })
        }
        plannedBooks={meeting.books}
        submitLabel={t('Save')}
      />
    );
  }

  if (isChangingAnswers) {
    return (
      <MemberAnswers
        meeting={meeting}
        onClose={() => setIsChangingAnswers(false)}
      />
    );
  }

  if (isCancelling) {
    return (
      <div className="surface-tint space-y-4 p-5">
        <h2 className="font-bold">{t('Cancel this meeting?')}</h2>
        <p>{t('Its books go back to the reading list.')}</p>
        {canNotify ? (
          <NotifyCheckbox checked={notify} onChange={setNotify} />
        ) : null}
        <div className="flex flex-wrap gap-2">
          <Button
            disabled={cancelMeeting.isPending}
            onClick={() => cancelMeeting.mutate(notify && canNotify)}
            type="button"
          >
            {t('Yes, cancel it')}
          </Button>
          <Button
            onClick={() => setIsCancelling(false)}
            type="button"
            variant="ghost"
          >
            {t('Back')}
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="surface-tint space-y-4 p-5">
      <h2 className="font-bold">{t('For organizers')}</h2>
      <div className="flex flex-wrap gap-2">
        {meeting.date <= today() ? (
          <Button
            disabled={updateMeeting.isPending}
            onClick={() =>
              updateMeeting.mutate(
                { status: 'completed' },
                {
                  onSuccess: () =>
                    showToast({
                      title: t('Moved the books to the ones you have read.'),
                      variant: 'success',
                    }),
                },
              )
            }
            type="button"
          >
            {t('We met: mark books as read')}
          </Button>
        ) : null}
        <CopyLink />
        <CopyMessage
          text={
            meetingPlanned(meeting, window.location.origin, getLanguage()).text
          }
        />
        <Button
          onClick={() => setIsEditing(true)}
          type="button"
          variant="secondary"
        >
          {t('Edit')}
        </Button>
        {meeting.date >= today() ? (
          <Button
            onClick={() => setIsChangingAnswers(true)}
            type="button"
            variant="secondary"
          >
            {t('Change answers')}
          </Button>
        ) : null}
        <Button
          className="text-[color:var(--color-error-base)]"
          onClick={() => setIsCancelling(true)}
          type="button"
          variant="ghost"
        >
          {t('Cancel meeting')}
        </Button>
      </div>
    </div>
  );
};

export const MeetingDetailPage = () => {
  const { data: meeting, error } = useMeeting(Number(useParams().id));
  const { data: user } = useAuth();
  if (!meeting || !user) return <PageStatus error={error} />;

  const isScheduled = meeting.status === 'scheduled';
  const myAnswer =
    meeting.rsvps.find((rsvp) => rsvp.userId === user.id)?.status ?? null;

  return (
    <Page
      intro={`${meeting.time} · ${meeting.location}`}
      title={capitalize(formatDate(meeting.date))}
      tone="pink"
    >
      {meeting.status === 'cancelled' ? (
        <>
          <p className="font-semibold text-[color:var(--color-error-base)]">
            {t('This meeting was cancelled.')}
          </p>
          {user.role === 'admin' && meeting.date >= today() ? (
            <CopyMessage text={meetingCancelled(meeting, getLanguage()).text} />
          ) : null}
        </>
      ) : (
        <Section title={t('Books')}>
          {meeting.books.length ? (
            <ul className="divide-y divide-[color:var(--color-border-soft)]">
              {meeting.books.map((book) => (
                <BookRow book={book} bookId={book.id} key={book.id} />
              ))}
            </ul>
          ) : (
            <p>{t("The books haven't been chosen yet.")}</p>
          )}
        </Section>
      )}

      {isScheduled && meeting.date >= today() ? (
        <div className="space-y-4">
          <RsvpButtons answer={myAnswer} meetingId={meeting.id} />
          <a
            className="text-link inline-flex min-h-11 items-center gap-2"
            href={`/api/meetings/${meeting.id}/calendar.ics`}
          >
            <CalendarPlus aria-hidden className="h-5 w-5" />
            {t('Add to calendar')}
          </a>
        </div>
      ) : null}

      {meeting.status !== 'cancelled' ? (
        <Section title={t('Who’s coming')}>
          {meeting.rsvps.length ? (
            <dl className="space-y-2">
              {(['yes', 'maybe', 'no'] as const).map((status) => {
                const names = meeting.rsvps
                  .filter((rsvp) => rsvp.status === status)
                  .map((rsvp) => rsvp.userName);
                return names.length ? (
                  <div key={status}>
                    <dt className="text-sm font-semibold">
                      {t(rsvpLabels[status])} ({names.length})
                    </dt>
                    <dd className="text-[color:var(--color-text-secondary)]">
                      {names.join(', ')}
                    </dd>
                  </div>
                ) : null;
              })}
            </dl>
          ) : (
            <p>{t('No answers yet.')}</p>
          )}
        </Section>
      ) : null}

      {isScheduled && user.role === 'admin' ? (
        <ManageMeeting meeting={meeting} />
      ) : null}
    </Page>
  );
};

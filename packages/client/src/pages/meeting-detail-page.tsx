import { useState } from 'react';
import { useParams } from 'react-router-dom';

import { BookRow } from '../components/book-row';
import { CopyLink } from '../components/copy-link';
import { MeetingForm } from '../components/meeting-form';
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
import { formatDate, today } from '../lib/format';

const ManageMeeting = ({ meeting }: { meeting: MeetingDetail }) => {
  const { showToast } = useToast();
  const updateMeeting = useUpdateMeeting(meeting.id);
  const cancelMeeting = useCancelMeeting(meeting.id);
  const [isEditing, setIsEditing] = useState(false);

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
              showToast({ title: 'Saved the meeting.', variant: 'success' });
            },
          })
        }
        plannedBooks={meeting.books}
        submitLabel="Save"
      />
    );
  }

  return (
    <div className="surface-tint space-y-4 p-5">
      <h2 className="font-bold">For organizers</h2>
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
                      title: 'Moved the books to the ones you have read.',
                      variant: 'success',
                    }),
                },
              )
            }
            type="button"
          >
            We met: mark books as read
          </Button>
        ) : null}
        <CopyLink />
        <Button
          onClick={() => setIsEditing(true)}
          type="button"
          variant="secondary"
        >
          Edit
        </Button>
        <Button
          className="text-[color:var(--color-error-base)]"
          disabled={cancelMeeting.isPending}
          onClick={() => {
            if (
              window.confirm(
                'Cancel this meeting? Its books go back to the reading list.',
              )
            ) {
              cancelMeeting.mutate(undefined);
            }
          }}
          type="button"
          variant="ghost"
        >
          Cancel meeting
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
      title={formatDate(meeting.date)}
      tone="pink"
    >
      {meeting.status === 'cancelled' ? (
        <p className="font-semibold text-[color:var(--color-error-base)]">
          This meeting was cancelled.
        </p>
      ) : (
        <Section title="Books">
          {meeting.books.length ? (
            <ul className="divide-y divide-[color:var(--color-border-soft)]">
              {meeting.books.map((book) => (
                <BookRow book={book} bookId={book.id} key={book.id} />
              ))}
            </ul>
          ) : (
            <p>The books haven&apos;t been chosen yet.</p>
          )}
        </Section>
      )}

      {isScheduled && meeting.date >= today() ? (
        <RsvpButtons answer={myAnswer} meetingId={meeting.id} />
      ) : null}

      {meeting.status !== 'cancelled' ? (
        <Section title="Who’s coming">
          {meeting.rsvps.length ? (
            <dl className="space-y-2">
              {(['yes', 'maybe', 'no'] as const).map((status) => {
                const names = meeting.rsvps
                  .filter((rsvp) => rsvp.status === status)
                  .map((rsvp) => rsvp.userName);
                return names.length ? (
                  <div key={status}>
                    <dt className="text-sm font-semibold">
                      {rsvpLabels[status]} ({names.length})
                    </dt>
                    <dd className="text-[color:var(--color-text-secondary)]">
                      {names.join(', ')}
                    </dd>
                  </div>
                ) : null;
              })}
            </dl>
          ) : (
            <p>No answers yet.</p>
          )}
        </Section>
      ) : null}

      {isScheduled && user.role === 'admin' ? (
        <ManageMeeting meeting={meeting} />
      ) : null}
    </Page>
  );
};

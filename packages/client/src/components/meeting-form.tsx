import { useState } from 'react';

import { useBooks } from '../hooks/use-books';
import type { MeetingBook, MeetingInput } from '../hooks/use-meetings';
import { today } from '../lib/format';
import { t } from '../lib/i18n';
import { BookChecklist } from './book-row';
import { NotifyCheckbox } from './notify-checkbox';
import { Button } from './ui/button';

type MeetingFormProps = {
  initial?: MeetingInput;
  plannedBooks?: MeetingBook[];
  submitLabel: string;
  isSaving: boolean;
  onSubmit: (meeting: MeetingInput) => void;
  onCancel?: () => void;
};

export const TimeAndPlace = ({
  time,
  location,
  onChange,
}: {
  time: string;
  location: string;
  onChange: (change: { time?: string; location?: string }) => void;
}) => (
  <>
    <label className="field-shell">
      {t('Time')}
      <input
        className="field-input"
        onChange={(event) => onChange({ time: event.target.value })}
        required
        type="time"
        value={time}
      />
    </label>
    <label className="field-shell">
      {t('Place')}
      <input
        className="field-input"
        onChange={(event) => onChange({ location: event.target.value })}
        required
        value={location}
      />
    </label>
  </>
);

export const MeetingForm = ({
  initial,
  plannedBooks = [],
  submitLabel,
  isSaving,
  onSubmit,
  onCancel,
}: MeetingFormProps) => {
  const [meeting, setMeeting] = useState<MeetingInput>(
    initial ?? { date: '', time: '', location: '', bookIds: [] },
  );
  const [notify, setNotify] = useState(true);
  // Correcting a meeting that already happened is not news.
  const canNotify = !meeting.date || meeting.date >= today();
  const waiting = (useBooks().data ?? []).filter(
    (book) => book.status === 'pipeline',
  );
  const change = (changes: Partial<MeetingInput>) =>
    setMeeting((current) => ({ ...current, ...changes }));

  return (
    <form
      className="surface-base space-y-4 p-5"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit({ ...meeting, notify: notify && canNotify });
      }}
    >
      <label className="field-shell">
        {t('Date')}
        <input
          className="field-input"
          onChange={(event) => change({ date: event.target.value })}
          required
          type="date"
          value={meeting.date}
        />
      </label>
      {initial && meeting.date !== initial.date && canNotify ? (
        <p className="text-sm">
          {t('On a new date, everyone is asked again if they are coming.')}
        </p>
      ) : null}
      <TimeAndPlace
        location={meeting.location}
        onChange={change}
        time={meeting.time}
      />
      <BookChecklist
        books={[...plannedBooks, ...waiting]}
        onChange={(bookIds) => change({ bookIds })}
        selected={meeting.bookIds}
      />
      {canNotify ? (
        <NotifyCheckbox checked={notify} onChange={setNotify} />
      ) : null}
      <div className="flex flex-wrap gap-2">
        <Button disabled={isSaving} type="submit">
          {isSaving ? t('Saving…') : submitLabel}
        </Button>
        {onCancel ? (
          <Button onClick={onCancel} type="button" variant="ghost">
            {t('Back')}
          </Button>
        ) : null}
      </div>
    </form>
  );
};

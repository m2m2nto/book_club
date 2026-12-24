import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { MeetingForm, TimeAndPlace } from '../components/meeting-form';
import { NotifyCheckbox } from '../components/notify-checkbox';
import { Page } from '../components/page';
import { Button } from '../components/ui/button';
import { useCreateDatePoll, useCreateMeeting } from '../hooks/use-meetings';
import { endOfDay, today } from '../lib/format';
import { t } from '../lib/i18n';
import { cn } from '../lib/utils';

const AskForDates = () => {
  const navigate = useNavigate();
  const createPoll = useCreateDatePoll();
  const [dates, setDates] = useState(['', '']);
  const [place, setPlace] = useState({ time: '', location: '' });
  const [lastDay, setLastDay] = useState('');
  const [notify, setNotify] = useState(true);

  return (
    <form
      className="surface-base space-y-4 p-5"
      onSubmit={(event) => {
        event.preventDefault();
        createPoll.mutate(
          {
            title: 'Next meeting',
            closesAt: endOfDay(lastDay),
            dates: dates.filter(Boolean),
            ...place,
            notify,
          },
          { onSuccess: (poll) => navigate(`/date-surveys/${poll.id}`) },
        );
      }}
    >
      {dates.map((date, index) => (
        <label className="field-shell" key={index}>
          {t('Possible date {number}', { number: index + 1 })}
          <input
            className="field-input"
            min={today()}
            onChange={(event) =>
              setDates((current) =>
                current.map((item, itemIndex) =>
                  itemIndex === index ? event.target.value : item,
                ),
              )
            }
            required={index < 2}
            type="date"
            value={date}
          />
        </label>
      ))}
      <Button
        onClick={() => setDates((current) => [...current, ''])}
        type="button"
        variant="ghost"
      >
        {t('Add another date')}
      </Button>
      <TimeAndPlace
        {...place}
        onChange={(change) =>
          setPlace((current) => ({ ...current, ...change }))
        }
      />
      <label className="field-shell">
        {t('Last day to answer')}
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
        {t('You choose the books when you confirm the date.')}
      </p>
      <NotifyCheckbox checked={notify} onChange={setNotify} />
      <Button disabled={createPoll.isPending} type="submit">
        {t('Ask members')}
      </Button>
    </form>
  );
};

export const PlanMeetingPage = () => {
  const navigate = useNavigate();
  const createMeeting = useCreateMeeting();
  const [knowsDate, setKnowsDate] = useState(false);

  return (
    <Page title={t('Plan a meeting')}>
      <div className="grid grid-cols-2 gap-2">
        {[
          { label: t('Ask which dates suit'), value: false },
          { label: t('I know the date'), value: true },
        ].map(({ label, value }) => (
          <button
            aria-pressed={knowsDate === value}
            className={cn('choice justify-center', {
              'choice--on': knowsDate === value,
            })}
            key={label}
            onClick={() => setKnowsDate(value)}
            type="button"
          >
            {label}
          </button>
        ))}
      </div>
      {knowsDate ? (
        <MeetingForm
          isSaving={createMeeting.isPending}
          onSubmit={(meeting) =>
            createMeeting.mutate(meeting, {
              onSuccess: (created) => navigate(`/meetings/${created.id}`),
            })
          }
          submitLabel={t('Create the meeting')}
        />
      ) : (
        <AskForDates />
      )}
    </Page>
  );
};

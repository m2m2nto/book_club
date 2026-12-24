import { useSaveRsvp, type RsvpStatus } from '../hooks/use-meetings';
import { t, type Text } from '../lib/i18n';
import { cn } from '../lib/utils';

export const rsvpLabels: Record<RsvpStatus, Text> = {
  yes: 'Coming',
  maybe: 'Maybe',
  no: 'Not coming',
};

export const RsvpButtons = ({
  meetingId,
  answer,
}: {
  meetingId: number;
  answer: RsvpStatus | null;
}) => {
  const saveRsvp = useSaveRsvp(meetingId);

  return (
    <div>
      <p className="font-bold">
        {t(answer ? 'Your answer' : 'Are you coming?')}
      </p>
      <div className="mt-2 grid grid-cols-3 gap-2">
        {(['yes', 'maybe', 'no'] as const).map((status) => (
          <button
            aria-pressed={answer === status}
            className={cn(
              'choice min-h-[3.25rem] justify-center rounded-[var(--radius-pill)] px-1 text-[clamp(0.8rem,4vw,1rem)]',
              {
                'choice--on': answer === status,
              },
            )}
            disabled={saveRsvp.isPending}
            key={status}
            onClick={() => saveRsvp.mutate(status)}
            type="button"
          >
            {t(rsvpLabels[status])}
          </button>
        ))}
      </div>
    </div>
  );
};

import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';

import {
  useSaveMemberRsvp,
  type MeetingDetail,
  type RsvpStatus,
} from '../hooks/use-meetings';
import { apiFetch } from '../lib/api';
import { t } from '../lib/i18n';
import { PageStatus } from './page';
import { rsvpLabels } from './rsvp-buttons';
import { Button } from './ui/button';
import { useToast } from './ui/toast-provider';

type Member = { id: number; name: string };

const MemberAnswer = ({
  meetingId,
  member,
  initial,
}: {
  meetingId: number;
  member: Member;
  initial: RsvpStatus | null;
}) => {
  const { showToast } = useToast();
  const saveAnswer = useSaveMemberRsvp(meetingId, member.id);
  const [answer, setAnswer] = useState(initial);

  return (
    <label className="flex flex-wrap items-center gap-x-4 gap-y-1 py-2">
      <span className="min-w-0 flex-[1_1_10rem] font-semibold [overflow-wrap:anywhere]">
        {member.name}
      </span>
      <select
        className="field-input mt-0 w-44"
        disabled={saveAnswer.isPending}
        onChange={(event) => {
          const next = (event.target.value || null) as RsvpStatus | null;
          setAnswer(next);
          saveAnswer.mutate(next, {
            onSuccess: () =>
              showToast({
                title: t('Saved the answer for {name}.', { name: member.name }),
                variant: 'success',
              }),
            onError: () => setAnswer(answer),
          });
        }}
        value={answer ?? ''}
      >
        <option value="">{t('No answer')}</option>
        {(['yes', 'maybe', 'no'] as const).map((status) => (
          <option key={status} value={status}>
            {t(rsvpLabels[status])}
          </option>
        ))}
      </select>
    </label>
  );
};

export const MemberAnswers = ({
  meeting,
  onClose,
}: {
  meeting: MeetingDetail;
  onClose: () => void;
}) => {
  const { data: users, error } = useQuery({
    queryKey: ['admin', 'users'],
    queryFn: () => apiFetch<Array<Member & { active: boolean }>>('/api/users'),
  });
  if (!users) return <PageStatus error={error} />;

  const answerOf = (userId: number) =>
    meeting.rsvps.find((rsvp) => rsvp.userId === userId)?.status ?? null;
  // People who left the club are listed only while they still have an answer.
  const members = users
    .filter((user) => user.active || answerOf(user.id))
    .sort((a, b) => a.name.localeCompare(b.name));

  return (
    <div className="surface-tint space-y-4 p-5">
      <h2 className="font-bold">{t('Change answers')}</h2>
      <p>
        {t(
          'Changes are saved at once. Members with no answer get a reminder the day before.',
        )}
      </p>
      <div className="divide-y divide-[color:var(--color-border-soft)]">
        {members.map((member) => (
          <MemberAnswer
            initial={answerOf(member.id)}
            key={member.id}
            meetingId={meeting.id}
            member={member}
          />
        ))}
      </div>
      <Button onClick={onClose} type="button" variant="ghost">
        {t('Back')}
      </Button>
    </div>
  );
};

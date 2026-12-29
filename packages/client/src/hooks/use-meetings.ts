import { useQuery } from '@tanstack/react-query';

import { apiFetch } from '../lib/api';
import { useSave } from './use-save';

export type RsvpStatus = 'yes' | 'no' | 'maybe';

export type MeetingBook = {
  id: number;
  title: string;
  author: string;
  coverUrl: string | null;
  plannedMonth: string | null;
};

export type Meeting = {
  id: number;
  date: string;
  time: string;
  location: string;
  status: 'scheduled' | 'completed' | 'cancelled';
  books: MeetingBook[];
};

export type MeetingDetail = Meeting & {
  rsvps: Array<{
    id: number;
    userId: number;
    status: RsvpStatus;
    userName: string;
  }>;
};

export type MeetingInput = {
  date: string;
  time: string;
  location: string;
  bookIds: number[];
  notify?: boolean;
};

export type DatePoll = {
  id: number;
  meetingId: number | null;
  title: string;
  closesAt: string;
  status: 'open' | 'closed';
  time: string;
  location: string;
  bookId: number | null;
  confirmedOptionId: number | null;
  options: Array<{ id: number; proposedDate: string; votes: number }>;
  votes: Array<{ id: number; dateSurveyOptionId: number; userId: number }>;
};

const json = (method: string, body: unknown) => ({
  method,
  body: JSON.stringify(body),
});

export const useMeetings = () =>
  useQuery({
    queryKey: ['meetings'],
    queryFn: () => apiFetch<Meeting[]>('/api/meetings'),
  });

export const useMeeting = (id: number) =>
  useQuery({
    queryKey: ['meetings', id],
    queryFn: () => apiFetch<MeetingDetail>(`/api/meetings/${id}`),
  });

export const useDatePolls = () =>
  useQuery({
    queryKey: ['date-polls'],
    queryFn: () => apiFetch<DatePoll[]>('/api/date-surveys'),
  });

export const useDatePoll = (id: number) =>
  useQuery({
    queryKey: ['date-polls', id],
    queryFn: () => apiFetch<DatePoll>(`/api/date-surveys/${id}`),
  });

export const useCreateMeeting = () =>
  useSave(
    (meeting: MeetingInput) =>
      apiFetch<MeetingDetail>('/api/meetings', json('POST', meeting)),
    'Could not create the meeting.',
  );

export const useUpdateMeeting = (id: number) =>
  useSave(
    (changes: Partial<MeetingInput> & { status?: 'completed' }) =>
      apiFetch<MeetingDetail>(`/api/meetings/${id}`, json('PATCH', changes)),
    'Could not save the meeting.',
  );

export const useCancelMeeting = (id: number) =>
  useSave(
    (notify: boolean) =>
      apiFetch<MeetingDetail>(`/api/meetings/${id}?notify=${notify}`, {
        method: 'DELETE',
      }),
    'Could not cancel the meeting.',
  );

export const useSaveRsvp = (id: number) =>
  useSave(
    (status: RsvpStatus) =>
      apiFetch(`/api/meetings/${id}/rsvp`, json('PUT', { status })),
    'Could not save your answer.',
  );

// For organizers. No status removes the member's answer.
export const useSaveMemberRsvp = (id: number, userId: number) =>
  useSave(
    (status: RsvpStatus | null) =>
      apiFetch<MeetingDetail>(
        `/api/meetings/${id}/rsvps/${userId}`,
        json('PUT', { status }),
      ),
    'Could not save the answer.',
  );

export const useCreateDatePoll = () =>
  useSave(
    (poll: {
      title: string;
      closesAt: string;
      dates: string[];
      time: string;
      location: string;
      notify: boolean;
    }) => apiFetch<DatePoll>('/api/date-surveys', json('POST', poll)),
    'Could not ask for dates.',
  );

export const useAnswerDatePoll = (id: number) =>
  useSave(
    (optionIds: number[]) =>
      apiFetch<DatePoll>(
        `/api/date-surveys/${id}/vote`,
        json('POST', { optionIds }),
      ),
    'Could not save your dates.',
  );

export const useConfirmDate = (id: number) =>
  useSave(
    (choice: { optionId: number; bookIds: number[]; notify: boolean }) =>
      apiFetch<DatePoll>(
        `/api/date-surveys/${id}/close`,
        json('PATCH', choice),
      ),
    'Could not confirm the date.',
  );

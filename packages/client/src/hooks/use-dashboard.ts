import type { Language } from '@book-club/shared';
import { useQuery } from '@tanstack/react-query';

import { apiFetch } from '../lib/api';
import type { MeetingBook, RsvpStatus } from './use-meetings';
import type { SessionStatus } from './use-surveys';

export type UpcomingMeeting = {
  id: number;
  date: string;
  time: string;
  location: string;
  books: MeetingBook[];
  myRsvp: RsvpStatus | null;
};

export type DashboardData = {
  // Suggestions of this member that an organizer asked about.
  suggestionQuestions: Array<{
    id: number;
    title: Record<Language, string> | null;
    opening: string;
  }>;
  nextMeeting: UpcomingMeeting | null;
  laterMeetings: UpcomingMeeting[];
  datePolls: Array<{
    id: number;
    title: string;
    closesAt: string;
    answered: boolean;
  }>;
  orders: Array<{
    id: number;
    title: string;
    closesAt: string;
    answered: boolean;
  }>;
  session: {
    id: number;
    title: string;
    status: SessionStatus;
    closesAt: string;
    voted: boolean;
  } | null;
  laterBooks: MeetingBook[];
};

export const useDashboard = () =>
  useQuery({
    queryKey: ['dashboard'],
    queryFn: () => apiFetch<DashboardData>('/api/dashboard'),
  });

export type ApiError = {
  code: string;
  message: string;
};

export type ApiResponse<T> = {
  data: T | null;
  error: ApiError | null;
};

export type Language = 'en' | 'fr';

export type UserRole = 'admin' | 'user';

export type BookStatus = 'wishlist' | 'pipeline' | 'reading' | 'read';

export type SurveyStatus = 'open' | 'closed' | 'tie-break-required';

export type MeetingStatus = 'scheduled' | 'completed' | 'cancelled';

export type RsvpStatus = 'yes' | 'no' | 'maybe';

export type SuggestionStatus =
  | 'draft'
  | 'sent'
  | 'question'
  | 'approved'
  | 'declined'
  | 'live';

// What the assistant makes of a chat. All but `memberSummary` can become
// public, so none of it may name anyone.
export type SuggestionBrief = {
  type: 'idea' | 'problem';
  title: Record<Language, string>;
  summary: Record<Language, string>;
  // In the member's own language, for them to check.
  memberSummary: { wanted: string; why: string; worksWhen: string };
  today: string;
  wanted: string;
  why: string;
  acceptanceCriteria: string[];
  outOfScope: string[];
  openQuestions: string[];
  // How to make a problem happen; null for an idea.
  steps: string | null;
  // The text of the GitHub issue as the organizer approved it.
  issueText?: string;
};

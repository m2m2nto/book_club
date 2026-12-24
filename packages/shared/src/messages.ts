// What members are told when something happens in the club. The server emails
// these and organizers copy the same text into the group chat.
//
// The server must import this file by path. '@book-club/shared' is uncompiled
// TypeScript, which Vercel may not compile when loaded as a package.
export type ClubMessage = { subject: string; text: string };

type MeetingInfo = {
  id: number;
  date: string;
  time: string;
  location: string;
  books: Array<{ title: string }>;
};

type SessionInfo = { id: number; title: string; closesAt: string };

const describeDay = (moment: Date) => {
  const part = (options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Europe/Luxembourg',
      ...options,
    }).format(moment);
  return `${part({ weekday: 'short' })} ${part({ day: 'numeric', month: 'long' })} ${part({ year: 'numeric' })}`;
};

const day = (date: string) => describeDay(new Date(`${date}T12:00:00Z`));
const deadline = (closesAt: string) => describeDay(new Date(closesAt));

const meetingDetails = (meeting: MeetingInfo) => [
  `When: ${day(meeting.date)}, ${meeting.time}`,
  `Where: ${meeting.location}`,
  ...(meeting.books.length
    ? [`Books: ${meeting.books.map((book) => book.title).join(', ')}`]
    : []),
];

const rsvpLine = (meeting: MeetingInfo, siteUrl: string) =>
  `Tell us if you're coming: ${siteUrl}/meetings/${meeting.id}`;

export const meetingPlanned = (
  meeting: MeetingInfo,
  siteUrl: string,
): ClubMessage => ({
  subject: `Book club meeting on ${day(meeting.date)}`,
  text: [
    'Book club meeting',
    ...meetingDetails(meeting),
    '',
    rsvpLine(meeting, siteUrl),
  ].join('\n'),
});

export const meetingChanged = (
  meeting: MeetingInfo,
  previousDate: string,
  siteUrl: string,
): ClubMessage => ({
  subject: `Changed: book club meeting on ${day(meeting.date)}`,
  text: [
    previousDate === meeting.date
      ? 'The book club meeting has changed. It is now:'
      : `The book club meeting on ${day(previousDate)} has moved. It is now:`,
    ...meetingDetails(meeting),
    '',
    rsvpLine(meeting, siteUrl),
  ].join('\n'),
});

export const meetingCancelled = (meeting: MeetingInfo): ClubMessage => ({
  subject: `Cancelled: book club meeting on ${day(meeting.date)}`,
  text: `The book club meeting on ${day(meeting.date)}, ${meeting.time}, is cancelled.`,
});

export const datesAsked = (
  poll: {
    id: number;
    closesAt: string;
    time: string;
    location: string;
    options: Array<{ proposedDate: string }>;
  },
  siteUrl: string,
): ClubMessage => ({
  subject: 'Which dates suit you for the next book club meeting?',
  text: [
    'Which dates suit you for the next book club meeting?',
    ...poll.options.map((option) => `- ${day(option.proposedDate)}`),
    `Time and place: ${poll.time}, ${poll.location}`,
    '',
    `Answer by ${deadline(poll.closesAt)}: ${siteUrl}/date-surveys/${poll.id}`,
  ].join('\n'),
});

export const suggestionsOpened = (
  session: SessionInfo,
  siteUrl: string,
): ClubMessage => ({
  subject: `Suggest books: ${session.title}`,
  text: [
    `${session.title}: which books should the club read?`,
    '',
    `Suggest yours by ${deadline(session.closesAt)}: ${siteUrl}/surveys/${session.id}`,
  ].join('\n'),
});

export const votingOpened = (
  session: SessionInfo,
  siteUrl: string,
): ClubMessage => ({
  subject: `Vote for your books: ${session.title}`,
  text: [
    `${session.title}: voting is open. Give points to your favourite books.`,
    '',
    `Vote by ${deadline(session.closesAt)}: ${siteUrl}/surveys/${session.id}`,
  ].join('\n'),
});

export const booksChosen = (
  session: {
    id: number;
    title: string;
    options: Array<{ title: string; author: string; chosen: boolean }>;
  },
  siteUrl: string,
): ClubMessage => ({
  subject: `The books are chosen: ${session.title}`,
  text: [
    `${session.title}: the books are chosen.`,
    ...session.options
      .filter((option) => option.chosen)
      .map((option) => `- ${option.title}, ${option.author}`),
    '',
    `See the result: ${siteUrl}/surveys/${session.id}`,
  ].join('\n'),
});

export const datesLastChance = (
  poll: { id: number; closesAt: string },
  siteUrl: string,
): ClubMessage => ({
  subject: 'Last chance: which dates suit you?',
  text: [
    "You haven't said yet which dates suit you for the next book club meeting.",
    '',
    `Answer by ${deadline(poll.closesAt)}: ${siteUrl}/date-surveys/${poll.id}`,
  ].join('\n'),
});

export const votingLastChance = (
  session: SessionInfo,
  siteUrl: string,
): ClubMessage => ({
  subject: `Last chance to vote: ${session.title}`,
  text: [
    `${session.title}: you haven't voted yet.`,
    '',
    `Vote by ${deadline(session.closesAt)}: ${siteUrl}/surveys/${session.id}`,
  ].join('\n'),
});

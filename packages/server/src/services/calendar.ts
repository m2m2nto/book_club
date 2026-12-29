import crypto from 'node:crypto';

import type { Language } from '../../../shared/src/types.js';
import { env } from '../env.js';

type CalendarMeeting = {
  id: number;
  date: string;
  time: string;
  location: string;
  books: Array<{ title: string }>;
};

const escapeText = (value: string) =>
  value.replace(/[\\;,]/g, '\\$&').replace(/\r?\n/g, '\\n');

// Calendar times without a zone move with the reader's own clock, so the file
// has to carry the rules for Luxembourg time.
const luxembourgTime = [
  'BEGIN:VTIMEZONE',
  'TZID:Europe/Luxembourg',
  'BEGIN:DAYLIGHT',
  'DTSTART:19700329T020000',
  'RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU',
  'TZOFFSETFROM:+0100',
  'TZOFFSETTO:+0200',
  'TZNAME:CEST',
  'END:DAYLIGHT',
  'BEGIN:STANDARD',
  'DTSTART:19701025T030000',
  'RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU',
  'TZOFFSETFROM:+0200',
  'TZOFFSETTO:+0100',
  'TZNAME:CET',
  'END:STANDARD',
  'END:VTIMEZONE',
];

const clubName = (language: Language) =>
  language === 'fr' ? 'Club de lecture' : 'Book club';

// The UID stays the same and the sequence grows, so adding the meeting again
// after a change updates the event where calendars allow it.
const renderEvent = (meeting: CalendarMeeting, language: Language) => {
  const club = clubName(language);
  const colon = language === 'fr' ? ' :' : ':';
  const now = new Date();
  const url = `${env.clientUrl}/meetings/${meeting.id}`;
  const books = meeting.books.map((book) => book.title).join(', ');
  const start = `${meeting.date}T${meeting.time.slice(0, 5)}00`;

  return [
    'BEGIN:VEVENT',
    `UID:meeting-${meeting.id}@${new URL(env.clientUrl).hostname}`,
    `SEQUENCE:${Math.floor(now.getTime() / 60_000)}`,
    `DTSTAMP:${now.toISOString().replace(/[-:]|\.\d+/g, '')}`,
    `DTSTART;TZID=Europe/Luxembourg:${start.replace(/[-:]/g, '')}`,
    // The app does not ask when a meeting ends.
    'DURATION:PT2H',
    `SUMMARY:${escapeText(books ? `${club}${colon} ${books}` : club)}`,
    `LOCATION:${escapeText(meeting.location)}`,
    `DESCRIPTION:${escapeText(url)}`,
    `URL:${url}`,
    'END:VEVENT',
  ];
};

const renderFile = (lines: string[]) =>
  [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Book Club//Meetings//EN',
    ...lines,
    'END:VCALENDAR',
    '',
  ].join('\r\n');

// One meeting as an .ics file.
export const renderCalendar = (meeting: CalendarMeeting, language: Language) =>
  renderFile([...luxembourgTime, ...renderEvent(meeting, language)]);

// All meetings, for calendar apps that ask again from time to time.
export const renderCalendarFeed = (
  meetings: CalendarMeeting[],
  language: Language,
) =>
  renderFile([
    `X-WR-CALNAME:${clubName(language)}`,
    'REFRESH-INTERVAL;VALUE=DURATION:PT12H',
    'X-PUBLISHED-TTL:PT12H',
    ...luxembourgTime,
    ...meetings.flatMap((meeting) => renderEvent(meeting, language)),
  ]);

// Calendar apps cannot sign in, so each member's address holds a secret. It is
// worked out from SESSION_SECRET rather than stored, which keeps it out of
// database exports.
export const calendarToken = (userId: number) =>
  crypto
    .createHmac('sha256', env.sessionSecret)
    .update(`calendar:${userId}`)
    .digest('hex');

export const calendarFeedUrl = (userId: number) =>
  `${env.clientUrl}/api/calendar/${userId}/${calendarToken(userId)}.ics`;

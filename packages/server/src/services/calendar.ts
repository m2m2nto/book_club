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

// The meeting as an .ics file. The UID stays the same and the sequence grows,
// so adding it again after a change updates the event where calendars allow it.
export const renderCalendar = (
  meeting: CalendarMeeting,
  language: Language,
) => {
  const club = language === 'fr' ? 'Club de lecture' : 'Book club';
  const colon = language === 'fr' ? ' :' : ':';
  const now = new Date();
  const url = `${env.clientUrl}/meetings/${meeting.id}`;
  const books = meeting.books.map((book) => book.title).join(', ');
  const start = `${meeting.date}T${meeting.time.slice(0, 5)}00`;

  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Book Club//Meetings//EN',
    ...luxembourgTime,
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
    'END:VCALENDAR',
    '',
  ].join('\r\n');
};

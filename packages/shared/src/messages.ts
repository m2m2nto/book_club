import type { Language } from './types.js';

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

// 'Wed 13 January' or 'mercredi 13 janvier', in the reader's own time zone
// unless one is given.
export const describeDay = (
  moment: Date,
  language: Language,
  timeZone?: string,
) => {
  const part = (options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(language === 'fr' ? 'fr-FR' : 'en-GB', {
      timeZone,
      ...options,
    }).format(moment);
  const day = part({ day: 'numeric', month: 'long' });
  return language === 'fr'
    ? `${part({ weekday: 'long' })} ${day.replace(/^1 /, '1er ')}`
    : `${part({ weekday: 'short' })} ${day}`;
};

const withYear = (moment: Date, language: Language) => {
  const timeZone = 'Europe/Luxembourg';
  const year = new Intl.DateTimeFormat('en-GB', { timeZone, year: 'numeric' });
  return `${describeDay(moment, language, timeZone)} ${year.format(moment)}`;
};

const day = (date: string, language: Language) =>
  withYear(new Date(`${date}T12:00:00Z`), language);
const deadline = (closesAt: string, language: Language) =>
  withYear(new Date(closesAt), language);

const meetingDetails = (meeting: MeetingInfo, language: Language) => {
  const when = `${day(meeting.date, language)}, ${meeting.time}`;
  const books = meeting.books.map((book) => book.title).join(', ');
  return language === 'fr'
    ? [
        `Quand : ${when}`,
        `Où : ${meeting.location}`,
        ...(books ? [`Livres : ${books}`] : []),
      ]
    : [
        `When: ${when}`,
        `Where: ${meeting.location}`,
        ...(books ? [`Books: ${books}`] : []),
      ];
};

const rsvpLine = (meeting: MeetingInfo, siteUrl: string, language: Language) =>
  `${language === 'fr' ? 'Dis-nous si tu viens :' : "Tell us if you're coming:"} ${siteUrl}/meetings/${meeting.id}`;

export const meetingPlanned = (
  meeting: MeetingInfo,
  siteUrl: string,
  language: Language,
): ClubMessage => {
  const isFrench = language === 'fr';
  const date = day(meeting.date, language);
  return {
    subject: isFrench
      ? `Rencontre du club de lecture le ${date}`
      : `Book club meeting on ${date}`,
    text: [
      isFrench ? 'Rencontre du club de lecture' : 'Book club meeting',
      ...meetingDetails(meeting, language),
      '',
      rsvpLine(meeting, siteUrl, language),
    ].join('\n'),
  };
};

export const meetingChanged = (
  meeting: MeetingInfo,
  previousDate: string,
  siteUrl: string,
  language: Language,
): ClubMessage => {
  const isFrench = language === 'fr';
  const date = day(meeting.date, language);
  const previous = day(previousDate, language);
  const news =
    previousDate === meeting.date
      ? isFrench
        ? 'La rencontre du club de lecture a changé. Voici les nouvelles informations :'
        : 'The book club meeting has changed. It is now:'
      : isFrench
        ? `La rencontre du club de lecture du ${previous} est déplacée. Voici les nouvelles informations :`
        : `The book club meeting on ${previous} has moved. It is now:`;
  return {
    subject: isFrench
      ? `Changement : rencontre du club de lecture le ${date}`
      : `Changed: book club meeting on ${date}`,
    text: [
      news,
      ...meetingDetails(meeting, language),
      '',
      rsvpLine(meeting, siteUrl, language),
    ].join('\n'),
  };
};

export const meetingCancelled = (
  meeting: MeetingInfo,
  language: Language,
): ClubMessage => {
  const date = day(meeting.date, language);
  return language === 'fr'
    ? {
        subject: `Annulée : rencontre du club de lecture du ${date}`,
        text: `La rencontre du club de lecture du ${date}, ${meeting.time}, est annulée.`,
      }
    : {
        subject: `Cancelled: book club meeting on ${date}`,
        text: `The book club meeting on ${date}, ${meeting.time}, is cancelled.`,
      };
};

export const datesAsked = (
  poll: {
    id: number;
    closesAt: string;
    time: string;
    location: string;
    options: Array<{ proposedDate: string }>;
  },
  siteUrl: string,
  language: Language,
): ClubMessage => {
  const isFrench = language === 'fr';
  const question = isFrench
    ? 'Quelles dates te conviennent pour la prochaine rencontre du club de lecture ?'
    : 'Which dates suit you for the next book club meeting?';
  const until = deadline(poll.closesAt, language);
  return {
    subject: question,
    text: [
      question,
      ...poll.options.map(
        (option) => `- ${day(option.proposedDate, language)}`,
      ),
      `${isFrench ? 'Heure et lieu :' : 'Time and place:'} ${poll.time}, ${poll.location}`,
      '',
      `${isFrench ? `Réponds jusqu’au ${until} :` : `Answer by ${until}:`} ${siteUrl}/date-surveys/${poll.id}`,
    ].join('\n'),
  };
};

export const suggestionsOpened = (
  session: SessionInfo,
  siteUrl: string,
  language: Language,
): ClubMessage => {
  const until = deadline(session.closesAt, language);
  const url = `${siteUrl}/surveys/${session.id}`;
  return language === 'fr'
    ? {
        subject: `Propose des livres : ${session.title}`,
        text: [
          `${session.title} : quels livres le club devrait-il lire ?`,
          '',
          `Propose les tiens jusqu’au ${until} : ${url}`,
        ].join('\n'),
      }
    : {
        subject: `Suggest books: ${session.title}`,
        text: [
          `${session.title}: which books should the club read?`,
          '',
          `Suggest yours by ${until}: ${url}`,
        ].join('\n'),
      };
};

export const votingOpened = (
  session: SessionInfo,
  siteUrl: string,
  language: Language,
): ClubMessage => {
  const until = deadline(session.closesAt, language);
  const url = `${siteUrl}/surveys/${session.id}`;
  return language === 'fr'
    ? {
        subject: `Vote pour tes livres : ${session.title}`,
        text: [
          `${session.title} : le vote est ouvert. Donne des points à tes livres préférés.`,
          '',
          `Vote jusqu’au ${until} : ${url}`,
        ].join('\n'),
      }
    : {
        subject: `Vote for your books: ${session.title}`,
        text: [
          `${session.title}: voting is open. Give points to your favourite books.`,
          '',
          `Vote by ${until}: ${url}`,
        ].join('\n'),
      };
};

export const booksChosen = (
  session: {
    id: number;
    title: string;
    options: Array<{ title: string; author: string; chosen: boolean }>;
  },
  siteUrl: string,
  language: Language,
): ClubMessage => {
  const isFrench = language === 'fr';
  return {
    subject: isFrench
      ? `Les livres sont choisis : ${session.title}`
      : `The books are chosen: ${session.title}`,
    text: [
      isFrench
        ? `${session.title} : les livres sont choisis.`
        : `${session.title}: the books are chosen.`,
      ...session.options
        .filter((option) => option.chosen)
        .map((option) => `- ${option.title}, ${option.author}`),
      '',
      `${isFrench ? 'Voir le résultat :' : 'See the result:'} ${siteUrl}/surveys/${session.id}`,
    ].join('\n'),
  };
};

export const datesLastChance = (
  poll: { id: number; closesAt: string },
  siteUrl: string,
  language: Language,
): ClubMessage => {
  const until = deadline(poll.closesAt, language);
  const url = `${siteUrl}/date-surveys/${poll.id}`;
  return language === 'fr'
    ? {
        subject: 'Dernière chance : quelles dates te conviennent ?',
        text: [
          'Tu n’as pas encore dit quelles dates te conviennent pour la prochaine rencontre du club de lecture.',
          '',
          `Réponds jusqu’au ${until} : ${url}`,
        ].join('\n'),
      }
    : {
        subject: 'Last chance: which dates suit you?',
        text: [
          "You haven't said yet which dates suit you for the next book club meeting.",
          '',
          `Answer by ${until}: ${url}`,
        ].join('\n'),
      };
};

export const votingLastChance = (
  session: SessionInfo,
  siteUrl: string,
  language: Language,
): ClubMessage => {
  const until = deadline(session.closesAt, language);
  const url = `${siteUrl}/surveys/${session.id}`;
  return language === 'fr'
    ? {
        subject: `Dernière chance pour voter : ${session.title}`,
        text: [
          `${session.title} : tu n’as pas encore voté.`,
          '',
          `Vote jusqu’au ${until} : ${url}`,
        ].join('\n'),
      }
    : {
        subject: `Last chance to vote: ${session.title}`,
        text: [
          `${session.title}: you haven't voted yet.`,
          '',
          `Vote by ${until}: ${url}`,
        ].join('\n'),
      };
};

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

// The reminders. Those who already answered are not asked again.
const reminderText = (
  opening: string,
  meeting: MeetingInfo,
  answered: boolean,
  siteUrl: string,
  language: Language,
) => {
  const change =
    language === 'fr'
      ? 'Un changement ? Modifie ta réponse :'
      : 'Change of plans? Update your answer:';
  return [
    opening,
    ...meetingDetails(meeting, language),
    '',
    answered
      ? `${change} ${siteUrl}/meetings/${meeting.id}`
      : rsvpLine(meeting, siteUrl, language),
  ].join('\n');
};

export const meetingInAWeek = (
  meeting: MeetingInfo,
  answered: boolean,
  siteUrl: string,
  language: Language,
): ClubMessage => {
  const isFrench = language === 'fr';
  const date = day(meeting.date, language);
  return {
    subject: isFrench
      ? `Dans une semaine : rencontre du club de lecture le ${date}`
      : `In a week: book club meeting on ${date}`,
    text: reminderText(
      isFrench
        ? 'La prochaine rencontre du club de lecture a lieu dans une semaine.'
        : 'The next book club meeting is in a week.',
      meeting,
      answered,
      siteUrl,
      language,
    ),
  };
};

export const meetingTomorrow = (
  meeting: MeetingInfo,
  answered: boolean,
  siteUrl: string,
  language: Language,
): ClubMessage => {
  const isFrench = language === 'fr';
  const subject = isFrench
    ? 'Demain : rencontre du club de lecture'
    : 'Tomorrow: book club meeting';
  const question = isFrench ? 'Est-ce que tu viens ?' : 'Are you coming?';
  return {
    subject: answered ? subject : `${subject}. ${question}`,
    text: reminderText(
      isFrench
        ? 'La rencontre du club de lecture a lieu demain.'
        : 'The book club meeting is tomorrow.',
      meeting,
      answered,
      siteUrl,
      language,
    ),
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

export const orderStarted = (
  order: {
    id: number;
    title: string;
    closesAt: string;
    coordinator: { name: string };
    books: Array<{ title: string; author: string }>;
  },
  siteUrl: string,
  language: Language,
): ClubMessage => {
  const isFrench = language === 'fr';
  const until = deadline(order.closesAt, language);
  const url = `${siteUrl}/orders/${order.id}`;
  return {
    subject: isFrench
      ? `Commande de livres : ${order.title}`
      : `Book order: ${order.title}`,
    text: [
      isFrench
        ? `${order.title} : quels livres veux-tu commander ?`
        : `${order.title}: which books do you want to order?`,
      ...order.books.map((book) => `- ${book.title}, ${book.author}`),
      isFrench
        ? `Qui passe la commande : ${order.coordinator.name}`
        : `Who places the order: ${order.coordinator.name}`,
      '',
      `${isFrench ? `Choisis jusqu’au ${until} :` : `Choose by ${until}:`} ${url}`,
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

// For organizers, the day after a deadline.
export const datesReady = (
  poll: { id: number },
  siteUrl: string,
  language: Language,
): ClubMessage => {
  const url = `${siteUrl}/date-surveys/${poll.id}`;
  return language === 'fr'
    ? {
        subject: 'À toi de jouer : confirme la date de la rencontre',
        text: `Les membres ne peuvent plus répondre sur les dates de la prochaine rencontre.\n\nConfirme une date : ${url}`,
      }
    : {
        subject: 'Your turn: confirm the meeting date',
        text: `Members can no longer answer about dates for the next meeting.\n\nConfirm a date: ${url}`,
      };
};

export const suggestionsReady = (
  session: { id: number; title: string },
  siteUrl: string,
  language: Language,
): ClubMessage => {
  const url = `${siteUrl}/surveys/${session.id}`;
  return language === 'fr'
    ? {
        subject: `À toi de jouer : ouvre le vote, ${session.title}`,
        text: `${session.title} : les membres ne peuvent plus proposer de livres.\n\nOuvre le vote : ${url}`,
      }
    : {
        subject: `Your turn: open voting, ${session.title}`,
        text: `${session.title}: members can no longer suggest books.\n\nOpen voting: ${url}`,
      };
};

export const votingReady = (
  session: { id: number; title: string },
  siteUrl: string,
  language: Language,
): ClubMessage => {
  const url = `${siteUrl}/surveys/${session.id}`;
  return language === 'fr'
    ? {
        subject: `À toi de jouer : clos le vote, ${session.title}`,
        text: `${session.title} : les membres ne peuvent plus voter.\n\nClos le vote pour voir les livres choisis : ${url}`,
      }
    : {
        subject: `Your turn: close voting, ${session.title}`,
        text: `${session.title}: members can no longer vote.\n\nClose voting to see the chosen books: ${url}`,
      };
};

// About suggestions for the app. The first is for organizers, the others only
// for the member who made it.
type AppSuggestion = { id: number; title: string };

export const suggestionToReview = (
  { id, title, isAnswer }: AppSuggestion & { isAnswer: boolean },
  siteUrl: string,
  language: Language,
): ClubMessage => {
  const url = `${siteUrl}/manage/suggestions/${id}`;
  return language === 'fr'
    ? {
        subject: `${isAnswer ? 'Réponse à ta question' : 'Nouvelle suggestion'} : ${title}`,
        text: `${isAnswer ? 'Un membre a répondu à une question sur sa suggestion' : 'Un membre a une suggestion pour l’application'} : ${title}\n\nÀ toi de décider : ${url}`,
      }
    : {
        subject: `${isAnswer ? 'Question answered' : 'New suggestion'}: ${title}`,
        text: `${isAnswer ? 'A member answered a question about their suggestion' : 'A member has a suggestion for the app'}: ${title}\n\nDecide what to do: ${url}`,
      };
};

export const suggestionQuestion = (
  { id, title, question }: AppSuggestion & { question: string },
  siteUrl: string,
  language: Language,
): ClubMessage => {
  const url = `${siteUrl}/suggestions/${id}`;
  return language === 'fr'
    ? {
        subject: `Une question sur ta suggestion : ${title}`,
        text: `L’organisation a une question sur ta suggestion « ${title} » :\n\n${question}\n\nRéponds ici : ${url}`,
      }
    : {
        subject: `A question about your suggestion: ${title}`,
        text: `The organizers have a question about your suggestion “${title}”:\n\n${question}\n\nAnswer here: ${url}`,
      };
};

export const suggestionApproved = (
  { id, title }: AppSuggestion,
  siteUrl: string,
  language: Language,
): ClubMessage => {
  const url = `${siteUrl}/suggestions/${id}`;
  return language === 'fr'
    ? {
        subject: `Ta suggestion est acceptée : ${title}`,
        text: `L’organisation a accepté ta suggestion « ${title} ». Tu recevras un e-mail quand elle sera en ligne.\n\n${url}`,
      }
    : {
        subject: `Your suggestion is approved: ${title}`,
        text: `The organizers approved your suggestion “${title}”. You will get an email when it is live.\n\n${url}`,
      };
};

export const suggestionDeclined = (
  { id, title, reason }: AppSuggestion & { reason: string | null },
  siteUrl: string,
  language: Language,
): ClubMessage => {
  const url = `${siteUrl}/suggestions/${id}`;
  return language === 'fr'
    ? {
        subject: `Ta suggestion n’est pas retenue : ${title}`,
        text: `L’organisation n’a pas retenu ta suggestion « ${title} ».\n\n${reason ?? 'Nous avons décidé de ne pas la réaliser.'}\n\n${url}`,
      }
    : {
        subject: `Your suggestion was declined: ${title}`,
        text: `The organizers declined your suggestion “${title}”.\n\n${reason ?? 'We decided not to go ahead with this.'}\n\n${url}`,
      };
};

export const suggestionLive = (
  { id, title }: AppSuggestion,
  siteUrl: string,
  language: Language,
): ClubMessage => {
  const url = `${siteUrl}/suggestions/${id}`;
  return language === 'fr'
    ? {
        subject: `Ta suggestion est en ligne : ${title}`,
        text: `Ta suggestion « ${title} » est maintenant dans l’application. Merci !\n\n${url}`,
      }
    : {
        subject: `Your suggestion is live: ${title}`,
        text: `Your suggestion “${title}” is now in the app. Thank you!\n\n${url}`,
      };
};

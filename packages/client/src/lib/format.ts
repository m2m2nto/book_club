import { describeDay } from '@book-club/shared';

import { getLanguage } from './i18n';

const datePart = (date: Date, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat(
    getLanguage() === 'fr' ? 'fr-FR' : 'en-GB',
    options,
  ).format(date);

const describe = (date: Date) => {
  const day = describeDay(date, getLanguage());
  return date.getFullYear() === new Date().getFullYear()
    ? day
    : `${day} ${date.getFullYear()}`;
};

// French writes days and months in lower case, except where a line starts.
export const capitalize = (text: string) =>
  text.charAt(0).toUpperCase() + text.slice(1);

// '2027-01-13' → 'Wed 13 January 2027'; the year is left out when it is now.
export const formatDate = (date: string) =>
  describe(new Date(`${date}T12:00:00`));

// The day of a moment, such as when something was sent.
export const formatDay = (moment: string) => describe(new Date(moment));

// '2027-01' or '2027-01-13' → 'January 2027'
export const formatMonth = (date: string) =>
  datePart(new Date(`${date.slice(0, 7)}-01T12:00:00`), {
    month: 'long',
    year: 'numeric',
  });

export const formatDeadline = (moment: string) => {
  const date = new Date(moment);
  const time = datePart(date, { hour: '2-digit', minute: '2-digit' });
  return time === '23:59' ? describe(date) : `${describe(date)}, ${time}`;
};

// Deadlines are chosen as a day and last until the end of it.
export const endOfDay = (date: string) =>
  new Date(`${date}T23:59:00`).toISOString();

// The day a deadline was chosen as, for a date field.
export const dayOf = (moment: string) =>
  new Intl.DateTimeFormat('en-CA', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(moment));

export const isPast = (moment: string) =>
  new Date(moment).getTime() < Date.now();

export const today = () =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Luxembourg',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());

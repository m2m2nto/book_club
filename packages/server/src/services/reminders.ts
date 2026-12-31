import cron from 'node-cron';
import { and, eq, inArray } from 'drizzle-orm';

import {
  datesLastChance,
  datesReady,
  meetingInAWeek,
  meetingTomorrow,
  suggestionsReady,
  votingLastChance,
  votingReady,
} from '../../../shared/src/messages.js';
import { db } from '../db/client.js';
import {
  bookSurveysTable,
  bookSurveyVotesTable,
  dateSurveysTable,
  dateSurveyVotesTable,
  meetingsTable,
  reminderDeliveriesTable,
  rsvpsTable,
  usersTable,
} from '../db/schema.js';
import { env } from '../env.js';
import { isEmailConfigured, sendEmail, withOptOutNote } from './email.js';
import { getMeetingBooks } from './meeting-books.js';
import { notifyMembers } from './notifications.js';
import { updateApprovedSuggestions } from './suggestion-job.js';

export const getLuxembourgDateString = (date: Date) => {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Luxembourg',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
};

const addDays = (dateString: string, days: number) => {
  const date = new Date(`${dateString}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return getLuxembourgDateString(date);
};

const alreadyDelivered = async (
  meetingId: number,
  userId: number,
  type: 'seven-day' | 'one-day',
) =>
  await db
    .select()
    .from(reminderDeliveriesTable)
    .where(
      and(
        eq(reminderDeliveriesTable.meetingId, meetingId),
        eq(reminderDeliveriesTable.userId, userId),
        eq(reminderDeliveriesTable.type, type),
      ),
    )
    .get();

const recordDelivery = async (
  meetingId: number,
  userId: number,
  type: 'seven-day' | 'one-day',
) => {
  await db
    .insert(reminderDeliveriesTable)
    .values({ meetingId, userId, type })
    .run();
};

// One failed email must not stop the rest of the batch.
const trySendEmail = async (email: Parameters<typeof sendEmail>[0]) => {
  try {
    await sendEmail(email);
    return true;
  } catch (error) {
    console.error('[reminders] Failed to send email', error);
    return false;
  }
};

const reminders = [
  { type: 'seven-day', daysBefore: 7, message: meetingInAWeek },
  { type: 'one-day', daysBefore: 1, message: meetingTomorrow },
] as const;

export const sendReminderBatchForDate = async (date: string) => {
  for (const { type, daysBefore, message } of reminders) {
    const meetings = await db
      .select()
      .from(meetingsTable)
      .where(
        and(
          eq(meetingsTable.date, addDays(date, daysBefore)),
          eq(meetingsTable.status, 'scheduled'),
        ),
      )
      .all();
    const books = await getMeetingBooks(meetings.map((meeting) => meeting.id));

    for (const meeting of meetings) {
      const recipients = await db
        .select({
          id: usersTable.id,
          email: usersTable.email,
          language: usersTable.language,
          answer: rsvpsTable.status,
        })
        .from(usersTable)
        .leftJoin(
          rsvpsTable,
          and(
            eq(rsvpsTable.userId, usersTable.id),
            eq(rsvpsTable.meetingId, meeting.id),
          ),
        )
        .where(
          and(
            eq(usersTable.active, true),
            eq(usersTable.emailReminderOptOut, false),
            type === 'one-day'
              ? eq(usersTable.dayBeforeReminderOptOut, false)
              : undefined,
          ),
        )
        .all();

      for (const { id, email, language, answer } of recipients) {
        // Those not coming need no reminder of the day itself.
        if (type === 'one-day' && answer === 'no') continue;
        if (await alreadyDelivered(meeting.id, id, type)) continue;
        const { subject, text } = message(
          { ...meeting, books: books.get(meeting.id) ?? [] },
          answer !== null,
          env.clientUrl,
          language ?? 'en',
        );
        const sent = await trySendEmail({
          to: email,
          subject,
          text: withOptOutNote(text, language ?? 'en'),
        });
        if (sent) await recordDelivery(meeting.id, id, type);
      }
    }
  }
};

// The day before a date poll or a vote closes, reminds those who have not
// answered. Nothing is recorded: the job runs once a day.
export const sendLastChanceEmails = async (date: string) => {
  const closesTomorrow = ({ closesAt }: { closesAt: string }) =>
    getLuxembourgDateString(new Date(closesAt)) === addDays(date, 1);

  const polls = await db
    .select()
    .from(dateSurveysTable)
    .where(eq(dateSurveysTable.status, 'open'))
    .all();
  for (const poll of polls.filter(closesTomorrow)) {
    const answered = await db
      .selectDistinct({ userId: dateSurveyVotesTable.userId })
      .from(dateSurveyVotesTable)
      .where(eq(dateSurveyVotesTable.dateSurveyId, poll.id))
      .all();
    await notifyMembers(
      (language) => datesLastChance(poll, env.clientUrl, language),
      {
        except: answered.map((row) => row.userId),
      },
    );
  }

  const sessions = await db
    .select()
    .from(bookSurveysTable)
    .where(eq(bookSurveysTable.status, 'open'))
    .all();
  for (const session of sessions.filter(closesTomorrow)) {
    const voted = await db
      .selectDistinct({ userId: bookSurveyVotesTable.userId })
      .from(bookSurveyVotesTable)
      .where(eq(bookSurveyVotesTable.surveyId, session.id))
      .all();
    await notifyMembers(
      (language) => votingLastChance(session, env.clientUrl, language),
      {
        except: voted.map((row) => row.userId),
      },
    );
  }
};

// The day after a deadline, tells organizers what is waiting for them. Like the
// last-chance emails, nothing is recorded.
export const sendOrganizerAlerts = async (date: string) => {
  const closedYesterday = ({ closesAt }: { closesAt: string }) =>
    getLuxembourgDateString(new Date(closesAt)) === addDays(date, -1);

  const polls = await db
    .select()
    .from(dateSurveysTable)
    .where(eq(dateSurveysTable.status, 'open'))
    .all();
  for (const poll of polls.filter(closedYesterday)) {
    await notifyMembers(
      (language) => datesReady(poll, env.clientUrl, language),
      { adminsOnly: true },
    );
  }

  const sessions = await db
    .select()
    .from(bookSurveysTable)
    .where(inArray(bookSurveysTable.status, ['suggesting', 'open']))
    .all();
  for (const session of sessions.filter(closedYesterday)) {
    const message = session.status === 'open' ? votingReady : suggestionsReady;
    await notifyMembers(
      (language) => message(session, env.clientUrl, language),
      { adminsOnly: true },
    );
  }
};

export const runReminderJob = async () => {
  if (!isEmailConfigured()) {
    console.warn('[reminders] Skipped: SMTP is not configured.');
    return;
  }

  const today = getLuxembourgDateString(new Date());
  await sendReminderBatchForDate(today);
  await sendLastChanceEmails(today);
  await sendOrganizerAlerts(today);
};

export const startReminderScheduler = () => {
  cron.schedule(
    '0 8 * * *',
    () => {
      runReminderJob()
        .catch((error) => {
          console.error('[reminders] Job failed', error);
        })
        .then(updateApprovedSuggestions)
        .catch((error) => {
          console.error('[suggestions] Job failed', error);
        });
    },
    {
      timezone: 'Europe/Luxembourg',
    },
  );
};

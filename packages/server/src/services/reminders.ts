import cron from 'node-cron';
import { and, eq, notInArray } from 'drizzle-orm';

import { db } from '../db/client.js';
import {
  meetingsTable,
  reminderDeliveriesTable,
  rsvpsTable,
  usersTable,
} from '../db/schema.js';
import {
  isEmailConfigured,
  renderOneDayFollowUp,
  renderRsvpRequest,
  renderSevenDayReminder,
  sendEmail,
  withOptOutNote,
} from './email.js';
import { getMeetingBooks } from './meeting-books.js';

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

export const sendReminderBatchForDate = async (date: string) => {
  const sevenDayMeetings = await db
    .select()
    .from(meetingsTable)
    .where(
      and(
        eq(meetingsTable.date, addDays(date, 7)),
        eq(meetingsTable.status, 'scheduled'),
      ),
    )
    .all();

  const oneDayMeetings = await db
    .select()
    .from(meetingsTable)
    .where(
      and(
        eq(meetingsTable.date, addDays(date, 1)),
        eq(meetingsTable.status, 'scheduled'),
      ),
    )
    .all();

  const books = await getMeetingBooks(
    [...sevenDayMeetings, ...oneDayMeetings].map((meeting) => meeting.id),
  );
  const describeBooks = (meetingId: number) =>
    (books.get(meetingId) ?? []).map((book) => book.title).join(', ') ||
    'Book Club Meeting';

  for (const meeting of sevenDayMeetings) {
    const recipients = await db
      .select({
        id: usersTable.id,
        email: usersTable.email,
        name: usersTable.name,
      })
      .from(usersTable)
      .where(
        and(
          eq(usersTable.active, true),
          eq(usersTable.emailReminderOptOut, false),
        ),
      )
      .all();

    for (const recipient of recipients) {
      if (await alreadyDelivered(meeting.id, recipient.id, 'seven-day'))
        continue;
      const title = describeBooks(meeting.id);
      const reminder = renderSevenDayReminder({
        meetingTitle: title,
        date: meeting.date,
        time: meeting.time,
        location: meeting.location,
        meetingId: meeting.id,
      });
      const rsvpRequest = renderRsvpRequest({
        meetingTitle: title,
        date: meeting.date,
        time: meeting.time,
        location: meeting.location,
        meetingId: meeting.id,
      });
      const sent = await trySendEmail({
        to: recipient.email,
        subject: reminder.subject,
        text: withOptOutNote(`${reminder.text}\n\n${rsvpRequest.text}`),
      });
      if (sent) await recordDelivery(meeting.id, recipient.id, 'seven-day');
    }
  }

  for (const meeting of oneDayMeetings) {
    const respondedUserIds = (
      await db
        .select({ userId: rsvpsTable.userId })
        .from(rsvpsTable)
        .where(eq(rsvpsTable.meetingId, meeting.id))
        .all()
    ).map((row) => row.userId);

    const recipients = await db
      .select({
        id: usersTable.id,
        email: usersTable.email,
        name: usersTable.name,
      })
      .from(usersTable)
      .where(
        respondedUserIds.length
          ? and(
              eq(usersTable.active, true),
              eq(usersTable.emailReminderOptOut, false),
              notInArray(usersTable.id, respondedUserIds),
            )
          : and(
              eq(usersTable.active, true),
              eq(usersTable.emailReminderOptOut, false),
            ),
      )
      .all();

    for (const recipient of recipients) {
      if (await alreadyDelivered(meeting.id, recipient.id, 'one-day')) continue;
      const reminder = renderOneDayFollowUp({
        meetingTitle: describeBooks(meeting.id),
        date: meeting.date,
        time: meeting.time,
        location: meeting.location,
        meetingId: meeting.id,
      });
      const sent = await trySendEmail({
        to: recipient.email,
        subject: reminder.subject,
        text: withOptOutNote(reminder.text),
      });
      if (sent) await recordDelivery(meeting.id, recipient.id, 'one-day');
    }
  }
};

export const runReminderJob = async () => {
  if (!isEmailConfigured()) {
    console.warn('[reminders] Skipped: SMTP is not configured.');
    return;
  }

  await sendReminderBatchForDate(getLuxembourgDateString(new Date()));
};

export const startReminderScheduler = () => {
  cron.schedule(
    '0 8 * * *',
    () => {
      runReminderJob().catch((error) => {
        console.error('[reminders] Job failed', error);
      });
    },
    {
      timezone: 'Europe/Luxembourg',
    },
  );
};

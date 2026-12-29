import { beforeEach, describe, expect, it, vi } from 'vitest';

import { db } from '../db/client.js';
import { resetDatabase } from '../db/test-cleanup.js';
import {
  booksTable,
  meetingBooksTable,
  meetingsTable,
  reminderDeliveriesTable,
  rsvpsTable,
  usersTable,
} from '../db/schema.js';
import * as emailService from './email.js';
import { sendReminderBatchForDate } from './reminders.js';

describe('reminder scheduling', () => {
  beforeEach(async () => {
    await resetDatabase();
    await db.delete(reminderDeliveriesTable).run();
  });

  it('sends 7-day reminders once and respects opt-out', async () => {
    const users = await db
      .insert(usersTable)
      .values([
        {
          email: 'admin@example.com',
          name: 'Admin',
          role: 'admin',
          active: true,
          emailReminderOptOut: false,
        },
        {
          email: 'member@example.com',
          name: 'Member',
          role: 'user',
          active: true,
          emailReminderOptOut: false,
        },
        {
          email: 'optout@example.com',
          name: 'Opt Out',
          role: 'user',
          active: true,
          emailReminderOptOut: true,
        },
      ])
      .returning()
      .all();

    const book = await db
      .insert(booksTable)
      .values({ title: 'Dune', author: 'Frank Herbert', status: 'reading' })
      .returning()
      .get();
    const meeting = await db
      .insert(meetingsTable)
      .values({
        date: '2099-12-08',
        time: '19:00',
        location: 'Library',
        status: 'scheduled',
      })
      .returning()
      .get();
    await db
      .insert(meetingBooksTable)
      .values({ meetingId: meeting.id, bookId: book.id })
      .run();

    const sendSpy = vi
      .spyOn(emailService, 'sendEmail')
      .mockResolvedValue({ delivered: false, mode: 'dev-log', refused: 0 });

    await sendReminderBatchForDate('2099-12-01');
    await sendReminderBatchForDate('2099-12-01');

    expect(sendSpy).toHaveBeenCalledTimes(2);
    const { subject, text } = sendSpy.mock.calls[0]![0];
    expect(subject).toBe('In a week: book club meeting on Tue 8 December 2099');
    expect(text).toContain('Books: Dune');
    // The details and the link appear once.
    expect(text.match(/Library/g)).toHaveLength(1);
    expect(text.match(/\/meetings\//g)).toHaveLength(1);
    expect(await db.select().from(reminderDeliveriesTable).all()).toHaveLength(
      2,
    );
    expect(users).toHaveLength(3);

    sendSpy.mockRestore();
  });

  it('keeps going when an email fails and only records sent ones', async () => {
    await db
      .insert(usersTable)
      .values([
        { email: 'one@example.com', name: 'One' },
        { email: 'two@example.com', name: 'Two' },
      ])
      .run();
    await db
      .insert(meetingsTable)
      .values({ date: '2099-12-08', time: '19:00', location: 'Library' })
      .run();

    const errorSpy = vi
      .spyOn(console, 'error')
      .mockImplementation(() => undefined);
    const sendSpy = vi
      .spyOn(emailService, 'sendEmail')
      .mockRejectedValueOnce(new Error('SMTP down'))
      .mockResolvedValue({ delivered: true, mode: 'smtp', refused: 0 });

    await sendReminderBatchForDate('2099-12-01');

    expect(sendSpy).toHaveBeenCalledTimes(2);
    expect(await db.select().from(reminderDeliveriesTable).all()).toHaveLength(
      1,
    );

    sendSpy.mockRestore();
    errorSpy.mockRestore();
  });

  it('writes the day before to all but those who said no or opted out', async () => {
    const users = await db
      .insert(usersTable)
      .values([
        {
          email: 'admin@example.com',
          name: 'Admin',
          role: 'admin',
          active: true,
          emailReminderOptOut: false,
        },
        {
          email: 'member@example.com',
          name: 'Member',
          role: 'user',
          active: true,
          emailReminderOptOut: false,
        },
        { email: 'no@example.com', name: 'No' },
        {
          email: 'quiet@example.com',
          name: 'Quiet',
          dayBeforeReminderOptOut: true,
        },
      ])
      .returning()
      .all();

    const meeting = await db
      .insert(meetingsTable)
      .values({
        date: '2099-12-02',
        time: '19:00',
        location: 'Library',
        bookId: null,
        status: 'scheduled',
      })
      .returning()
      .get();

    await db
      .insert(rsvpsTable)
      .values([
        { meetingId: meeting.id, userId: users[0]!.id, status: 'yes' },
        { meetingId: meeting.id, userId: users[2]!.id, status: 'no' },
      ])
      .run();

    const sendSpy = vi
      .spyOn(emailService, 'sendEmail')
      .mockResolvedValue({ delivered: false, mode: 'dev-log', refused: 0 });

    await sendReminderBatchForDate('2099-12-01');

    const [coming, silent] = sendSpy.mock.calls.map(([email]) => email);
    expect(sendSpy).toHaveBeenCalledTimes(2);
    expect(coming!.to).toBe('admin@example.com');
    expect(coming!.subject).toBe('Tomorrow: book club meeting');
    expect(coming!.text).toContain('When: Wed 2 December 2099, 19:00');
    expect(coming!.text).toContain('Change of plans?');
    expect(silent!.to).toBe('member@example.com');
    expect(silent!.subject).toContain('Are you coming?');
    expect(silent!.text).toContain("Tell us if you're coming:");
    sendSpy.mockRestore();
  });
});

import express from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { db } from '../db/client.js';
import { booksTable, usersTable } from '../db/schema.js';
import { resetDatabase } from '../db/test-cleanup.js';
import {
  sendLastChanceEmails,
  sendOrganizerAlerts,
  sendReminderBatchForDate,
} from '../services/reminders.js';
import * as emailService from '../services/email.js';
import { bookSurveysRouter } from './book-surveys.js';
import { calendarRouter } from './calendar.js';
import { dateSurveysRouter } from './date-surveys.js';
import { meetingsRouter } from './meetings.js';
import { settingsRouter } from './settings.js';

const createApp = (user: Express.User) => {
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    Object.assign(req, { isAuthenticated: () => true, user });
    next();
  });
  app.use('/settings', settingsRouter);
  app.use('/api/calendar', calendarRouter);
  app.use('/meetings', meetingsRouter);
  app.use('/polls', dateSurveysRouter);
  app.use('/sessions', bookSurveysRouter);
  return app;
};

const closesAt = '2099-12-29T22:59:00.000Z';
const details = { date: '2099-01-13', time: '19:00', location: 'Library' };

describe('notifying members', () => {
  let admin: ReturnType<typeof createApp>;
  let member: ReturnType<typeof createApp>;
  let bookId: number;
  const sendEmail = vi.spyOn(emailService, 'sendEmail');
  const lastEmail = () =>
    sendEmail.mock.lastCall![0] as {
      bcc: string[];
      subject: string;
      text: string;
      calendar?: string;
    };

  beforeEach(async () => {
    await resetDatabase();
    sendEmail.mockReset().mockResolvedValue({
      delivered: true,
      mode: 'smtp' as const,
      refused: 0,
    });
    const users = await db
      .insert(usersTable)
      .values([
        { email: 'admin@example.com', name: 'Admin', role: 'admin' },
        { email: 'member@example.com', name: 'Member' },
        { email: 'quiet@example.com', name: 'Q', emailReminderOptOut: true },
        { email: 'gone@example.com', name: 'Gone', active: false },
      ])
      .returning()
      .all();
    admin = createApp(users[0]!);
    member = createApp(users[1]!);
    const book = await db
      .insert(booksTable)
      .values({ title: 'Dune', author: 'Frank Herbert', status: 'pipeline' })
      .returning()
      .get();
    bookId = book.id;
  });

  const plan = (extra = {}) =>
    request(admin)
      .post('/meetings')
      .send({ ...details, bookIds: [bookId], ...extra });

  it('emails active members who have not opted out, only when asked', async () => {
    expect((await plan({ bookIds: [] })).body.data.emailed).toBeUndefined();
    expect(sendEmail).not.toHaveBeenCalled();

    const response = await plan({ notify: true });
    expect(response.body.data.emailed).toBe(2);
    expect(sendEmail).toHaveBeenCalledTimes(1);
    expect(lastEmail().bcc).toEqual([
      'admin@example.com',
      'member@example.com',
    ]);
    expect(lastEmail().text).toContain('Tue 13 January 2099, 19:00');
    expect(lastEmail().text).toContain('Books: Dune');
    expect(lastEmail().text).toContain(`/meetings/${response.body.data.id}`);
  });

  it('lets members turn their own emails off and on', async () => {
    const emailsOn = async (app: typeof admin) =>
      (await request(app).get('/settings')).body.data.emailsOn as boolean;
    const save = (on: unknown) =>
      request(member).patch('/settings').send({ emailsOn: on });

    expect(await emailsOn(member)).toBe(true);
    expect((await save('no')).status).toBe(422);
    await save(false);
    expect(await emailsOn(member)).toBe(false);
    expect(await emailsOn(admin)).toBe(true);
    await plan({ notify: true });
    expect(lastEmail().bcc).toEqual(['admin@example.com']);
    expect(lastEmail().text).toContain('To stop these emails');

    await save(true);
    await plan({ bookIds: [], notify: true });
    expect(lastEmail().bcc).toHaveLength(2);
  });

  it('writes to each member in their own language', async () => {
    const save = (language: string) =>
      request(member).patch('/settings').send({ language });
    expect((await save('de')).status).toBe(422);
    expect((await save('fr')).body.data).toMatchObject({
      emailsOn: true,
      dayBeforeOn: true,
      language: 'fr',
    });

    const response = await plan({ notify: true });
    expect(response.body.data.emailed).toBe(2);
    const emails = sendEmail.mock.calls.map(([email]) => email);
    expect(emails.map((email) => email.bcc)).toEqual([
      ['admin@example.com'],
      ['member@example.com'],
    ]);
    expect(emails[0]!.text).toContain('When: Tue 13 January 2099');
    expect(emails[0]!.calendar).toContain('SUMMARY:Book club: Dune');
    expect(emails[1]!.text).toContain('Quand : mardi 13 janvier 2099, 19:00');
    expect(emails[1]!.text).toContain('Pour ne plus recevoir ces e-mails');
    expect(emails[1]!.calendar).toContain('SUMMARY:Club de lecture : Dune');

    // One language failing is reported, and the other still goes out.
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    sendEmail.mockClear().mockRejectedValueOnce(new Error('SMTP down'));
    const failed = await plan({ bookIds: [], notify: true });
    expect(failed.body.data.emailed).toBeNull();
    expect(sendEmail).toHaveBeenCalledTimes(2);
    log.mockRestore();
  });

  it('keeps the meeting and says so when the email fails', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    sendEmail.mockRejectedValue(new Error('SMTP down'));
    const response = await plan({ notify: true });

    expect(response.status).toBe(201);
    expect(response.body.data.emailed).toBeNull();
    log.mockRestore();
  });

  it('emails about a moved or cancelled meeting, but not without a change', async () => {
    const { id } = (await plan()).body.data;
    const edit = (changes: object) =>
      request(admin)
        .patch(`/meetings/${id}`)
        .send({ ...details, bookIds: [bookId], ...changes, notify: true });

    await edit({});
    expect(sendEmail).not.toHaveBeenCalled();

    await edit({ date: '2099-01-20' });
    expect(lastEmail().text).toContain('on Tue 13 January 2099 has moved');
    expect(lastEmail().text).toContain('When: Tue 20 January 2099');

    await request(admin).delete(`/meetings/${id}?notify=true`);
    expect(lastEmail().subject).toMatch(/^Cancelled/);
    // Cancelling twice tells members once.
    await request(admin).delete(`/meetings/${id}?notify=true`);
    expect(sendEmail).toHaveBeenCalledTimes(2);
  });

  it('counts only the addresses the mail server accepted', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    sendEmail.mockResolvedValue({ delivered: true, mode: 'smtp', refused: 1 });
    expect((await plan({ notify: true })).body.data.emailed).toBe(1);
    log.mockRestore();
  });

  it('asks and reminds again when a meeting moves to another day', async () => {
    const { id } = (await plan()).body.data;
    const edit = (changes: object) =>
      request(admin).patch(`/meetings/${id}`).send(changes);
    const answers = async () =>
      (await request(member).get(`/meetings/${id}/rsvps`)).body.data.length;
    await request(member).put(`/meetings/${id}/rsvp`).send({ status: 'yes' });
    await sendReminderBatchForDate('2099-01-06');
    expect(sendEmail).toHaveBeenCalledTimes(2);

    // Another time or place on the same day keeps the answers.
    await edit({ time: '20:00' });
    expect(await answers()).toBe(1);
    await edit({ date: '2099-01-20' });
    expect(await answers()).toBe(0);
    await sendReminderBatchForDate('2099-01-13');
    expect(sendEmail).toHaveBeenCalledTimes(4);
    expect(lastEmail().text).toContain("Tell us if you're coming:");

    // Correcting the date of a meeting that took place keeps who came.
    await request(member).put(`/meetings/${id}/rsvp`).send({ status: 'yes' });
    await edit({ date: '2020-01-14', status: 'completed' });
    await edit({ date: '2020-01-15' });
    expect(await answers()).toBe(1);
  });

  it('lets members turn off only the day-before reminder', async () => {
    await plan();
    const saved = await request(member)
      .patch('/settings')
      .send({ dayBeforeOn: false });
    expect(saved.body.data).toMatchObject({
      emailsOn: true,
      dayBeforeOn: false,
    });
    await sendReminderBatchForDate('2099-01-12');
    expect(sendEmail.mock.calls.map(([email]) => email.to)).toEqual([
      'admin@example.com',
    ]);
    sendEmail.mockClear();
    await sendReminderBatchForDate('2099-01-06');
    expect(sendEmail).toHaveBeenCalledTimes(2);
  });

  it('tells organizers the day after a deadline', async () => {
    await request(admin)
      .post('/polls')
      .send({
        title: 'Next meeting',
        closesAt,
        dates: ['2100-01-13', '2100-01-20'],
        time: '19:00',
        location: 'Library',
      });
    const { id } = (
      await request(admin)
        .post('/sessions')
        .send({ title: '2100 reading list', closesAt })
    ).body.data;
    await sendOrganizerAlerts('2099-12-29');
    await sendOrganizerAlerts('2099-12-31');
    expect(sendEmail).not.toHaveBeenCalled();

    await sendOrganizerAlerts('2099-12-30');
    expect(sendEmail.mock.calls.map(([email]) => email.subject)).toEqual([
      'Your turn: confirm the meeting date',
      'Your turn: open voting, 2100 reading list',
    ]);
    expect(lastEmail().bcc).toEqual(['admin@example.com']);

    await request(member)
      .post(`/sessions/${id}/suggestions`)
      .send({ title: 'Piranesi', author: 'Susanna Clarke' });
    await request(admin)
      .patch(`/sessions/${id}/open-voting`)
      .send({ closesAt });
    await sendOrganizerAlerts('2099-12-30');
    expect(lastEmail().subject).toBe(
      'Your turn: close voting, 2100 reading list',
    );
  });

  it('gives each member a calendar that follows the meetings', async () => {
    const { id } = (await plan()).body.data;
    const url = new URL(
      (await request(member).get('/settings')).body.data.calendarUrl,
    ).pathname;
    // Calendar apps are not signed in; the address is the secret.
    const feed = await request(member).get(url);
    expect(feed.headers['content-type']).toContain('text/calendar');
    expect(feed.text).toContain('SUMMARY:Book club: Dune');
    expect(feed.text.match(/BEGIN:VCALENDAR/g)).toHaveLength(1);

    const adminUrl = new URL(
      (await request(admin).get('/settings')).body.data.calendarUrl,
    ).pathname;
    const mixed = url.replace(/\/\d+\//, `/${adminUrl.split('/')[3]}/`);
    expect((await request(member).get(mixed)).status).toBe(404);

    await request(admin).delete(`/meetings/${id}`);
    expect((await request(member).get(url)).text).not.toContain('VEVENT');
    await db.update(usersTable).set({ active: false }).run();
    expect((await request(member).get(url)).status).toBe(404);
  });

  it('emails about a date poll and the date it leads to', async () => {
    const poll = await request(admin)
      .post('/polls')
      .send({
        title: 'Next meeting',
        closesAt,
        dates: ['2099-01-13', '2099-01-20'],
        time: '19:00',
        location: 'Library',
        notify: true,
      });
    expect(lastEmail().text).toContain('- Tue 20 January 2099');
    // The deadline is 23:59 in Luxembourg.
    expect(lastEmail().text).toContain('Answer by Tue 29 December 2099');

    const { id, options } = poll.body.data;
    const closed = await request(admin)
      .patch(`/polls/${id}/close`)
      .send({ optionId: options[1].id, bookIds: [bookId], notify: true });
    expect(closed.body.data.emailed).toBe(2);
    expect(lastEmail().text).toContain('When: Tue 20 January 2099');
    expect(lastEmail().text).toContain('Books: Dune');
    expect(lastEmail().text).toContain(
      `/meetings/${closed.body.data.meetingId}`,
    );
  });

  it('offers the meeting as a calendar event', async () => {
    const { id } = (await plan({ location: 'Café; 2, rue X', notify: true }))
      .body.data;
    const file = await request(member).get(`/meetings/${id}/calendar.ics`);
    expect(file.headers['content-type']).toContain('text/calendar');
    for (const line of [
      'DTSTART;TZID=Europe/Luxembourg:20990113T190000',
      'SUMMARY:Book club: Dune',
      'LOCATION:Café\\; 2\\, rue X',
    ]) {
      expect(file.text).toContain(`\r\n${line}\r\n`);
      expect(lastEmail().calendar).toContain(line);
    }

    await request(admin).delete(`/meetings/${id}?notify=true`);
    expect(lastEmail().calendar).toBeUndefined();
    expect(
      (await request(member).get(`/meetings/${id}/calendar.ics`)).status,
    ).toBe(404);
  });

  it('reminds only those who have not answered, the day before it closes', async () => {
    const poll = (
      await request(admin)
        .post('/polls')
        .send({
          title: 'Next meeting',
          closesAt,
          dates: ['2100-01-13', '2100-01-20'],
          time: '19:00',
          location: 'Library',
        })
    ).body.data;
    await request(admin)
      .post(`/polls/${poll.id}/vote`)
      .send({ optionIds: [poll.options[0].id] });
    const { id } = (
      await request(admin)
        .post('/sessions')
        .send({ title: '2100 reading list', closesAt })
    ).body.data;
    await request(admin)
      .post(`/sessions/${id}/suggestions`)
      .send({ title: 'Piranesi', author: 'Susanna Clarke' });
    // Still collecting suggestions, so only the poll counts.
    await sendLastChanceEmails('2099-12-28');
    expect(sendEmail).toHaveBeenCalledTimes(1);
    expect(lastEmail().bcc).toEqual(['member@example.com']);
    expect(lastEmail().text).toContain('Answer by Tue 29 December 2099');

    const session = (
      await request(admin)
        .patch(`/sessions/${id}/open-voting`)
        .send({ closesAt })
    ).body.data;
    await request(member)
      .post(`/sessions/${id}/vote`)
      .send({ votes: [{ optionId: session.options[0].id, points: 5 }] });
    sendEmail.mockClear();
    await sendLastChanceEmails('2099-12-27');
    await sendLastChanceEmails('2099-12-29');
    expect(sendEmail).not.toHaveBeenCalled();

    await sendLastChanceEmails('2099-12-28');
    expect(sendEmail).toHaveBeenCalledTimes(2);
    expect(lastEmail().subject).toBe('Last chance to vote: 2100 reading list');
    expect(lastEmail().bcc).toEqual(['admin@example.com']);
  });

  it('emails at each stage of the yearly session', async () => {
    const session = await request(admin)
      .post('/sessions')
      .send({ title: '2100 reading list', closesAt, notify: true });
    expect(lastEmail().subject).toBe('Suggest books: 2100 reading list');

    const { id } = session.body.data;
    await request(member)
      .post(`/sessions/${id}/suggestions`)
      .send({ title: 'Piranesi', author: 'Susanna Clarke' });
    await request(admin)
      .patch(`/sessions/${id}/open-voting`)
      .send({ closesAt, notify: true });
    expect(lastEmail().subject).toBe('Vote for your books: 2100 reading list');

    await request(admin).patch(`/sessions/${id}/close`).send({ notify: true });
    expect(lastEmail().text).toContain('- Piranesi, Susanna Clarke');
    expect(sendEmail).toHaveBeenCalledTimes(3);
  });

  it('waits for a tie to be settled before sending the result', async () => {
    const session = await request(admin)
      .post('/sessions')
      .send({ title: '2100 reading list', closesAt });
    const { id } = session.body.data;
    for (let index = 0; index < 13; index += 1) {
      await request(member)
        .post(`/sessions/${id}/suggestions`)
        .send({ title: `Book ${index}`, author: 'Author' });
    }
    await request(admin)
      .patch(`/sessions/${id}/open-voting`)
      .send({ closesAt });
    const closed = await request(admin)
      .patch(`/sessions/${id}/close`)
      .send({ notify: true });
    expect(closed.body.data.status).toBe('tie-break-required');
    expect(sendEmail).not.toHaveBeenCalled();

    await request(admin)
      .patch(`/sessions/${id}/resolve-tie`)
      .send({
        bookIds: closed.body.data.tieBreak.bookIds.slice(0, 12),
        notify: true,
      });
    expect(lastEmail().subject).toMatch(/^The books are chosen/);
  });
});

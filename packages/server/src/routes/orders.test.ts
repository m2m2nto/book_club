import express from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';

import { createApp } from '../app.js';
import { db } from '../db/client.js';
import {
  booksTable,
  orderAnswersTable,
  orderBooksTable,
  orderChoicesTable,
  ordersTable,
  usersTable,
  type User,
} from '../db/schema.js';
import { resetDatabase } from '../db/test-cleanup.js';
import { dashboardRouter } from './dashboard.js';
import { ordersRouter } from './orders.js';

const later = () => new Date(Date.now() + 86_400_000).toISOString();
const earlier = () => new Date(Date.now() - 60_000).toISOString();

describe('orders', () => {
  let app: express.Express;
  let viewer: User;
  let admin: User;
  let ada: User;
  let ben: User;
  let gone: User;

  beforeEach(async () => {
    await resetDatabase();
    const users = await db
      .insert(usersTable)
      .values([
        { email: 'admin@example.com', name: 'Admin', role: 'admin' },
        { email: 'ada@example.com', name: 'Ada' },
        { email: 'ben@example.com', name: 'Ben' },
        { email: 'gone@example.com', name: 'Gone', active: false },
      ])
      .returning()
      .all();
    [admin, ada, ben, gone] = users as [User, User, User, User];
    viewer = ada;
    app = express();
    app.use(express.json());
    app.use((req, _res, next) => {
      Object.assign(req, { isAuthenticated: () => true, user: viewer });
      next();
    });
    app.use('/orders', ordersRouter);
    app.use('/dashboard', dashboardRouter);
  });

  const start = (changes: object = {}) =>
    request(app)
      .post('/orders')
      .send({
        title: 'Spring order',
        closesAt: later(),
        coordinatorUserId: ben.id,
        books: [
          { title: 'Kindred', author: 'Octavia E. Butler' },
          { title: 'Foundation', author: 'Isaac Asimov', coverUrl: '' },
        ],
        ...changes,
      });
  const choose = (id: number, bookIds: unknown) =>
    request(app).put(`/orders/${id}/choices`).send({ bookIds });
  const close = () => db.update(ordersTable).set({ closesAt: earlier() }).run();
  const homeOrders = async () =>
    (await request(app).get('/dashboard')).body.data.orders;

  it('lets any member start an order and name a coordinator', async () => {
    const { status, body } = await start();

    expect(status).toBe(201);
    expect(body.data).toMatchObject({
      title: 'Spring order',
      createdByUserId: ada.id,
      coordinator: { id: ben.id, name: 'Ben' },
      answered: false,
      books: [
        { title: 'Kindred', coverUrl: null, members: [] },
        { title: 'Foundation', coverUrl: null, members: [] },
      ],
    });
    const list = (await request(app).get('/orders')).body.data;
    expect(list).toHaveLength(1);
    // Books typed in for an order stay out of the club's list.
    expect(await db.$count(booksTable)).toBe(0);
  });

  it.each([
    ['no name', { title: ' ' }],
    ['no books', { books: [] }],
    ['a deadline that has passed', { closesAt: earlier() }],
    ['an unknown coordinator', { coordinatorUserId: 999_999 }],
    [
      'the same book twice',
      {
        books: [
          { title: 'Kindred', author: 'Butler' },
          { title: 'kindred ', author: 'butler' },
        ],
      },
    ],
  ])('refuses an order with %s', async (_reason, changes) => {
    expect((await start(changes)).status).toBe(422);
    expect(await db.$count(ordersTable)).toBe(0);
  });

  it('refuses a coordinator who left the club', async () => {
    expect((await start({ coordinatorUserId: gone.id })).status).toBe(422);
  });

  it('lists active members by name only', async () => {
    const { data } = (await request(app).get('/orders/members')).body;
    expect(data).toEqual(
      [ada, admin, ben].map(({ id, name }) => ({ id, name })),
    );
  });

  it('shows everyone who chose each book, and lets members change', async () => {
    const order = (await start()).body.data;
    const [kindred, foundation] = order.books;
    await choose(order.id, [kindred.id, foundation.id, kindred.id]);
    viewer = ben;
    await choose(order.id, [kindred.id]);
    viewer = ada;
    await choose(order.id, [kindred.id]);

    viewer = admin;
    const { data } = (await request(app).get(`/orders/${order.id}`)).body;
    expect(data.answered).toBe(false);
    expect(data.books[0].members).toEqual([
      { id: ada.id, name: 'Ada' },
      { id: ben.id, name: 'Ben' },
    ]);
    expect(data.books[1].members).toEqual([]);
  });

  it('counts wanting nothing as an answer', async () => {
    const order = (await start()).body.data;
    expect(await homeOrders()).toMatchObject([{ answered: false }]);
    const answer = await choose(order.id, []);
    expect(answer.body.data.answered).toBe(true);
    expect(await homeOrders()).toMatchObject([{ answered: true }]);
    viewer = ben;
    expect(await homeOrders()).toMatchObject([{ answered: false }]);
  });

  it('refuses books from another order', async () => {
    const first = (await start()).body.data;
    const second = (await start()).body.data;
    expect((await choose(first.id, [second.books[0].id])).status).toBe(422);
    expect((await choose(first.id, 'all')).status).toBe(422);
    expect(await db.$count(orderAnswersTable)).toBe(0);
  });

  it('keeps choices but takes no more after the deadline', async () => {
    const order = (await start()).body.data;
    await choose(order.id, [order.books[0].id]);
    await close();

    expect((await choose(order.id, [])).body.error.code).toBe('ORDER_CLOSED');
    expect(await homeOrders()).toEqual([]);
    const { data } = (await request(app).get(`/orders/${order.id}`)).body;
    expect(data.books[0].members).toHaveLength(1);
  });

  it('can be corrected by who started it and by organizers only', async () => {
    const order = (await start()).body.data;
    const path = `/orders/${order.id}`;
    await close();

    viewer = ben; // Coordinating does not make it theirs to change.
    expect(
      (await request(app).patch(path).send({ closesAt: later() })).status,
    ).toBe(403);
    expect((await request(app).delete(path)).status).toBe(403);

    viewer = ada;
    const changed = await request(app)
      .patch(path)
      .send({ coordinatorUserId: admin.id });
    expect(changed.body.data.coordinator.name).toBe('Admin');
    for (const body of [
      {},
      { closesAt: earlier() },
      { coordinatorUserId: gone.id },
    ]) {
      expect((await request(app).patch(path).send(body)).status).toBe(422);
    }

    viewer = admin;
    const reopened = await request(app).patch(path).send({ closesAt: later() });
    expect(reopened.status).toBe(200);
    expect((await choose(order.id, [order.books[0].id])).status).toBe(200);
  });

  it('is deleted with its books and choices, and no other', async () => {
    const order = (await start()).body.data;
    const other = (await start()).body.data;
    await choose(order.id, [order.books[0].id]);
    await choose(other.id, [other.books[0].id]);

    expect((await request(app).delete(`/orders/${order.id}`)).status).toBe(200);
    expect((await request(app).get(`/orders/${order.id}`)).status).toBe(404);
    expect(await db.$count(orderBooksTable)).toBe(2);
    expect(await db.$count(orderChoicesTable)).toBe(1);
    expect(await db.$count(orderAnswersTable)).toBe(1);
  });

  it('is only for people who are signed in', async () => {
    for (const path of [
      '/api/orders',
      '/api/orders/members',
      '/api/orders/1',
    ]) {
      expect((await request(createApp()).get(path)).status).toBe(401);
    }
  });
});

import { and, asc, desc, eq, sql } from 'drizzle-orm';
import { Router, type Response } from 'express';
import { z } from 'zod';

import { db } from '../db/client.js';
import {
  orderAnswersTable,
  orderBooksTable,
  orderChoicesTable,
  ordersTable,
  usersTable,
} from '../db/schema.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

const paramsSchema = z.object({ id: z.coerce.number().int().positive() });
const userIdSchema = z.number().int().positive();
const closesAtSchema = z.string().datetime({ offset: true });
const createOrderSchema = z.object({
  title: z.string().trim().min(1).max(200),
  closesAt: closesAtSchema,
  coordinatorUserId: userIdSchema,
  books: z
    .array(
      z.object({
        title: z.string().trim().min(1).max(200),
        author: z.string().trim().min(1).max(200),
        coverUrl: z
          .union([z.string().trim().url().max(2000), z.literal('')])
          .nullish(),
      }),
    )
    .min(1)
    .max(100),
});
const updateOrderSchema = z
  .object({
    closesAt: closesAtSchema.optional(),
    coordinatorUserId: userIdSchema.optional(),
  })
  .refine(
    ({ closesAt, coordinatorUserId }) =>
      closesAt !== undefined || coordinatorUserId !== undefined,
  );
const choicesSchema = z.object({
  bookIds: z
    .array(z.number().int().positive())
    .transform((ids) => [...new Set(ids)]),
});

const fail = (
  res: Response,
  status: 403 | 404 | 422,
  code: string,
  message: string,
) => {
  res.status(status).json({ data: null, error: { code, message } });
};

const isPast = (moment: string) => new Date(moment).getTime() <= Date.now();

const orderFields = {
  id: ordersTable.id,
  title: ordersTable.title,
  closesAt: ordersTable.closesAt,
  createdByUserId: ordersTable.createdByUserId,
  coordinator: { id: usersTable.id, name: usersTable.name },
};

const findOrder = async (id: number) =>
  await db
    .select(orderFields)
    .from(ordersTable)
    .innerJoin(usersTable, eq(usersTable.id, ordersTable.coordinatorUserId))
    .where(eq(ordersTable.id, id))
    .get();

const mapOrder = async (id: number, viewerId: number) => {
  const order = await findOrder(id);
  if (!order) return null;

  const books = await db
    .select({
      id: orderBooksTable.id,
      title: orderBooksTable.title,
      author: orderBooksTable.author,
      coverUrl: orderBooksTable.coverUrl,
    })
    .from(orderBooksTable)
    .where(eq(orderBooksTable.orderId, id))
    .orderBy(asc(orderBooksTable.id))
    .all();
  const choices = await db
    .select({
      bookId: orderChoicesTable.orderBookId,
      userId: usersTable.id,
      name: usersTable.name,
    })
    .from(orderChoicesTable)
    .innerJoin(usersTable, eq(usersTable.id, orderChoicesTable.userId))
    .where(eq(orderChoicesTable.orderId, id))
    .orderBy(asc(usersTable.name))
    .all();
  const answer = await db
    .select({ id: orderAnswersTable.id })
    .from(orderAnswersTable)
    .where(
      and(
        eq(orderAnswersTable.orderId, id),
        eq(orderAnswersTable.userId, viewerId),
      ),
    )
    .get();

  return {
    ...order,
    answered: Boolean(answer),
    books: books.map((book) => ({
      ...book,
      members: choices
        .filter((choice) => choice.bookId === book.id)
        .map(({ userId, name }) => ({ id: userId, name })),
    })),
  };
};

const isActiveMember = async (id: number) =>
  Boolean(
    await db
      .select({ id: usersTable.id })
      .from(usersTable)
      .where(and(eq(usersTable.id, id), eq(usersTable.active, true)))
      .get(),
  );

// The order in the address, or null once a refusal is sent.
const loadOrder = async (params: unknown, res: Response) => {
  const parsed = paramsSchema.safeParse(params);
  if (!parsed.success) {
    fail(res, 422, 'VALIDATION_ERROR', 'Invalid order id.');
    return null;
  }
  const order = await findOrder(parsed.data.id);
  if (!order) fail(res, 404, 'NOT_FOUND', 'Order not found.');
  return order ?? null;
};

// Only whoever started an order, or an organizer, can change or delete it.
const loadOwnOrder = async (
  params: unknown,
  user: Express.User,
  res: Response,
) => {
  const order = await loadOrder(params, res);
  if (!order) return null;
  if (user.role !== 'admin' && order.createdByUserId !== user.id) {
    fail(
      res,
      403,
      'FORBIDDEN',
      'Only the person who started this order or an organizer can change it.',
    );
    return null;
  }
  return order;
};

router.get('/', requireAuth, async (_req, res) => {
  const orders = await db
    .select(orderFields)
    .from(ordersTable)
    .innerJoin(usersTable, eq(usersTable.id, ordersTable.coordinatorUserId))
    .orderBy(desc(ordersTable.id))
    .all();
  res.json({ data: orders, error: null });
});

// Names only, to choose a coordinator from.
router.get('/members', requireAuth, async (_req, res) => {
  const members = await db
    .select({ id: usersTable.id, name: usersTable.name })
    .from(usersTable)
    .where(eq(usersTable.active, true))
    .orderBy(asc(usersTable.name))
    .all();
  res.json({ data: members, error: null });
});

router.get('/:id', requireAuth, async (req, res) => {
  const order = await loadOrder(req.params, res);
  if (!order) return;
  res.json({ data: await mapOrder(order.id, req.user!.id), error: null });
});

router.post('/', requireAuth, async (req, res) => {
  const parsed = createOrderSchema.safeParse(req.body);
  if (!parsed.success) {
    fail(
      res,
      422,
      'VALIDATION_ERROR',
      'A name, a last day, a coordinator, and at least one book are required.',
    );
    return;
  }
  const { title, closesAt, coordinatorUserId, books } = parsed.data;

  const names = books.map((book) =>
    JSON.stringify([book.title.toLowerCase(), book.author.toLowerCase()]),
  );
  if (new Set(names).size !== names.length) {
    fail(res, 422, 'VALIDATION_ERROR', 'Each book can be listed only once.');
    return;
  }
  if (isPast(closesAt)) {
    fail(res, 422, 'VALIDATION_ERROR', 'The last day cannot be in the past.');
    return;
  }
  if (!(await isActiveMember(coordinatorUserId))) {
    fail(res, 422, 'VALIDATION_ERROR', 'The coordinator must be a member.');
    return;
  }

  const [[created]] = await db.batch([
    db
      .insert(ordersTable)
      .values({
        title,
        closesAt,
        coordinatorUserId,
        createdByUserId: req.user!.id,
      })
      .returning({ id: ordersTable.id }),
    db.insert(orderBooksTable).values(
      books.map((book) => ({
        orderId: sql`(select max(id) from ${ordersTable})`,
        title: book.title,
        author: book.author,
        coverUrl: book.coverUrl || null,
      })),
    ),
  ]);

  res
    .status(201)
    .json({ data: await mapOrder(created!.id, req.user!.id), error: null });
});

router.patch('/:id', requireAuth, async (req, res) => {
  const order = await loadOwnOrder(req.params, req.user!, res);
  if (!order) return;
  const parsed = updateOrderSchema.safeParse(req.body);
  if (!parsed.success) {
    fail(res, 422, 'VALIDATION_ERROR', 'No valid fields to update.');
    return;
  }
  const { closesAt, coordinatorUserId } = parsed.data;

  if (closesAt !== undefined && isPast(closesAt)) {
    fail(res, 422, 'VALIDATION_ERROR', 'The last day cannot be in the past.');
    return;
  }
  if (
    coordinatorUserId !== undefined &&
    !(await isActiveMember(coordinatorUserId))
  ) {
    fail(res, 422, 'VALIDATION_ERROR', 'The coordinator must be a member.');
    return;
  }

  await db
    .update(ordersTable)
    .set({ closesAt, coordinatorUserId })
    .where(eq(ordersTable.id, order.id))
    .run();
  res.json({ data: await mapOrder(order.id, req.user!.id), error: null });
});

router.delete('/:id', requireAuth, async (req, res) => {
  const order = await loadOwnOrder(req.params, req.user!, res);
  if (!order) return;
  await db.batch([
    db.delete(orderChoicesTable).where(eq(orderChoicesTable.orderId, order.id)),
    db.delete(orderAnswersTable).where(eq(orderAnswersTable.orderId, order.id)),
    db.delete(orderBooksTable).where(eq(orderBooksTable.orderId, order.id)),
    db.delete(ordersTable).where(eq(ordersTable.id, order.id)),
  ]);
  res.json({ data: { id: order.id }, error: null });
});

// Replaces this member's earlier choices. No books means they want nothing.
router.put('/:id/choices', requireAuth, async (req, res) => {
  const order = await loadOrder(req.params, res);
  if (!order) return;
  const parsed = choicesSchema.safeParse(req.body);
  if (!parsed.success) {
    fail(res, 422, 'VALIDATION_ERROR', 'Invalid books.');
    return;
  }
  if (isPast(order.closesAt)) {
    fail(res, 422, 'ORDER_CLOSED', 'This order is closed.');
    return;
  }

  const userId = req.user!.id;
  const { bookIds } = parsed.data;
  const offered = await db
    .select({ id: orderBooksTable.id })
    .from(orderBooksTable)
    .where(eq(orderBooksTable.orderId, order.id))
    .all();
  if (bookIds.some((id) => !offered.some((book) => book.id === id))) {
    fail(res, 422, 'VALIDATION_ERROR', 'Invalid books.');
    return;
  }

  await db.batch([
    db
      .delete(orderChoicesTable)
      .where(
        and(
          eq(orderChoicesTable.orderId, order.id),
          eq(orderChoicesTable.userId, userId),
        ),
      ),
    db
      .insert(orderAnswersTable)
      .values({ orderId: order.id, userId })
      .onConflictDoNothing(),
    ...(bookIds.length
      ? [
          db.insert(orderChoicesTable).values(
            bookIds.map((orderBookId) => ({
              orderId: order.id,
              orderBookId,
              userId,
            })),
          ),
        ]
      : []),
  ]);
  res.json({ data: await mapOrder(order.id, userId), error: null });
});

export const ordersRouter = router;

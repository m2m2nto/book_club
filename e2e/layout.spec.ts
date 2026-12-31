import { readFile } from 'node:fs/promises';

import type { Page } from '@playwright/test';

import { expect, test } from './fixtures';

// Opens every page in both languages at several widths and measures what people
// have seen go wrong: text and pop-ups past the edge, cut-off names, a header
// or button that wraps, and French written for the wrong number.

// Small to large phones, the width where the menu moves to the top, a tablet
// and a computer.
const widths = [320, 360, 390, 640, 768, 1280];

const measure = (language: string) => {
  const problems = new Set<string>();
  const width = document.documentElement.clientWidth;
  const name = (element: Element) =>
    `<${element.tagName.toLowerCase()}> "${(element.textContent ?? '').trim().slice(0, 50)}"`;
  const countLines = (element: Element) => {
    const range = document.createRange();
    range.selectNodeContents(element);
    const lines: DOMRect[] = [];
    for (const box of range.getClientRects()) {
      if (box.width && !lines.some((line) => box.top < line.bottom - 2)) {
        lines.push(box);
      }
    }
    return lines.length;
  };

  if (document.documentElement.scrollWidth > width) {
    problems.add('the page scrolls sideways');
  }
  for (const element of document.body.querySelectorAll('*')) {
    const style = getComputedStyle(element);
    const box = element.getBoundingClientRect();
    if (!box.width || !box.height || style.visibility === 'hidden') continue;
    // The drawn book on the welcome page is cropped on purpose.
    if (element.closest('.popup-view')) continue;
    // Only for screen readers, so one pixel wide.
    if (element.matches('.sr-only')) continue;

    if (box.left < -1 || box.right > width + 1) {
      problems.add(`${name(element)} is past the edge of the screen`);
    }
    if (
      style.overflowX !== 'visible' &&
      !element.matches('input, select, textarea') &&
      element.scrollWidth > element.clientWidth + 1
    ) {
      problems.add(`${name(element)} is cut off or scrolls sideways`);
    }
    if (
      style.display === 'inline' &&
      (parseFloat(style.marginTop) || parseFloat(style.marginBottom))
    ) {
      // Vertical margins do nothing on inline elements.
      problems.add(`${name(element)} needs inline-block to keep its spacing`);
    }
  }
  for (const link of document.querySelectorAll('nav a')) {
    const box = link.getBoundingClientRect();
    // All of them, because a pop-up message may cover the menu for a moment.
    const atCenter = document.elementsFromPoint(
      box.left + box.width / 2,
      box.top + box.height / 2,
    );
    if (
      !atCenter.includes(link) ||
      !link.checkVisibility({ opacityProperty: true, visibilityProperty: true })
    ) {
      problems.add(`${name(link)} in the menu cannot be seen or tapped`);
    }
  }
  const header = document.querySelector('header');
  if (header && header.scrollWidth > header.clientWidth) {
    problems.add('the header is wider than the page');
  }
  for (const item of document.querySelectorAll('header a, header button')) {
    if (countLines(item) > 1) problems.add(`${name(item)} wraps in the header`);
  }
  // A date or a book to choose can be long. Centred labels and other buttons
  // cannot.
  for (const button of document.querySelectorAll(
    'button:not(.choice), button.justify-center',
  )) {
    const isTight = width < 390 || button.matches('.choice');
    if (countLines(button) > (isTight ? 2 : 1)) {
      problems.add(`${name(button)} wraps`);
    }
  }
  if (language === 'fr') {
    const wrong = /(?<![\d:/.,])[01] \p{L}+s(?!\p{L})/u.exec(
      document.body.innerText,
    );
    if (wrong) problems.add(`"${wrong[0]}" needs the singular in French`);
  }
  return [...problems];
};

const languages = ['en', 'fr'] as const;

// Measures the page as it is now at every width.
const checkLayout = async (
  page: Page,
  state: string,
  language: string,
  level = 1,
) => {
  await expect(page.getByRole('heading', { level }).first()).toBeVisible();
  await expect(page.getByText(/^(Loading|Chargement)…$/)).toHaveCount(0);
  // The fallback font has other widths, so the result would vary.
  const fonts = await page.evaluate(async () => {
    const loaded = await document.fonts.load('700 1rem Gabarito');
    await document.fonts.ready;
    return loaded.length;
  });
  expect(fonts, 'the font did not load').toBeGreaterThan(0);
  for (const width of widths) {
    await page.setViewportSize({ width, height: 800 });
    // Sizes can still be moving to their new values.
    await page.evaluate(async () => {
      await new Promise((resolve) => requestAnimationFrame(resolve));
      await Promise.allSettled(
        document.getAnimations().map((animation) => animation.finished),
      );
    });
    const where = `${state}, ${language}, ${width}px`;
    expect.soft(await page.evaluate(measure, language), where).toEqual([]);
  }
};

// Signs in without a password, which only the test server allows.
const signIn = async (page: Page, email: string) => {
  await page.goto(`/auth/test-login?email=${email}`);
  const csrf = await (await page.request.get('/auth/csrf')).json();
  return async (method: string, url: string, data: object) => {
    const response = await page.request.fetch(url, {
      method,
      data,
      headers: { 'x-csrf-token': csrf.data.csrfToken },
    });
    const { data: saved, error } = await response.json();
    expect(error, `${method} ${url}`).toBeNull();
    return saved;
  };
};

const inDays = (days: number) =>
  new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
const place = { time: '19:00', location: 'Bibliothèque municipale, salle 2' };
const closesAt = `${inDays(5)}T22:59:00.000Z`;

// Every address in main.tsx has to be measured, so a new page is not missed.
const measured = new Set<string>();

test.use({ contextOptions: { reducedMotion: 'reduce' } });
test.describe.configure({ mode: 'serial', timeout: 240_000 });

test('pages for visitors fit in both languages', async ({ newContext }) => {
  for (const language of languages) {
    const page = await (await newContext({ locale: language })).newPage();
    // Home for members is the welcome page for visitors. Every caption takes
    // the same place, so each page of its book is measured.
    await page.goto('/');
    await checkLayout(page, 'welcome', language);
    for (let turned = 1; turned < 6; turned += 1) {
      await page.locator('.popup-turn button').last().click();
      await expect(page.locator('.popup-turn i').nth(turned)).toHaveClass('on');
      await checkLayout(page, `welcome, page ${turned + 1}`, language, 2);
    }
    for (const route of ['/login', '/reset-password', '*']) {
      await page.goto(route === '*' ? '/nowhere' : route);
      await checkLayout(page, route, language);
      measured.add(route);
    }
  }
});

test('pages for members and organizers fit in both languages', async ({
  newContext,
}) => {
  const admin = await (await newContext()).newPage();
  const member = await (await newContext()).newPage();
  const asAdmin = await signIn(admin, 'admin@example.com');
  const asMember = await signIn(member, 'member@example.com');

  const check = async (
    route: string,
    id?: number,
    {
      pages = [admin, member],
      act,
    }: { pages?: Page[]; act?: (page: Page) => Promise<void> } = {},
  ) => {
    for (const language of languages) {
      for (const page of pages) {
        const save = page === admin ? asAdmin : asMember;
        await save('PATCH', '/api/settings', { language });
        await page.goto(route.replace(':id', String(id)));
        await act?.(page);
        const who = page === admin ? 'organizer' : 'member';
        await checkLayout(page, `${route} as ${who}`, language);
      }
    }
    measured.add(route);
  };
  const organizer = { pages: [admin] };

  await asAdmin('POST', '/api/users', {
    email: 'marie-antoinette.de-la-rochefoucauld@bibliotheque.example.com',
    name: 'Marie-Antoinette de La Rochefoucauld-Montbazon',
    role: 'user',
  });
  const books: Array<{ id: number }> = [];
  for (const title of [
    'Monsieur Ibrahim et les fleurs du Coran',
    'Les Impatientes',
    'Donaudampfschifffahrtsgesellschaft',
  ]) {
    books.push(
      await asAdmin('POST', '/api/books', {
        title,
        author: 'Éric-Emmanuel Schmitt',
        status: 'pipeline',
        description: 'Une longue histoire. '.repeat(20),
      }),
    );
  }
  const bookIds = books.map((book) => book.id);

  // The yearly session, stage by stage.
  const session = await asAdmin('POST', '/api/book-surveys', {
    title: 'Liste de lecture 2099',
    closesAt,
  });
  await check('/surveys/:id', session.id);
  for (const title of ['L’Élégance du hérisson', 'La Vie devant soi']) {
    await asMember('POST', `/api/book-surveys/${session.id}/suggestions`, {
      title,
      author: 'Une autrice',
    });
  }
  await asAdmin('POST', `/api/book-surveys/${session.id}/suggestions`, {
    title: 'Le Comte de Monte-Cristo',
    author: 'Alexandre Dumas',
    description: 'Une vengeance.',
  });
  await check('/surveys/:id', session.id);
  await asAdmin('PATCH', `/api/book-surveys/${session.id}/open-voting`, {
    closesAt,
  });
  await check('/surveys/:id', session.id);
  await check('/surveys/:id', session.id, {
    act: (page) =>
      page
        .getByLabel(/^Points (for|pour)/)
        .first()
        .selectOption('5')
        .then(() => undefined),
  });
  await check('/');

  // A date poll before and after its date is confirmed.
  const poll = await asAdmin('POST', '/api/date-surveys', {
    title: 'Prochaine rencontre',
    closesAt,
    dates: [inDays(20), inDays(27)],
    ...place,
  });
  await check('/date-surveys/:id', poll.id);
  await check('/');
  const { meetingId } = await asAdmin(
    'PATCH',
    `/api/date-surveys/${poll.id}/close`,
    { optionId: poll.options[0].id, bookIds },
  );
  await check('/date-surveys/:id', poll.id);
  await asAdmin('PATCH', `/api/book-surveys/${session.id}/close`, {});
  await check('/surveys/:id', session.id);

  // A meeting to come, one that took place, and one that was cancelled.
  await asMember('PUT', `/api/meetings/${meetingId}/rsvp`, { status: 'yes' });
  await check('/meetings/:id', meetingId);
  await check('/meetings/:id', meetingId, {
    ...organizer,
    act: async (page) => {
      await page
        .getByRole('button', {
          name: /^(Change answers|Modifier les réponses)$/,
        })
        .click();
      await expect(page.getByLabel(/^Marie-Antoinette/)).toBeVisible();
      // Clicking may have scrolled the menu away.
      await page.evaluate(() => window.scrollTo(0, 0));
    },
  });
  const past = await asAdmin('POST', '/api/meetings', {
    date: inDays(-3),
    ...place,
  });
  await check('/meetings/:id', past.id);
  await check('/');
  await check('/manage', undefined, organizer);
  await asAdmin('DELETE', `/api/meetings/${meetingId}`, {});
  await check('/meetings/:id', meetingId);

  await check('/books');
  await check('/books/:id', bookIds[0]);

  // A book order: started, answered, and closed.
  await asAdmin('POST', '/api/books', {
    title: 'Un livre déjà lu',
    author: 'Une autrice',
    status: 'read',
    dateRead: inDays(-30),
  });
  await check('/orders/new');
  await check('/orders/new', undefined, {
    act: async (page) => {
      await page.locator('main summary').click();
      await page
        .getByRole('button', {
          name: /^(Add another book|Ajouter un autre livre)$/,
        })
        .click();
      await page.getByRole('checkbox').first().check();
      await page.evaluate(() => window.scrollTo(0, 0));
    },
  });
  const orderMembers: Array<{ id: number; name: string }> = await (
    await member.request.get('/api/orders/members')
  )
    .json()
    .then(({ data }) => data);
  const soon = Date.now() + 20_000;
  const startOrder = async (deadline: string) =>
    await asMember('POST', '/api/orders', {
      title: 'Commande de printemps, anticonstitutionnellement parlant',
      closesAt: deadline,
      coordinatorUserId: orderMembers.find(({ name }) =>
        name.startsWith('Admin'),
      )!.id,
      books: [
        {
          title: 'Donaudampfschifffahrtsgesellschaft',
          author: 'Éric-Emmanuel Schmitt',
        },
        { title: 'Les Impatientes', author: 'Djaïli Amadou Amal' },
      ],
    });
  const order = await startOrder(closesAt);
  const closing = await startOrder(new Date(soon).toISOString());
  for (const save of [asAdmin, asMember]) {
    await save('PUT', `/api/orders/${closing.id}/choices`, {
      bookIds: [closing.books[0].id],
    });
  }
  await check('/orders/:id', order.id);
  await check('/', undefined, { pages: [member] });
  await asAdmin('PUT', `/api/orders/${order.id}/choices`, {
    bookIds: [order.books[0].id],
  });
  await asMember('PUT', `/api/orders/${order.id}/choices`, { bookIds: [] });
  await check('/orders/:id', order.id);
  await check('/', undefined, { pages: [member] });
  await expect
    .poll(() => Date.now(), { timeout: 30_000 })
    .toBeGreaterThan(soon);
  await check('/orders/:id', closing.id);
  await check('/books', undefined, {
    act: async (page) => {
      await page.locator('main summary').click();
      await page.evaluate(() => window.scrollTo(0, 0));
    },
  });
  await check('/manage/meetings/new', undefined, organizer);
  await check('/admin/users', undefined, organizer);
  await check('/admin/export', undefined, organizer);

  // A suggestion from the first message until it is sent. Only its author can
  // open it.
  await check('/suggestions');
  await check('/suggestions/new');
  const own = {
    pages: [member],
    // The page opens at the newest message, which can scroll the menu away.
    act: async (page: Page) => {
      await expect(page.getByRole('listitem').nth(1)).toBeVisible();
      await page.evaluate(() => window.scrollTo(0, 0));
    },
  };
  const suggestion = await asMember('POST', '/api/suggestions', {
    text: 'Pouvoir venir avec des invités, anticonstitutionnellement parlant. '
      .repeat(4)
      .trim(),
  });
  const path = `/api/suggestions/${suggestion.id}`;
  await check('/suggestions/:id', suggestion.id, own);
  const failed = await asMember('POST', `${path}/messages`, { text: 'fail' });
  expect(failed.problem).not.toBeNull();
  await check('/suggestions/:id', suggestion.id, own);
  await check('/suggestions');
  await asMember('POST', `${path}/answer`, {});
  await check('/suggestions/:id', suggestion.id, own);
  await asMember('POST', `${path}/send`, {});
  await check('/suggestions/:id', suggestion.id, own);
  await check('/suggestions');

  // The organizer's side of it, and what the member sees each time.
  const review = `/api/admin/suggestions/${suggestion.id}`;
  const chatOpen = {
    ...organizer,
    act: async (page: Page) => {
      await page.locator('summary').click();
      await expect(page.getByRole('listitem').first()).toBeVisible();
      await page.evaluate(() => window.scrollTo(0, 0));
    },
  };
  await check('/manage', undefined, organizer);
  await check('/manage/suggestions', undefined, organizer);
  await check('/manage/suggestions/:id', suggestion.id, chatOpen);
  await check('/manage/suggestions/:id', suggestion.id, {
    ...organizer,
    act: async (page) => {
      await page.getByRole('button', { name: /^(Decline|Refuser)$/ }).click();
      await page.evaluate(() => window.scrollTo(0, 0));
    },
  });
  await asAdmin('POST', `${review}/question`, {
    text: 'Combien d’invités au maximum, anticonstitutionnellement ?',
  });
  await check('/manage/suggestions/:id', suggestion.id, organizer);
  await check('/suggestions/:id', suggestion.id, own);
  await check('/suggestions');
  await check('/', undefined, { pages: [member] });
  await asMember('POST', `${path}/messages`, { text: 'Deux' });
  await check('/suggestions/:id', suggestion.id, own);
  await asMember('POST', `${path}/send`, {});
  await asAdmin('POST', `${review}/approve`, {
    title: { en: 'Bring guests', fr: 'Venir avec des invités' },
    summary: { en: 'Say how many.', fr: 'Indique combien.' },
    text: 'Guests',
  });
  await check('/manage/suggestions/:id', suggestion.id, organizer);
  await check('/suggestions/:id', suggestion.id, own);

  const refused = await asMember('POST', '/api/suggestions', {
    text: 'Une carte',
  });
  await asMember('POST', `/api/suggestions/${refused.id}/messages`, {
    text: 'Oui',
  });
  await asMember('POST', `/api/suggestions/${refused.id}/send`, {});
  await asAdmin('POST', `/api/admin/suggestions/${refused.id}/decline`, {
    reason: 'L’adresse s’ouvre déjà dans l’application de cartes du téléphone.',
  });
  await check('/manage/suggestions/:id', refused.id, organizer);
  await check('/manage/suggestions', undefined, organizer);
  await check('/suggestions/:id', refused.id, own);
  await check('/suggestions');

  // Saving a setting shows a pop-up message.
  await check('/settings', undefined, {
    act: async (page) => {
      await page.getByRole('checkbox').first().click();
      await expect(page.locator('.toast-enter')).toBeVisible();
    },
  });
});

test('every page is measured', async () => {
  const main = await readFile('packages/client/src/main.tsx', 'utf8');
  const routes = [...main.matchAll(/\bpath="([^"]+)"/g)].map(
    ([, route]) => route,
  );

  expect(routes.length).toBeGreaterThan(10);
  expect(routes.filter((route) => !measured.has(route!))).toEqual([]);
});

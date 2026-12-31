import { readFile } from 'node:fs/promises';

import { devices, type Browser, type Page } from '@playwright/test';

import { expect, test } from './fixtures';

// Members mostly open the app on a phone. The browser stays Chromium.
const { defaultBrowserType: _webkit, ...phone } = devices['iPhone 13'];
test.use(phone);

test.describe.configure({ mode: 'serial' });

const credentials = {
  admin: {
    email: 'admin@example.com',
    password: 'AdminPass123!',
  },
  member: {
    email: 'member@example.com',
    password: 'MemberPass123!',
  },
};

const loginAs = async (page: Page, email: string, password: string) => {
  await page.goto('/login');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: /^sign in$/i }).click();
  await page.waitForURL('**/');
};

const logout = async (page: Page) => {
  await page.getByRole('button', { name: /log out/i }).click();
  // The welcome page, or the sign-in form for any other address.
  await expect(page.getByRole('button', { name: /log out/i })).toHaveCount(0);
};

test('visitors are welcomed and can go to the sign-in form', async ({
  page,
}) => {
  await page.goto('/');
  await expect(
    page.getByRole('heading', { name: 'Open up our book club' }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Next page' }).click();
  await expect(
    page.getByRole('heading', { name: 'We used to go digging' }),
  ).toBeVisible();
  await page.getByRole('link', { name: 'Sign in' }).first().click();
  await expect(page.getByLabel('Password')).toBeVisible();
});

test('login page renders for password access', async ({ page }) => {
  await page.goto('/login');
  await expect(
    page.getByRole('button', { name: /^sign in$/i }),
  ).toBeInViewport();
});

test('admin can invite a user, the user sets a password, and then signs in', async ({
  page,
}) => {
  await loginAs(page, credentials.admin.email, credentials.admin.password);
  await page.goto('/admin/users');
  await page.getByLabel('Name').fill('Created User');
  await page.getByLabel('Email').fill('created@example.com');
  await page.getByRole('button', { name: /add member/i }).click();
  await expect(
    page.getByText('created@example.com', { exact: true }),
  ).toBeVisible();

  const row = page.locator('li', { hasText: 'created@example.com' });
  await row.getByRole('button', { name: /send invite/i }).click();

  const resetLink = await page
    .getByText(/http:\/\/127\.0\.0\.1:5173\/reset-password\?token=/i)
    .textContent();

  expect(resetLink).toBeTruthy();
  const invitePage = await page.context().newPage();
  await invitePage.goto(resetLink!);
  await invitePage.getByLabel('New password').fill('CreatedPass123!');
  await invitePage.getByLabel('Confirm password').fill('CreatedPass123!');
  await invitePage.getByRole('button', { name: /save password/i }).click();
  await invitePage.waitForURL('**/login?reset=success');
  await invitePage.close();

  await logout(page);
  await page.goto('/login');
  await page.getByLabel('Email').fill('created@example.com');
  await page.getByLabel('Password').fill('CreatedPass123!');
  await page.getByRole('button', { name: /^sign in$/i }).click();
  await page.waitForURL('**/');
  await expect(page.getByRole('link', { name: 'Home' })).toBeVisible();
});

// A date this many days from now, as a date field expects it.
const inDays = (days: number) =>
  new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);

test('admin can add a book', async ({ page }) => {
  await loginAs(page, credentials.admin.email, credentials.admin.password);
  // Follow the link instead of loading the page, so saving right after signing
  // in is covered.
  await page.getByRole('link', { name: 'Books' }).click();
  await page.getByRole('button', { name: 'Add a book' }).click();
  await page.getByLabel('Title', { exact: true }).fill('The Dispossessed');
  await page.getByLabel('Author', { exact: true }).fill('Ursula K. Le Guin');
  await page.getByRole('button', { name: 'Add book' }).click();
  await expect(
    page.getByRole('link', { name: /The Dispossessed/i }),
  ).toBeVisible();
});

// The organizer and a member, each on their own phone.
const openBoth = async (newContext: Browser['newContext']) => {
  const [admin, member] = await Promise.all(
    [credentials.admin, credentials.member].map(async (user) => {
      const page = await (await newContext()).newPage();
      await loginAs(page, user.email, user.password);
      return page;
    }),
  );
  return { admin: admin!, member: member! };
};

test('the club chooses its reading list', async ({ newContext }) => {
  const { admin, member } = await openBoth(newContext);
  await admin.goto('/');
  await admin.getByRole('link', { name: 'Manage' }).click();
  await admin.getByLabel('Last day to suggest books').fill(inDays(5));
  await admin.getByLabel(/include earlier suggestions/i).check();
  await admin.getByRole('button', { name: 'Start the session' }).click();
  await admin.waitForURL('**/surveys/*');
  await expect(admin.getByText(/^Emailed \d+ members\.$/)).toBeVisible();
  const sessionUrl = admin.url();

  await member.goto('/');
  await member.getByRole('link', { name: /suggest books/i }).click();
  await member.getByLabel('Title', { exact: true }).fill('Piranesi');
  await member.getByLabel('Author', { exact: true }).fill('Susanna Clarke');
  await member.getByRole('button', { name: 'Suggest this book' }).click();
  await expect(member.getByRole('link', { name: /Piranesi/ })).toBeVisible();

  await admin.goto(sessionUrl);
  await admin.getByLabel('Last day to vote').fill(inDays(9));
  await admin.getByRole('button', { name: 'Open voting' }).click();
  await expect(admin.getByText('0 members have voted.')).toBeVisible();

  await member.goto('/');
  await member.getByRole('link', { name: /vote for the/i }).click();
  // Piranesi is the member's own suggestion.
  await expect(member.getByLabel('Points for Piranesi')).toHaveCount(0);
  await member
    .getByLabel(/^Points for/)
    .first()
    .selectOption('5');
  await expect(member.getByText('1 of 5 books chosen')).toBeVisible();
  await member.getByRole('button', { name: 'Save my points' }).click();
  await expect(member.getByText('Your points are saved')).toBeVisible();

  await admin.goto(sessionUrl);
  admin.once('dialog', (dialog) => dialog.accept());
  await admin.getByRole('button', { name: 'Close voting' }).click();
  await expect(
    admin.getByRole('heading', { name: 'On the reading list' }),
  ).toBeVisible();
  await expect(admin.getByText('5 points', { exact: true })).toBeVisible();
});

test('the club finds a date for two books and a member answers', async ({
  newContext,
}) => {
  const { admin, member } = await openBoth(newContext);
  await admin.goto('/manage/meetings/new');
  await admin.getByLabel('Possible date 1').fill(inDays(20));
  await admin.getByLabel('Possible date 2').fill(inDays(27));
  await admin.getByLabel('Time').fill('19:00');
  await admin.getByLabel('Place').fill('Library');
  await admin.getByLabel('Last day to answer').fill(inDays(5));
  await admin.getByRole('button', { name: 'Ask members' }).click();
  await admin.waitForURL('**/date-surveys/*');
  const pollUrl = admin.url();

  await member.goto('/');
  await member.getByRole('link', { name: /which dates suit you/i }).click();
  await member.locator('button.choice').first().click();
  await member.getByRole('button', { name: 'Save my dates' }).click();
  await expect(
    member.getByRole('button', { name: 'Your dates are saved' }),
  ).toBeVisible();

  await admin.goto(pollUrl);
  await admin.getByLabel(/suits 1/).check();
  await admin.getByLabel(/Piranesi/).check();
  await admin.getByLabel(/Kindred/).check();
  await admin.getByRole('button', { name: 'Confirm the meeting' }).click();
  await admin.waitForURL('**/meetings/*');
  const meetingUrl = admin.url();

  await member.goto('/');
  await expect(member.getByText('Next meeting')).toBeVisible();
  await expect(member.getByRole('link', { name: /Piranesi/ })).toBeVisible();
  await expect(member.getByRole('link', { name: /Kindred/ })).toBeVisible();
  await member.getByRole('button', { name: 'Coming', exact: true }).click();
  await member
    .getByRole('link', { name: /who’s coming|who's coming/i })
    .click();
  await expect(member.getByText('Coming (1)')).toBeVisible();
  await expect(member.getByText('Member User')).toBeVisible();

  const calendarLink = member.getByRole('link', { name: 'Add to calendar' });
  const calendar = await member.request.get(
    (await calendarLink.getAttribute('href'))!,
  );
  expect(await calendar.text()).toContain('LOCATION:Library');

  await member.getByRole('link', { name: 'Settings' }).click();
  const emails = member.getByLabel(/^Email me club news/);
  await expect(emails).toBeChecked();
  await emails.click();
  await expect(member.getByText('You will not get club emails.')).toBeVisible();
  await member.reload();
  await expect(emails).not.toBeChecked();

  // The member says in the chat that they can't come.
  await admin.goto(meetingUrl);
  await expect(admin.getByText('Coming (1)')).toBeVisible();
  await admin.getByRole('button', { name: 'Change answers' }).click();
  await admin.getByLabel('Member User').selectOption('Not coming');
  await expect(
    admin.getByText('Saved the answer for Member User.'),
  ).toBeVisible();
  await expect(admin.getByText('Not coming (1)')).toBeVisible();
  await admin.getByLabel('Member User').selectOption('No answer');
  await expect(admin.getByText('No answers yet.')).toBeVisible();

  // The organizer shares it in the chat, then calls it off.
  await admin.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await admin.goto(meetingUrl);
  await admin.getByRole('button', { name: /copy message/i }).click();
  await expect(admin.getByText('Message copied.')).toBeVisible();
  const message = await admin.evaluate(() => navigator.clipboard.readText());
  expect(message).toContain('Where: Library');
  expect(message).toContain(meetingUrl);

  await admin.getByRole('button', { name: 'Cancel meeting' }).click();
  await expect(admin.getByLabel('Email members about this')).toBeChecked();
  await admin.getByRole('button', { name: 'Yes, cancel it' }).click();
  await expect(admin.getByText('This meeting was cancelled.')).toBeVisible();
  await expect(admin.getByText(/^Emailed \d+ members?\.$/)).toBeVisible();
});

test('a member starts a book order and the organizer coordinates it', async ({
  newContext,
}) => {
  const { admin, member } = await openBoth(newContext);
  await member.getByRole('link', { name: 'Books' }).click();
  await member.getByRole('link', { name: 'Start an order' }).click();
  await expect(
    member.getByText('Choose at least one book above.'),
  ).toBeVisible();
  await member.getByLabel(/Kindred/).check();
  await member.getByRole('button', { name: 'Add another book' }).click();
  await member.getByLabel('Title', { exact: true }).fill('Circe');
  await member.getByLabel('Author', { exact: true }).fill('Madeline Miller');
  await member.getByRole('button', { name: 'Add book' }).click();
  await expect(member.getByLabel(/Circe/)).toBeChecked();
  await member.getByLabel('Name', { exact: true }).fill('Spring order');
  await member.getByLabel('Last day to choose').fill(inDays(5));
  await member.getByLabel('Who places the order?').selectOption('Admin User');
  await member.getByRole('button', { name: 'Start the order' }).click();
  await member.waitForURL(/\/orders\/\d+$/);
  await expect(member.getByText(/Admin User places the order/)).toBeVisible();
  await member.getByLabel(/Circe/).check();
  await member.getByRole('button', { name: 'Save my choice' }).click();
  await expect(
    member.getByRole('button', { name: 'Your choice is saved' }),
  ).toBeVisible();

  // The coordinator answers too, and sees who wants each book.
  await admin.goto('/');
  await admin.getByRole('link', { name: /which books do you want/i }).click();
  await admin.getByLabel(/Circe/).check();
  await admin.getByRole('button', { name: 'Save my choice' }).click();
  await expect(admin.getByText('Copies: 2')).toBeVisible();
  await expect(admin.getByText('Admin User, Member User')).toBeVisible();
  await expect(admin.getByText('Nobody yet')).toBeVisible();

  // The member changes their mind.
  await member.goto('/');
  await member.getByRole('link', { name: 'Change your books' }).click();
  await member.getByRole('button', { name: 'Nothing for me' }).click();
  await expect(
    member.getByText('You said you want nothing from this order.'),
  ).toBeVisible();
  await expect(member.getByText('Copies: 1')).toBeVisible();

  // A book typed in for an order is not on the club's list.
  await member.getByRole('link', { name: 'Books' }).click();
  await expect(
    member.getByRole('link', { name: /Spring order/ }),
  ).toBeVisible();
  await expect(member.getByRole('link', { name: /Circe/ })).toHaveCount(0);

  await member.getByRole('link', { name: /Spring order/ }).click();
  member.once('dialog', (dialog) => dialog.accept());
  await member.getByRole('button', { name: 'Delete the order' }).click();
  await member.waitForURL('**/books');
  await expect(member.getByRole('link', { name: /Spring order/ })).toHaveCount(
    0,
  );
});

test('a member describes an idea in a chat and sends it', async ({ page }) => {
  await loginAs(page, credentials.member.email, credentials.member.password);
  await page.getByRole('link', { name: 'Settings' }).click();
  await page.getByRole('link', { name: 'Open suggestions' }).click();
  await expect(page.getByText('Search the books we have read')).toBeVisible();
  await page.getByRole('link', { name: 'Make a suggestion' }).click();

  const say = async (text: string) => {
    await page.getByLabel('Your message').fill(text);
    await page.getByRole('button', { name: 'Send message' }).click();
  };
  await say('I want to bring guests');
  await expect(
    page.getByText('Who needs to know about your guests?'),
  ).toBeVisible();

  await say('Everyone, but fail first');
  await expect(page.getByRole('alert')).toContainText(
    'The assistant could not answer.',
  );
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(
    page.getByRole('heading', { name: 'Bring guests to a meeting' }),
  ).toBeInViewport();

  await page.getByRole('button', { name: 'Send to the organizers' }).click();
  await expect(page.getByText('Suggestion sent. Thank you.')).toBeVisible();
  await expect(page.getByLabel('Your message')).toHaveCount(0);
  await page.getByRole('link', { name: 'All suggestions' }).click();
  await expect(
    page.getByRole('listitem').filter({ hasText: 'Bring guests' }),
  ).toContainText('Sent');
});

test('the organizer asks about a suggestion, then approves it', async ({
  newContext,
}) => {
  const phone = { viewport: { width: 390, height: 844 } };
  const admin = await (await newContext(phone)).newPage();
  const member = await (await newContext(phone)).newPage();
  await loginAs(admin, credentials.admin.email, credentials.admin.password);
  await loginAs(member, credentials.member.email, credentials.member.password);
  const title = 'Bring guests to a meeting';

  await admin.getByRole('link', { name: 'Manage' }).click();
  await admin.getByRole('link', { name: title }).click();
  await admin.getByText(/^Read the chat/).click();
  await expect(admin.getByText('I want to bring guests')).toBeVisible();
  await admin.getByRole('button', { name: 'Ask a question' }).click();
  await admin
    .getByLabel('Your question for Member User')
    .fill('How many at most?');
  await admin.getByRole('button', { name: 'Send the question' }).click();
  await expect(admin.getByText('Your question was sent.')).toBeVisible();

  await member.goto('/');
  await member
    .getByRole('link', { name: /^A question about your suggestion/ })
    .click();
  await expect(member.getByText('How many at most?')).toBeVisible();
  const send = member.getByRole('button', { name: 'Send to the organizers' });
  await expect(send).toHaveCount(0);
  await member.getByLabel('Your reply').fill('Two');
  await member.getByRole('button', { name: 'Send message' }).click();
  await send.click();
  await expect(member.getByText('Suggestion sent. Thank you.')).toBeVisible();

  await admin.goto('/manage');
  await admin.getByRole('link', { name: title }).click();
  await admin.getByLabel('Title in English').fill('Guests for Member');
  const questions: string[] = [];
  admin.on('dialog', (dialog) => {
    questions.push(dialog.message());
    return dialog.accept();
  });
  await admin.getByRole('button', { name: 'Approve and publish' }).click();
  await expect(admin.getByText(/^\/suggestion \d+$/)).toBeVisible();
  expect(questions).toEqual([
    'Publish this text on GitHub for anyone to read?',
    'This text may name someone: Member. Publish it anyway?',
  ]);

  await member.goto('/suggestions');
  await expect(
    member.getByRole('listitem').filter({ hasText: 'Guests for Member' }),
  ).toHaveCount(2);
});

test('a member deletes a draft', async ({ page }) => {
  await loginAs(page, credentials.member.email, credentials.member.password);
  await page.goto('/suggestions/new');
  await page.getByLabel('Your message').fill('Never mind this one');
  await page.getByRole('button', { name: 'Send message' }).click();
  page.on('dialog', (dialog) => void dialog.accept());
  await page.getByRole('button', { name: 'Delete this draft' }).click();
  await expect(page.getByText('Draft deleted.')).toBeVisible();
  await expect(page.getByText('Never mind this one')).toHaveCount(0);
});

test('admin can trigger a reset link and a member can sign in with the new password', async ({
  page,
}) => {
  await loginAs(page, credentials.admin.email, credentials.admin.password);
  await page.goto('/admin/users');

  const row = page.locator('li', { hasText: 'member@example.com' });
  await row.getByRole('button', { name: /reset password/i }).click();

  const resetLink = await page
    .getByText(/http:\/\/127\.0\.0\.1:5173\/reset-password\?token=/i)
    .textContent();

  expect(resetLink).toBeTruthy();
  const resetPage = await page.context().newPage();
  await resetPage.goto(resetLink!);
  await resetPage.getByLabel('New password').fill('MemberPass456!');
  await resetPage.getByLabel('Confirm password').fill('MemberPass456!');
  await resetPage.getByRole('button', { name: /save password/i }).click();
  await resetPage.waitForURL('**/login?reset=success');
  await resetPage.close();

  await logout(page);
  await page.goto('/login');
  await page.getByLabel('Email').fill(credentials.member.email);
  await page.getByLabel('Password').fill('MemberPass456!');
  await page.getByRole('button', { name: /^sign in$/i }).click();
  await page.waitForURL('**/');
  await expect(page.getByRole('link', { name: 'Home' })).toBeVisible();
});

test('the organizer downloads the book list as an Excel file', async ({
  page,
}) => {
  await loginAs(page, credentials.admin.email, credentials.admin.password);
  await page.goto('/admin/export');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download Excel file' }).click();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/^book-list-.*\.xlsx$/);
  // An .xlsx file is a zip archive.
  const content = await readFile(await file.path());
  expect(content.subarray(0, 2).toString()).toBe('PK');
});

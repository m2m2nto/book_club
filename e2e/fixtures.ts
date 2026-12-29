import {
  expect,
  test as base,
  type Browser,
  type BrowserContext,
} from '@playwright/test';

// Like Playwright's own test, but it also fails when a page breaks in a way
// the test does not look at: a script error, something the security policy
// blocks, or a server error.
export const test = base.extend<{
  problems: string[];
  newContext: Browser['newContext'];
}>({
  // Playwright reads the names in the first argument, so it must be a pattern.
  // eslint-disable-next-line no-empty-pattern
  problems: async ({}, use) => {
    const problems: string[] = [];
    await use(problems);
    expect(problems, 'problems in the browser').toEqual([]);
  },
  context: async ({ context, problems }, use) => {
    watch(context, problems);
    await use(context);
  },
  // For tests with more than one person. Use it instead of browser.newContext.
  newContext: async ({ browser, contextOptions, problems }, use) => {
    const opened: BrowserContext[] = [];
    await use(async (options) => {
      const context = await browser.newContext({
        ...contextOptions,
        ...options,
      });
      watch(context, problems);
      opened.push(context);
      return context;
    });
    await Promise.all(opened.map((context) => context.close()));
  },
});

const watch = (context: BrowserContext, problems: string[]) => {
  context.on('weberror', (error) => problems.push(String(error.error())));
  context.on('console', (message) => {
    if (
      message.type() === 'error' &&
      /content security policy/i.test(message.text())
    ) {
      problems.push(message.text());
    }
  });
  context.on('response', (response) => {
    if (response.status() >= 500) {
      problems.push(`${response.status()} from ${response.url()}`);
    }
  });
};

export { expect };

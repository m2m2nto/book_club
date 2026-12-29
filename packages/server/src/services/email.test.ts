import { describe, expect, it, vi } from 'vitest';

import { sendEmail } from './email.js';

describe('sending email', () => {
  it('logs in development mode instead of sending', async () => {
    const spy = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    const result = await sendEmail({
      to: 'member@example.com',
      subject: 'Test',
      text: 'Body',
    });

    expect(result.mode).toBe('dev-log');
    expect(spy).toHaveBeenCalled();
    spy.mockRestore();
  });
});

import type { ApiResponse } from '@book-club/shared';
import express from 'express';

import { requireAuth } from '../packages/server/src/middleware/auth.js';

// Hosting test only. It is replaced by the real app once the database is hosted.
const app = express();

app.get('/api/health', (_req, res) => {
  const response: ApiResponse<{ status: string }> = {
    data: { status: 'ok' },
    error: null,
  };

  res.json(response);
});

app.use(requireAuth);

export default app;

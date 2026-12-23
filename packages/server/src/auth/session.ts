import session from 'express-session';

import { env } from '../env.js';
import { DatabaseSessionStore, SESSION_TTL_MS } from './session-store.js';

export const sessionMiddleware = session({
  secret: env.sessionSecret,
  resave: false,
  saveUninitialized: false,
  store: new DatabaseSessionStore(),
  proxy: env.nodeEnv === 'production',
  cookie: {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.nodeEnv === 'production' ? 'auto' : false,
    maxAge: SESSION_TTL_MS,
  },
});

import 'dotenv/config';

const nodeEnv = process.env.NODE_ENV ?? 'development';
const isProduction = nodeEnv === 'production';

// Vercel's Turso integration sets the TURSO_ names; DATABASE_ names win.
const withDatabaseSettings = (settings: NodeJS.ProcessEnv) =>
  settings.DATABASE_URL
    ? settings
    : {
        ...settings,
        DATABASE_URL: settings.TURSO_DATABASE_URL,
        DATABASE_AUTH_TOKEN: settings.TURSO_AUTH_TOKEN,
      };

export const findMissingSettings = (input: NodeJS.ProcessEnv) => {
  const settings = withDatabaseSettings(input);
  const required = ['DATABASE_URL', 'SESSION_SECRET', 'CLIENT_URL'];
  if (settings.DATABASE_URL?.includes('://')) {
    required.push('DATABASE_AUTH_TOKEN');
  }
  if (settings.VERCEL) required.push('CRON_SECRET');

  return required.filter((name) => !settings[name]);
};

const missingSettings = isProduction ? findMissingSettings(process.env) : [];
if (missingSettings.length) {
  throw new Error(
    `Missing settings required in production: ${missingSettings.join(', ')}`,
  );
}

const databaseSettings = withDatabaseSettings(process.env);

export const env = {
  nodeEnv,
  port: Number(process.env.PORT ?? 3000),
  databaseUrl: databaseSettings.DATABASE_URL || undefined,
  databaseAuthToken: databaseSettings.DATABASE_AUTH_TOKEN || undefined,
  sessionSecret: process.env.SESSION_SECRET || 'development-session-secret',
  cronSecret: process.env.CRON_SECRET || undefined,
  clientUrl: process.env.CLIENT_URL ?? 'http://localhost:5173',
  smtpHost: process.env.SMTP_HOST,
  smtpPort: process.env.SMTP_PORT ? Number(process.env.SMTP_PORT) : undefined,
  smtpUser: process.env.SMTP_USER,
  smtpPass: process.env.SMTP_PASS,
  smtpFrom: process.env.SMTP_FROM,
  // All but the model are needed to turn suggestions on. See SPEC-suggestions.md.
  openaiApiKey: process.env.OPENAI_API_KEY || undefined,
  openaiModel: process.env.OPENAI_MODEL || 'gpt-6.1-terra',
  githubToken: process.env.GITHUB_TOKEN || undefined,
  githubRepository: process.env.GITHUB_REPOSITORY || undefined,
  adminEmail: process.env.ADMIN_EMAIL?.trim().toLowerCase(),
  adminName: process.env.ADMIN_NAME?.trim() || 'Book Club Admin',
  adminPassword: process.env.ADMIN_PASSWORD,
  // Lets anyone sign in without a password, so production always ignores it.
  enableTestAuth:
    !isProduction &&
    (process.env.ENABLE_TEST_AUTH === 'true' || nodeEnv === 'test'),
};

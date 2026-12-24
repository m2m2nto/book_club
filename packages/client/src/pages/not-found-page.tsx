import { Link } from 'react-router-dom';
import { t } from '../lib/i18n';

export const NotFoundPage = () => {
  return (
    <div className="surface-raised mx-auto flex min-h-[60vh] max-w-2xl flex-col items-center justify-center px-6 py-10 text-center">
      <p className="eyebrow text-[color:var(--color-text-accent)]">404</p>
      <h1 className="page-title mt-4 text-balance max-w-3xl">
        {t('Page not found')}
      </h1>
      <p className="mt-4 max-w-xl text-sm leading-7 text-[color:var(--color-text-secondary)]">
        {t('It may have moved or no longer exist.')}
      </p>
      <Link
        className="pressable mt-6 rounded-[var(--radius-pill)] border border-[color:var(--color-accent-primary)] bg-[color:var(--color-accent-primary)] px-4 py-3 text-sm font-semibold text-[color:var(--color-text-inverse)] hover:bg-[color:var(--color-accent-primary-hover)]"
        to="/"
      >
        {t('Back to Home')}
      </Link>
    </div>
  );
};

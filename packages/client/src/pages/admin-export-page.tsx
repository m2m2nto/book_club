import { useState } from 'react';

import { Button } from '../components/ui/button';
import { useToast } from '../components/ui/toast-provider';
import type { Book } from '../hooks/use-books';
import { apiFetch } from '../lib/api';
import { createBookListFile } from '../lib/books';
import { today } from '../lib/format';
import { t } from '../lib/i18n';

const BookListExport = () => {
  const { showToast } = useToast();
  const [isPreparing, setIsPreparing] = useState(false);

  const download = async () => {
    setIsPreparing(true);
    try {
      const file = await createBookListFile(
        await apiFetch<Book[]>('/api/books'),
      );
      const link = document.createElement('a');
      link.href = URL.createObjectURL(file);
      link.download = `book-list-${today()}.xlsx`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
    } catch {
      showToast({
        title: t('Could not create the Excel file.'),
        variant: 'error',
      });
    } finally {
      setIsPreparing(false);
    }
  };

  return (
    <section className="surface-base max-w-3xl px-6 py-6">
      <h2 className="text-lg font-bold">{t('Book list')}</h2>
      <p className="mb-5 mt-2 text-sm leading-7">
        {t(
          'An Excel file with every book: month, author, title, year, pages, proposer, and status.',
        )}
      </p>
      <Button
        disabled={isPreparing}
        onClick={() => void download()}
        type="button"
      >
        {isPreparing ? t('Preparing…') : t('Download Excel file')}
      </Button>
    </section>
  );
};

export const AdminExportPage = () => {
  const [confirming, setConfirming] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleConfirmDownload = async () => {
    try {
      setIsSubmitting(true);
      setError(null);

      const result = await apiFetch<{ downloadUrl: string }>(
        '/api/admin/export-db/confirm',
        {
          method: 'POST',
          body: JSON.stringify({ confirmed: true }),
        },
      );

      window.location.assign(result.downloadUrl);
      setConfirming(false);
    } catch (caughtError) {
      setError(
        caughtError instanceof Error
          ? caughtError.message
          : t('Failed to confirm database export.'),
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="page-stack">
      <h1 className="field field--sky page-title">{t('Backup')}</h1>

      <BookListExport />

      <section className="surface-base max-w-3xl px-6 py-6">
        <h2 className="mb-2 text-lg font-bold">{t('Full database')}</h2>
        <p className="text-sm leading-7 text-[color:var(--color-text-secondary)]">
          {t(
            "Download a copy of all the club's data. It includes private information, so keep the file somewhere safe.",
          )}
        </p>
        {error ? (
          <p className="mt-4 text-sm text-[color:var(--color-error-base)]">
            {error}
          </p>
        ) : null}
        {!confirming ? (
          <button
            className="pressable mt-5 rounded-[var(--radius-pill)] border border-[color:var(--color-accent-primary)] bg-[color:var(--color-accent-primary)] px-4 py-3 text-sm font-semibold text-[color:var(--color-text-inverse)] hover:bg-[color:var(--color-accent-primary-hover)]"
            onClick={() => setConfirming(true)}
            type="button"
          >
            {t('Download backup')}
          </button>
        ) : (
          <div className="mt-5 space-y-4">
            <div className="rounded-[var(--radius-lg)] border border-[color:var(--color-border-soft)] bg-[color:var(--color-canvas-subtle)] px-4 py-4 text-sm leading-7 text-[color:var(--color-text-secondary)]">
              {t(
                "The file holds every member's data and sign-in details. Continue?",
              )}
            </div>
            <div className="flex flex-wrap gap-3">
              <button
                className="pressable rounded-[var(--radius-pill)] border border-[color:var(--color-accent-primary)] bg-[color:var(--color-accent-primary)] px-4 py-3 text-sm font-semibold text-[color:var(--color-text-inverse)] hover:bg-[color:var(--color-accent-primary-hover)] disabled:cursor-not-allowed disabled:opacity-60"
                disabled={isSubmitting}
                onClick={() => {
                  void handleConfirmDownload();
                }}
                type="button"
              >
                {isSubmitting
                  ? t('Preparing download...')
                  : t('Confirm download')}
              </button>
              <button
                className="pressable rounded-[var(--radius-pill)] border border-[color:var(--color-border-soft)] bg-[rgba(255,255,255,0.88)] px-4 py-3 text-sm font-semibold text-[color:var(--color-text-primary)] hover:border-[color:var(--color-border-strong)] hover:bg-[color:var(--color-canvas-subtle)]"
                onClick={() => setConfirming(false)}
                type="button"
              >
                {t('Cancel')}
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
};

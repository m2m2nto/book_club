import type { Language } from '@book-club/shared';
import { CalendarPlus } from 'lucide-react';
import { Link } from 'react-router-dom';

import { CopyLink } from '../components/copy-link';
import { NotifyCheckbox } from '../components/notify-checkbox';
import { Page, PageStatus, Section } from '../components/page';
import { useToast } from '../components/ui/toast-provider';
import { useSaveSettings, useSettings } from '../hooks/use-settings';
import { t } from '../lib/i18n';

export const SettingsPage = () => {
  const { data: settings, error } = useSettings();
  const { showToast } = useToast();
  const saveSettings = useSaveSettings();
  if (!settings) return <PageStatus error={error} />;

  // Show the new choice at once, and go back to the saved one if it fails.
  const current = saveSettings.isError
    ? settings
    : (saveSettings.variables ?? settings);

  return (
    <Page title={t('Settings')}>
      <Section title={t('Emails')}>
        <NotifyCheckbox
          checked={current.emailsOn}
          label={t('Email me club news and meeting reminders')}
          onChange={(checked) =>
            saveSettings.mutate(
              { ...current, emailsOn: checked },
              {
                onSuccess: () =>
                  showToast({
                    title: checked
                      ? t('You will get club emails.')
                      : t('You will not get club emails.'),
                    variant: 'success',
                  }),
              },
            )
          }
        />
        <NotifyCheckbox
          checked={current.emailsOn && current.dayBeforeOn}
          disabled={!current.emailsOn}
          label={t('Remind me the day before a meeting')}
          onChange={(checked) =>
            saveSettings.mutate(
              { ...current, dayBeforeOn: checked },
              {
                onSuccess: () =>
                  showToast({
                    title: checked
                      ? t('You will get a reminder the day before.')
                      : t('You will not get a reminder the day before.'),
                    variant: 'success',
                  }),
              },
            )
          }
        />
      </Section>
      <Section title={t('Calendar')}>
        <p>
          {t(
            'See every meeting in your own calendar. When one moves or is cancelled, your calendar follows, sometimes a day later.',
          )}
        </p>
        <div className="flex flex-wrap items-center gap-4">
          <a
            className="text-link inline-flex min-h-11 items-center gap-2"
            href={settings.calendarUrl.replace(/^https?:/, 'webcal:')}
          >
            <CalendarPlus aria-hidden className="h-5 w-5" />
            {t('Subscribe to the calendar')}
          </a>
          <CopyLink
            label={t('Copy calendar link')}
            url={settings.calendarUrl}
          />
        </div>
        <p className="text-sm">
          {t(
            'For Google Calendar, copy the link and add it on a computer under “Other calendars”, “From URL”. The link is yours alone: anyone who has it can see the meetings.',
          )}
        </p>
      </Section>
      <Section title={t('Language')}>
        <select
          aria-label={t('Language')}
          className="field-input max-w-xs"
          onChange={(event) =>
            saveSettings.mutate({
              ...current,
              language: event.target.value as Language,
            })
          }
          value={current.language}
        >
          <option lang="en" value="en">
            English
          </option>
          <option lang="fr" value="fr">
            Français
          </option>
        </select>
        <p className="text-sm">{t('For the app and the emails you get.')}</p>
      </Section>
      {settings.suggestionsOn ? (
        <Section title={t('Suggestions')}>
          <p>
            {t('Something missing, or not working? Tell us in a short chat.')}
          </p>
          <Link className="text-link inline-block" to="/suggestions">
            {t('Open suggestions')}
          </Link>
        </Section>
      ) : null}
    </Page>
  );
};

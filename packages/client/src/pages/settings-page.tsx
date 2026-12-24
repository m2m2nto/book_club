import type { Language } from '@book-club/shared';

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
    </Page>
  );
};

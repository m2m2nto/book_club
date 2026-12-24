import { NotifyCheckbox } from '../components/notify-checkbox';
import { Page, PageStatus, Section } from '../components/page';
import { useToast } from '../components/ui/toast-provider';
import { useSaveSettings, useSettings } from '../hooks/use-settings';

export const SettingsPage = () => {
  const { data: settings, error } = useSettings();
  const { showToast } = useToast();
  const saveSettings = useSaveSettings();
  if (!settings) return <PageStatus error={error} />;

  // Show the new choice at once, and go back to the saved one if it fails.
  const { emailsOn } = saveSettings.isError
    ? settings
    : (saveSettings.variables ?? settings);

  return (
    <Page title="Settings">
      <Section title="Emails">
        <NotifyCheckbox
          checked={emailsOn}
          label="Email me club news and meeting reminders"
          onChange={(checked) =>
            saveSettings.mutate(
              { emailsOn: checked },
              {
                onSuccess: () =>
                  showToast({
                    title: checked
                      ? 'You will get club emails.'
                      : 'You will not get club emails.',
                    variant: 'success',
                  }),
              },
            )
          }
        />
      </Section>
    </Page>
  );
};

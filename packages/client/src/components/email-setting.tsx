import { useSaveEmailSetting } from '../hooks/use-dashboard';
import { NotifyCheckbox } from './notify-checkbox';
import { useToast } from './ui/toast-provider';

// Lets a member turn the club's emails off and on. Saved at once.
export const EmailSetting = ({ on }: { on: boolean }) => {
  const { showToast } = useToast();
  const saveSetting = useSaveEmailSetting();

  return (
    <NotifyCheckbox
      checked={saveSetting.isPending ? saveSetting.variables : on}
      label="Email me club news and meeting reminders"
      onChange={(checked) =>
        saveSetting.mutate(checked, {
          onSuccess: () =>
            showToast({
              title: checked
                ? 'You will get club emails.'
                : 'You will not get club emails.',
              variant: 'success',
            }),
        })
      }
    />
  );
};

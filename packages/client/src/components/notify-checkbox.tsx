import { t } from '../lib/i18n';
// Lets an organizer decide whether members get an email about a change.
export const NotifyCheckbox = ({
  checked,
  label = t('Email members about this'),
  onChange,
}: {
  checked: boolean;
  label?: string;
  onChange: (checked: boolean) => void;
}) => (
  <label className="flex min-h-11 items-center gap-3 text-sm">
    <input
      checked={checked}
      className="h-5 w-5 flex-none"
      onChange={(event) => onChange(event.target.checked)}
      type="checkbox"
    />
    {label}
  </label>
);

import { t } from '../lib/i18n';
// Lets an organizer decide whether members get an email about a change.
export const NotifyCheckbox = ({
  checked,
  disabled = false,
  label = t('Email members about this'),
  onChange,
}: {
  checked: boolean;
  disabled?: boolean;
  label?: string;
  onChange: (checked: boolean) => void;
}) => (
  <label
    className={`flex min-h-11 items-center gap-3 text-sm ${disabled ? 'opacity-60' : ''}`}
  >
    <input
      checked={checked}
      className="h-5 w-5 flex-none"
      disabled={disabled}
      onChange={(event) => onChange(event.target.checked)}
      type="checkbox"
    />
    {label}
  </label>
);

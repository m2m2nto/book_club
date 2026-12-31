import type { Member } from '../hooks/use-orders';
import { today } from '../lib/format';
import { t } from '../lib/i18n';

// The last day and the coordinator, when starting an order and changing it.
export const OrderFields = ({
  lastDay,
  coordinatorId,
  members,
  earliest = today(),
  onChange,
}: {
  lastDay: string;
  coordinatorId: number;
  members: Member[];
  earliest?: string;
  onChange: (change: { lastDay?: string; coordinatorId?: number }) => void;
}) => (
  <>
    <label className="field-shell">
      {t('Last day to choose')}
      <input
        className="field-input"
        min={earliest}
        onChange={(event) => onChange({ lastDay: event.target.value })}
        required
        type="date"
        value={lastDay}
      />
    </label>
    <label className="field-shell">
      {t('Who places the order?')}
      <select
        className="field-input"
        onChange={(event) =>
          onChange({ coordinatorId: Number(event.target.value) })
        }
        value={coordinatorId}
      >
        {members.map((member) => (
          <option key={member.id} value={member.id}>
            {member.name}
          </option>
        ))}
      </select>
    </label>
  </>
);

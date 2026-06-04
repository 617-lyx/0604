import type { ConnectionStatus } from '../types';

const CONFIG: Record<ConnectionStatus, [string, string]> = {
  connected:    ['CONNECTED',    'ok'],
  connecting:   ['CONNECTING',   'warn'],
  disconnected: ['DISCONNECTED', 'err'],
  reconnecting: ['RECONNECTING', 'warn'],
};

interface Props {
  status: ConnectionStatus;
}

export function StatusIndicator({ status }: Props) {
  const [label, type] = CONFIG[status];
  return (
    <div className={`status status--${type}`} aria-live="polite" aria-label={`Status: ${label}`}>
      <span className="status__dot" />
      <span className="status__label">{label}</span>
    </div>
  );
}

import { OfficeRecoveryActions } from '../OfficeRecoveryActions.js';
import { Button } from './Button.js';
import { NoticeIcon } from './NoticeIcon.js';

export function PanelError({
  cause,
  onRetry,
  disabled = false,
}: {
  cause: string;
  onRetry: () => void;
  disabled?: boolean;
}) {
  return (
    <div role="alert" className="panel-error">
      <NoticeIcon icon="attention" tone="error" />
      <p>{cause}</p>
      <Button size="sm" onClick={onRetry} disabled={disabled}>
        Reintentar
      </Button>
      <OfficeRecoveryActions />
    </div>
  );
}

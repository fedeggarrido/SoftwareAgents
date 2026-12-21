import { OFFICE_ACCESS_INSTRUCTIONS } from '../../../core/src/officeAccess.js';
import { useOfficeRecovery } from '../office/recoveryActions.js';
import { Button } from './ui/Button.js';
import { NoticeIcon } from './ui/NoticeIcon.js';

export function OfficeRecoveryActions({ project = false }: { project?: boolean }) {
  const recovery = useOfficeRecovery();
  return (
    <div className="flex flex-wrap gap-8">
      {project && (
        <Button size="sm" onClick={recovery.prepareProject}>
          Preparar proyecto
        </Button>
      )}
      <Button size="sm" onClick={recovery.openSettings}>
        Abrir Ajustes
      </Button>
    </div>
  );
}

/** A read-only connection asked for operator-only data: say whose it is and how to get access. */
export function OperatorOnlyNotice({ message }: { message: string }) {
  return (
    <div className="panel-notice panel-card">
      <NoticeIcon icon="pause" tone="muted" />
      <p role="status" className="notice-text">
        <strong>{message}</strong> <span>{OFFICE_ACCESS_INSTRUCTIONS}</span>
      </p>
      <OfficeRecoveryActions />
    </div>
  );
}

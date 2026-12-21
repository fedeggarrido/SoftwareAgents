import type { StatusDefinition } from '../constants.js';
import { es } from '../i18n/es.js';
import type { InboxAction, InboxEntry } from '../office/ownerInbox.js';
import { DockIcon } from './DockIcon.js';
import { Button } from './ui/Button.js';
import { NoticeIcon } from './ui/NoticeIcon.js';

const KIND_ICONS: Readonly<Record<InboxEntry['kind'], Pick<StatusDefinition, 'icon' | 'tone'>>> = {
  blocker: { icon: 'stop', tone: 'error' },
  urgentDecision: { icon: 'attention', tone: 'error' },
  decision: { icon: 'attention', tone: 'attention' },
  approval: { icon: 'attention', tone: 'attention' },
  failedTask: { icon: 'stop', tone: 'error' },
  review: { icon: 'clock', tone: 'attention' },
  task: { icon: 'clock', tone: 'attention' },
  meeting: { icon: 'clock', tone: 'attention' },
};

interface InboxPanelProps {
  entries: readonly InboxEntry[];
  onAct: (action: InboxAction) => void;
  /** Answered decisions and their history stay one click away. */
  onOpenDecisions: () => void;
}

/** SA-132: one place for everything that waits for the owner, most urgent first. */
export function InboxPanel({ entries, onAct, onOpenDecisions }: InboxPanelProps) {
  const copy = es.inbox;
  return (
    <section
      className="read-only-panel inbox-panel"
      data-testid="inbox-panel"
      role="region"
      aria-label={copy.title}
    >
      {entries.length === 0 ? (
        <div role="status">
          <p>{copy.empty}</p>
          <p className="text-text-muted">{copy.covers}</p>
        </div>
      ) : (
        <ol className="panel-list">
          {entries.map((entry) => (
            <li key={entry.id} data-testid="inbox-entry">
              <button type="button" className="inbox-entry" onClick={() => onAct(entry.action)}>
                <NoticeIcon {...KIND_ICONS[entry.kind]} />
                <span className="inbox-text">
                  <strong>{entry.title}</strong>
                  <span>{[copy.kinds[entry.kind], entry.detail].filter(Boolean).join(' · ')}</span>
                </span>
                <span className="sr-only">{copy.actions[entry.action.kind]}</span>
                <DockIcon name="forward" />
              </button>
            </li>
          ))}
        </ol>
      )}
      <Button variant="ghost" className="panel-more" onClick={onOpenDecisions}>
        {copy.allDecisions}
      </Button>
    </section>
  );
}

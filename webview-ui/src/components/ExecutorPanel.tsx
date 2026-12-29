import { useEffect, useId, useState } from 'react';

import type { ModelTier } from '../../../core/src/messages.js';
import { es } from '../i18n/es.js';
import { capacityDetails, type capacityView } from '../office/capacityView.js';
import { executorPanelView } from '../office/executorPanelView.js';
import {
  sendExecutorCommand,
  startLevelToggle,
  startToggle,
  useExecutorStore,
} from '../office/executorStore.js';
import { transport } from '../transport/index.js';
import { OfficeRecoveryActions } from './OfficeRecoveryActions.js';
import { Button } from './ui/Button.js';

export type QuotaViews = Readonly<Record<string, ReturnType<typeof capacityView>>>;

/** Diagnosis lines, one tap away. Two of them can read the same, so position is their key. */
export function ExecutorDetails({ label, lines }: { label: string; lines: readonly string[] }) {
  return (
    <details className="setting-more">
      <summary>Detalles de {label}</summary>
      {lines.map((line, index) => (
        <p key={index}>{line}</p>
      ))}
    </details>
  );
}

/**
 * «Ejecutores para nuevas tareas» (SA-091). The switch is the Operator's choice and
 * changes only when the server confirms it; the text is current eligibility.
 */
export function ExecutorPanel({ quotas }: { quotas?: QuotaViews }) {
  const id = useId();
  const store = useExecutorStore();
  const [connection, setConnection] = useState(transport.state);
  useEffect(() => {
    setConnection(transport.state);
    return transport.onStateChange(setConnection);
  }, []);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => {
      setNow(Date.now());
    }, 1000);
    return () => clearInterval(t);
  }, []);
  const view = executorPanelView(store, now, connection);
  if (!view) return null;

  const toggle = (executorId: string, enabled: boolean) => {
    const message = startToggle(executorId, enabled);
    if (message) sendExecutorCommand(message, transport);
  };
  const toggleLevel = (executorId: string, tier: ModelTier, allowed: boolean) => {
    const message = startLevelToggle(executorId, tier, allowed);
    if (message) sendExecutorCommand(message, transport);
  };

  return (
    <section
      className="executor-panel"
      aria-label={`Ejecutores para nuevas tareas de ${view.projectId}`}
      data-testid="executor-panel"
    >
      <h4>Ejecutores para nuevas tareas</h4>
      <div className="setting-list">
        {view.rows.map((row) => {
          const quota = quotas?.[row.executorId];
          return (
            <div key={row.executorId} data-testid={`executor-row-${row.executorId}`}>
              <button
                type="button"
                role="switch"
                aria-checked={row.checked}
                aria-label={row.ariaLabel}
                aria-describedby={quota ? `${id}-${row.executorId}` : undefined}
                disabled={row.disabled}
                onClick={() => toggle(row.executorId, !row.checked)}
                className="setting-row"
              >
                <span className="setting-text">
                  {row.label}
                  <span
                    className="setting-help"
                    style={row.checked ? { color: row.color } : undefined}
                  >
                    {row.status}
                  </span>
                  {quota && (
                    <span id={`${id}-${row.executorId}`} className="setting-help">
                      {quota.summary}
                    </span>
                  )}
                </span>
                <span className="setting-switch" aria-hidden="true" />
              </button>
              {row.levelControls && (
                <div
                  className="executor-levels"
                  role="group"
                  aria-label={`Niveles permitidos de ${row.label}`}
                >
                  {row.levelControls.map((level) => (
                    <button
                      key={level.tier}
                      type="button"
                      role="checkbox"
                      aria-checked={level.allowed}
                      aria-label={level.ariaLabel}
                      disabled={row.disabled}
                      onClick={() => toggleLevel(row.executorId, level.tier, !level.allowed)}
                      className="executor-level"
                    >
                      {level.label}
                    </button>
                  ))}
                </div>
              )}
              {row.error && (
                <div className="setting-block" role="alert">
                  <p>{row.error}</p>
                  {connection === 'connected' && (
                    <>
                      <Button
                        size="sm"
                        onClick={() =>
                          transport.send({
                            type: 'requestExecutorState',
                            projectId: view.projectId,
                          })
                        }
                      >
                        Reintentar
                      </Button>
                      <OfficeRecoveryActions />
                    </>
                  )}
                </div>
              )}
              <ExecutorDetails
                label={row.label}
                lines={[...row.details, ...(quota ? capacityDetails(quota) : [])]}
              />
            </div>
          );
        })}
      </div>
      <p className="text-text-muted">{view.readOnlyNotice ?? es.vocabulary.executorPolicy}</p>
      {view.readOnlyNotice && <OfficeRecoveryActions />}
      <div className="sr-only" aria-live="polite">
        {view.live}
      </div>
    </section>
  );
}

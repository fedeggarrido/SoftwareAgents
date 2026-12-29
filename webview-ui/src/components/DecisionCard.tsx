import type { ReactNode } from 'react';
import { useId } from 'react';

import type { BoardDecision, BoardState, HumanDecisionOption } from '../../../core/src/messages.js';
import { roleLabel } from '../i18n/roles.js';
import { decisionOptions, decisionUrgency } from '../office/decisionOptions.js';
import { DockIcon } from './DockIcon.js';

/** Spans, not a list: the same words are read inside a button and in the review. */
export function Consequences({ details, id }: { details?: HumanDecisionOption; id?: string }) {
  if (!details)
    return (
      <span id={id} className="decision-consequences">
        Sin consecuencias registradas
      </span>
    );
  return (
    <span id={id} className="decision-consequences">
      <span>Beneficio: {details.benefit || 'sin registrar'}</span>
      <span>Coste: {details.cost || 'sin registrar'}</span>
      <span>Riesgo: {details.risk || 'sin registrar'}</span>
    </span>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

interface DecisionFactsProps {
  decision: BoardDecision;
  items: BoardState['items'];
}

/** What was known when it was asked; kept with the question after it is answered. */
function DecisionFacts({ decision: d, items }: DecisionFactsProps) {
  return (
    <>
      {d.context && <p>{d.context}</p>}
      <dl className="decision-facts">
        {d.recommendation && <Fact label="Recomendación">{d.recommendation}</Fact>}
        {d.impact && <Fact label="Impacto">{d.impact}</Fact>}
        {d.urgency && <Fact label="Urgencia">{decisionUrgency(d.urgency)}</Fact>}
        {d.requestedBy && <Fact label="Lo pregunta">{roleLabel(d.requestedBy)}</Fact>}
        {d.disagreement?.map((position, index) => (
          <Fact key={index} label={roleLabel(position.role)}>
            {position.position}
          </Fact>
        ))}
        {!!d.blocks?.length && (
          <Fact label="Afecta a">
            {d.blocks.map((key) => (
              <span key={key} className="block">
                {items.find((item) => item.id === key)?.title ?? 'Tarea sin título registrado'}{' '}
                <span className="text-text-muted">({key})</span>
              </span>
            ))}
          </Fact>
        )}
      </dl>
    </>
  );
}

interface DecisionCardProps extends DecisionFactsProps {
  disabled: boolean;
  onChoose: (answer: string, button: HTMLButtonElement) => void;
}

/** One open question: what is asked, what helps to decide, and one row per answer. */
export function DecisionCard({ decision: d, items, disabled, onChoose }: DecisionCardProps) {
  const id = useId();
  return (
    <section className="decision-card panel-card">
      <h3>{d.question}</h3>
      <DecisionFacts decision={d} items={items} />
      <ul className="panel-list decision-options">
        {decisionOptions(d).map((option, index) => (
          <li key={option.id}>
            <button
              type="button"
              className="inbox-entry"
              aria-label={option.label}
              aria-describedby={`${id}-${index}`}
              disabled={disabled}
              onClick={(event) => onChoose(option.id, event.currentTarget)}
            >
              <span className="inbox-text">
                <strong>{option.label}</strong>
                <Consequences id={`${id}-${index}`} details={option.details} />
              </span>
              <DockIcon name="forward" />
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function outcome(d: BoardDecision): string {
  if (d.status === 'expired') return 'Expirada';
  if (d.status !== 'answered') return 'Decisión no disponible';
  const answer = decisionOptions(d).find((option) => option.id === d.answer)?.label ?? d.answer;
  return `Respondida: ${answer} · ${d.answeredBy ? roleLabel(d.answeredBy) : 'pendiente de aplicar'}`;
}

/** Questions that no longer take an answer: what was asked and how it ended. */
export function PastDecisions({
  decisions,
  items,
}: {
  decisions: readonly BoardDecision[];
  items: BoardState['items'];
}) {
  if (decisions.length === 0) return null;
  return (
    <section className="decisions-past">
      <h3>Decisiones anteriores</h3>
      <ul className="panel-list">
        {decisions.map((d) => (
          <li key={d.id}>
            <details>
              <summary className="inbox-text">
                <strong>{d.question}</strong>
                <span>{outcome(d)}</span>
              </summary>
              <DecisionFacts decision={d} items={items} />
            </details>
          </li>
        ))}
      </ul>
    </section>
  );
}

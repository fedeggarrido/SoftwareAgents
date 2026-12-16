import type { BoardItem, OpportunityFigure } from '../../../core/src/messages.js';
import { es } from '../i18n/es.js';

export function amountText(figure: OpportunityFigure): string {
  if (figure.value === null) return es.opportunity.noFigure;
  return [figure.value.toLocaleString('es-ES'), figure.currency].filter(Boolean).join(' ');
}

/** Names how solid the figure is: an assumed price must not read as a fact. */
export function figureText(figure: OpportunityFigure): string {
  if (figure.value === null) return es.opportunity.noFigure;
  return [amountText(figure), figure.unit, es.opportunity.figureClass[figure.class]]
    .filter(Boolean)
    .join(' · ');
}

/** Marked reasons and free text travel as one message, so Mercado reads both. */
export function opportunityAnswerText(reasons: readonly string[], text: string): string {
  return [...reasons.map((reason) => `${reason}.`), text.trim()].filter(Boolean).join('\n');
}

const proposalNumber = (id: string) => Number(/^OPP-(\d+)$/.exec(id)?.[1] ?? Number.NaN);

/** The latest proposal still waiting for an answer that Mercado made after this one. */
export function newerProposal(id: string, items: readonly BoardItem[]): BoardItem | undefined {
  return items
    .filter(
      (item) => item.phase === 'AWAITING_REVIEW' && proposalNumber(item.id) > proposalNumber(id),
    )
    .sort((a, b) => proposalNumber(b.id) - proposalNumber(a.id))[0];
}

export function dateText(iso: string): string {
  return new Date(iso).toLocaleDateString('es-ES', { day: 'numeric', month: 'long' });
}

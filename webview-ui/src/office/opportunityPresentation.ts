import type { OpportunityFigure } from '../../../core/src/messages.js';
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

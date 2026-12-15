import type { OpportunityChoice } from './messages.js';

export const OPPORTUNITY_CHOICES: readonly OpportunityChoice[] = [
  'interested',
  'revise',
  'discard',
];

export const OPPORTUNITY_ANSWER_MAX_CHARS = 4000;

/** Only a request for changes says nothing without words. Server and office share this rule. */
export function validOpportunityAnswer(choice: OpportunityChoice, text: string): boolean {
  return text.length <= OPPORTUNITY_ANSWER_MAX_CHARS && (choice !== 'revise' || !!text.trim());
}

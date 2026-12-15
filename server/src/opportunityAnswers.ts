import type { HumanDecision } from '../../core/src/humanDecision.js';
import type { OpportunityAnswer, OpportunityChoice } from '../../core/src/messages.js';
import { OPPORTUNITY_CHOICES } from '../../core/src/opportunityAnswer.js';
import { MARKET_OWNER_NOTES_MAX } from './constants.js';

export interface OwnerNote {
  proposal: string;
  choice: OpportunityChoice;
  text: string;
}

const PREFIX = 'opportunity-answer';

/** The first line binds the answer to its request and proposal; the rest is the owner's text. */
export function answerContext(requestRef: string, key: string, text: string): string {
  return `${PREFIX}/${requestRef}/${key}/\n${text}`;
}

function parseAnswer(
  decision: HumanDecision,
): (OwnerNote & { requestRef: string; answeredAt: string }) | undefined {
  const head = decision.context.split('\n', 1)[0];
  const [prefix, requestRef, proposal] = head.split('/');
  const choice = OPPORTUNITY_CHOICES.find((candidate) => candidate === decision.answer);
  if (prefix !== PREFIX || decision.status !== 'answered' || !choice || !decision.answeredAt)
    return undefined;
  return {
    requestRef,
    proposal,
    choice,
    text: decision.context.slice(head.length + 1),
    answeredAt: decision.answeredAt,
  };
}

export function opportunityAnswer(
  decisions: readonly HumanDecision[],
  key: string,
): OpportunityAnswer | null {
  const found = decisions.map(parseAnswer).find((answer) => answer?.proposal === key);
  return found ? { choice: found.choice, text: found.text, answeredAt: found.answeredAt } : null;
}

/** What the owner told Mercado about earlier proposals for the same request, newest last. */
export function ownerNotes(decisions: readonly HumanDecision[], requestRef: string): OwnerNote[] {
  return decisions
    .flatMap((decision) => parseAnswer(decision) ?? [])
    .filter((answer) => answer.requestRef === requestRef)
    .sort((a, b) => a.answeredAt.localeCompare(b.answeredAt))
    .slice(-MARKET_OWNER_NOTES_MAX)
    .map(({ proposal, choice, text }) => ({ proposal, choice, text }));
}

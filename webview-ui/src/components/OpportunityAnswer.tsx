import { useState } from 'react';

import type { OpportunityChoice, OpportunityProposal } from '../../../core/src/messages.js';
import {
  OPPORTUNITY_ANSWER_MAX_CHARS,
  OPPORTUNITY_CHOICES,
  validOpportunityAnswer,
} from '../../../core/src/opportunityAnswer.js';
import { es } from '../i18n/es.js';
import { StatusChip } from './StatusChip.js';
import { Button } from './ui/Button.js';

const copy = es.opportunity.answer;

/** The owner's reply to a proposal. It only records the answer: no spending, no publishing. */
export function OpportunityAnswer({
  proposal,
  writable,
  pending,
  onAnswer,
}: {
  proposal: OpportunityProposal;
  writable: boolean;
  pending: boolean;
  onAnswer: (choice: OpportunityChoice, text: string) => void;
}) {
  const [text, setText] = useState('');
  const [choice, setChoice] = useState<OpportunityChoice | null>(null);
  const { answer } = proposal;
  if (answer)
    return (
      <section aria-label={copy.title} data-testid="opportunity-answer">
        <h4>{copy.title}</h4>
        <StatusChip state={`answer_${answer.choice}`} />
        {answer.text && <p className="whitespace-pre-wrap">{answer.text}</p>}
        <p>{copy.consequence[answer.choice]}</p>
      </section>
    );
  if (!proposal.canAnswer) return null;
  return (
    <section
      aria-label={copy.title}
      data-testid="opportunity-answer"
      className="flex flex-col gap-6"
    >
      <h4>{copy.title}</h4>
      {!writable && <p>{copy.readOnly}</p>}
      <label className="flex flex-col gap-4">
        {copy.text}
        <textarea
          rows={5}
          maxLength={OPPORTUNITY_ANSWER_MAX_CHARS}
          value={text}
          disabled={!writable || pending || choice !== null}
          onChange={(event) => setText(event.target.value)}
        />
      </label>
      <p>{copy.privacy}</p>
      {choice ? (
        <>
          <p>{copy.consequence[choice]}</p>
          <div className="flex flex-wrap gap-6">
            <Button
              variant="primary"
              disabled={!writable || pending}
              onClick={() => onAnswer(choice, text)}
            >
              {pending ? copy.saving : copy.confirm(copy.choice[choice])}
            </Button>
            <Button disabled={pending} onClick={() => setChoice(null)}>
              {copy.back}
            </Button>
          </div>
        </>
      ) : (
        <>
          <div className="flex flex-wrap gap-6">
            {OPPORTUNITY_CHOICES.map((option) => (
              <Button
                key={option}
                disabled={!writable || !validOpportunityAnswer(option, text)}
                onClick={() => setChoice(option)}
              >
                {copy.choice[option]}
              </Button>
            ))}
          </div>
          {writable && !text.trim() && <p>{copy.reviseNeedsText}</p>}
        </>
      )}
    </section>
  );
}

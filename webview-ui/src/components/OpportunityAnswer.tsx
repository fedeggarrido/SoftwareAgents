import { useState } from 'react';

import type { OpportunityChoice, OpportunityProposal } from '../../../core/src/messages.js';
import {
  OPPORTUNITY_ANSWER_MAX_CHARS,
  OPPORTUNITY_CHOICES,
  validOpportunityAnswer,
} from '../../../core/src/opportunityAnswer.js';
import { es } from '../i18n/es.js';
import { opportunityAnswerText } from '../office/opportunityPresentation.js';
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
  const [reasons, setReasons] = useState<readonly string[]>([]);
  const [choice, setChoice] = useState<OpportunityChoice | null>(null);
  const { answer } = proposal;
  if (answer)
    return (
      <section
        aria-label={copy.title}
        data-testid="opportunity-answer"
        className="opportunity-answer panel-card"
      >
        <h4>{copy.title}</h4>
        <StatusChip state={`answer_${answer.choice}`} />
        {answer.text && <p className="whitespace-pre-wrap">{answer.text}</p>}
        <p>{copy.consequence[answer.choice]}</p>
      </section>
    );
  if (!proposal.canAnswer) return null;
  const message = opportunityAnswerText(reasons, text);
  const disabled = !writable || pending;
  const toggle = (reason: string) =>
    setReasons((current) =>
      current.includes(reason) ? current.filter((item) => item !== reason) : [...current, reason],
    );
  return (
    <section
      aria-label={copy.title}
      data-testid="opportunity-answer"
      className="opportunity-answer panel-card"
    >
      <h4>{copy.title}</h4>
      {!writable && <p>{copy.readOnly}</p>}
      <div className="opportunity-reasons" role="group" aria-label={copy.reasonsLabel}>
        {copy.reasons.map((reason) => (
          <button
            key={reason}
            type="button"
            aria-pressed={reasons.includes(reason)}
            disabled={disabled}
            onClick={() => toggle(reason)}
          >
            {reason}
          </button>
        ))}
      </div>
      <label>
        {copy.text}
        <textarea
          rows={3}
          maxLength={OPPORTUNITY_ANSWER_MAX_CHARS}
          placeholder={copy.placeholder}
          value={text}
          disabled={disabled}
          onChange={(event) => setText(event.target.value)}
        />
      </label>
      {message.length > OPPORTUNITY_ANSWER_MAX_CHARS && (
        <p role="alert">{copy.tooLong(message.length - OPPORTUNITY_ANSWER_MAX_CHARS)}</p>
      )}
      <p className="opportunity-note">{copy.privacy}</p>
      {choice ? (
        <div className="opportunity-confirm" role="group" aria-label={copy.choice[choice]}>
          <p>{copy.consequence[choice]}</p>
          <div className="opportunity-choices">
            <Button
              variant="primary"
              disabled={disabled || !validOpportunityAnswer(choice, message)}
              onClick={() => onAnswer(choice, message)}
            >
              {pending ? copy.saving : copy.confirm(copy.choice[choice])}
            </Button>
            <Button disabled={pending} onClick={() => setChoice(null)}>
              {copy.back}
            </Button>
          </div>
        </div>
      ) : (
        <>
          <div className="opportunity-choices">
            {OPPORTUNITY_CHOICES.map((option) => (
              <Button
                key={option}
                disabled={disabled || !validOpportunityAnswer(option, message)}
                onClick={() => setChoice(option)}
              >
                {copy.choice[option]}
              </Button>
            ))}
          </div>
          {writable && !message && <p className="opportunity-note">{copy.reviseNeedsText}</p>}
        </>
      )}
    </section>
  );
}

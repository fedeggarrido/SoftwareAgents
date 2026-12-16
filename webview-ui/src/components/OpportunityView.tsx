import type { ReactNode } from 'react';

import type { OpportunityProposal } from '../../../core/src/messages.js';
import { es } from '../i18n/es.js';
import { amountText, figureText } from '../office/opportunityPresentation.js';
import { StatusChip } from './StatusChip.js';

const copy = es.opportunity;

type Fact = [label: string, value: string];

function TextList({ title, items }: { title?: string; items: string[] }) {
  if (items.length === 0) return null;
  return (
    <>
      {title && <h5>{title}</h5>}
      <ul>
        {items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </>
  );
}

function Facts({ facts }: { facts: Fact[] }) {
  return (
    <dl>
      {facts.map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Backing for the decision: one tap away, never in the way. */
function Detail({ title, children }: { title: string; children: ReactNode }) {
  return (
    <details className="opportunity-detail">
      <summary>{title}</summary>
      <div className="opportunity-detail-body">{children}</div>
    </details>
  );
}

function Summary({ proposal }: { proposal: OpportunityProposal }) {
  const { plainSummary: plain } = proposal;
  return (
    <section
      className="opportunity-summary"
      aria-label={copy.summary.title}
      data-testid="opportunity-summary"
    >
      <h4>{copy.summary.title}</h4>
      <p className="opportunity-idea">{plain?.idea ?? proposal.offer}</p>
      <Facts
        facts={
          plain
            ? [
                [copy.summary.example, plain.example],
                [copy.summary.money, plain.money],
                [copy.summary.catch, plain.catch],
                [copy.summary.decision, plain.decision],
              ]
            : [
                [copy.customer, proposal.customer],
                [copy.pain, proposal.pain],
                [copy.price, figureText(proposal.price)],
              ]
        }
      />
      {!plain && <p className="opportunity-note">{copy.summary.missing}</p>}
      <div className="opportunity-verdict">
        <StatusChip state={`verdict_${proposal.verdict}`} />
        <span>{copy.uncertainty[proposal.uncertainty]}</span>
      </div>
    </section>
  );
}

/** A Mercado proposal as an owner decides: the idea, their answer (`children`), the backing. */
export function OpportunityView({
  proposal,
  children,
}: {
  proposal: OpportunityProposal;
  children: ReactNode;
}) {
  const read = proposal.sources.filter((source) => source.retrieval === 'fetched').length;
  return (
    <div className="opportunity" data-testid="opportunity" role="group" aria-label={copy.label}>
      <Summary proposal={proposal} />
      {proposal.openQuestions.length > 0 && (
        <Detail title={copy.questions(proposal.openQuestions.length)}>
          <TextList items={proposal.openQuestions} />
        </Detail>
      )}
      {children}
      <section className="opportunity-details" aria-label={copy.details}>
        <h4>{copy.details}</h4>
        <Detail title={copy.recommendation}>
          <TextList items={proposal.reasons} />
          <TextList title={copy.alternatives} items={proposal.alternatives} />
        </Detail>
        <Detail title={copy.experiment}>
          <ul className="opportunity-cards">
            {proposal.experiments.map((experiment) => (
              <li key={experiment.hypothesis}>
                <strong>{experiment.hypothesis}</strong>
                <p>{experiment.method}</p>
                <Facts
                  facts={[
                    [copy.duration, copy.days(experiment.durationDays)],
                    [copy.cost, figureText(experiment.costEstimate)],
                    [
                      copy.maxSpend,
                      experiment.maxSpend ? amountText(experiment.maxSpend) : copy.noMaxSpend,
                    ],
                    [copy.success, experiment.successThreshold],
                    [copy.kill, experiment.killThreshold],
                  ]}
                />
              </li>
            ))}
          </ul>
          <TextList title={copy.killCriteria} items={proposal.killCriteria} />
        </Detail>
        <Detail title={copy.offer}>
          <p>{proposal.offer}</p>
          <Facts
            facts={[
              [copy.customer, proposal.customer],
              [copy.pain, proposal.pain],
              [copy.price, figureText(proposal.price)],
            ]}
          />
          <TextList title={copy.notIncluded} items={proposal.notIncluded} />
        </Detail>
        <Detail title={copy.candidates}>
          {proposal.candidates.length === 0 && <p>{copy.noCandidates}</p>}
          <ul className="opportunity-cards">
            {proposal.candidates.map((candidate) => (
              <li key={candidate.name} data-testid="opportunity-candidate">
                <strong>{candidate.name}</strong>
                <StatusChip
                  state={candidate.selected ? 'candidate_selected' : 'candidate_discarded'}
                />
                <p>{candidate.oneLiner}</p>
                <p>{candidate.reason}</p>
                <p>
                  {copy.baseRate} ({copy.figureClass[candidate.baseRateClass]}):{' '}
                  {candidate.baseRate}
                </p>
              </li>
            ))}
          </ul>
        </Detail>
        <Detail title={copy.sources}>
          <p>{copy.sourcesRead(read, proposal.sources.length)}</p>
          <ul className="opportunity-cards">
            {proposal.sources.map((source) => (
              <li key={`${source.title}-${source.claim}`}>
                {source.url ? (
                  <a href={source.url} target="_blank" rel="noopener noreferrer">
                    {source.title}
                  </a>
                ) : (
                  <strong>{source.title}</strong>
                )}
                <StatusChip state={`source_${source.retrieval}`} />
                <p>
                  {source.supports ? copy.supports : copy.against}: {source.claim}
                </p>
              </li>
            ))}
          </ul>
        </Detail>
      </section>
    </div>
  );
}

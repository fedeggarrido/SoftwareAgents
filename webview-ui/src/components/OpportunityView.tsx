import type { OpportunityProposal } from '../../../core/src/messages.js';
import { es } from '../i18n/es.js';
import { amountText, figureText } from '../office/opportunityPresentation.js';
import { StatusChip } from './StatusChip.js';

const copy = es.opportunity;

function TextList({ title, items }: { title: string; items: string[] }) {
  if (items.length === 0) return null;
  return (
    <section aria-label={title}>
      <h4>{title}</h4>
      <ul>
        {items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </section>
  );
}

function Facts({ facts }: { facts: [label: string, value: string][] }) {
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

/** A Mercado proposal, in the order an owner decides: verdict, ideas, test, doubts, sources. */
export function OpportunityView({ proposal }: { proposal: OpportunityProposal }) {
  const read = proposal.sources.filter((source) => source.retrieval === 'fetched').length;
  return (
    <div className="opportunity" data-testid="opportunity" role="group" aria-label={copy.label}>
      <p>{copy.readOnly}</p>
      <section aria-label={copy.recommendation}>
        <h4>{copy.recommendation}</h4>
        <StatusChip state={`verdict_${proposal.verdict}`} />
        <p>{copy.uncertainty[proposal.uncertainty]}</p>
        <ul>
          {proposal.reasons.map((reason) => (
            <li key={reason}>{reason}</li>
          ))}
        </ul>
      </section>
      <section aria-label={copy.candidates}>
        <h4>{copy.candidates}</h4>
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
                {copy.baseRate} ({copy.figureClass[candidate.baseRateClass]}): {candidate.baseRate}
              </p>
            </li>
          ))}
        </ul>
      </section>
      <section aria-label={copy.offer}>
        <h4>{copy.offer}</h4>
        <p>{proposal.offer}</p>
        <Facts
          facts={[
            [copy.customer, proposal.customer],
            [copy.pain, proposal.pain],
            [copy.price, figureText(proposal.price)],
          ]}
        />
      </section>
      <TextList title={copy.notIncluded} items={proposal.notIncluded} />
      <section aria-label={copy.experiment}>
        <h4>{copy.experiment}</h4>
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
      </section>
      <TextList title={copy.killCriteria} items={proposal.killCriteria} />
      <TextList title={copy.openQuestions} items={proposal.openQuestions} />
      <TextList title={copy.alternatives} items={proposal.alternatives} />
      <section aria-label={copy.sources}>
        <h4>{copy.sources}</h4>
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
      </section>
      <p>{copy.validUntil(new Date(proposal.validUntil).toLocaleDateString('es-ES'))}</p>
    </div>
  );
}

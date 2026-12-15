import { es } from '../i18n/es.js';
import type { OfficeAgent } from '../office/officeAgents.js';
import { StatusChip } from './StatusChip.js';

/** Who is here, with which role and on what. Each row leads to the agent. */
export function WorkingNow({
  agents,
  onFocusAgent,
}: {
  agents: readonly OfficeAgent[];
  onFocusAgent: (id: number) => void;
}) {
  const copy = es.workingNow;
  return (
    <section className="working-now" aria-label={copy.title} data-testid="working-now">
      <h3 className="text-sm">{copy.title}</h3>
      {!agents.some((agent) => agent.team) && <p>{copy.empty}</p>}
      <ul className="work-rows">
        {agents.map((agent) => (
          <li key={agent.id}>
            <button type="button" className="work-row" onClick={() => onFocusAgent(agent.id)}>
              <strong>{agent.name}</strong>
              <StatusChip state={agent.state} />
              <span className="work-row-detail">
                {agent.team ? (agent.task ?? copy.noTask) : copy.ownerSession}
              </span>
              <span className="work-row-detail">{agent.activity}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

import type { BoardState } from '../../../core/src/messages.js';
import { es } from '../i18n/es.js';
import { roleLabel } from '../i18n/roles.js';
import { roleLook } from '../office/characterLook.js';
import { relativeTime } from '../office/displayText.js';
import type { OfficeAgent } from '../office/officeAgents.js';
import { freeTeamRoles, lastWorkOf } from '../office/team.js';
import { Portrait } from './Portrait.js';
import { StatusChip } from './StatusChip.js';

const copy = es.workingNow;
const PURPOSES: Readonly<Record<string, string>> = copy.purposes;

function FreeRole({ role, board, now }: { role: string; board: BoardState; now: number }) {
  const last = lastWorkOf(role, board);
  const look = roleLook(role);
  return (
    <li className="work-row">
      {look && <Portrait look={look} />}
      <strong>{roleLabel(role)}</strong>
      <StatusChip state="team_free" />
      <span className="work-row-detail">{PURPOSES[role]}</span>
      <span className="work-row-detail">
        {last ? copy.lastTask(last.title, relativeTime(last.at, now)) : copy.neverWorked}
      </span>
    </li>
  );
}

/** The company: who works, with which role and on what, and which roles are free. */
export function WorkingNow({
  agents,
  board,
  now,
  teamRequests,
  onFocusAgent,
}: {
  agents: readonly OfficeAgent[];
  board: BoardState | null;
  now: number;
  teamRequests: number;
  onFocusAgent: (id: number) => void;
}) {
  const free = freeTeamRoles(board, agents);
  return (
    <section className="panel-section" aria-label={copy.title} data-testid="working-now">
      <h3>{copy.title}</h3>
      {!agents.some((agent) => agent.team) && <p className="text-text-muted">{copy.empty}</p>}
      {agents.length > 0 && (
        <ul className="panel-list">
          {agents.map((agent) => (
            <li key={agent.id}>
              <button type="button" className="work-row" onClick={() => onFocusAgent(agent.id)}>
                <Portrait look={agent.look} />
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
      )}
      {board && free.length > 0 && (
        <details
          className="panel-fold"
          key={teamRequests}
          open={teamRequests > 0}
          data-testid="free-team"
        >
          <summary>{copy.free(free.length)}</summary>
          <ul className="team-grid">
            {free.map((role) => (
              <FreeRole key={role} role={role} board={board} now={now} />
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}

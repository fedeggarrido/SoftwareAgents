import type { BoardState } from '../../../core/src/messages.js';
import { es } from '../i18n/es.js';
import { roleLabel } from '../i18n/roles.js';
import { relativeTime } from '../office/displayText.js';
import type { OfficeAgent } from '../office/officeAgents.js';
import { taskTitle } from '../office/taskDetailPresentation.js';
import { freeTeamRoles, lastTaskOf } from '../office/team.js';
import { StatusChip } from './StatusChip.js';

const copy = es.workingNow;
const PURPOSES: Readonly<Record<string, string>> = copy.purposes;

function FreeRole({ role, board, now }: { role: string; board: BoardState; now: number }) {
  const last = lastTaskOf(role, board.items);
  return (
    <li className="work-row work-row-static">
      <strong>{roleLabel(role)}</strong>
      <StatusChip state="team_free" />
      <span className="work-row-detail">{PURPOSES[role]}</span>
      <span className="work-row-detail">
        {last?.lastEvent
          ? copy.lastTask(taskTitle(last), relativeTime(last.lastEvent.at, now))
          : copy.neverWorked}
      </span>
    </li>
  );
}

/** The company: who works, with which role and on what, and which roles are free. */
export function WorkingNow({
  agents,
  board,
  now,
  showTeam,
  onFocusAgent,
}: {
  agents: readonly OfficeAgent[];
  board: BoardState | null;
  now: number;
  showTeam: boolean;
  onFocusAgent: (id: number) => void;
}) {
  const free = freeTeamRoles(board, agents);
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
      {board && free.length > 0 && (
        <details key={String(showTeam)} open={showTeam} data-testid="free-team">
          <summary>{copy.free(free.length)}</summary>
          <ul className="work-rows">
            {free.map((role) => (
              <FreeRole key={role} role={role} board={board} now={now} />
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}

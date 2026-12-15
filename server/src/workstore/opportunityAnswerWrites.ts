import { randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';

import type { HumanDecision } from '../../../core/src/humanDecision.js';
import type { AnswerOpportunity, OpportunityChoice } from '../../../core/src/messages.js';
import { MARKET_ROLE } from '../constants.js';
import { answerContext } from '../opportunityAnswers.js';
import { projectTaskDetail } from '../taskDetailProjection.js';
import { TaskChangeFailure } from './taskChangeWrites.js';
import type { TaskStatus } from './taskStateMachine.js';

/** The research ends with any answer; a request for changes starts a new proposal, not this one. */
const ANSWERED_STATUS: Readonly<Record<OpportunityChoice, TaskStatus>> = {
  interested: 'DONE',
  revise: 'DONE',
  discard: 'CANCELLED',
};

const option = (id: OpportunityChoice, label: string) => ({
  id,
  label,
  benefit: 'Mercado conoce tu respuesta.',
  cost: 'Sin gasto.',
  risk: 'No publica ni contrata nada.',
});

/** Runs under BEGIN IMMEDIATE: the answer, the Task and the idempotency result commit together. */
export function writeOpportunityAnswer(
  db: DatabaseSync,
  request: AnswerOpportunity,
  requestRef: string,
): void {
  const { projectId, key, requestId, revision, choice, text } = request;
  const idempotencyKey = `opportunity-answer/${requestId}`;
  const result = JSON.stringify({ key, revision, choice, text });
  const previous = db
    .prepare('SELECT result FROM idempotency_keys WHERE project_id = ? AND key = ?')
    .get(projectId, idempotencyKey);
  if (previous) {
    if (previous.result !== result) throw new TaskChangeFailure('invalid_request');
    return;
  }
  if (projectTaskDetail(db, projectId, key).revision !== revision)
    throw new TaskChangeFailure('stale_revision');
  const task = db
    .prepare(
      "SELECT version, attempt FROM tasks WHERE project_id = ? AND key = ? AND agent_role = ? AND status = 'REVIEW' AND lease_owner IS NULL",
    )
    .get(projectId, key, MARKET_ROLE);
  if (!task) throw new TaskChangeFailure('stale_revision');
  const now = new Date().toISOString();
  const status = ANSWERED_STATUS[choice];
  const decision: HumanDecision = {
    id: randomUUID(),
    context: answerContext(requestRef, key, text.trim()),
    options: [
      option('interested', 'Me interesa'),
      option('revise', 'Repetir con cambios'),
      option('discard', 'Descartar'),
    ],
    recommendation: '',
    disagreement: [],
    impact: 'La respuesta queda guardada. No gasta dinero ni publica nada.',
    urgency: 'low',
    requestedBy: MARKET_ROLE,
    blocks: [],
    status: 'answered',
    answer: choice,
    answeredBy: 'operator',
    answeredAt: now,
  };
  db.prepare(
    'INSERT INTO human_decisions(project_id,key,task_key,question,answer,actor,decided_at,escalation,previous_states) VALUES (?,?,?,?,?,?,?,?,?)',
  ).run(
    projectId,
    decision.id,
    key,
    decision.context,
    choice,
    'operator',
    now,
    JSON.stringify(decision),
    '{}',
  );
  db.prepare(
    'UPDATE tasks SET status = ?, version = version + 1, updated_at = ? WHERE project_id = ? AND key = ?',
  ).run(status, now, projectId, key);
  db.prepare(
    "INSERT INTO domain_events(project_id,task_key,type,from_status,to_status,task_version,attempt,reason,actor,created_at) VALUES (?,?,'TASK_TRANSITIONED','REVIEW',?,?,?,?,'human',?)",
  ).run(projectId, key, status, Number(task.version) + 1, task.attempt, decision.id, now);
  db.prepare(
    "INSERT INTO idempotency_keys(project_id,key,state,result,created_at) VALUES (?,?,'COMPLETED',?,?)",
  ).run(projectId, idempotencyKey, result, now);
}

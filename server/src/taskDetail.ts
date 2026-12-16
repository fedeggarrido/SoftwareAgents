import { DatabaseSync } from 'node:sqlite';

import type {
  AnswerOpportunity,
  SubmitTaskChange,
  TaskDetailError,
} from '../../core/src/messages.js';
import { OPPORTUNITY_CHOICES, validOpportunityAnswer } from '../../core/src/opportunityAnswer.js';
import { TASK_CHANGE_MAX_CHARS } from '../../core/src/taskChangePolicy.js';
import { AuditLog } from './auditLog.js';
import { companyWorkspaceRoot } from './companyControl.js';
import { WORKSTORE_BUSY_TIMEOUT_MS } from './constants.js';
import { featureIngressActor } from './featureIngress.js';
import { readOpportunityBrief } from './opportunityContext.js';
import { projectOpportunity, proposalTitle } from './opportunityProposal.js';
import { loadProjectConfig } from './projectConfig.js';
import {
  opportunityAnswerState,
  opportunityRevision,
  projectTaskDetail,
} from './taskDetailProjection.js';
import { writeOpportunityAnswer } from './workstore/opportunityAnswerWrites.js';
import { openReadOnlyWorkStore, workStoreFile } from './workstore/readOnlyWorkStore.js';
import { retryBusy } from './workstore/retryBusy.js';
import { TaskChangeFailure, writeTaskChange } from './workstore/taskChangeWrites.js';

type TaskWrite = SubmitTaskChange | AnswerOpportunity;

const READ_FIELDS = ['type', 'projectId', 'requestId', 'key'];
const MESSAGE_FIELDS: ReadonlyMap<unknown, readonly string[]> = new Map([
  ['requestTaskDetail', READ_FIELDS],
  ['submitTaskChange', [...READ_FIELDS, 'revision', 'text']],
  ['answerOpportunity', [...READ_FIELDS, 'revision', 'text', 'choice']],
]);

/** The owner's words in a write, or undefined when the message does not hold a valid one. */
function parseWrite(
  msg: Record<string, unknown>,
  base: Pick<TaskWrite, 'projectId' | 'requestId' | 'key'>,
): TaskWrite | undefined {
  const { type, revision, text } = msg;
  if (typeof revision !== 'string' || !/^[a-f0-9]{64}$/.test(revision) || typeof text !== 'string')
    return undefined;
  if (type === 'submitTaskChange')
    return text.trim() && text.length <= TASK_CHANGE_MAX_CHARS
      ? { type, ...base, revision, text }
      : undefined;
  const choice = OPPORTUNITY_CHOICES.find((candidate) => candidate === msg.choice);
  return type === 'answerOpportunity' && choice && validOpportunityAnswer(choice, text)
    ? { type, ...base, revision, text, choice }
    : undefined;
}

/** Connection privilege and managed-process guard precede all project and database access. */
export async function handleTaskDetailMessage(
  msg: Record<string, unknown>,
  send: (message: Record<string, unknown>) => void,
  privileged: boolean,
  supported = true,
): Promise<void> {
  const fields = MESSAGE_FIELDS.get(msg.type);
  if (!fields) return;
  if (
    typeof msg.projectId !== 'string' ||
    typeof msg.requestId !== 'string' ||
    typeof msg.key !== 'string'
  )
    return;
  const submitting = msg.type !== 'requestTaskDetail';
  const base = { projectId: msg.projectId, requestId: msg.requestId, key: msg.key };
  const reply = (errorCode: TaskDetailError | null, followUpKey: string | null = null) =>
    send(
      submitting
        ? { ...base, type: 'taskChangeResult', followUpKey, errorCode }
        : { ...base, type: 'taskDetailSnapshot', detail: null, errorCode },
    );
  if (!privileged) return reply('denied');
  if (!supported) return reply('unsupported_adapter');
  if (submitting && featureIngressActor() !== 'human') return reply('managed_process');
  const request = submitting ? parseWrite(msg, base) : undefined;
  if (
    Object.keys(msg).some((field) => !fields.includes(field)) ||
    !/^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/.test(msg.key) ||
    !/^[A-Za-z0-9_-]{1,128}$/.test(msg.requestId) ||
    (submitting && !request)
  )
    return reply('invalid_request');
  let db: DatabaseSync | undefined;
  try {
    const root = companyWorkspaceRoot();
    const config = root && loadProjectConfig(root, submitting);
    if (!config || config.project.id !== msg.projectId) return reply('unknown_project');
    db = openReadOnlyWorkStore(config.repoRoot);
    db.exec('BEGIN');
    const detail = projectTaskDetail(db, msg.projectId, msg.key);
    const revision = opportunityRevision(db, msg.projectId, msg.key);
    if (!request) {
      // An unreadable registered document fails the read instead of looking like no proposal.
      const brief = revision && readOpportunityBrief(config, msg.key, revision);
      send({
        ...base,
        type: 'taskDetailSnapshot',
        detail: {
          ...detail,
          item: brief ? { ...detail.item, title: proposalTitle(brief) } : detail.item,
          canChange: detail.canChange && featureIngressActor() === 'human',
          opportunity: brief
            ? {
                ...projectOpportunity(brief),
                ...opportunityAnswerState(db, msg.projectId, msg.key),
              }
            : null,
        },
        errorCode: null,
      });
      return;
    }
    const answering = request.type === 'answerOpportunity';
    if (answering && !revision) return reply('invalid_request');
    const requestRef =
      answering && revision ? readOpportunityBrief(config, msg.key, revision).requestRef : '';
    db.close();
    db = new DatabaseSync(workStoreFile(config.repoRoot));
    db.exec(`PRAGMA foreign_keys = ON; PRAGMA busy_timeout = ${WORKSTORE_BUSY_TIMEOUT_MS}`);
    const audit = new AuditLog();
    const append = (status: string) =>
      audit.append({
        action: answering ? 'opportunity_answer' : 'task_change',
        resourceType: 'task',
        resourceId: request.key,
        projectId: request.projectId,
        actorType: 'human',
        actorId: 'operator',
        policyDecision: null,
        riskLevel: 'medium',
        taskKey: request.key,
        executionId: null,
        input: { requestId: request.requestId, revision: request.revision },
        outcome: { status },
      });
    const writer = db;
    const write = (target: DatabaseSync) => {
      if (request.type === 'submitTaskChange') return writeTaskChange(target, request);
      writeOpportunityAnswer(target, request, requestRef);
      return null;
    };
    const followUpKey = await retryBusy(
      writer,
      performance.now() + WORKSTORE_BUSY_TIMEOUT_MS,
      () => {
        writer.exec('BEGIN IMMEDIATE');
        try {
          const result = write(writer);
          append('pending');
          writer.exec('COMMIT');
          return result;
        } catch (error) {
          writer.exec('ROLLBACK');
          throw error;
        }
      },
    );
    try {
      append('recorded');
    } catch {
      console.error('[Pixel Agents] Task change audit confirmation pending');
    }
    reply(null, followUpKey);
  } catch (error) {
    reply(error instanceof TaskChangeFailure ? error.code : 'unavailable');
  } finally {
    db?.close();
  }
}

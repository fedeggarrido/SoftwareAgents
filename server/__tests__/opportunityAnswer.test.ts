import { execFileSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { OPPORTUNITY_ANSWER_MAX_CHARS } from '../../core/src/opportunityAnswer.js';
import { companyWorkspaceRoot } from '../src/companyControl.js';
import { marketContext } from '../src/marketContext.js';
import { ownerNotes } from '../src/opportunityAnswers.js';
import { loadProjectConfig } from '../src/projectConfig.js';
import { handleTaskDetailMessage } from '../src/taskDetail.js';
import { handleTaskTitlesMessage } from '../src/taskTitles.js';
import { openWorkStore } from '../src/workstore/SqliteWorkStore.js';
import type { WorkStore } from '../src/workstore/WorkStore.js';

vi.mock('../src/companyControl.js', () => ({ companyWorkspaceRoot: vi.fn() }));
vi.mock('../src/auditLog.js', () => ({
  AuditLog: class {
    append = vi.fn();
  },
  recordAudit: vi.fn(),
}));

const PROJECT = 'test';
let root: string;
let store: WorkStore;
let requests = 0;

beforeEach(async () => {
  for (const marker of ['SA_MANAGED_EXECUTION', 'SA_AUTOPILOT', 'SA_WORKER', 'CLAUDECODE'])
    vi.stubEnv(marker, undefined);
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'opportunity-answer-'));
  vi.stubEnv('HOME', root);
  vi.stubEnv('USERPROFILE', root);
  const repo = path.join(root, 'repo');
  const git = (...args: string[]) =>
    execFileSync('git', args, { cwd: repo, encoding: 'utf8', windowsHide: true }).trim();
  const brief: object = JSON.parse(
    fs.readFileSync(path.join(__dirname, 'fixtures/brain/market-brief.valid.json'), 'utf8'),
  );
  const files = {
    '.softwareagents/project.yaml': JSON.stringify({
      apiVersion: 'softwareagents.io/v1alpha1',
      kind: 'Project',
      id: PROJECT,
      name: 'Pedidos',
      repo: { remote: 'local', defaultBranch: 'main' },
      brain: { path: '.softwareagents/brain' },
    }),
    '.softwareagents/brain/opportunities/OPP-001.md': `\`\`\`json\n${JSON.stringify({ ...brief, key: 'OPP-001', projectId: PROJECT, requestRef: 'FEAT-005' })}\n\`\`\`\n`,
  };
  for (const [file, content] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(repo, file)), { recursive: true });
    fs.writeFileSync(path.join(repo, file), content);
  }
  git('init', '-b', 'main');
  git('config', 'user.name', 'Test');
  git('config', 'user.email', 'test@example.invalid');
  git('add', '.');
  git('commit', '-qm', 'fixture');
  vi.mocked(companyWorkspaceRoot).mockReturnValue(repo);
  expect(loadProjectConfig(repo)?.project.id).toBe(PROJECT);
  store = await openWorkStore({ repositoryPath: repo, projectId: PROJECT, recoverLeases: false });
  store.createTask({ key: 'OPP-001', type: 'docs', agent_role: 'market-analyst' });
  store.createTask({ key: 'T1', type: 'code', agent_role: 'developer' });
  const db = new DatabaseSync(path.join(repo, '.git/softwareagents/work.sqlite3'));
  db.prepare("UPDATE tasks SET status = 'REVIEW'").run();
  db.prepare("UPDATE tasks SET review_ref = ? WHERE key = 'OPP-001'").run(
    JSON.stringify({ branch: 'b', sha: git('rev-parse', 'HEAD'), base: 'main' }),
  );
  db.close();
});
afterEach(() => {
  store.close();
  vi.unstubAllEnvs();
  fs.rmSync(root, { recursive: true, force: true });
});

async function send(message: Record<string, unknown>, privileged = true) {
  const reply = vi.fn<(message: Record<string, unknown>) => void>();
  await handleTaskDetailMessage(
    { projectId: PROJECT, key: 'OPP-001', requestId: `r${++requests}`, ...message },
    reply,
    privileged,
  );
  return reply.mock.calls[0][0];
}
async function read() {
  const { detail } = await send({ type: 'requestTaskDetail' });
  return detail as {
    revision: string;
    item: { title: string };
    opportunity: Record<string, unknown>;
  };
}
const answer = async (fields: Record<string, unknown> = {}) => ({
  type: 'answerOpportunity',
  revision: (await read()).revision,
  choice: 'revise',
  text: 'Más barata',
  ...fields,
});

it('records the answer once, ends the research and tells Mercado next time', async () => {
  expect((await read()).item.title).toMatch(/^Propuesta de Mercado: \S/);
  expect((await read()).opportunity).toMatchObject({ answer: null, canAnswer: true });
  const message = await answer({ requestId: 'same' });
  expect(await send(message)).toMatchObject({ type: 'taskChangeResult', errorCode: null });
  // A lost confirmation may be repeated without answering twice.
  expect(await send(message)).toMatchObject({ errorCode: null });
  expect(store.listDecisions()).toHaveLength(1);
  expect(store.getTask('OPP-001')?.status).toBe('DONE');
  expect((await read()).opportunity).toMatchObject({
    answer: { choice: 'revise', text: 'Más barata' },
    canAnswer: false,
  });
  const notes = ownerNotes(store.listDecisions(), 'FEAT-005');
  expect(notes).toEqual([{ proposal: 'OPP-001', choice: 'revise', text: 'Más barata' }]);
  expect(ownerNotes(store.listDecisions(), 'FEAT-006')).toEqual([]);
  const { context } = marketContext(
    {
      config: {
        enabled: true,
        webMode: 'public',
        maxWebCalls: 1,
        maxRunsPerDay: 1,
        maxMinutesPerRun: 1,
        webAllowlist: [],
      },
      metadata: { confidentiality: 'confidential', publicSummary: 'Resumen' },
      request: 'Petición privada',
      ownerNotes: notes,
    },
    {},
  );
  expect(context).toMatchObject({ ownerNotes: notes, publicSummary: 'Resumen' });
  expect(JSON.stringify(context)).not.toContain('privada');
});

it('discards without a text but asks for one to repeat with changes', async () => {
  expect(await send(await answer({ text: ' ' }))).toMatchObject({ errorCode: 'invalid_request' });
  expect(await send(await answer({ choice: 'discard', text: '' }))).toMatchObject({
    errorCode: null,
  });
  expect(store.getTask('OPP-001')?.status).toBe('CANCELLED');
  expect(await send(await answer({ choice: 'interested' }))).toMatchObject({
    errorCode: 'stale_revision',
  });
});

it.each([
  ['choice', { choice: 'publish' }],
  ['field', { actor: 'human' }],
  ['length', { text: 'x'.repeat(OPPORTUNITY_ANSWER_MAX_CHARS + 1) }],
  ['task', { key: 'T1' }],
])('rejects an answer with a %s it did not offer', async (_, fields) => {
  expect(await send(await answer(fields))).toMatchObject({ errorCode: 'invalid_request' });
  expect(store.listDecisions()).toEqual([]);
});

it('only a person with operator access answers', async () => {
  const message = await answer();
  expect(await send(message, false)).toMatchObject({ errorCode: 'denied' });
  expect(await send({ ...message, revision: 'a'.repeat(64) })).toMatchObject({
    errorCode: 'stale_revision',
  });
  vi.stubEnv('CLAUDECODE', '1');
  expect(await send(message)).toMatchObject({ errorCode: 'managed_process' });
  expect(store.getTask('OPP-001')?.status).toBe('REVIEW');
});

it('tells the operator which idea each proposal is about, and survives an unreadable one', () => {
  const ask = () => {
    const reply = vi.fn<(message: Record<string, unknown>) => void>();
    handleTaskTitlesMessage(
      { type: 'requestTaskTitles', projectId: PROJECT, requestId: 'titles' },
      reply,
      true,
    );
    return reply.mock.calls[0][0];
  };
  expect(ask()).toMatchObject({
    titles: [{ key: 'OPP-001', title: expect.stringMatching(/^Propuesta de Mercado: \S/) }],
    errorCode: null,
  });
  const db = new DatabaseSync(path.join(root, 'repo/.git/softwareagents/work.sqlite3'));
  db.prepare("UPDATE tasks SET review_ref = ? WHERE key = 'OPP-001'").run(
    JSON.stringify({ branch: 'b', sha: 'f'.repeat(40), base: 'main' }),
  );
  db.close();
  expect(ask()).toMatchObject({ titles: [], errorCode: null });
});

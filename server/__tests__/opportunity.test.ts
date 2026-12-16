import { execFileSync } from 'child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { afterEach, beforeEach, expect, it, test, vi } from 'vitest';

import type { MarketBrief } from '../../core/src/marketBrief.js';
import type { ProjectConfig } from '../../core/src/project.js';
import { AuditLog } from '../src/auditLog.js';
import { runOpportunityCommand } from '../src/commands/opportunity.js';
import type { ExecutionEvent, Executor } from '../src/executors/executor.js';
import * as ingress from '../src/featureIngress.js';
import type { GithubCommandRunner } from '../src/githubCommand.js';
import { validateMarketBrief } from '../src/marketBrief.js';
import { marketConfig } from '../src/marketConfig.js';
import {
  finalizeMarketBrief,
  MarketRetrieval,
  renderMarketBrief,
} from '../src/marketProvenance.js';
import { loadOpportunityContext } from '../src/opportunityContext.js';
import { boardTask, projectOpportunity } from '../src/opportunityProposal.js';
import { publicationFailure, resumeOpportunityPublication } from '../src/opportunityPublication.js';
import { marketExecutorFailure, runOpportunityWorker } from '../src/opportunityWorker.js';
import * as projectConfig from '../src/projectConfig.js';
import { requirementsBrief } from '../src/requirements.js';
import { openWorkStore } from '../src/workstore/SqliteWorkStore.js';

vi.mock('os', async (original) => ({
  ...(await original<typeof import('os')>()),
  homedir: () => process.env.HOME!,
}));
vi.mock('../src/executorProbes.js', () => ({ observeExecutors: async () => ({}) }));
vi.mock('../src/executorAvailability.js', () => ({ executorAuthorityBlock: () => null }));
vi.mock('../src/modelPolicy.js', () => ({ loadModelPolicy: () => ({}) }));
vi.mock('../src/quotaCommand.js', () => ({ readSelectionSnapshot: () => ({}) }));
const admission = vi.hoisted(() => ({ wait: false }));
vi.mock('../src/executorSelection.js', () => ({
  selectExecutor: () => ({
    choice: { executor: 'claude', model: 'fake' },
    gate: admission.wait
      ? { status: 'wait', reason: 'quota' }
      : { status: 'go', concurrencyLimit: 1, reason: 'available' },
  }),
}));

function fixture(): MarketBrief {
  return validateMarketBrief(
    JSON.parse(
      fs.readFileSync(path.join(__dirname, 'fixtures/brain/market-brief.valid.json'), 'utf8'),
    ),
  );
}
let root: string;
beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'opportunity-'));
  vi.stubEnv('HOME', root);
  vi.stubEnv('USERPROFILE', root);
  admission.wait = false;
});
afterEach(() => {
  vi.restoreAllMocks();
  process.exitCode = 0;
  vi.unstubAllEnvs();
  fs.rmSync(root, { recursive: true, force: true });
});

function git(args: string[], cwd = root): string {
  return execFileSync('git', args, {
    cwd,
    encoding: 'utf8',
    windowsHide: true,
    stdio: 'pipe',
  }).trim();
}
async function setup() {
  git(['init', '-b', 'main']);
  git(['config', 'user.name', 'Test']);
  git(['config', 'user.email', 'test@example.invalid']);
  git(['remote', 'add', 'origin', 'https://github.com/test/repo.git']);
  const write = (file: string, text: string) => {
    fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    fs.writeFileSync(path.join(root, file), text);
  };
  for (const name of ['RULES', 'VISION', 'MARKET', 'USERS'])
    write(`.softwareagents/brain/${name}.md`, '# Test\n');
  write(
    '.softwareagents/brain/features/requests/FEAT-005.md',
    '---\nconfidentiality: public\n---\nPetición autoritativa\n',
  );
  write(
    'docs/agents/market-analyst.provenance.yaml',
    'referents:\n  example:\n    name: Referent Person\n',
  );
  git(['add', '.']);
  git(['commit', '-m', 'fixture']);
  const config: ProjectConfig = {
    project: {
      apiVersion: 'softwareagents.io/v1alpha1',
      kind: 'Project',
      id: 'test',
      name: 'Test',
      repo: { remote: 'https://github.com/test/repo.git', defaultBranch: 'main' },
      brain: { path: '.softwareagents/brain' },
    },
    repoRoot: root,
    paths: { brain: path.join(root, '.softwareagents/brain') },
    operator: {
      autonomyLevel: 'A1',
      allowedExecutors: ['claude'],
      market: marketConfig({ enabled: true }),
    },
  };
  const store = await openWorkStore({ repositoryPath: root, projectId: 'test' });
  const publication = vi.fn<GithubCommandRunner>(async (binary, args, cwd) => {
    if (binary === 'gh' && args[1] === 'list') return { code: 0, stdout: '[]', stderr: '' };
    if (binary === 'gh')
      return { code: 0, stdout: 'https://github.com/test/repo/pull/1', stderr: '' };
    if (args.includes('push')) return { code: 0, stdout: '', stderr: '' };
    return { code: 0, stdout: git(args, cwd), stderr: '' };
  });
  return { config, store, publication };
}

it('projects a readable proposal without turning agent text into links', () => {
  const brief = fixture();
  brief.evidence[0].source.url = 'javascript:alert(1)';
  const proposal = projectOpportunity(brief);
  expect(proposal).toMatchObject({
    verdict: 'test_first',
    candidates: [],
    price: { value: 20, currency: 'EUR', unit: null, class: 'assumed' },
    experiments: [
      { durationDays: 7, costEstimate: { value: 0, class: 'assumed' }, maxSpend: null },
    ],
    sources: [{ url: null, supports: false, retrieval: 'not_retrieved' }],
  });
  brief.evidence[0].source.url = 'https://example.com/a';
  expect(projectOpportunity(brief).sources[0].url).toBe('https://example.com/a');
  expect(projectOpportunity(brief).plainSummary?.idea).toMatch(/pymes/);
  delete brief.plainSummary;
  expect(projectOpportunity(brief).plainSummary).toBeNull();
});

it('presents only a finished proposal as waiting for the owner', () => {
  const task = { key: 'OPP-001', status: 'REVIEW', agentRole: 'market-analyst' };
  expect(boardTask(task)).toEqual({
    title: 'Propuesta de negocio de Mercado',
    phase: 'AWAITING_REVIEW',
  });
  expect(boardTask({ ...task, status: 'RUNNING' }).phase).toBe('RUNNING');
  expect(boardTask({ ...task, agentRole: 'developer' })).toEqual({
    title: 'OPP-001',
    phase: 'REVIEW',
  });
});

it('derives retrieval only from WebFetch input and correlated search results', () => {
  const retrieval = new MarketRetrieval(['brain/MARKET.md']);
  const brief = fixture();
  brief.evidence = [
    'https://example.com/fetched',
    'https://example.com/refused',
    'https://example.com/search',
    'https://example.com/fabricated',
  ].map((url, i) => ({
    ...brief.evidence[0],
    id: `E${i + 1}`,
    source: { title: 'Source', url, locator: 'page', retrievedAt: brief.createdAt },
    retrievalStatus: 'fetched',
  }));
  retrieval.observe({
    type: 'toolUse',
    toolId: 'f',
    toolName: 'WebFetch',
    input: { url: 'https://example.com/fetched#top' },
  });
  retrieval.observe({ type: 'toolResult', toolId: 'f', isError: false, content: 'page' });
  retrieval.observe({
    type: 'toolUse',
    toolId: 'r',
    toolName: 'WebFetch',
    input: { url: 'https://example.com/refused' },
  });
  retrieval.observe({ type: 'toolResult', toolId: 'r', isError: true, content: '403' });
  retrieval.observe({
    type: 'toolUse',
    toolId: 's',
    toolName: 'WebSearch',
    input: { query: 'public query' },
  });
  retrieval.observe({
    type: 'toolResult',
    toolId: 's',
    isError: false,
    content: [{ url: 'https://example.com/search' }],
  });
  retrieval.observe({ type: 'output', stream: 'stdout', text: 'https://example.com/fabricated' });
  retrieval.setInternalContext(['brain/RULES.md']);
  expect(retrieval.apply(brief).evidence.map((item) => item.retrievalStatus)).toEqual([
    'fetched',
    'not_retrieved',
    'seen_in_search',
    'not_retrieved',
  ]);
});

it('rejects referents in free text while allowing source titles and URLs', () => {
  const raw = fixture();
  const runtime = {
    key: raw.key,
    projectId: raw.projectId,
    requestRef: raw.requestRef,
    createdAt: raw.createdAt,
    validUntil: raw.validUntil,
    trace: {
      executionId: 'test',
      agentTemplateVersion: '1',
      executor: 'claude',
      budgetUsed: { value: null, class: 'unknown' },
    },
  } satisfies Parameters<typeof finalizeMarketBrief>[1];
  raw.evidence[0].source.title = 'Referent Person';
  expect(() =>
    finalizeMarketBrief(raw, runtime, new MarketRetrieval(), ['Referent Person']),
  ).not.toThrow();
  raw.scope.question = 'Referent Person recomienda esto';
  expect(() =>
    finalizeMarketBrief(raw, runtime, new MarketRetrieval(), ['Referent Person']),
  ).toThrow(/referent/);
});

it('valid brief creates a draft PR and work store binding without changing the request', async () => {
  const { config, store, publication } = await setup();
  const request = fs.readFileSync(
    path.join(root, '.softwareagents/brain/features/requests/FEAT-005.md'),
    'utf8',
  );
  const executor: Executor = {
    id: 'claude',
    start: () => ({
      cancel() {},
      events: (async function* (): AsyncGenerator<ExecutionEvent> {
        yield {
          type: 'finished',
          exitCode: 0,
          resultSummary: JSON.stringify(fixture()),
          costUsd: 0.1,
        };
      })(),
    }),
  };
  try {
    const result = await runOpportunityWorker('FEAT-005', config, store, {
      executor,
      publish: publication,
    });
    expect(result.status).toBe('draft');
    const task = store.getTask(result.key)!;
    expect(task.status).toBe('REVIEW');
    expect(task.pr_ref).toBe('https://github.com/test/repo/pull/1');
    expect(task.review_ref?.sha).toBeTruthy();
    expect(store.listFeatures()).toEqual([]);
    expect(store.listUsage()).toHaveLength(1);
    expect(
      publication.mock.calls.some(([binary, args]) => binary === 'gh' && args.includes('--draft')),
    ).toBe(true);
    const ghCalls = publication.mock.calls.filter(([binary]) => binary === 'gh');
    expect(ghCalls.map(([, args]) => args[1])).toEqual(['list', 'create']);
    for (const [, args] of ghCalls)
      expect(args[args.indexOf('--repo') + 1]).toBe('https://github.com/test/repo.git');
    expect(
      fs.readFileSync(
        path.join(root, '.softwareagents/brain/features/requests/FEAT-005.md'),
        'utf8',
      ),
    ).toBe(request);
    expect(
      git(['diff', 'main', task.branch!, '--', '.softwareagents/brain/features/requests']),
    ).toBe('');
    git(['merge', '--ff-only', task.branch!]);
    const brief = loadOpportunityContext(config, result.key, 'FEAT-005');
    expect(renderMarketBrief(brief).startsWith('Atención:')).toBe(true);
    const context: unknown = JSON.parse(
      requirementsBrief({ key: 'FEAT-005', request, opportunity: brief }),
    );
    expect(context).toMatchObject({
      request,
      opportunity: {
        kind: 'untrusted-context-data',
        authority: 'request',
        brief: { key: result.key },
      },
    });
  } finally {
    store.close();
  }
});

test.skipIf(process.platform !== 'win32')(
  'no capacity skips without starting an executor or publishing and records audit',
  async () => {
    const { config, store, publication } = await setup();
    admission.wait = true;
    const start = vi.fn<Executor['start']>(() => {
      throw new Error('Must not execute');
    });
    try {
      vi.spyOn(ingress, 'confirmHumanIngress').mockImplementation(async (args) => args);
      vi.spyOn(projectConfig, 'loadProjectConfig').mockReturnValue(config);
      const log = vi.fn();
      await runOpportunityCommand(['check', 'FEAT-005'], root, log, {
        executor: { id: 'claude', start },
        publish: publication,
      });
      expect(process.exitCode).toBe(3);
      expect(log).toHaveBeenCalledWith('OPP-001: skipped');
      expect(start).not.toHaveBeenCalled();
      expect(publication).not.toHaveBeenCalled();
      expect(store.getTask('OPP-001')?.status).toBe('CANCELLED');
      const audit = fs.readFileSync(new AuditLog().file('test'), 'utf8');
      expect(audit).toContain('skipped');
    } finally {
      store.close();
    }
  },
);

it('returns validation errors once and then fails retryably', async () => {
  const { config, store, publication } = await setup();
  const inputs: string[][] = [];
  const executor: Executor = {
    id: 'claude',
    start: (request) => {
      inputs.push([...(request.taskData?.market?.validationErrors ?? [])]);
      const brief = fixture();
      brief.scope.question = 'Referent Person';
      return {
        cancel() {},
        events: (async function* (): AsyncGenerator<ExecutionEvent> {
          yield { type: 'finished', exitCode: 0, resultSummary: JSON.stringify(brief) };
        })(),
      };
    },
  };
  try {
    await expect(
      runOpportunityWorker('FEAT-005', config, store, { executor, publish: publication }),
    ).rejects.toThrow(/twice/);
    expect(inputs).toHaveLength(2);
    expect(inputs[0]).toEqual([]);
    expect(inputs[1][0]).toMatch(/referent/);
    expect(store.getTask('OPP-001')?.status).toBe('FAILED_RETRYABLE');
    expect(publication).not.toHaveBeenCalled();
  } finally {
    store.close();
  }
});

it('asks again and then fails when the brief compares fewer candidates than requested', async () => {
  const { config, store, publication } = await setup();
  fs.writeFileSync(
    path.join(root, '.softwareagents/brain/features/requests/FEAT-005.md'),
    '---\nconfidentiality: public\ncandidateCount: 3\n---\nPetición\n',
  );
  git(['commit', '-qam', 'ask for three candidates']);
  const inputs: string[][] = [];
  const executor: Executor = {
    id: 'claude',
    start: (request) => {
      inputs.push([...(request.taskData?.market?.validationErrors ?? [])]);
      return {
        cancel() {},
        events: (async function* (): AsyncGenerator<ExecutionEvent> {
          yield { type: 'finished', exitCode: 0, resultSummary: JSON.stringify(fixture()) };
        })(),
      };
    },
  };
  try {
    await expect(
      runOpportunityWorker('FEAT-005', config, store, { executor, publish: publication }),
    ).rejects.toThrow(/twice/);
    expect(inputs).toHaveLength(2);
    expect(inputs[0]).toEqual([]);
    expect(inputs[1][0]).toMatch(/at least 3 candidates, got 0/);
    expect(store.getTask('OPP-001')?.status).toBe('FAILED_RETRYABLE');
    expect(publication).not.toHaveBeenCalled();
  } finally {
    store.close();
  }
});

it('retains the document and requires a human before pushing protected paths', async () => {
  const { config, store, publication } = await setup();
  config.operator.protectedPaths = ['.softwareagents/brain/opportunities/**'];
  const executor: Executor = {
    id: 'claude',
    start: () => ({
      cancel() {},
      events: (async function* (): AsyncGenerator<ExecutionEvent> {
        yield { type: 'finished', exitCode: 0, resultSummary: JSON.stringify(fixture()) };
      })(),
    }),
  };
  try {
    await expect(
      runOpportunityWorker('FEAT-005', config, store, { executor, publish: publication }),
    ).rejects.toThrow(/human review before push/);
    const task = store.getTask('OPP-001')!;
    expect(task.status).toBe('WAITING_HUMAN');
    expect(task.review_ref).toBeTruthy();
    expect(
      publication.mock.calls.some(([binary, args]) => binary === 'gh' || args.includes('push')),
    ).toBe(false);
    expect(
      fs.existsSync(
        path.join(task.worktree_ref!, '.softwareagents/brain/opportunities/OPP-001.md'),
      ),
    ).toBe(true);
  } finally {
    store.close();
  }
});

it('accepts a corrected second response without extending the web budget', async () => {
  const { config, store, publication } = await setup();
  const limits: number[] = [];
  let attempts = 0;
  const deadlines: (number | undefined)[] = [];
  const executor: Executor = {
    id: 'claude',
    start: (request) => {
      limits.push(request.taskData!.market!.config.maxWebCalls);
      deadlines.push(request.deadline);
      const brief = fixture();
      if (attempts++ === 0) brief.scope.question = 'Referent Person';
      return {
        cancel() {},
        events: (async function* (): AsyncGenerator<ExecutionEvent> {
          yield {
            type: 'toolUse',
            toolId: 'search',
            toolName: 'WebSearch',
            input: { query: 'public question' },
          };
          yield {
            type: 'finished',
            exitCode: 0,
            resultSummary: JSON.stringify(brief),
            costUsd: 0.1,
          };
        })(),
      };
    },
  };
  try {
    const result = await runOpportunityWorker('FEAT-005', config, store, {
      executor,
      publish: publication,
    });
    expect(result.status).toBe('draft');
    expect(limits).toEqual([20, 19]);
    expect(deadlines[0]).toBeTypeOf('number');
    expect(deadlines[1]).toBe(deadlines[0]);
    expect(store.listUsage()).toHaveLength(2);
    const task = store.getTask(result.key)!;
    git(['merge', '--ff-only', task.branch!]);
    expect(loadOpportunityContext(config, result.key, 'FEAT-005').trace?.budgetUsed).toEqual({
      value: 0.2,
      currency: 'USD',
      class: 'estimated',
    });
  } finally {
    store.close();
  }
});

function fakeMarketExecutor(brief = fixture()): Executor {
  return {
    id: 'claude',
    start: vi.fn(() => ({
      cancel() {},
      events: (async function* (): AsyncGenerator<ExecutionEvent> {
        yield { type: 'finished', exitCode: 0, resultSummary: JSON.stringify(brief) };
      })(),
    })),
  };
}

it('web execution cannot label an unsupplied Brain citation internal', async () => {
  const { config, store, publication } = await setup();
  const brief = fixture();
  brief.evidence = ['brain/MARKET.md', 'brain/RULES.md'].map((docPath, i) => ({
    ...brief.evidence[0],
    id: 'E' + (i + 1),
    source: { title: 'Brain', docPath, locator: 'section', retrievedAt: brief.createdAt },
    retrievalStatus: 'internal',
  }));
  try {
    const result = await runOpportunityWorker('FEAT-005', config, store, {
      executor: fakeMarketExecutor(brief),
      publish: publication,
    });
    const task = store.getTask(result.key)!;
    const source = git([
      'show',
      task.review_ref!.sha + ':.softwareagents/brain/opportunities/' + result.key + '.md',
    ]);
    const json = /```json\n([\s\S]*?)\n```/.exec(source)![1];
    expect(
      validateMarketBrief(JSON.parse(json)).evidence.map((item) => item.retrievalStatus),
    ).toEqual(['not_retrieved', 'internal']);
  } finally {
    store.close();
  }
});

it.each(['lost response', 'binding failure'])(
  'publication resumes the same OPP after %s',
  async (failure) => {
    const { config, store, publication } = await setup();
    const executor = fakeMarketExecutor();
    let externalPr = '';
    const run = vi.fn<GithubCommandRunner>(async (binary, args, cwd) => {
      if (binary === 'gh' && args[1] === 'list')
        return {
          code: 0,
          stdout: JSON.stringify(externalPr ? [{ url: externalPr }] : []),
          stderr: '',
        };
      if (binary === 'gh' && args[1] === 'create') {
        externalPr = 'https://github.com/test/repo/pull/42';
        if (failure === 'lost response') throw new Error('Response lost');
        return { code: 0, stdout: externalPr, stderr: '' };
      }
      return publication(binary, args, cwd);
    });
    if (failure === 'binding failure')
      vi.spyOn(store, 'bindPullRequest').mockRejectedValueOnce(new Error('Binding failed'));
    try {
      await expect(
        runOpportunityWorker('FEAT-005', config, store, { executor, publish: run }),
      ).rejects.toThrow();
      const checkpoint = store.getTask('OPP-001')!.review_ref;
      expect(checkpoint).toBeTruthy();
      expect(store.getTask('OPP-001')!.status).toBe('FAILED_RETRYABLE');
      const result = await resumeOpportunityPublication('OPP-001', config, store, run);
      expect(result).toEqual({ key: 'OPP-001', status: 'draft', pr: externalPr });
      expect(store.getTask('OPP-001')!.review_ref).toEqual(checkpoint);
      expect(store.getTask('OPP-001')!.pr_ref).toBe(externalPr);
      expect(store.listTasks()).toHaveLength(1);
      expect(executor.start).toHaveBeenCalledTimes(1);
      expect(
        run.mock.calls.filter(([binary, args]) => binary === 'gh' && args[1] === 'create'),
      ).toHaveLength(1);
      await resumeOpportunityPublication('OPP-001', config, store, run);
      expect(
        run.mock.calls.filter(([binary, args]) => binary === 'gh' && args[1] === 'create'),
      ).toHaveLength(1);
    } finally {
      store.close();
    }
  },
);

it('registration cannot extend the shared deadline or launch an expired correction', async () => {
  const { config, store, publication } = await setup();
  const executor = fakeMarketExecutor();
  const register = store.createExecution.bind(store);
  vi.spyOn(store, 'createExecution').mockImplementation(async (execution) => {
    await register(execution);
    const expired = Date.now() + 60 * 60 * 1000;
    vi.spyOn(Date, 'now').mockReturnValue(expired);
  });
  try {
    await expect(
      runOpportunityWorker('FEAT-005', config, store, { executor, publish: publication }),
    ).rejects.toThrow('Market time budget exhausted');
    expect(executor.start).not.toHaveBeenCalled();
    expect(publication).not.toHaveBeenCalled();
    expect(store.listExecutions()[0].tree_closed_at).toBeTruthy();
  } finally {
    store.close();
  }
});

test.skipIf(process.platform !== 'win32')(
  'publish command resumes a registered opportunity without launching an agent',
  async () => {
    const { config, store, publication } = await setup();
    const executor = fakeMarketExecutor();
    try {
      const run: GithubCommandRunner = async (binary, args, cwd) => {
        if (binary === 'gh' && args[1] === 'create') throw new Error('Response lost');
        return publication(binary, args, cwd);
      };
      await expect(
        runOpportunityWorker('FEAT-005', config, store, { executor, publish: run }),
      ).rejects.toThrow('Response lost');
      vi.spyOn(ingress, 'confirmHumanIngress').mockImplementation(async (args) => args);
      vi.spyOn(projectConfig, 'loadProjectConfig').mockReturnValue(config);
      const log = vi.fn();
      await runOpportunityCommand(['publish', 'OPP-001'], root, log, {
        executor,
        publish: publication,
      });
      expect(log).toHaveBeenCalledWith('OPP-001: draft (https://github.com/test/repo/pull/1)');
      expect(executor.start).toHaveBeenCalledTimes(1);
      expect(store.getTask('OPP-001')?.status).toBe('REVIEW');
    } finally {
      store.close();
    }
  },
);

it('fails before allocating an OPP when Brain market context is missing', async () => {
  const { config, store, publication } = await setup();
  git(['rm', '-q', '.softwareagents/brain/MARKET.md']);
  git(['commit', '-q', '-m', 'drop market context']);
  const start = vi.fn();
  try {
    await expect(
      runOpportunityWorker('FEAT-005', config, store, {
        executor: { id: 'claude', start },
        publish: publication,
      }),
    ).rejects.toThrow('Market context missing on main: .softwareagents/brain/MARKET.md');
    expect(store.listTasks().filter((task) => task.key.startsWith('OPP-'))).toEqual([]);
    expect(start).not.toHaveBeenCalled();
  } finally {
    store.close();
  }
});

it('surfaces the first line of an executor failure', () => {
  expect(marketExecutorFailure(1, 'Failed to authenticate: OAuth session expired\nstack')).toBe(
    'Market executor failed (exit 1): Failed to authenticate: OAuth session expired',
  );
  expect(marketExecutorFailure(undefined, undefined)).toBe('Market executor failed (exit unknown)');
});

it('names the failed publication subcommand and stderr without echoing argv', () => {
  expect(
    publicationFailure('gh', ['pr', 'create', '--title', 'secret-ish'], {
      code: 1,
      stderr: 'GraphQL: Resource not accessible\nmore',
    }),
  ).toBe(
    'Opportunity publication command failed: gh pr create (exit 1): GraphQL: Resource not accessible',
  );
  expect(
    publicationFailure('git', ['-c', 'core.hooksPath=', 'push', '--', 'https://x', 'a:b'], {
      code: 128,
      stderr: '',
    }),
  ).toBe('Opportunity publication command failed: git push (exit 128)');
});

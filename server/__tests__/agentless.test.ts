import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { parse } from 'yaml';

import type { ProjectOperatorConfig } from '../../core/src/project.js';
import { agentlessEligible, agentlessPatchPaths, rankAgentlessFiles } from '../src/agentless.js';
import { AuditLog } from '../src/auditLog.js';
import { AGENTLESS_MAX_PATCH_BYTES } from '../src/constants.js';
import { parseEvalArgs, runEvalCommand } from '../src/evalCommand.js';
import { buildEvalReport, evalResultsDirectory, readEvalRecords } from '../src/evalReport.js';
import { evalGit, type EvalTask } from '../src/evalTasks.js';
import { EXECUTOR_PROBE_CATALOG } from '../src/executorProbes.js';
import { readExecutorSlots } from '../src/executorSlots.js';
import { runWorker } from '../src/worker.js';
import { operatorToken } from './helpers/operatorToken.js';
import { readyProbeFor } from './helpers/readyProbe.js';

vi.setConfig({ testTimeout: 90_000 });

vi.mock('os', async (original) => {
  const actual = await original<typeof import('os')>();
  return { ...actual, homedir: () => process.env.HOME ?? actual.homedir() };
});
vi.mock('../src/constants.js', async (original) => ({
  ...(await original<typeof import('../src/constants.js')>()),
  EVAL_CRITERION_TIMEOUT_MS: 5_000,
}));

const sourceRoot = path.resolve(__dirname, '../..');
const fake = path.join(__dirname, 'fixtures/fake-agentless-cli.cjs');
const ready = readyProbeFor(EXECUTOR_PROBE_CATALOG);
let root: string;
let repo: string;
let task: EvalTask;
let configFile: string;
let launches: string;
let initialConfig: string;

beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'evals-'));
  repo = path.join(root, 'repo');
  fs.mkdirSync(repo);
  for (const [key, value] of Object.entries({
    HOME: root,
    USERPROFILE: root,
    CODEX_HOME: path.join(root, 'codex'),
    GIT_AUTHOR_NAME: 'Test',
    GIT_COMMITTER_NAME: 'Test',
    GIT_AUTHOR_EMAIL: 'test@example.invalid',
    GIT_COMMITTER_EMAIL: 'test@example.invalid',
    GIT_CONFIG_NOSYSTEM: '1',
    GIT_CONFIG_GLOBAL: path.join(root, 'empty-gitconfig'),
    SA_TEST_TELEMETRY: '1',
    SA_EVAL_FAKE_LOG: path.join(root, 'launches.jsonl'),
  }))
    vi.stubEnv(key, value);
  for (const key of [
    'CI',
    'SA_MANAGED_EXECUTION',
    'SA_AUTOPILOT',
    'SA_WORKER',
    'CLAUDECODE',
    'SA_EVAL_FAKE_MODE',
  ])
    vi.stubEnv(key, undefined);
  launches = process.env.SA_EVAL_FAKE_LOG!;
  fs.writeFileSync(process.env.GIT_CONFIG_GLOBAL!, '');
  evalGit(repo, ['init', '-b', 'main']);
  fs.mkdirSync(path.join(repo, '.softwareagents/evals'), { recursive: true });
  fs.writeFileSync(
    path.join(repo, '.softwareagents/project.yaml'),
    'apiVersion: softwareagents.io/v1alpha1\nkind: Project\nid: test\nname: Test\nrepo:\n  remote: https://example.invalid/test.git\n  defaultBranch: main\nbrain:\n  path: .softwareagents/brain\n',
  );
  fs.mkdirSync(path.join(repo, 'scripts'));
  fs.copyFileSync(
    path.join(sourceRoot, 'scripts/remove-worktree.ps1'),
    path.join(repo, 'scripts/remove-worktree.ps1'),
  );
  fs.mkdirSync(path.join(repo, 'server/__tests__'), { recursive: true });
  fs.writeFileSync(path.join(repo, 'server/poison.ts'), 'export {};');
  fs.writeFileSync(path.join(repo, 'answer.txt'), 'broken');
  evalGit(repo, ['add', '.']);
  evalGit(repo, ['commit', '-m', 'base']);
  const baseCommit = evalGit(repo, ['rev-parse', 'HEAD']);
  fs.writeFileSync(path.join(repo, 'answer.txt'), 'fixed');
  fs.writeFileSync(
    path.join(repo, 'server/__tests__/answer.test.ts'),
    "import '../poison.js'; import { it, expect } from 'vitest'; import { readFileSync } from 'fs'; import { resolve } from 'path';\nit('repairs answer', () => expect(readFileSync(resolve(import.meta.dirname, '../../answer.txt'), 'utf8')).toBe('fixed'));\n",
  );
  evalGit(repo, ['add', '.']);
  evalGit(repo, ['commit', '-m', 'fix']);
  task = {
    version: 1,
    id: 'answer',
    baseCommit,
    fixCommit: evalGit(repo, ['rev-parse', 'HEAD']),
    brief: 'PROMPT_SECRET_MARKER: repair answer.txt',
    timeoutMin: 1,
    allowedPaths: ['answer.txt'],
    criteria: [{ file: 'server/__tests__/answer.test.ts', testName: 'repairs answer' }],
  };
  fs.writeFileSync(path.join(repo, '.softwareagents/evals/answer.json'), JSON.stringify(task));
  configFile = path.join(root, '.pixel-agents/config.json');
  fs.mkdirSync(path.dirname(configFile));
  operatorToken(root);
  const rule = parse(
    fs.readFileSync(path.join(sourceRoot, '.softwareagents/agents/model-policy.yaml'), 'utf8'),
  ).tierRule;
  initialConfig = JSON.stringify({
    projects: {
      test: {
        autonomyLevel: 'A1',
        allowedExecutors: ['claude', 'codex'],
        binaryPaths: { claude: process.execPath, codex: process.execPath },
        quotaThresholds: { claude: 0, codex: 0 },
        concurrency: { maxExecutions: 1, perExecutor: { claude: 1, codex: 1 } },
        modelTiers: {
          maxTier: 'standard',
          rule,
          tiers: {
            economy: {
              candidates: [
                { executor: 'claude', model: 'claude-test' },
                { executor: 'codex', model: 'gpt-test', effort: 'low' },
              ],
            },
            standard: {
              candidates: [
                { executor: 'claude', model: 'claude-test' },
                { executor: 'codex', model: 'gpt-test' },
              ],
              fallbackTo: 'economy',
            },
          },
        },
        telemetry: {
          prices: {
            'claude-test': { input: 1, output: 2, cacheRead: 0.1, cacheCreate: 1.25 },
            'gpt-test': { input: 1, output: 2, cacheRead: 0.1 },
          },
        },
      },
    },
  });
  fs.writeFileSync(configFile, initialConfig);
});
afterEach(() => {
  process.exitCode = 0;
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  // Every eval tree was cleaned through the safe removal script. Never traverse a junction.
  expect(
    fs.existsSync(path.join(repo, '.worktrees'))
      ? fs.readdirSync(path.join(repo, '.worktrees'))
      : [],
  ).toEqual([]);
  fs.rmSync(root, { recursive: true, force: true });
});
const readRecords = () => readEvalRecords(evalResultsDirectory(path.join(repo, '.git'), 'test'));

const diff = (value: string, file = 'answer.txt') =>
  'diff --git a/' +
  file +
  ' b/' +
  file +
  '\n--- a/' +
  file +
  '\n+++ b/' +
  file +
  '\n@@ -1 +1 @@\n-broken\n\\ No newline at end of file\n+' +
  value +
  '\n\\ No newline at end of file\n';

describe('Agentless fixed bugfix pipeline', () => {
  it('is off by default and only accepts bugfix/S', () => {
    expect(agentlessEligible(undefined, 'bugfix', 'S')).toBe(false);
    expect(agentlessEligible(false, 'bugfix', 'S')).toBe(false);
    expect(agentlessEligible(true, 'bugfix', 'S')).toBe(true);
    for (const [type, size] of [
      ['code', 'S'],
      ['bugfix', 'M'],
      ['bugfix', undefined],
    ])
      expect(agentlessEligible(true, type, size)).toBe(false);
  });
  it('ranks search matches deterministically including lexical ties', () => {
    const files = [
      { file: 'b.ts', content: 'broken answer' },
      { file: 'a.ts', content: 'broken answer' },
      { file: 'c.ts', content: 'unrelated' },
    ];
    expect(rankAgentlessFiles('broken answer', files)).toEqual(['a.ts', 'b.ts']);
    expect(rankAgentlessFiles('broken answer', [...files].reverse())).toEqual(['a.ts', 'b.ts']);
  });
  it('rejects malformed, oversized and protected patches before Git', () => {
    expect(() => agentlessPatchPaths('shell command', ['answer.txt'])).toThrow();
    expect(() =>
      agentlessPatchPaths(diff('x'.repeat(AGENTLESS_MAX_PATCH_BYTES)), ['answer.txt']),
    ).toThrow();
    expect(() => agentlessPatchPaths(diff('fixed', 'CLAUDE.md'), ['CLAUDE.md'])).toThrow(
      'protected',
    );
    expect(() => agentlessPatchPaths(diff('fixed'), ['elsewhere'])).toThrow('change_zones');
  });
  it('treats header-like source lines as hunk contents and enforces counts', () => {
    const patch =
      'diff --git a/answer.txt b/answer.txt\n--- a/answer.txt\n+++ b/answer.txt\n@@ -1 +1 @@\n--- old text\n+++ new text\n';
    expect(agentlessPatchPaths(patch, ['answer.txt'])).toEqual(['answer.txt']);
    expect(() => agentlessPatchPaths(patch.replace('-1 +1', '-1,2 +1'), ['answer.txt'])).toThrow();
    expect(() => agentlessPatchPaths(patch + '+extra\n', ['answer.txt'])).toThrow();
  });
  it.each(['malformed', 'none-pass'])(
    'escalates to the Developer after %s output',
    async (mode) => {
      const config: { projects: { test: ProjectOperatorConfig } } = JSON.parse(initialConfig);
      const operator = config.projects.test;
      operator.agentless = { enabled: true, tasks: {} };
      if (!operator.modelTiers) throw new Error('missing test tiers');
      operator.modelTiers.tiers.economy?.candidates.reverse();
      operator.modelTiers.cascade = {
        enabled: true,
        startTier: 'economy',
        maxEscalations: 0,
        verifiers: {
          answer: {
            allowedPaths: ['answer.txt'],
            commands: [{ argv: [process.execPath, '-e', 'process.exit(1)'], timeoutMs: 5000 }],
          },
        },
      };
      fs.writeFileSync(configFile, JSON.stringify(config));
      vi.stubEnv('SA_AGENTLESS_FAKE_MODE', mode);
      await runEvalCommand(
        [
          'run',
          '--task',
          'answer',
          '--executor',
          'claude',
          '--tier',
          'economy',
          '--repeat',
          '1',
          '--variant',
          'agentless',
          '--yes',
        ],
        { cwd: repo, log: () => {}, worker: { binaryArgs: [fake, 'claude'], probe: vi.fn(ready) } },
      );
      const calls = fs
        .readFileSync(launches, 'utf8')
        .trim()
        .split('\n')
        .map((line): { stage: string } => JSON.parse(line));
      expect(calls.map(({ stage }) => stage)).toEqual(['localize', 'repair', 'developer']);
      const { records } = await readRecords();
      expect(records).toHaveLength(1);
    },
  );
  it('requires explicit Operator opt-in for the eval variant', async () => {
    await expect(
      runEvalCommand(
        [
          'run',
          '--task',
          'answer',
          '--executor',
          'claude',
          '--tier',
          'economy',
          '--repeat',
          '1',
          '--variant',
          'agentless',
          '--yes',
        ],
        { cwd: repo },
      ),
    ).rejects.toThrow('Operator');
    expect(fs.existsSync(launches)).toBe(false);
    expect(() =>
      parseEvalArgs([
        'run',
        '--task',
        'answer',
        '--executor',
        'codex',
        '--tier',
        'economy',
        '--repeat',
        '1',
        '--variant',
        'agentless',
      ]),
    ).toThrow('claude');
  });
  it.each(['first-pass', 'none-pass', 'malformed', 'protected'])(
    'runs fake executors with %s candidates',
    async (mode) => {
      const config: { projects: { test: ProjectOperatorConfig } } = JSON.parse(initialConfig);
      config.projects.test.agentless = { enabled: true, tasks: {} };
      config.projects.test.modelTiers?.tiers.economy?.candidates.reverse();
      const probe = vi.fn(ready);
      fs.writeFileSync(configFile, JSON.stringify(config));
      vi.stubEnv('SA_AGENTLESS_FAKE_MODE', mode);
      await runEvalCommand(
        [
          'run',
          '--task',
          'answer',
          '--executor',
          'claude',
          '--tier',
          'economy',
          '--repeat',
          '1',
          '--variant',
          'agentless',
          '--yes',
        ],
        {
          cwd: repo,
          log: () => {},
          worker: { binaryArgs: [fake, 'claude'], probe },
        },
      );
      expect(probe.mock.calls.some(([, args]) => args[0] === 'login')).toBe(false);
      const { records } = await readRecords();
      expect(records).toHaveLength(1);
      expect(records[0].variant).toBe('agentless');
      const calls = fs
        .readFileSync(launches, 'utf8')
        .trim()
        .split('\n')
        .map((line): { stage: string } => JSON.parse(line));
      expect(calls.map((call) => call.stage)).toEqual(
        mode === 'none-pass' || mode === 'malformed'
          ? ['localize', 'repair', 'developer']
          : ['localize', 'repair'],
      );
      expect(records[0].status).toBe(mode === 'protected' ? 'executor_error' : 'success');
      expect(records[0].cascade?.attempts).toHaveLength(calls.length);
      const audit = new AuditLog().read('test').flatMap((row) => (row.corrupt ? [] : [row.entry]));
      const validations = audit.filter(
        (row) => row.outcome?.status === 'agentless_candidate_validated',
      );
      expect(validations.map((row) => row.outcome?.detail)).toEqual(
        mode === 'first-pass'
          ? ['candidate=0; fail', 'candidate=1; pass']
          : mode === 'none-pass'
            ? ['candidate=0; fail', 'candidate=1; fail', 'candidate=2; fail']
            : [],
      );
      const report = buildEvalReport(records);
      expect(report.configurations[0].variant).toBe('agentless');
      // Claude totals include ordinary input, cache reads and cache creation.
      expect(report.configurations[0].totals.inputTokens).toBe(calls.length * (10 + 4 + 2));
      expect(report.configurations[0].totals.outputTokens).toBe(calls.length * 5);
      expect(readExecutorSlots('claude').count).toBe(0);
    },
  );
});

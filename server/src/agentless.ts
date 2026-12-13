import { execFileSync, spawnSync } from 'child_process';
import * as fs from 'fs';

import type { AgentSpec } from '../../core/src/agentSpec.js';
import type { AgentlessBinding, ProjectConfig } from '../../core/src/project.js';
import { matchesChangeZone } from './changeZones.js';
import {
  AGENTLESS_MAX_CANDIDATES,
  AGENTLESS_MAX_CHANGED_LINES,
  AGENTLESS_MAX_FILES,
  AGENTLESS_MAX_OUTPUT_BYTES,
  AGENTLESS_MAX_PATCH_BYTES,
  AGENTLESS_MAX_SOURCE_BYTES,
  AGENTLESS_MAX_TERMS,
  AGENTLESS_MIN_CANDIDATES,
  AGENTLESS_MIN_TERM_LENGTH,
} from './constants.js';
import { EvalCriterionTerminationError } from './evalCriteria.js';
import { assertEvalIntegrity } from './evalIntegrity.js';
import { evalGit, isProtectedEvalPath } from './evalTasks.js';
import { createEvalWorktree } from './evalWorktree.js';
import {
  DEFAULT_PROTECTED_PATHS,
  guardProtectedPaths,
  matchesProtectedPath,
} from './executors/protectedPaths.js';
import { withoutOperatorToken } from './featureIngress.js';
import { resolveInside } from './pathGuard.js';
import { runTaskTest, validateTaskTest } from './taskTestRunner.js';
import { VerifierInfrastructureError } from './verifierInfrastructure.js';

export function agentlessEligible(
  enabled: boolean | undefined,
  type: string | undefined,
  size: string | undefined,
): boolean {
  return enabled === true && type === 'bugfix' && size === 'S';
}

export function agentlessSpec(developer: AgentSpec): AgentSpec {
  return {
    ...developer,
    identity: {
      ...developer.identity,
      role: 'agentless',
      mission: 'Return only the requested JSON localization or unified diff candidates. No tools.',
    },
    permissions: { profile: 'read_only' },
    outputs: ['localization', 'candidate-patches'],
    context: { brainPaths: [] },
    modelPolicy: { ...developer.modelPolicy, fallbackAllowed: false },
  };
}

/** Stable lexical tie-break, independent of filesystem order and locale. */
export function rankAgentlessFiles(
  text: string,
  files: { file: string; content: string }[],
): string[] {
  const terms = searchTerms(text);
  return files
    .map(({ file, content }) => ({
      file,
      score: terms.reduce(
        (score, term) =>
          score +
          Number(content.toLowerCase().includes(term)) +
          Number(file.toLowerCase().includes(term)),
        0,
      ),
    }))
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score || (a.file < b.file ? -1 : a.file > b.file ? 1 : 0))
    .slice(0, AGENTLESS_MAX_FILES)
    .map(({ file }) => file);
}

function searchTerms(text: string): string[] {
  return [...new Set(text.toLowerCase().match(/[a-z_][a-z0-9_./-]*/g) ?? [])]
    .filter((term) => term.length >= AGENTLESS_MIN_TERM_LENGTH)
    .sort()
    .slice(0, AGENTLESS_MAX_TERMS);
}

export class AgentlessBlockedError extends Error {}

/** Conservative subset: text modifications only, no renames, modes, binary or quoted paths. */
export function agentlessPatchPaths(
  diff: string,
  allowed: readonly string[],
  protectedPaths: readonly string[] = [],
): string[] {
  if (Buffer.byteLength(diff) > AGENTLESS_MAX_PATCH_BYTES || !diff.endsWith('\n'))
    throw new Error('malformed_or_oversized_diff');
  const lines = diff.split('\n');
  const paths: string[] = [];
  let changed = 0;
  let state: 'file' | 'old-header' | 'new-header' | 'hunk' | 'body' = 'file';
  let oldRemaining = 0;
  let newRemaining = 0;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (line === '\\ No newline at end of file' && state === 'body') continue;
    if (state === 'body' && (oldRemaining || newRemaining)) {
      if (line.startsWith(' ')) {
        oldRemaining--;
        newRemaining--;
      } else if (line.startsWith('-')) {
        oldRemaining--;
        changed++;
      } else if (line.startsWith('+')) {
        newRemaining--;
        changed++;
      } else throw new Error('malformed_diff');
      if (oldRemaining < 0 || newRemaining < 0) throw new Error('malformed_diff');
      continue;
    }
    if (line.startsWith('diff --git ') && (state === 'file' || state === 'body')) {
      const match = /^diff --git a\/([^\s]+) b\/([^\s]+)$/.exec(line);
      if (!match || match[1] !== match[2]) throw new Error('malformed_diff');
      const file = match[1];
      if (
        file.split('/').some((part) => !part || part === '.' || part === '..') ||
        file.split('/').some((part) => part.toLowerCase() === '.git') ||
        /[\\:\u0000]/.test(file)
      )
        throw new AgentlessBlockedError('unsafe_patch_path');
      if (
        [...DEFAULT_PROTECTED_PATHS, ...protectedPaths].some((pattern) =>
          matchesProtectedPath(file, pattern),
        ) ||
        isProtectedEvalPath(file)
      )
        throw new AgentlessBlockedError('protected_patch_path');
      if (!allowed.some((zone) => matchesChangeZone(file, zone)))
        throw new AgentlessBlockedError('patch_outside_change_zones');
      if (paths.includes(file)) throw new Error('duplicate_patch_path');
      paths.push(file);
      state = 'old-header';
    } else if (state === 'old-header' && /^index [a-f0-9]+\.\.[a-f0-9]+(?: 100644)?$/.test(line)) {
      continue;
    } else if (state === 'old-header' && line === '--- a/' + paths.at(-1)) {
      state = 'new-header';
    } else if (state === 'new-header' && line === '+++ b/' + paths.at(-1)) {
      state = 'hunk';
    } else if ((state === 'hunk' || state === 'body') && line.startsWith('@@ ')) {
      const hunk = /^@@ -\d+(?:,(\d+))? \+\d+(?:,(\d+))? @@(?:.*)$/.exec(line);
      if (!hunk) throw new Error('malformed_diff');
      oldRemaining = Number(hunk[1] ?? 1);
      newRemaining = Number(hunk[2] ?? 1);
      state = 'body';
    } else if (i !== lines.length - 1 || line) throw new Error('unsupported_diff');
  }
  if (state !== 'body' || oldRemaining || newRemaining) throw new Error('malformed_diff');
  if (!paths.length || !changed || changed > AGENTLESS_MAX_CHANGED_LINES)
    throw new Error('malformed_or_oversized_diff');
  return paths;
}

export function applyAgentlessPatch(tree: string, diff: string): void {
  for (const args of [
    ['apply', '--check', '--'],
    ['apply', '--index', '--'],
  ])
    execFileSync('git', args, {
      cwd: tree,
      input: diff,
      encoding: 'utf8',
      windowsHide: true,
      env: withoutOperatorToken(process.env),
      stdio: ['pipe', 'pipe', 'pipe'],
    });
}

export interface AgentlessValidation {
  config: ProjectConfig;
  base: string;
  tree: string;
  scratch: string;
  key: string;
  signal: AbortSignal;
  binding: AgentlessBinding;
  /** Eval runner supplies pinned historical reproduction and regression criteria. */
  evaluate?: (tree: string, signal: AbortSignal) => Promise<boolean>;
  audit: (status: string, reason: string) => void;
}

/** Each patch sees the same base. Infrastructure/guard failures never become model feedback. */
export async function validateAgentlessCandidates(
  patches: string[],
  input: AgentlessValidation,
): Promise<string | null> {
  for (const [index, diff] of patches.entries()) {
    try {
      agentlessPatchPaths(diff, input.binding.allowedPaths, input.config.operator.protectedPaths);
    } catch (error) {
      if (error instanceof AgentlessBlockedError) throw error;
      input.audit('agentless_candidate_rejected', `candidate=${index}; invalid_diff`);
      continue;
    }
    const candidate = await createEvalWorktree(
      input.config.repoRoot,
      evalGit(input.config.repoRoot, ['rev-parse', '--path-format=absolute', '--git-common-dir']),
      input.base,
    );
    let safe = true;
    try {
      try {
        applyAgentlessPatch(candidate.path, diff);
      } catch {
        input.audit('agentless_candidate_rejected', `candidate=${index}; git_apply_failed`);
        continue;
      }
      assertEvalIntegrity(
        { baseCommit: input.base, allowedPaths: input.binding.allowedPaths },
        candidate.path,
      );
      const guard = guardProtectedPaths({
        cwd: candidate.path,
        base: input.base,
        staged: true,
        operator: input.config.operator,
        projectId: input.config.project.id,
        taskKey: input.key,
      });
      if (guard.decision.outcome !== 'allow')
        throw new AgentlessBlockedError('protected_patch_path');
      let passed = true;
      if (input.evaluate) passed = await input.evaluate(candidate.path, input.signal);
      else
        for (const file of [input.binding.reproductionTest, ...input.binding.regressionTests]) {
          const result = await runTaskTest(candidate.path, input.scratch, file, input.signal);
          if (result.result === 'not_tested')
            throw new VerifierInfrastructureError('Agentless verifier unavailable');
          if (result.result !== 'pass') {
            passed = false;
            break;
          }
        }
      // Verifiers must not change the proposal or escape its allowed paths.
      assertEvalIntegrity(
        { baseCommit: input.base, allowedPaths: input.binding.allowedPaths },
        candidate.path,
      );
      if (evalGit(candidate.path, ['diff', '--']) !== '')
        throw new AgentlessBlockedError('verifier_modified_patch');
      input.audit(
        'agentless_candidate_validated',
        `candidate=${index}; ${passed ? 'pass' : 'fail'}`,
      );
      if (passed) {
        applyAgentlessPatch(input.tree, diff);
        return diff;
      }
    } catch (error) {
      // Unconfirmed test closure retains the tree just like the eval runner.
      if (error instanceof EvalCriterionTerminationError) safe = false;
      throw error;
    } finally {
      if (safe) await candidate.cleanup();
    }
  }
  return null;
}

export class AgentlessSession {
  stage: 'localize' | 'repair' | 'done' = 'localize';
  private files: { file: string; content: string }[] = [];
  constructor(
    readonly binding: AgentlessBinding,
    private readonly brief: string,
  ) {}

  async advance(
    output: string,
    input: AgentlessValidation,
  ): Promise<'repair' | 'selected' | 'developer'> {
    assertEvalIntegrity({ baseCommit: input.base, allowedPaths: [] }, input.tree);
    let patches: string[] | null;
    try {
      patches = this.accept(output);
    } catch {
      input.audit('agentless_escalated', 'invalid_model_output');
      return 'developer';
    }
    if (!patches) {
      input.audit('agentless_localized', 'repair');
      return 'repair';
    }
    if (
      await validateAgentlessCandidates(patches, {
        ...input,
        binding: { ...input.binding, allowedPaths: this.files.map(({ file }) => file) },
      })
    ) {
      input.audit('agentless_selected', 'first_passing_candidate');
      return 'selected';
    }
    input.audit('agentless_escalated', 'no_candidate_passed');
    return 'developer';
  }

  prompt(tree: string): string {
    if (this.stage === 'localize') {
      const terms = searchTerms(this.brief);
      const search = terms.length
        ? spawnSync(
            'git',
            [
              'grep',
              '--no-color',
              '-n',
              '-I',
              '-i',
              '-F',
              ...terms.flatMap((term) => ['-e', term]),
              '--',
              ...this.binding.allowedPaths,
            ],
            {
              cwd: tree,
              encoding: 'utf8',
              windowsHide: true,
              env: withoutOperatorToken(process.env),
              maxBuffer: AGENTLESS_MAX_OUTPUT_BYTES,
            },
          )
        : undefined;
      if (search && (search.error || (search.status !== 0 && search.status !== 1)))
        throw new VerifierInfrastructureError('Agentless repository search failed');
      this.files = this.binding.allowedPaths.map((file) => {
        const absolute = resolveInside(tree, file);
        if (!fs.lstatSync(absolute).isFile() || fs.lstatSync(absolute).isSymbolicLink())
          throw new AgentlessBlockedError('localization_requires_regular_file');
        const descriptor = fs.openSync(absolute, 'r');
        try {
          const bytes = Buffer.alloc(AGENTLESS_MAX_SOURCE_BYTES);
          const length = fs.readSync(descriptor, bytes);
          const matches = (search?.stdout ?? '')
            .split('\n')
            .filter((line) => line.startsWith(file + ':'))
            .join('\n');
          return {
            file,
            content:
              matches.slice(0, AGENTLESS_MAX_SOURCE_BYTES) +
              '\n' +
              bytes.subarray(0, length).toString('utf8'),
          };
        } finally {
          fs.closeSync(descriptor);
        }
      });
      const ranked = rankAgentlessFiles(this.brief, this.files);
      this.files = this.files
        .filter(({ file }) => ranked.includes(file))
        .sort((a, b) => ranked.indexOf(a.file) - ranked.indexOf(b.file));
    }
    return JSON.stringify({
      instruction:
        this.stage === 'localize'
          ? 'Return JSON {"files":[paths]} selecting relevant files from the ranked search matches. No tools.'
          : `Return JSON {"patches":[unifiedDiff,...]} with ${AGENTLESS_MIN_CANDIDATES}-${AGENTLESS_MAX_CANDIDATES} independent small patches against the supplied base. Text modifications only, at most ${AGENTLESS_MAX_CHANGED_LINES} changed lines and ${AGENTLESS_MAX_PATCH_BYTES} bytes per patch. No tools or commands.`,
      brief: this.brief,
      searchMatches: this.files,
    });
  }

  accept(output: string): string[] | null {
    if (Buffer.byteLength(output) > AGENTLESS_MAX_OUTPUT_BYTES) throw new Error('oversized_output');
    const raw: unknown = JSON.parse(output);
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('invalid_output');
    if (
      this.stage === 'localize' &&
      'files' in raw &&
      Array.isArray(raw.files) &&
      raw.files.length > 0 &&
      raw.files.length <= AGENTLESS_MAX_FILES &&
      raw.files.every(
        (file): file is string =>
          typeof file === 'string' && this.files.some((entry) => entry.file === file),
      )
    ) {
      const selected: string[] = raw.files;
      this.files = this.files.filter((entry) => selected.includes(entry.file));
      this.stage = 'repair';
      return null;
    }
    if (
      this.stage === 'repair' &&
      'patches' in raw &&
      Array.isArray(raw.patches) &&
      raw.patches.length >= AGENTLESS_MIN_CANDIDATES &&
      raw.patches.length <= AGENTLESS_MAX_CANDIDATES &&
      raw.patches.every((patch): patch is string => typeof patch === 'string')
    ) {
      this.stage = 'done';
      return raw.patches;
    }
    throw new Error('invalid_output');
  }
}

export function validateAgentlessBinding(
  binding: AgentlessBinding,
  tree: string,
  protectedPaths: readonly string[] = [],
): void {
  if (!binding.allowedPaths.length || !binding.regressionTests.length)
    throw new Error('Agentless requires scope and reproduction/regression tests');
  for (const file of binding.allowedPaths) {
    resolveInside(tree, file);
    if (
      file.includes('*') ||
      file.split('/').some((part) => part.toLowerCase() === '.git') ||
      [...DEFAULT_PROTECTED_PATHS, ...protectedPaths].some((pattern) =>
        matchesProtectedPath(file, pattern),
      ) ||
      isProtectedEvalPath(file)
    )
      throw new AgentlessBlockedError('invalid_agentless_scope');
  }
  for (const file of [binding.reproductionTest, ...binding.regressionTests])
    validateTaskTest(tree, file);
}

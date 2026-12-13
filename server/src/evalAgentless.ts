import * as fs from 'fs';
import * as path from 'path';

import { EvalCriterionTerminationError, runIsolatedVitest } from './evalCriteria.js';
import { evalGit, type EvalTask } from './evalTasks.js';
import { resolveInside } from './pathGuard.js';
import { runTaskTest } from './taskTestRunner.js';
import { VerifierInfrastructureError } from './verifierInfrastructure.js';

/** Pinned reproduction, then full regression files. Restore only runtime-authored inputs.
 * Errors propagate: missing infrastructure must never trigger a model escalation. */
export async function checkAgentlessEval(
  task: EvalTask,
  repository: string,
  tree: string,
  scratch: string,
  signal: AbortSignal,
): Promise<boolean> {
  const files = [...new Set(task.criteria.map((criterion) => criterion.file))];
  const before = files.map((file) => {
    const target = resolveInside(tree, file);
    return { target, bytes: fs.existsSync(target) ? fs.readFileSync(target) : null };
  });
  const link = resolveInside(tree, 'node_modules');
  if (fs.lstatSync(link, { throwIfNoEntry: false }))
    throw new Error('Agentless dependency path exists');
  const dependencies = path.dirname(path.dirname(require.resolve('vitest/package.json')));
  fs.symlinkSync(dependencies, link, process.platform === 'win32' ? 'junction' : 'dir');
  let closed = true;
  try {
    for (const criterion of task.criteria) {
      const target = resolveInside(tree, criterion.file);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(
        target,
        evalGit(repository, ['show', `${task.fixCommit}:${criterion.file}`]),
      );
    }
    for (const criterion of task.criteria) {
      const result = await runIsolatedVitest(
        tree,
        scratch,
        criterion.file,
        criterion.testName,
        signal,
      );
      if (result.result !== 'pass') return false;
    }
    for (const file of files) {
      const result = await runTaskTest(tree, scratch, file, signal);
      if (result.result === 'not_tested')
        throw new VerifierInfrastructureError('Agentless regression unavailable');
      if (result.result !== 'pass') return false;
    }
    return true;
  } catch (error) {
    if (error instanceof EvalCriterionTerminationError) closed = false;
    throw error;
  } finally {
    if (closed) {
      if (
        !fs.lstatSync(link).isSymbolicLink() ||
        fs.realpathSync.native(link) !== fs.realpathSync.native(dependencies)
      )
        throw new Error('Agentless dependency link changed; tree retained');
      fs.unlinkSync(link);
      for (const { target, bytes } of before) {
        if (bytes) fs.writeFileSync(target, bytes);
        else fs.rmSync(target, { force: true });
      }
    }
  }
}

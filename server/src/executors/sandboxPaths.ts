import * as fs from 'fs';
import * as path from 'path';

import {
  SANDBOX_HOOKS,
  SANDBOX_RESEARCH_COUNTER,
  SANDBOX_RUNTIME,
  SANDBOX_WORK,
} from '../constants.js';
import type { ContainmentContext } from './agentContainment.js';
import type { DockerSandboxLaunch } from './dockerSandbox.js';

export function sandboxRuntimePath(file: string): string {
  return path.posix.join(SANDBOX_RUNTIME, path.basename(file));
}

/** Copy only the named pictures into the private runtime directory, the one Docker mounts
 * read-only. Links are refused: a picture must be the file the runtime captured. */
export function stageSandboxImages(images: readonly string[], directory: string): void {
  for (const image of images) {
    if (path.extname(image) !== '.png' || !fs.lstatSync(image).isFile())
      throw new Error('Execution images must be regular PNG files');
    fs.copyFileSync(image, path.join(directory, path.basename(image)), fs.constants.COPYFILE_EXCL);
  }
}

/** Host tripwires retain realpath/symlink checks against the actual assigned worktree. */
export function sandboxHostInput(input: unknown, root: string): unknown {
  if (typeof input === 'string') return input.replace(/\/work(?=\/|\b)/g, root.replace(/\\/g, '/'));
  if (Array.isArray(input)) return input.map((value: unknown) => sandboxHostInput(value, root));
  if (input && typeof input === 'object')
    return Object.fromEntries(
      Object.entries(input).map(([key, value]) => [key, sandboxHostInput(value, root)]),
    );
  return input;
}

/** Only runtime-authored files are translated. Prompts and arbitrary argv are never rewritten. */
export function prepareSandboxRuntime(
  launch: DockerSandboxLaunch,
  directory: string,
  containment?: { context: ContainmentContext; script: string },
): void {
  launch.runtime = directory;
  if (containment) {
    launch.hooks = path.dirname(containment.script);
    const context: ContainmentContext = { ...containment.context, worktreeRoot: SANDBOX_WORK };
    if (context.research)
      context.research = {
        ...context.research,
        // The Linux hook resolves Brain files under /work: Windows separators would never match.
        brainPaths: context.research.brainPaths.map((file) => file.replace(/\\/g, '/')),
        counterFile: SANDBOX_RESEARCH_COUNTER,
      };
    fs.writeFileSync(path.join(directory, 'containment.json'), JSON.stringify(context));
  }
  // Runtime files contain compiled policy, not credentials. The mount remains read-only;
  // uid 1000 must be able to read it even when the host operator has a different uid.
  fs.chmodSync(directory, 0o755);
  for (const file of fs.readdirSync(directory)) {
    const target = path.join(directory, file);
    if (fs.statSync(target).isFile()) fs.chmodSync(target, 0o644);
  }
}

export function sandboxContainmentCommand(script: string): string {
  const name = path.basename(script);
  if (!/^[a-zA-Z0-9._-]+$/.test(name)) throw new Error('Unsafe sandbox hook name');
  return (
    'node "' +
    path.posix.join(SANDBOX_HOOKS, name) +
    '" "' +
    sandboxRuntimePath('containment.json') +
    '"'
  );
}

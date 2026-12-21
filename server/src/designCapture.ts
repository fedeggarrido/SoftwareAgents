import { fork } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';

import type { DesignValidation } from '../../core/src/designReport.js';
import { DESIGN_CANVAS_READY_TIMEOUT_MS } from './constants.js';
import type { MockupEvidence, MockupInput } from './designMockup.js';
import { withoutOperatorToken } from './featureIngress.js';

/** A mounted canvas alone may still be blank before its first animation frame. */
export async function waitForDesignCanvas(page: {
  locator: (selector: string) => { waitFor: (options: { timeout: number }) => Promise<unknown> };
}): Promise<void> {
  try {
    await page
      .locator('canvas[data-ready="true"]')
      .waitFor({ timeout: DESIGN_CANVAS_READY_TIMEOUT_MS });
  } catch {
    throw new Error(
      'Design capture infrastructure: invalid capture; office canvas was not ready before timeout',
    );
  }
}

export const DESIGN_VIEWS = [
  'office',
  'features',
  'audit',
  'backlog',
  'inbox',
  'settings',
  'hud',
] as const;
export type DesignView = (typeof DESIGN_VIEWS)[number];
export interface DesignEvidence {
  images: string[];
  validations: DesignValidation[];
}
export interface CaptureInput {
  tree: string;
  directory: string;
  views: DesignView[];
}
export const DESIGN_CAPTURE_TIMEOUT_MS = 120_000;
const CAPTURE_SHUTDOWN_GRACE_MS = 10_000;

/** What the capture process is asked to do; both answers come back as `evidence`. */
export type CaptureHostRequest = { capture: CaptureInput } | { mockup: MockupInput };

export function captureDesign(input: CaptureInput): Promise<DesignEvidence> {
  return inCaptureHost(input.tree, input.directory, { capture: input });
}

/** SA-184: photograph the designer's mock-up in the same isolated process. */
export function renderMockup(tree: string, input: MockupInput): Promise<MockupEvidence> {
  return inCaptureHost(tree, input.directory, { mockup: input });
}

/** Separate process: imports and all profile-dependent state see only the private HOME. */
async function inCaptureHost<T>(
  tree: string,
  directory: string,
  request: CaptureHostRequest,
): Promise<T> {
  const home = path.join(directory, 'home');
  fs.mkdirSync(home, { recursive: true });
  const bundled = path.join(tree, 'dist', 'cli.js');
  if (!fs.existsSync(bundled))
    throw new Error('Design capture infrastructure: build the task tree CLI first');
  const child = fork(bundled, ['--design-capture-host'], {
    cwd: tree,
    execArgv: [],
    env: withoutOperatorToken({
      PATH: process.env.PATH,
      SystemRoot: process.env.SystemRoot,
      HOME: home,
      USERPROFILE: home,
      APPDATA: home,
      LOCALAPPDATA: home,
      TEMP: home,
      TMP: home,
      PLAYWRIGHT_BROWSERS_PATH: process.env.PLAYWRIGHT_BROWSERS_PATH,
    }),
    stdio: ['ignore', 'ignore', 'ignore', 'ipc'],
  });
  return new Promise((resolve, reject) => {
    let result: T | undefined;
    let failure: Error | undefined;
    let shutdown: ReturnType<typeof setTimeout> | undefined;
    const timer = setTimeout(() => {
      failure = new Error('Design capture infrastructure timeout');
      if (child.connected) child.send({ cancel: true });
      shutdown = setTimeout(() => child.kill(), CAPTURE_SHUTDOWN_GRACE_MS);
    }, DESIGN_CAPTURE_TIMEOUT_MS);
    child.on('error', (error) => {
      failure = error;
    });
    child.on('message', (message) => {
      // SAFETY: the capture host answers its own request with { evidence } or { error }.
      const value = message as { evidence?: T; error?: string };
      if (value.error) failure = new Error(value.error);
      else result = value.evidence;
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      clearTimeout(shutdown);
      if (failure || code !== 0 || !result)
        reject(failure ?? new Error('Design capture infrastructure failed'));
      else resolve(result);
    });
    child.send(request);
  });
}

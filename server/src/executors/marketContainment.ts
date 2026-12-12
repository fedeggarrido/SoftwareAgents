import * as fs from 'fs';
import * as path from 'path';

import { MARKET_WEB_TOOLS } from '../constants.js';
import type { ContainmentVerdict } from './agentContainment.js';

export interface MarketContainment {
  web: boolean;
  brainPaths: readonly string[];
  maxWebCalls: number;
  webAllowlist: readonly string[];
  counterFile: string;
  deadline: number;
}

/** Counter and lock are runtime-owned outside the worktree. Concurrent calls fail closed. */
export function marketToolContainment(
  tool: string,
  input: unknown,
  root: string,
  policy: MarketContainment,
): ContainmentVerdict {
  const access = marketToolAccess(tool, input, root, policy);
  if (!access.allowed || !MARKET_WEB_TOOLS.includes(tool)) return access;
  let lock: number | undefined;
  try {
    lock = fs.openSync(policy.counterFile + '.lock', 'wx');
    const count = Number(fs.readFileSync(policy.counterFile, 'utf8'));
    if (
      !Number.isSafeInteger(count) ||
      count < 0 ||
      !Number.isSafeInteger(policy.maxWebCalls) ||
      count >= policy.maxWebCalls
    )
      return { allowed: false, rule: 'research_budget', reason: 'Market web call cap reached.' };
    fs.writeFileSync(policy.counterFile, String(count + 1));
    return { allowed: true };
  } finally {
    if (lock !== undefined) {
      fs.closeSync(lock);
      fs.unlinkSync(policy.counterFile + '.lock');
    }
  }
}

/** Shared with the Executor's independent stream tripwire; never reserves a second call. */
export function marketToolAccess(
  tool: string,
  input: unknown,
  root: string,
  policy: MarketContainment,
): ContainmentVerdict {
  const deny = (reason: string): ContainmentVerdict => ({
    allowed: false,
    rule: 'research_budget',
    reason,
  });
  if (Date.now() >= policy.deadline) return deny('Market minute cap reached.');
  if (!input || typeof input !== 'object' || Array.isArray(input))
    return deny('Invalid research input.');
  // SAFETY: object shape is checked above; each accessed property is checked below.
  const fields = input as Record<string, unknown>;
  if (MARKET_WEB_TOOLS.includes(tool)) {
    if (!policy.web) return deny('Web is disabled.');
    if (tool === 'WebFetch') {
      if (typeof fields.url !== 'string') return deny('Missing URL.');
      const url = new URL(fields.url);
      if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password)
        return deny('Invalid public URL.');
      if (policy.webAllowlist.length && !policy.webAllowlist.includes(url.hostname))
        return deny('WebFetch domain outside allowlist.');
    }
    return { allowed: true };
  }
  if (!['Read', 'Grep', 'Glob'].includes(tool)) return deny('Tool outside research_web.');
  const target =
    tool === 'Read' ? fields.file_path : tool === 'Glob' ? fields.pattern : fields.path;
  if (typeof target !== 'string') return deny('Research reads require an explicit Brain file.');
  let resolved: string;
  try {
    resolved = fs.realpathSync(path.resolve(root, target));
  } catch {
    return deny('Research file cannot be resolved.');
  }
  const allowed = policy.brainPaths.some((file) => {
    const candidate = path.resolve(root, file);
    const relative = path.relative(root, candidate);
    let realCandidate: string;
    try {
      realCandidate = fs.realpathSync(candidate);
    } catch {
      return false;
    }
    const realRelative = path.relative(fs.realpathSync(root), realCandidate);
    return (
      !relative.startsWith('..') &&
      !path.isAbsolute(relative) &&
      !realRelative.startsWith('..') &&
      !path.isAbsolute(realRelative) &&
      realCandidate === resolved
    );
  });
  return allowed ? { allowed: true } : deny('Read outside research Brain paths.');
}

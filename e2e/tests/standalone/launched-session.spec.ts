import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

import { expect, test } from '../../fixtures/standalone';
import { sendHookEvent, sessionStartStartup } from '../../helpers/hooks';
import { launchStandalone } from '../../helpers/standalone';

const PROJECT = 'launched-session-e2e';
const SESSION = 'c1341975-f60c-47a6-b8fa-3b60433dd434';

test('a Session the runtime launched outside the project shows its role, and strangers do not @area:standalone', async ({
  page,
}, testInfo) => {
  const homeDir = testInfo.outputPath('home');
  const workspaceDir = testInfo.outputPath('workspace');
  // Isolated roles run in a temporary directory and keep no transcript on disk.
  const isolatedDir = testInfo.outputPath('claude-isolated');
  for (const directory of [homeDir, isolatedDir, path.join(workspaceDir, '.softwareagents')])
    fs.mkdirSync(directory, { recursive: true });
  execFileSync('git', ['init', workspaceDir], { windowsHide: true, stdio: 'pipe' });
  fs.writeFileSync(
    path.join(workspaceDir, '.softwareagents/project.yaml'),
    JSON.stringify({
      apiVersion: 'softwareagents.io/v1alpha1',
      kind: 'Project',
      id: PROJECT,
      name: 'Pedidos',
      repo: { remote: 'local', defaultBranch: 'main' },
      brain: { path: '.softwareagents/brain' },
    }),
  );
  execFileSync(
    process.execPath,
    [path.resolve(__dirname, '../../../dist/cli.js'), 'task', 'list', '--json'],
    {
      cwd: workspaceDir,
      env: { ...process.env, HOME: homeDir, USERPROFILE: homeDir },
      windowsHide: true,
      stdio: 'pipe',
    },
  );
  const now = new Date().toISOString();
  const db = new DatabaseSync(path.join(workspaceDir, '.git/softwareagents/work.sqlite3'));
  try {
    db.prepare(
      `INSERT INTO tasks(project_id,key,type,agent_role,status,priority,version,attempt,max_attempts,created_at,updated_at,lease_owner,lease_expires_at)
       VALUES (?,'OPP-004','docs','market-analyst','RUNNING',0,5,0,3,?,?,'fixture-worker',?)`,
    ).run(PROJECT, now, now, new Date(Date.now() + 3600000).toISOString());
    db.prepare(
      `INSERT INTO executions(project_id,key,task_key,agent_template_version,executor,model_id,session_id,started_at,system_prompt_hash,project_brain_sha,task_version,tool_policy_version,agent_role)
       VALUES (?,'run-1','OPP-004','0.1.1','claude','claude-sonnet-5-5',?,?,'fixture','fixture',5,'fixture','market-analyst')`,
    ).run(PROJECT, SESSION, now);
  } finally {
    db.close();
  }

  const session = await launchStandalone(page, { homeDir, workspaceDir });
  try {
    const transcript = (id: string) => path.join(homeDir, 'worker', `${id}.jsonl`);
    for (const id of ['stranger-session', SESSION]) {
      await sendHookEvent(
        session.hookServerConfig,
        sessionStartStartup(id, isolatedDir, transcript(id)),
      );
      await sendHookEvent(session.hookServerConfig, {
        session_id: id,
        cwd: isolatedDir,
        transcript_path: transcript(id),
        hook_event_name: 'PreToolUse',
        tool_name: 'WebSearch',
        tool_input: { query: 'demo' },
      });
    }
    const market = page.getByRole('button', { name: /^Mercado/ });
    await expect(market).toHaveCount(1);
    await expect(page.getByTestId('agent-overlay')).toHaveCount(1);
    await market.focus();
    await page.keyboard.press('Enter');
    const card = page.getByTestId('character-detail-panel');
    await expect(card).toContainText('Planificando');
    await expect(card).toContainText('OPP-004');
    await page.screenshot({ path: testInfo.outputPath('launched-session.png') });

    await sendHookEvent(session.hookServerConfig, {
      session_id: SESSION,
      cwd: isolatedDir,
      transcript_path: transcript(SESSION),
      hook_event_name: 'SessionEnd',
      reason: 'other',
    });
    await expect(page.getByTestId('agent-overlay')).toHaveCount(0);
  } finally {
    await session.cleanup();
  }
});

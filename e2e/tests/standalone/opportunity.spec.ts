import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

import { expect, test as base } from '../../fixtures/standalone';
import { launchStandalone } from '../../helpers/standalone';

const PROJECT = 'opportunity-e2e';
const BRIEF = path.resolve(
  __dirname,
  '../../../server/__tests__/fixtures/brain/market-brief.valid.json',
);

/** The document exists only in the registered commit, as in a real unmerged proposal. */
const test = base.extend({
  standalone: async ({ page }, use, testInfo) => {
    const homeDir = testInfo.outputPath('home');
    const workspaceDir = testInfo.outputPath('workspace');
    fs.mkdirSync(homeDir, { recursive: true });
    fs.mkdirSync(path.join(workspaceDir, '.softwareagents'), { recursive: true });
    const git = (...args: string[]) =>
      execFileSync('git', args, {
        cwd: workspaceDir,
        encoding: 'utf8',
        windowsHide: true,
        stdio: 'pipe',
      }).trim();
    git('init', '-b', 'main');
    git('config', 'user.name', 'Test');
    git('config', 'user.email', 'test@example.invalid');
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
    git('add', '.');
    git('commit', '-m', 'fixture');
    git('checkout', '-b', 'sa/OPP-001-market');
    const brief = { ...JSON.parse(fs.readFileSync(BRIEF, 'utf8')), projectId: PROJECT };
    const candidate = (name: string, decision: string) => ({
      name,
      oneLiner: `Qué es ${name}`,
      baseRate: { claim: 'Sin datos comparables', figure: { value: null, class: 'unknown' } },
      decision,
      reason: `Motivo de ${name}`,
      sharedRisks: [],
      evidenceRefs: ['E1'],
    });
    brief.portfolio = [candidate('Plantillas', 'selected'), candidate('Informes', 'discarded')];
    brief.openQuestions = ['Qué sector conoces'];
    const doc = path.join(workspaceDir, '.softwareagents/brain/opportunities/OPP-001.md');
    fs.mkdirSync(path.dirname(doc), { recursive: true });
    fs.writeFileSync(doc, `# OPP-001\n\`\`\`json\n${JSON.stringify(brief, null, 2)}\n\`\`\`\n`);
    git('add', '.');
    git('commit', '-m', 'proposal');
    const sha = git('rev-parse', 'HEAD');
    git('checkout', 'main');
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
    const db = new DatabaseSync(path.join(workspaceDir, '.git/softwareagents/work.sqlite3'));
    try {
      db.prepare(
        `INSERT INTO tasks(project_id,key,type,status,priority,version,attempt,max_attempts,created_at,updated_at,agent_role,review_ref)
        VALUES (?,'OPP-001','docs','REVIEW',0,1,0,3,'2026-12-15','2026-12-15','market-analyst',?)`,
      ).run(PROJECT, JSON.stringify({ branch: 'sa/OPP-001-market', sha, base: sha }));
    } finally {
      db.close();
    }
    const session = await launchStandalone(page, { homeDir, workspaceDir });
    try {
      await use(session);
    } finally {
      await testInfo.attach('standalone-host-log', {
        body: session.getHostLogs(),
        contentType: 'text/plain',
      });
      await session.cleanup();
    }
  },
});

test('a finished Mercado proposal reaches the owner and reads without raw data @area:standalone', async ({
  page,
  standalone,
}, testInfo) => {
  expect(standalone.workspaceDir).toBeTruthy();
  await page.setViewportSize({ width: 1440, height: 900 });
  await page
    .locator('.bottom-toolbar')
    .getByRole('button', { name: 'Te necesita', exact: true })
    .click();
  const entry = page
    .getByTestId('inbox-panel')
    .getByTestId('inbox-entry')
    .filter({ hasText: 'Propuesta de Mercado: Plantillas' });
  await entry.getByRole('button').click();
  await expect(
    page
      .getByTestId('task-detail')
      .getByRole('heading', { name: 'Propuesta de Mercado', exact: true }),
  ).toBeVisible();
  const proposal = page.getByTestId('opportunity');
  await expect(proposal).toContainText('Recomienda probar antes de invertir');
  const summary = page.getByTestId('opportunity-summary');
  await expect(summary).toContainText('Imagina una gestoría');
  const answer = page.getByTestId('opportunity-answer');
  // The owner answers without crossing the backing, which stays folded.
  await expect(proposal.getByTestId('opportunity-candidate').first()).toBeHidden();
  await page.screenshot({ path: testInfo.outputPath('proposal.png') });
  await page.getByRole('button', { name: 'Responder', exact: true }).click();
  await expect(answer.getByRole('button', { name: 'Rechazar' })).toBeInViewport();
  await proposal.getByText('Ideas comparadas', { exact: true }).click();
  await expect(proposal.getByTestId('opportunity-candidate').first()).toBeVisible();
  await expect(proposal.getByTestId('opportunity-candidate')).toHaveCount(2);
  await expect(proposal.getByTestId('opportunity-candidate').first()).toContainText('Elegida');
  await expect(proposal).toContainText('Motivo de Informes');
  await expect(proposal).toContainText('Qué sector conoces');
  await expect(proposal).toContainText('Mercado no abrió ninguna');
  await expect(proposal).not.toContainText('test_first');
  await expect(proposal).not.toContainText('{');
  await answer.scrollIntoViewIfNeeded();
  await page.screenshot({ path: testInfo.outputPath('answer.png') });
  // An office started by an agent may read the proposal but never answer for the owner.
  test.skip('CLAUDECODE' in process.env, 'Answering needs an office opened by a person');
  await expect(answer.getByRole('button', { name: 'Pedir cambios' })).toBeDisabled();
  await expect(answer.getByRole('button', { name: 'Rechazar' })).toBeEnabled();
  await answer.getByRole('button', { name: 'No la entiendo' }).click();
  await answer.getByRole('textbox').fill('Conozco la economía');
  await answer.getByRole('button', { name: 'Pedir cambios' }).click();
  await expect(answer).toContainText('No se lanza solo');
  await answer.getByRole('button', { name: 'Confirmar: Pedir cambios' }).click();
  await expect(page.getByTestId('task-detail')).toContainText('Respuesta guardada.');
  await expect(answer).toContainText('Pediste cambios');
  await expect(answer).toContainText('No la entiendo.');
  await expect(answer).toContainText('Conozco la economía');
  await expect(answer.getByRole('button')).toHaveCount(0);
  await expect(proposal).toContainText('Qué sector conoces');
  await page.screenshot({ path: testInfo.outputPath('answered.png') });
});

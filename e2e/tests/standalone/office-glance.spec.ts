import path from 'node:path';

import { expect, test } from '../../fixtures/standalone';
import { sendHookEvent, sessionStartStartup } from '../../helpers/hooks';
import { setSettings } from '../../helpers/webview';

test('the office answers who works and who needs you at a glance @area:standalone', async ({
  page,
  standalone,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  // Sessions from this folder only; labels are left at their default.
  await setSettings(page, { watchAllSessions: true });
  for (const session_id of ['glance-working', 'glance-needs']) {
    await sendHookEvent(
      standalone.hookServerConfig,
      sessionStartStartup(session_id, standalone.workspaceDir),
    );
    await sendHookEvent(standalone.hookServerConfig, {
      session_id,
      hook_event_name: 'PreToolUse',
      tool_name: 'Read',
      tool_input: { file_path: path.join(standalone.workspaceDir, 'demo.ts') },
    });
  }
  await sendHookEvent(standalone.hookServerConfig, {
    session_id: 'glance-needs',
    hook_event_name: 'PermissionRequest',
    tool_name: 'Bash',
    tool_input: { command: 'npm test' },
  });

  // Labels open on hover so they never cover the agents; a pending need keeps its «!».
  // At rest each agent shows its name and a state icon (or the «!» of a need); the rest opens on hover.
  const labels = page.locator('.agent-label .character-hover-label');
  await expect(labels).toHaveCount(2);
  await expect(page.locator('.agent-label[data-collapsed]')).toHaveCount(2);
  await expect(page.locator('.agent-label[data-activity="working"] .agent-state-icon')).toHaveCount(
    1,
  );
  const needs = page.locator('.agent-label[data-activity="needs_you"]');
  await expect(needs).toHaveCount(1);
  // The need is told by a mark and by text, not only by colour.
  await expect(needs.locator('.agent-needs-mark')).toHaveText('!');
  await expect(needs).toContainText(/aprobación/i);
  await expect(needs.locator('.agent-name')).toBeVisible();

  // The office fills the free space instead of the small default zoom (2 at DPR 1).
  await expect
    .poll(async () => Number(await page.locator('canvas[data-zoom]').getAttribute('data-zoom')))
    .toBeGreaterThanOrEqual(3);
  await page.screenshot({ path: test.info().outputPath('office-glance.png') });
});

test('agent labels cover neither each other nor hide under the company HUD @area:standalone', async ({
  page,
  standalone,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await setSettings(page, { watchAllSessions: true, alwaysShowLabels: true });
  const sessions = ['label-1', 'label-2', 'label-3', 'label-4', 'label-5', 'label-6'];
  for (const session_id of sessions) {
    await sendHookEvent(
      standalone.hookServerConfig,
      sessionStartStartup(session_id, standalone.workspaceDir),
    );
    await sendHookEvent(standalone.hookServerConfig, {
      session_id,
      hook_event_name: 'PreToolUse',
      tool_name: 'WebSearch',
      tool_input: { query: 'demo' },
    });
  }
  // As tall as a HUD with blockers: it reaches the labels of the first row of desks.
  await page.addStyleTag({ content: '[data-testid="company-hud"] { min-height: 200px; }' });
  const labels = page.locator('.character-hover-label');
  await expect(labels).toHaveCount(sessions.length);

  // Read in one frame: labels follow their agents while these walk to their desks.
  const overlapping = () =>
    page.evaluate(() => {
      const boxes = [
        ...document.querySelectorAll('[data-testid="company-hud"], .character-hover-label'),
      ].map((element) => element.getBoundingClientRect());
      return boxes.flatMap((a, i) =>
        boxes
          .slice(i + 1)
          .filter(
            (b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top,
          ),
      ).length;
    });
  await expect(page.getByTestId('company-hud')).toBeVisible();
  await expect.poll(overlapping).toBe(0);
  await page.waitForTimeout(3000);
  expect(await overlapping()).toBe(0);
  await page.screenshot({ path: test.info().outputPath('office-labels.png') });
});

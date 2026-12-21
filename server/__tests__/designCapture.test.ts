import { chromium } from '@playwright/test';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { expect, it } from 'vitest';

import { captureDesign, DESIGN_VIEWS } from '../src/designCapture.js';

it('captures real standalone SPA desktop/mobile panels and fixture states with runtime contrast', async (context) => {
  let browser;
  try {
    browser = await chromium.launch({ headless: true });
  } catch {
    context.skip(
      true,
      'Playwright Chromium unavailable in sandbox; run outside with PLAYWRIGHT_BROWSERS_PATH',
    );
    return;
  }
  await browser.close();
  const tree = path.resolve('..');
  expect(
    fs.existsSync(path.join(tree, 'dist/webview/index.html')),
    'Build task tree webview before runtime capture test',
  ).toBe(true);
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'design-capture-'));
  try {
    const evidence = await captureDesign({
      tree,
      directory,
      views: [...DESIGN_VIEWS],
    });
    expect(
      evidence.images.length,
      JSON.stringify(evidence.validations.filter((v) => v.kind === 'interaction')),
    ).toBeGreaterThan(18);
    expect(evidence.images.some((p) => p.endsWith('features-1440-populated.png'))).toBe(true);
    // Two viewports: every fixture once, plus hover and focus on the dock and on each full panel.
    expect(evidence.images.length).toBeLessThanOrEqual(48);
    expect(evidence.validations.filter((v) => v.kind === 'layout' && v.result === 'fail')).toEqual(
      [],
    );
    for (const scope of ['toolbar', 'panel'])
      for (const state of ['hover', 'focus-visible'])
        expect(evidence.images.some((p) => p.endsWith(`${scope}-${state}.png`))).toBe(true);
    for (const png of evidence.images)
      expect(fs.readFileSync(png).subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
    expect(evidence.validations.filter((v) => v.kind === 'contrast')).toHaveLength(22);
    for (const validation of evidence.validations.filter((v) => v.kind === 'contrast')) {
      const rows = JSON.parse(
        fs.readFileSync(path.join(directory, validation.evidence.split(';')[0]), 'utf8'),
      ) as Array<{ element: string; ratio: number | null; threshold: number }>;
      expect(
        rows.filter((row) => row.ratio !== null && row.ratio < row.threshold),
        validation.evidence,
      ).toEqual([]);
    }
    expect(JSON.stringify(evidence)).not.toContain('token=');
    const rows = JSON.parse(
      fs.readFileSync(path.join(directory, 'features-1440-empty-contrast.json'), 'utf8'),
    );
    expect(rows.some((row: { ratio: number | null }) => row.ratio !== null)).toBe(true);
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
}, 120_000);

import type { Browser } from '@playwright/test';
import * as path from 'path';

import { LAYOUT_CHECK_SCRIPT } from './designLayoutChecks.js';

export interface MockupInput {
  html: string;
  directory: string;
}
export interface MockupEvidence {
  images: string[];
  /** Composition faults measured on the mock-up, as `viewport|rule|where|detail`. */
  layout: string[];
}
/** Fixed frames: the mock-up's own CSS never decides how large a picture becomes. */
const MOCKUP_VIEWPORTS = [
  { width: 1440, height: 1600 },
  { width: 390, height: 1600 },
];
const MOCKUP_WAIT_MS = 15_000;

/** Photograph the designer's mock-up the way the owner would see it: no scripts, no network. */
export async function renderMockupInHost(
  input: MockupInput,
  signal?: AbortSignal,
): Promise<MockupEvidence> {
  let browser: Browser | undefined;
  const cancel = () => void browser?.close();
  signal?.addEventListener('abort', cancel, { once: true });
  try {
    const packageName = '@playwright/test';
    // SAFETY: loaded lazily so the bundle does not include Playwright; the type is its own.
    const { chromium } = require(packageName) as typeof import('@playwright/test');
    browser = await chromium.launch({ headless: true, timeout: MOCKUP_WAIT_MS });
    const images: string[] = [];
    const layout: string[] = [];
    for (const viewport of MOCKUP_VIEWPORTS) {
      const context = await browser.newContext({
        viewport,
        javaScriptEnabled: false,
        reducedMotion: 'reduce',
      });
      try {
        await context.route('**/*', (route) => route.abort());
        const page = await context.newPage();
        await page.setContent(input.html, { timeout: MOCKUP_WAIT_MS });
        const png = path.join(input.directory, `mockup-${viewport.width}.png`);
        await page.screenshot({ path: png, fullPage: false, animations: 'disabled' });
        images.push(png);
        // SAFETY: LAYOUT_CHECK_SCRIPT returns the array of keys it builds.
        const found = (await page.evaluate(LAYOUT_CHECK_SCRIPT)) as string[];
        layout.push(...found.map((key) => `${viewport.width}|${key}`));
      } finally {
        await context.close();
      }
    }
    return { images, layout };
  } catch (error) {
    if (signal?.aborted) throw new Error('Design capture infrastructure: interrupted');
    throw new Error(
      `Design capture infrastructure: mock-up render failed (${String(error instanceof Error ? error.message : error).split('\n')[0]})`,
    );
  } finally {
    signal?.removeEventListener('abort', cancel);
    await browser?.close();
  }
}

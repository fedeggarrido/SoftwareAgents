import { chromium } from '@playwright/test';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { expect, it } from 'vitest';

import { renderMockupInHost } from '../src/designMockup.js';

const hasChromium = fs.existsSync(chromium.executablePath());

it.skipIf(!hasChromium)(
  'photographs a mock-up offline and measures its layout (SA-184)',
  async () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'pxl-mockup-'));
    const row = (label: string) =>
      `<li style="display:flex;justify-content:space-between"><b>Aviso</b><button>${label}</button></li>`;
    const evidence = await renderMockupInHost({
      html: `<div role="dialog"><ul>${row('Ver ejecutores')}${row('Ver tarea')}</ul></div>`,
      directory,
    });
    expect(evidence.images.map((image) => path.basename(image))).toEqual([
      'mockup-1440.png',
      'mockup-390.png',
    ]);
    expect(evidence.images.every((image) => fs.statSync(image).size > 0)).toBe(true);
    expect(evidence.layout).toEqual(['1440|ragged-actions|ul|2', '390|ragged-actions|ul|2']);
  },
  60_000,
);

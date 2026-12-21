import { type Browser, chromium } from '@playwright/test';
import { afterAll, beforeAll, expect, it } from 'vitest';

import { LAYOUT_CHECK_SCRIPT } from '../src/designLayoutChecks.js';

let browser: Browser | undefined;
beforeAll(async () => {
  browser = await chromium.launch({ headless: true }).catch(() => undefined);
});
afterAll(() => browser?.close());

const row = (action: string) =>
  `<li style="display:flex;justify-content:space-between"><b>Aviso</b><button>${action}</button></li>`;
const cases: [string, string, string[]][] = [
  [
    'buttons of different widths down a list',
    `<ul>${row('Ver ejecutores')}${row('Ver tarea')}</ul>`,
    ['ragged-actions|ul|2'],
  ],
  [
    'rows that are the button',
    '<ul><li><button style="width:100%">Aviso uno</button></li><li><button style="width:100%">Otro</button></li></ul>',
    [],
  ],
  [
    'loose buttons that wrap',
    '<nav style="width:220px"><button>Ver funcionalidades</button><button>Ver trabajo pendiente</button><button>Ver</button></nav>',
    ['wrapped-buttons|nav|3'],
  ],
  [
    'a heading above rows of different buttons',
    `<section><h3>Te necesita</h3>${row('Ver ejecutores')}${row('Ver tarea')}</section>`.replace(
      /li/g,
      'div',
    ),
    ['ragged-actions|section|2'],
  ],
  [
    'one line of buttons with different heights',
    '<nav style="display:flex;align-items:center"><button>Uno</button><button style="height:60px">Dos largo</button><button>Tres</button></nav>',
    [],
  ],
  [
    'a wall of text split by inline marks',
    `<p>${'palabra '.repeat(20)}<strong>${'palabra '.repeat(20)}</strong></p>`,
    ['text-block|p|palabra palabra palabra palabra palabra '],
  ],
  [
    'a wall of text',
    `<p>${'palabra '.repeat(40)}</p>`,
    ['text-block|p|palabra palabra palabra palabra palabra '],
  ],
  [
    'an icon among the rows',
    '<p><svg width="10" height="10"><rect width="10" height="10"/></svg> Aviso</p>',
    [],
  ],
  [
    'long text behind a fold',
    `<details><summary>Más</summary><p>${'palabra '.repeat(40)}</p></details>`,
    [],
  ],
];
it.for(cases)('judges %s', async ([, body, expected], context) => {
  if (!browser) return context.skip(true, 'Playwright Chromium unavailable');
  const page = await browser.newPage();
  await page.setContent(`<div role="dialog" style="width:600px">${body}</div>`);
  expect(await page.evaluate(LAYOUT_CHECK_SCRIPT)).toEqual(expected);
  await page.close();
});

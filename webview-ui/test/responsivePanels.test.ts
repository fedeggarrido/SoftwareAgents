import { readFileSync } from 'node:fs';
import path from 'node:path';

import type { Page } from '@playwright/test';
import { chromium } from '@playwright/test';
import { build as bundle } from 'esbuild';
import { build } from 'vite';
import { expect, it } from 'vitest';

import {
  PANEL_WINDOW_DEFAULT_WIDTH_PX,
  PANEL_WINDOW_MIN_HEIGHT_PX,
  PANEL_WINDOW_MIN_WIDTH_PX,
  PANEL_WINDOW_MOVE_STEP_PX,
  PANEL_WINDOW_RESIZE_STEP_PX,
  PANEL_WINDOW_STORAGE_KEY,
} from '../src/constants.js';
import viteConfig from '../vite.config.ts';
import { executorSnapshot } from './fixtures/executorState.js';
type MatchableElement = { matches(selector: string): boolean };
type MeasurableElement = { scrollWidth: number; clientWidth: number };
const isOutsidePanelWindow = (element: unknown) =>
  (element as { closest(selector: string): unknown }).closest('[data-testid="panel-window"]') ===
  null;
const isFocusedElement = (element: unknown) => (element as MatchableElement).matches(':focus');
const fitsHorizontally = (element: unknown) =>
  (element as MeasurableElement).scrollWidth <= (element as MeasurableElement).clientWidth;

async function expectModalFocus(page: Page, name: string) {
  // Wait a frame so deferred cleanup restores have had an opportunity to run.
  expect(
    await page.evaluate(`new Promise(resolve => requestAnimationFrame(() => {
    const dialog = [...document.querySelectorAll('[role="dialog"]')].find(el =>
      el.textContent.includes(${JSON.stringify(name)}));
    resolve(!!dialog?.contains(document.activeElement));
  }))`),
  ).toBe(true);
  for (const key of ['Tab', 'Shift+Tab', 'Tab']) {
    await page.keyboard.press(key);
    expect(await page.evaluate('!!document.activeElement?.closest(\'[role="dialog"]\')')).toBe(
      true,
    );
  }
}

async function expectControlsClear(page: Page) {
  await expect
    .poll(async () => {
      const panel = (await page.getByTestId('panel-window').boundingBox())!;
      const controls = await Promise.all(
        [
          page.getByTestId('company-hud'),
          page.locator('.office-notices'),
          page.getByTestId('zoom-controls'),
          page.locator('.bottom-toolbar'),
        ].map((control) => control.boundingBox()),
      );
      return controls.every(
        (control) =>
          !control ||
          panel.x + panel.width <= control.x ||
          control.x + control.width <= panel.x ||
          panel.y + panel.height <= control.y ||
          control.y + control.height <= panel.y,
      );
    })
    .toBe(true);
  const title = (await page.locator('.panel-window-title').boundingBox())!;
  const viewport = page.viewportSize()!;
  expect(title.y).toBeGreaterThanOrEqual(0);
  expect(title.y + title.height).toBeLessThanOrEqual(viewport.height);
}

async function expectAccessHelpClear(page: Page) {
  await expect
    .poll(async () => {
      const help = (await page.locator('#office-mode-explanation').boundingBox())!;
      const hud = (await page.getByTestId('company-hud').boundingBox())!;
      const clear =
        help.x >= hud.x + hud.width || help.x + help.width <= hud.x || help.y >= hud.y + hud.height;
      return clear && help.y + help.height <= page.viewportSize()!.height;
    })
    .toBe(true);
  const help = page.locator('#office-mode-explanation');
  expect(await help.textContent()).toContain(
    'Puedes consultar la oficina. Para hacer cambios necesitas acceso de operador.',
  );
  expect(await help.textContent()).toContain(
    'Detalles: Para tener acceso de operador, abre la oficina desde el enlace de un solo uso que muestra la terminal o con pixel-agents open.',
  );
  const box = (await help.boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(page.viewportSize()!.width);
}

/** The dock is the only panel navigation: the window shows one labelled region. */
function activePanel(page: Page, name: string) {
  return page
    .locator('#office-panel-content')
    .filter({ has: page.getByRole('region', { name, exact: true }) });
}

/** Panels open from the dock (or its «Más» sheet on mobile); meetings from the HUD. */
async function openPanel(page: Page, name: string) {
  if (name === 'Decisiones') {
    // Decisions live behind the owner inbox (SA-132).
    await openPanel(page, 'Te necesita');
    await page.getByRole('button', { name: 'Ver todas las decisiones', exact: true }).click();
    return;
  }
  if (name === 'Reuniones') {
    await page
      .getByTestId('company-hud')
      .getByRole('button', { name: /Reuniones/ })
      .click();
    return;
  }
  const dock = page.getByRole('navigation', { name: 'Controles de la oficina' });
  const direct = dock.getByRole('button', { name, exact: true });
  if (await direct.count()) await direct.click();
  else {
    await dock.getByRole('button', { name: 'Más', exact: true }).click();
    await page
      .getByRole('dialog', { name: 'Más opciones', exact: true })
      .getByRole('button', { name, exact: true })
      .click();
  }
  await activePanel(page, name).waitFor();
}

async function expectWindowOwnsHeading(page: Page, name: string) {
  const panel = activePanel(page, name);
  expect(await panel.count()).toBe(1);
  expect(await page.getByRole('tab').count()).toBe(0);
  expect(await panel.locator('h2').count()).toBe(0);
  expect(await panel.getByRole('button', { name: /cerrar|✕/i }).count()).toBe(0);
  expect(await page.getByRole('button', { name: 'Cerrar ventana', exact: true }).count()).toBe(1);
}

const board = {
  type: 'boardState',
  mode: 'project',
  project: 'Design demo with a very long project title',
  projectId: 'demo',
  items: [],
  recent: [],
  decisions: [],
  waiting: [],
  gate: [],
  sources: { board: true, workStore: true },
  summary: { total: 123, byPhase: { DONE: 12 }, byEpic: {} },
};

async function boot(page: Page, sequence = 1) {
  await page.waitForFunction('window.officeSubscribed === true');
  const messages = [
    { type: 'layoutLoaded', layout: null },
    board,
    { type: 'officeAccess', privileged: false, reason: 'token_required' },
    {
      type: 'executorState',
      projectId: 'demo',
      revision: 'r',
      sequence,
      observedAt: 1,
      canManage: false,
      configurationStatus: 'ready',
      executors: [],
    },
  ];
  await page.evaluate(
    `for (const message of ${JSON.stringify(messages)}) window.postMessage(message, '*');`,
  );
  await page.getByRole('button', { name: 'Trabajo pendiente', exact: true }).waitFor();
  await page.evaluate('document.fonts.ready');
}

async function expectCriticalBlockers(page: Page) {
  const hud = page.getByTestId('company-hud');
  const banner = hud.getByTestId('critical-blocker');
  const toggle = hud.locator('button[aria-expanded]');
  const disabled = executorSnapshot();
  const quota = { status: 'unknown', usedPercent: null, resetsAt: null, observedAt: null };
  const capacityBoard = {
    ...board,
    quota: {
      claude: { ...quota, provider: 'claude' },
      codex: { ...quota, provider: 'codex' },
    },
  };
  // Full board, capacity-only board, and runtime-only Project must share the policy.
  for (const hudBoard of [
    capacityBoard,
    { ...capacityBoard, sources: { board: false, workStore: false } },
    null,
  ]) {
    await page.evaluate(`window.setHudBoard(${JSON.stringify(hudBoard)});
      window.postMessage(${JSON.stringify(disabled)}, '*');`);
    await banner.waitFor();
    expect(await toggle.getAttribute('aria-expanded')).toBe('false');
    expect(await banner.getByRole('status').textContent()).toContain(
      'Todos los ejecutores están desactivados.',
    );
    expect(await banner.locator('svg').count()).toBe(1);
    expect(await hud.getByTestId('executor-panel').count()).toBe(0);
    const action = banner.getByRole('button', { name: 'Ver ejecutores', exact: true });
    const box = (await action.boundingBox())!;
    expect(box.height).toBeGreaterThanOrEqual(44);
    expect(box.width).toBeGreaterThanOrEqual(44);
    const dock = (await page.locator('.bottom-toolbar').boundingBox())!;
    expect(box.y + box.height).toBeLessThanOrEqual(dock.y);
    await action.click();
    await hud.getByTestId('executor-panel').waitFor();
    expect(await toggle.getAttribute('aria-expanded')).toBe('true');
    expect(await hud.locator('.hud-executors').evaluate(isFocusedElement)).toBe(true);
    expect(await hud.getByRole('switch').count()).toBe(2);
    if (hudBoard) {
      expect(await hud.textContent()).toContain('Capacidad estimada · sin datos fiables todavía');
      const described = await hud.getByRole('switch').first().getAttribute('aria-describedby');
      expect(await hud.locator(`[id="${described}"]`).textContent()).toContain('cuota');
      expect(await hud.textContent()).not.toMatch(/estimated|unknown|Fuente:|Confianza:|Reset/);
    }
    expect(await action.isVisible()).toBe(true);
    await toggle.click();
    expect(await hud.getByTestId('executor-panel').count()).toBe(0);

    const enabled = executorSnapshot({
      executors: disabled.executors.map((executor, index) => ({
        ...executor,
        enabled: index === 0,
      })),
    });
    await page.evaluate(`window.postMessage(${JSON.stringify(enabled)}, '*')`);
    await banner.waitFor({ state: 'detached' });
  }
  await boot(page);
}

it('uses one movable office window at 390/1024/1440px, with modal-first Escape and viewer persistence', async (context) => {
  let browser;
  try {
    browser = await chromium.launch({ headless: true });
  } catch {
    context.skip(true, 'Playwright Chromium unavailable in sandbox');
    return;
  }
  try {
    const result = await build({
      ...viteConfig,
      configFile: false,
      cacheDir: path.resolve('../.vitest-tmp/responsive-vite'),
      logLevel: 'silent',
      build: { write: false },
    });
    const css = (Array.isArray(result) ? result : [result])
      .flatMap((output) => ('output' in output ? output.output : []))
      .filter((entry) => entry.type === 'asset' && entry.fileName.endsWith('.css'))
      .map((entry) => (entry.type === 'asset' ? String(entry.source) : ''))
      .join('\n');
    // Bundle App itself. Only the server transport is substituted.
    // TSX stays outside tsconfig.node and operator profiles stay isolated.
    const bundled = await bundle({
      stdin: {
        resolveDir: path.resolve('src'),
        loader: 'tsx',
        contents: `
          import { StrictMode } from 'react';
          import { flushSync } from 'react-dom';
          import { createRoot } from 'react-dom/client';
          import App from './App';
          import { UI_LAYERS } from './constants';
          import { initialiseTextSize } from './hooks/useTextSize';
          import { setConnectionStatus } from './office/connectionStatus';
          import { setBoardState } from './office/boardStore';
          window.setHudBoard = setBoardState;
          for (const [key, value] of Object.entries(UI_LAYERS)) document.documentElement.style.setProperty('--z-' + key, String(value));
          initialiseTextSize();
          window.updateConnectionCopy = state => setConnectionStatus({ state, cause: 'unavailable', attempt: 2, retryAt: Date.now() + 4000 });
          import { NewIdeaDialog } from './components/NewIdeaDialog';
          import { FeaturePlanDialog } from './components/FeaturePlanDialog';
          let root;
          window.mountOffice = () => {
            root?.unmount();
            window.officeSubscribed = false;
            root = createRoot(document.getElementById('root'));
            root.render(<StrictMode><App /></StrictMode>);
          };
          window.mountOffice();
          window.showFocusProbe = kind => flushSync(() => root.render(<StrictMode>{
            kind === 'idea' ? <NewIdeaDialog onClose={() => {}} /> :
            <FeaturePlanDialog projectId="demo" featureKey="FEAT-001" onClose={() => {}} />
          }</StrictMode>));
          const renderStack = idea => root.render(<StrictMode>
            <FeaturePlanDialog projectId="demo" featureKey="FEAT-001" onClose={() => {}} />
            {idea && <NewIdeaDialog onClose={() => {}} />}
          </StrictMode>);
          window.showStackedFocusProbe = () => flushSync(() => renderStack(true));
          window.closeStackedFocusProbe = () => {
            flushSync(() => renderStack(false));
            document.querySelector('[role="dialog"] button').focus();
          };
        `,
      },
      define: { 'import.meta.env.DEV': 'false' },
      plugins: [
        {
          name: 'isolated-office-transport',
          setup(build) {
            build.onLoad({ filter: /[\\/]transport[\\/]index\.ts$/ }, () => ({
              loader: 'js',
              contents: `
              export async function copyOperatorToken() {}
              const listeners = new Set();
              window.setOfficeConnection = state => {
                transport.state = state;
                window.updateConnectionCopy(state);
                for (const listener of listeners) listener(state);
              };
              export const transport = {
                state: 'connected', ready: Promise.resolve(),
                onStateChange(listener) { listeners.add(listener); return () => listeners.delete(listener); }, dispose() {},
                reconnect() { window.manualRetries = (window.manualRetries ?? 0) + 1; },
                onMessage(handler) {
                  const listener = event => handler(event.data);
                  window.addEventListener('message', listener);
                  window.officeSubscribed = true;
                  return () => window.removeEventListener('message', listener);
                },
                send(message) {
                  if (message.type === 'companyDecision') (window.decisionSends ??= []).push(message);
                  if (message.type === 'requestFeatures') queueMicrotask(() => window.postMessage({
                    type: 'featuresSnapshot', projectId: message.projectId, requestId: message.requestId,
                    status: 'ok', reason: null, features: [{ key: 'FEAT-001', title: 'A feature',
                      state: 'in_design', rawStatus: null, progress: null, currentTask: null,
                      gates: [], integration: null, lastActivityAt: null,
                      cost: { executions: 0, costKnown: 0, costUsd: null, costPerDoneTaskUsd: null, cacheHitRate: null } }]
                  }, '*'));
                }
              };
            `,
            }));
          },
        },
      ],
      bundle: true,
      write: false,
      platform: 'browser',
      format: 'iife',
      jsx: 'automatic',
    });
    const script = `window.__PIXEL_AGENTS_E2E = true;\n${bundled.outputFiles[0].text}`;
    const font = readFileSync('public/fonts/FSPixelSansUnicode-Regular.ttf').toString('base64');
    const html = `<style>${css}\n@font-face { font-family: 'FS Pixel Sans'; src: url(data:font/ttf;base64,${font}); }</style><div id="root"></div>`;

    for (const width of [390, 1024, 1440]) {
      const page = await browser.newPage({
        viewport: { width, height: 844 },
        hasTouch: width === 390,
      });
      // A synthetic origin enables localStorage. All network requests are intercepted.
      await page.route('**/*', (route) =>
        route.request().isNavigationRequest()
          ? route.fulfill({ contentType: 'text/html', body: html })
          : route.abort(),
      );
      await page.goto('http://office-window.test/');
      await page.addScriptTag({ content: script });
      await boot(page);
      const decisionBoard = {
        ...board,
        decisions: [
          {
            id: 'review',
            question: '¿Esperar?',
            status: 'open',
            urgency: 'critical',
            options: ['Esperar', 'Continuar'],
          },
        ],
      };
      const publishDecision = async (status = 'open') => {
        await page.evaluate(
          `window.setHudBoard(${JSON.stringify({ ...decisionBoard, decisions: [{ ...decisionBoard.decisions[0], status }] })})`,
        );
      };
      await publishDecision();
      await openPanel(page, 'Decisiones');
      const decisionPanel = page.getByTestId('decisions-panel');
      const choose = decisionPanel.getByRole('button', { name: 'Esperar', exact: true });
      await choose.dblclick();
      expect(
        await decisionPanel.getByRole('button', { name: 'Confirmar', exact: true }).count(),
      ).toBe(1);
      expect(await page.evaluate('(window.decisionSends ?? []).length')).toBe(0);
      await page.keyboard.press('Escape');
      expect(await decisionPanel.count()).toBe(0);
      expect(await page.evaluate('(window.decisionSends ?? []).length')).toBe(0);
      await openPanel(page, 'Decisiones');
      await choose.click();
      await page.evaluate("window.setOfficeConnection('reconnecting')");
      await page.evaluate("window.setOfficeConnection('connected')");
      await publishDecision();
      expect(
        await decisionPanel.getByRole('button', { name: 'Confirmar', exact: true }).count(),
      ).toBe(0);
      await decisionPanel.getByRole('button', { name: 'Volver a las decisiones' }).click();
      await choose.click();
      await publishDecision('expired');
      await decisionPanel.getByRole('status').filter({ hasText: 'No se ha enviado' }).waitFor();
      expect(
        await decisionPanel.getByRole('button', { name: 'Confirmar', exact: true }).count(),
      ).toBe(0);
      await decisionPanel.getByRole('button', { name: 'Volver a las decisiones' }).click();
      await publishDecision();
      await choose.click();
      const confirmButton = decisionPanel.getByRole('button', { name: 'Confirmar', exact: true });
      expect(await confirmButton.isEnabled()).toBe(false);
      await expect.poll(() => confirmButton.isEnabled()).toBe(true);
      // Dispatch two confirmations in the same turn, before React can replace the button.
      await page.evaluate(`(() => {
        const button = [...document.querySelectorAll('[data-testid="decisions-panel"] button')].find(button => button.textContent === 'Confirmar');
        button.click(); button.click();
      })()`);
      expect(await page.evaluate('window.decisionSends.length')).toBe(1);
      expect(await decisionPanel.getByRole('status').textContent()).toContain(
        'No consta que se haya aplicado',
      );
      await decisionPanel.getByRole('button', { name: 'Volver a las decisiones' }).click();
      await choose.click();
      await decisionPanel.getByRole('button', { name: 'Confirmar', exact: true }).click();
      await page.evaluate(
        "window.postMessage({ type: 'companyNotice', text: 'Respuesta rechazada' }, '*')",
      );
      await expect.poll(() => choose.isEnabled()).toBe(true);
      expect(await page.evaluate('window.decisionSends.length')).toBe(2);
      await choose.click();
      await decisionPanel.getByRole('button', { name: 'Confirmar', exact: true }).click();
      await page.evaluate("window.setOfficeConnection('reconnecting')");
      await page.evaluate("window.setOfficeConnection('connected')");
      await publishDecision();
      await expect.poll(() => choose.isEnabled()).toBe(true);
      expect(await page.evaluate('window.decisionSends.length')).toBe(3);
      await page.keyboard.press('Escape');
      for (const name of ['Ajustes', 'Nueva idea']) {
        if (name === 'Ajustes' && width === 390)
          await page.getByRole('button', { name: 'Más', exact: true }).click();
        await page.getByRole('button', { name, exact: true }).click();
        const dialog = page.getByRole('dialog');
        await dialog.waitFor();
        const urgent = page.locator('.dock-urgent-notice');
        expect(await urgent.isVisible()).toBe(true);
        expect(await urgent.getAttribute('role')).toBe('status');
        expect(
          await page.evaluate(
            'Number(getComputedStyle(document.querySelector(".dock-urgent-notice")).zIndex)',
          ),
        ).toBeGreaterThanOrEqual(
          await page.evaluate(
            'Number(getComputedStyle(document.querySelector("[role=dialog]")).zIndex)',
          ),
        );
        expect(await urgent.locator('.status-chip svg').count()).toBe(1);
        expect(
          await page.evaluate(
            'getComputedStyle(document.querySelector(".dock-urgent-notice")).pointerEvents',
          ),
        ).toBe('none');
        const alertBox = (await urgent.boundingBox())!;
        const dialogBox = (await dialog.boundingBox())!;
        expect(alertBox.y).toBeGreaterThanOrEqual(dialogBox.y + dialogBox.height);
        expect(alertBox.x).toBeGreaterThanOrEqual(0);
        expect(alertBox.x + alertBox.width).toBeLessThanOrEqual(width);
        await page.keyboard.press('Escape');
      }
      const closeWindow = page.getByRole('button', { name: 'Cerrar ventana', exact: true });
      if (await closeWindow.isVisible()) await closeWindow.click();
      await page.evaluate(`window.setHudBoard(${JSON.stringify(board)})`);
      await expectCriticalBlockers(page);
      // A real disconnect has exactly one notice, above the HUD in normal flow.
      await page.evaluate("window.setOfficeConnection('reconnecting')");
      const notice = page.getByTestId('connection-notice');
      await notice.waitFor();
      expect(await notice.count()).toBe(1);
      expect(await page.locator('.office-connection-help').count()).toBe(1);
      expect(await notice.textContent()).toMatch(
        /^Sin conexión · intento \d+ sin respuesta · reintentando en \d+ s/,
      );
      expect(await notice.locator('details').getAttribute('open')).toBeNull();
      const noticeBox = (await notice.boundingBox())!;
      const hudBox = (await page.getByTestId('company-hud').boundingBox())!;
      expect(hudBox.y).toBeGreaterThanOrEqual(noticeBox.y + noticeBox.height);
      await notice.getByRole('button', { name: 'Reintentar ahora', exact: true }).click();
      expect(await page.evaluate('window.manualRetries')).toBe(1);
      await notice.getByRole('button', { name: 'Minimizar aviso de conexión' }).click();
      expect(await page.locator('.office-connection-help').count()).toBe(0);
      const expand = notice.getByRole('button', { name: 'Mostrar aviso de conexión' });
      await expand.waitFor();
      await page
        .locator('canvas')
        .first()
        .click({ position: { x: 1, y: 200 } });
      await expand.click();
      expect(await page.locator('.office-connection-help').count()).toBe(1);
      await page.evaluate("window.setOfficeConnection('connected')");
      expect(await notice.count()).toBe(0);
      // The server answers the reconnect handshake with a fresh (newer) executor snapshot.
      await boot(page, 2);
      const dock = page.getByRole('navigation', { name: 'Controles de la oficina' });
      expect(await dock.locator('.dock-primary').count()).toBe(1);
      expect(await dock.evaluate(fitsHorizontally)).toBe(true);
      if (width === 390) {
        expect(await dock.getByRole('button').allTextContents()).toEqual([
          'Idea',
          'Trabajo',
          'Te necesita',
          'Más',
        ]);
        const more = dock.getByRole('button', { name: 'Más', exact: true });
        await more.click();
        const sheet = page.getByRole('dialog', { name: 'Más opciones', exact: true });
        await sheet.waitFor();
        for (const name of [
          'Funcionalidades',
          'Auditoría',
          'Editar diseño de la oficina',
          'Ajustes',
        ]) {
          const action = sheet.getByRole('button', { name, exact: true });
          const box = (await action.boundingBox())!;
          expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
        }
        await page.keyboard.press('Escape');
        expect(await sheet.count()).toBe(0);
        expect(await more.evaluate(isFocusedElement)).toBe(true);
        await more.click();
        await sheet.getByRole('button', { name: 'Funcionalidades', exact: true }).click();
        await activePanel(page, 'Funcionalidades').waitFor();
        expect(await sheet.count()).toBe(0);
        await more.click();
        await sheet.getByRole('button', { name: 'Auditoría', exact: true }).click();
        await activePanel(page, 'Auditoría').waitFor();
        await page.keyboard.press('Escape');
        await more.click();
        await sheet
          .getByRole('button', { name: 'Editar diseño de la oficina', exact: true })
          .click();
        // Exit, settings and the always-present Deshacer, Rehacer, Guardar, Restablecer.
        expect(await dock.getByRole('button').count()).toBe(7);
        expect(await dock.evaluate(fitsHorizontally)).toBe(true);
        const dockBox = (await dock.boundingBox())!;
        expect(dockBox.x).toBeGreaterThanOrEqual(0);
        expect(dockBox.x + dockBox.width).toBeLessThanOrEqual(width);
        for (const button of await dock.getByRole('button').all()) {
          const box = (await button.boundingBox())!;
          expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
          expect(box.x).toBeGreaterThanOrEqual(dockBox.x);
          expect(box.x + box.width).toBeLessThanOrEqual(dockBox.x + dockBox.width);
        }
        const editor = (await page.locator('.editor-toolbar').boundingBox())!;
        expect(editor.y + editor.height).toBeLessThan((await dock.boundingBox())!.y);
        await dock.getByRole('button', { name: 'Ajustes', exact: true }).click();
        const settings = page.getByRole('dialog', { name: 'Ajustes', exact: true });
        await settings.waitFor();
        await settings.getByRole('button', { name: 'Grande', exact: true }).click();
        expect(await page.evaluate('document.documentElement.dataset.textSize')).toBe('large');
        expect(await page.evaluate('localStorage.getItem("pixel-agents.text-size.v1")')).toBe(
          'large',
        );
        await settings.locator('.setting-help').first().waitFor();
        expect(
          await page.evaluate(
            'getComputedStyle(document.querySelector("[role=dialog] .setting-help")).fontSize',
          ),
        ).toBe('16px');
        await settings.getByRole('button', { name: 'Normal', exact: true }).click();
        await page.keyboard.press('Escape');
        await dock.getByRole('button', { name: 'Salir de la edición', exact: true }).click();
        await more.click();
        await page
          .locator('canvas')
          .first()
          .click({ position: { x: 1, y: 1 } });
        expect(await sheet.count()).toBe(0);
        await more.click();
        await page.setViewportSize({ width: 768, height: 844 });
        await sheet.waitFor({ state: 'detached' });
        expect(await dock.getByRole('group', { name: 'Paneles' }).getByRole('button').count()).toBe(
          5,
        );
        await page.setViewportSize({ width, height: 844 });
      } else {
        expect(
          await dock.getByRole('group', { name: 'Paneles' }).getByRole('button').allTextContents(),
        ).toEqual(['Trabajo pendiente', 'Te necesita', 'Proyecto', 'Funcionalidades', 'Auditoría']);
        for (const button of await dock.getByRole('button').all()) {
          expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(44);
        }
      }
      await page.locator('.office-mode-indicator button[aria-controls]').click();
      await expectAccessHelpClear(page);
      await page.keyboard.press('Escape');
      const windowPanel = page.locator('[data-testid="panel-window"]:visible');
      const backlog = page.getByRole('button', { name: 'Trabajo pendiente', exact: true });
      const canvas = page.locator('canvas').first();
      const officeBox = await canvas.boundingBox();
      expect(await backlog.count()).toBe(1);
      await backlog.click();
      await windowPanel.waitFor();
      const panelBox = (await windowPanel.boundingBox())!;
      expect(await canvas.boundingBox()).toEqual(officeBox);
      expect(await activePanel(page, 'Trabajo pendiente').count()).toBe(1);
      expect(await page.getByTestId('backlog-panel').count()).toBe(1);
      if (width === 390) {
        expect(panelBox.x).toBe(0);
        expect(panelBox.width).toBe(390);
        expect(panelBox.height).toBeLessThan(
          (await page.locator('.bottom-toolbar').boundingBox())!.y,
        );
        expect(await page.locator('.panel-window-resize').count()).toBe(0);
        await page.locator('.panel-window-title').focus();
        await page.keyboard.press('ArrowRight');
        await page.keyboard.press('Shift+ArrowDown');
        expect(await windowPanel.boundingBox()).toEqual(panelBox);
        await page.keyboard.press('Escape');
        expect(await backlog.evaluate(isFocusedElement)).toBe(true);
        const buttons = page.locator('.bottom-toolbar button');
        await buttons.first().focus();
        for (const button of await buttons.all()) {
          const box = (await button.boundingBox())!;
          expect(box.x).toBeGreaterThanOrEqual(0);
          expect(box.x + box.width).toBeLessThanOrEqual(width);
          expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
          expect(await button.evaluate(isFocusedElement)).toBe(true);
          await page.keyboard.press('Tab');
        }
        await backlog.tap();
      } else {
        const hud = (await page.getByTestId('company-hud').boundingBox())!;
        const zoom = (await page.getByTestId('zoom-controls').boundingBox())!;
        expect(hud.x).toBeGreaterThan(zoom.x + zoom.width);
        for (const locator of [
          page.getByTestId('zoom-controls'),
          page.getByTestId('company-hud'),
          page.locator('.office-mode-indicator'),
          page.locator('.bottom-toolbar'),
        ]) {
          const control = (await locator.boundingBox())!;
          expect(
            panelBox.x + panelBox.width <= control.x ||
              control.x + control.width <= panelBox.x ||
              panelBox.y + panelBox.height <= control.y ||
              control.y + control.height <= panelBox.y,
          ).toBe(true);
        }
        await page.getByRole('button', { name: 'Auditoría', exact: true }).click();
        expect(await windowPanel.count()).toBe(1);
        expect(await page.getByTestId('panel-window').count()).toBe(1);
        expect(await page.getByTestId('backlog-panel').count()).toBe(0);
        expect(await page.getByTestId('audit-panel').count()).toBe(1);
        await page.getByRole('button', { name: 'Auditoría', exact: true }).click();
        expect(await windowPanel.count()).toBe(0);
        await backlog.click();

        // Existing geometry must follow both expanding controls and viewport changes.
        await page.getByTestId('company-hud').locator('button[aria-expanded]').first().click();
        await page.locator('.office-mode-indicator button[aria-controls]').click();
        await page.locator('#office-mode-explanation').waitFor();
        await expectAccessHelpClear(page);
        await expectControlsClear(page);
        await page.setViewportSize({ width: width === 1024 ? 1440 : 1024, height: 844 });
        await expectAccessHelpClear(page);
        await expectControlsClear(page);
        await page.setViewportSize({ width, height: 844 });
        await expectAccessHelpClear(page);
        await expectControlsClear(page);
        await page.locator('.office-mode-indicator button[aria-controls]').click();
        await page.getByTestId('company-hud').locator('button[aria-expanded]').first().click();
        await page.getByRole('button', { name: 'Restablecer posición', exact: true }).click();
      }
      expect(await page.getByTestId('company-hud').locator('.ui-counter').textContent()).toBe(
        '12 de 123 hechas',
      );
      expect(
        await page.evaluate(
          "getComputedStyle(document.querySelector('.ui-counter')).fontVariantNumeric",
        ),
      ).toContain('slashed-zero');
      for (const name of ['Auditoría', 'Funcionalidades', 'Te necesita', 'Trabajo pendiente']) {
        await openPanel(page, name);
        expect(await windowPanel.count()).toBe(1);
        expect(await activePanel(page, name).count()).toBe(1);
        const labels: Record<string, string> = {
          'Trabajo pendiente': 'Trabajo pendiente',
          'Te necesita': 'Te necesita',
          Funcionalidades: 'Funcionalidades',
          Auditoría: 'Auditoría',
        };
        const pressed = dock.locator('.dock-segment[aria-pressed="true"]');
        expect(await pressed.count()).toBe(
          name === 'Reuniones' || (width === 390 && ['Funcionalidades', 'Auditoría'].includes(name))
            ? 0
            : 1,
        );
        if (await pressed.count())
          expect(await pressed.getAttribute('aria-label')).toBe(labels[name]);
        await expectWindowOwnsHeading(page, name);
        const sections = windowPanel.locator('[data-testid$="-panel"]');
        // Empty meetings keep an informative message in their sole tab.
        expect(await sections.count()).toBe(name === 'Reuniones' ? 0 : 1);
        expect(await canvas.boundingBox()).toEqual(officeBox);
      }
      for (const sources of [{ board: false }, { board: true }]) {
        await page.evaluate(`window.postMessage(${JSON.stringify({ ...board, sources })}, "*")`);
        await page.waitForTimeout(30);
        expect(await backlog.count()).toBe(1);
        expect(await page.getByRole('button', { name: 'Tareas', exact: true }).count()).toBe(0);
      }
      await page.keyboard.press('Escape');
      expect(await windowPanel.count()).toBe(0);
      expect(await backlog.evaluate(isFocusedElement)).toBe(true);
      const meeting = {
        id: 'meeting-1',
        format: 'delphi',
        topic: 'Meeting activity',
        question: 'What next?',
        participants: [],
        status: 'running',
        round: 'borrador',
        lines: [],
      };
      const sendMeeting = async (id: string) => {
        await page.evaluate(
          `window.postMessage(${JSON.stringify({ ...board, meeting: { ...meeting, id } })}, '*')`,
        );
        await page
          .getByTestId('company-hud')
          .getByRole('button', { name: /Reuniones/ })
          .waitFor();
      };
      // A new meeting only announces itself: it never opens the window over other controls.
      await sendMeeting('meeting-1');
      await page
        .getByTestId('company-hud')
        .getByRole('status', { name: 'Nueva actividad' })
        .waitFor();
      expect(await windowPanel.count()).toBe(0);
      await openPanel(page, 'Reuniones');
      await activePanel(page, 'Reuniones').waitFor();
      await expectWindowOwnsHeading(page, 'Reuniones');
      const meetingDetails = page
        .getByTestId('panel-window')
        .getByRole('button', { name: /Ocultar detalles/ });
      await meetingDetails.click();
      expect(
        await page.getByRole('button', { name: /Mostrar detalles/ }).getAttribute('aria-expanded'),
      ).toBe('false');
      await page.getByRole('button', { name: /Mostrar detalles/ }).click();
      await page.getByTestId('meeting-panel').waitFor();
      await page.keyboard.press('Escape');
      await backlog.click();
      await sendMeeting('meeting-2');
      const meetingHud = page.getByTestId('company-hud').getByRole('button', { name: /Reuniones/ });
      await meetingHud.getByRole('status', { name: 'Nueva actividad' }).waitFor();
      expect(await activePanel(page, 'Trabajo pendiente').count()).toBe(1);
      expect(await meetingHud.getByRole('status', { name: 'Nueva actividad' }).isVisible()).toBe(
        true,
      );
      await sendMeeting('meeting-2');
      expect(await meetingHud.getByRole('status').count()).toBe(1);
      // The mobile sheet covers the HUD and dock until dismissed.
      if (width === 390) await page.keyboard.press('Escape');
      await meetingHud.click();
      await activePanel(page, 'Reuniones').waitFor();
      expect(await meetingHud.getByRole('status').count()).toBe(0);
      if (width !== 390) {
        await meetingHud.click();
        expect(await windowPanel.count()).toBe(1);
      }
      await openPanel(page, 'Trabajo pendiente');
      await sendMeeting('meeting-3');
      await meetingHud.getByRole('status').waitFor();
      // On mobile the full-screen window covers the HUD: close it first.
      if (width === 390) await page.keyboard.press('Escape');
      await meetingHud.click();
      expect(await meetingHud.getByRole('status').count()).toBe(0);
      // Both HUD counts remain stable shortcuts to the same named section.
      const decisions = [
        { id: 'd1', status: 'open', question: 'One?', options: [] },
        { id: 'd2', status: 'open', question: 'Two?', options: [] },
      ];
      await page.evaluate(
        `window.postMessage(${JSON.stringify({
          ...board,
          decisions,
          items: [
            {
              id: 'task-pr',
              title: 'Task PR',
              phase: 'REVIEW',
              agentIds: [],
              prRef: 'demo/repo#1',
            },
          ],
        })}, '*')`,
      );
      const decisionHud = page.getByRole('button', {
        name: 'Decisiones, 2 pendientes',
        exact: true,
      });
      if (width === 390) await page.keyboard.press('Escape');
      await decisionHud.click();
      expect(await decisionHud.textContent()).toContain('Decisiones');
      expect(await decisionHud.locator('.ui-counter').textContent()).toBe('· 2');
      await activePanel(page, 'Decisiones').waitFor();
      const badge = dock.getByRole('status', { name: '2 asuntos esperan tu respuesta' });
      expect(await badge.textContent()).toBe('2');
      expect(await badge.locator('svg').count()).toBe(1);
      if (width !== 390) {
        await decisionHud.click();
        expect(await windowPanel.count()).toBe(1);
      }
      // PR observations update the existing Trabajo tooltip without adding a control.
      const work = page.getByRole('button', { name: 'Trabajo pendiente', exact: true });
      expect(await work.getAttribute('title')).toContain('Estado de los cambios en GitHub:');
      expect(await page.getByTestId('dock-pr-status').count()).toBe(0);
      await work.click();
      await activePanel(page, 'Trabajo pendiente').waitFor();
      expect(await work.getAttribute('aria-pressed')).toBe('true');
      await work.click();
      expect(await windowPanel.count()).toBe(0);
      await page.evaluate(`window.postMessage(${JSON.stringify(board)}, '*')`);
      // Selecting a character opens a separate accessible card at every viewport size.
      await canvas.focus();
      await page.evaluate(`
        window.postMessage({ type: 'agentCreated', id: 1, projectId: 'demo' }, '*');
        window.postMessage({ type: 'agentRole', id: 1, label: 'Developer', department: 'Ingeniería',
          characterDetail: { projectId: 'demo', taskKey: 'SA-119', taskTitle: 'long'.repeat(200), worktree: 'path/'.repeat(100) } }, '*');
      `);
      await page.waitForFunction(
        'window.__pixelAgentsTestHooks.getCharacters().some(character => character.id === 1)',
      );
      await page.evaluate('window.__pixelAgentsTestHooks.selectAgent(1)');
      const card = page.getByTestId('character-detail-panel');
      await card.waitFor();
      expect(await page.getByRole('tab', { name: 'Personaje' }).count()).toBe(0);
      expect(await windowPanel.count()).toBe(0);
      expect(await card.getAttribute('role')).toBe('dialog');
      expect(await card.evaluate(fitsHorizontally)).toBe(true);
      const cardBox = (await card.boundingBox())!;
      expect(cardBox.x).toBeGreaterThanOrEqual(0);
      expect(cardBox.y).toBeGreaterThanOrEqual(0);
      expect(cardBox.x + cardBox.width).toBeLessThanOrEqual(width);
      expect(cardBox.y + cardBox.height).toBeLessThanOrEqual(844);
      await card.getByRole('button', { name: 'Cerrar agente', exact: true }).click({ trial: true });
      await page.keyboard.press('Escape');
      await card.waitFor({ state: 'detached' });
      expect(await canvas.evaluate(isFocusedElement)).toBe(true);
      await page.evaluate('window.__pixelAgentsTestHooks.selectAgent(1)');
      await card.waitFor();
      await card.getByRole('button', { name: 'Ver trabajo pendiente', exact: true }).click();
      await activePanel(page, 'Trabajo pendiente').waitFor();
      expect(await card.count()).toBe(0);
      await page.keyboard.press('Escape');
      await page.evaluate('window.__pixelAgentsTestHooks.selectAgent(null)');
      // Let the real projection report deselection before remount/persistence assertions.
      await page.waitForTimeout(50);
      if (width === 390) {
        await backlog.tap();
        await openPanel(page, 'Funcionalidades');
        await page.getByRole('button', { name: 'Ver plan', exact: true }).tap();
        await page.getByRole('dialog', { name: 'Plan de funcionalidad', exact: true }).waitFor();
        await expectModalFocus(page, 'Plan de funcionalidad');
        await page.keyboard.press('Escape');
        expect(await page.getByRole('dialog').count()).toBe(0);
        expect(await windowPanel.count()).toBe(1);
        await page.keyboard.press('Escape');
        expect(await windowPanel.count()).toBe(0);
        await page.close();
        continue;
      }

      // Escape cannot reach the editor while either overlay is present.
      // Open the window first because Layout hides the dock's panel shortcuts.
      await backlog.click();
      await page.getByRole('button', { name: 'Editar diseño de la oficina', exact: true }).click();
      await page.getByRole('button', { name: 'Ajustes', exact: true }).click();
      await page.getByRole('dialog', { name: 'Ajustes', exact: true }).waitFor();
      await page.keyboard.press('Escape');
      expect(await page.getByRole('dialog').count()).toBe(0);
      expect(await windowPanel.count()).toBe(1);
      expect(
        await page.getByRole('button', { name: 'Ajustes', exact: true }).evaluate(isFocusedElement),
      ).toBe(true);
      await page.keyboard.press('Escape');
      expect(await windowPanel.count()).toBe(0);
      // Layout removed the Backlog opener. Focus stays on the connected Settings control.
      expect(
        await page.getByRole('button', { name: 'Ajustes', exact: true }).evaluate(isFocusedElement),
      ).toBe(true);
      expect(
        await page
          .getByRole('button', { name: 'Salir de la edición', exact: true })
          .getAttribute('aria-pressed'),
      ).toBe('true');
      await page.getByRole('button', { name: 'Salir de la edición', exact: true }).click();

      await page.getByRole('button', { name: 'Funcionalidades', exact: true }).click();
      await page.getByRole('button', { name: 'Ver plan', exact: true }).click();
      const plan = page.getByRole('dialog', { name: 'Plan de funcionalidad', exact: true });
      await plan.waitFor();
      await expectModalFocus(page, 'Plan de funcionalidad');
      expect(await plan.evaluate(isOutsidePanelWindow)).toBe(true);
      await page.keyboard.press('Escape');
      expect(await plan.count()).toBe(0);
      expect(await windowPanel.count()).toBe(1);
      expect(
        await page
          .getByRole('button', { name: 'Ver plan', exact: true })
          .evaluate(isFocusedElement),
      ).toBe(true);
      await page.getByRole('button', { name: 'Nueva idea', exact: true }).click();
      await page.getByRole('dialog', { name: 'Nueva idea', exact: true }).waitFor();
      await expectModalFocus(page, 'Nueva idea');
      await page.keyboard.press('Escape');
      expect(await page.getByRole('dialog').count()).toBe(0);
      expect(await windowPanel.count()).toBe(1);

      // Room to move: a window that overlaps the dock is put back above it when reopened.
      await page.setViewportSize({ width: 1440, height: 1100 });
      await page.getByRole('button', { name: 'Restablecer posición', exact: true }).click();
      const title = page.locator('.panel-window-title');
      const before = (await windowPanel.boundingBox())!;
      const titleBox = (await title.boundingBox())!;
      await page.mouse.move(titleBox.x + 30, titleBox.y + 20);
      await page.mouse.down();
      await page.mouse.move(titleBox.x + 78, titleBox.y + 52);
      await page.mouse.up();
      const dragged = (await windowPanel.boundingBox())!;
      expect(dragged.x).toBe(before.x + 48);
      expect(dragged.y).toBe(before.y + 32);
      await title.focus();
      await page.keyboard.press('ArrowRight');
      await page.keyboard.press('Shift+ArrowRight');
      const keyboardBox = (await windowPanel.boundingBox())!;
      expect(keyboardBox.x).toBe(dragged.x + PANEL_WINDOW_MOVE_STEP_PX);
      expect(keyboardBox.width).toBe(dragged.width + PANEL_WINDOW_RESIZE_STEP_PX);
      const corner = (await page.locator('.panel-window-resize-se').boundingBox())!;
      await page.mouse.move(corner.x + 4, corner.y + 4);
      await page.mouse.down();
      await page.mouse.move(corner.x + 28, corner.y + 28);
      await page.mouse.up();
      const resized = await windowPanel.boundingBox();
      expect(resized!.width).toBe(keyboardBox.width + 24);
      expect(resized!.height).toBe(keyboardBox.height + 24);
      await page.waitForFunction(
        (key) => JSON.parse(localStorage.getItem(key) ?? '{}').lastTab === 'features',
        PANEL_WINDOW_STORAGE_KEY,
      );
      const saved = await page.evaluate(
        (key) => JSON.parse(localStorage.getItem(key)!),
        PANEL_WINDOW_STORAGE_KEY,
      );
      expect(saved.rect).toEqual({
        x: resized!.x,
        y: resized!.y,
        width: resized!.width,
        height: resized!.height,
      });
      await page.evaluate('window.mountOffice()');
      await boot(page);
      expect(
        await page.evaluate(
          (key) => JSON.parse(localStorage.getItem(key)!).lastTab,
          PANEL_WINDOW_STORAGE_KEY,
        ),
      ).toBe('features');
      await page.getByRole('button', { name: 'Funcionalidades', exact: true }).click();
      expect(await windowPanel.boundingBox()).toEqual(resized);
      await page.setViewportSize({ width: 600, height: 400 });
      // The clamp follows a ResizeObserver callback, so wait for it instead of racing it.
      await page.waitForFunction(
        "(document.querySelector('.panel-window-title')?.getBoundingClientRect().right ?? Infinity) <= 600",
      );
      const shrunkTitle = (await title.boundingBox())!;
      expect(shrunkTitle.x).toBeGreaterThanOrEqual(0);
      expect(shrunkTitle.x + shrunkTitle.width).toBeLessThanOrEqual(600);
      expect(shrunkTitle.y).toBeGreaterThanOrEqual(0);
      expect(shrunkTitle.y + shrunkTitle.height).toBeLessThanOrEqual(400);
      await page.setViewportSize({ width, height: 844 });
      await page.getByRole('button', { name: 'Restablecer posición', exact: true }).click();
      const reset = (await windowPanel.boundingBox())!;
      expect(reset.x).toBe(panelBox.x);
      expect(reset.width).toBe(panelBox.width);

      // Synthetic pointer events isolate competing pointer IDs in the actual handlers.
      // Pointer capture requires a hardware down, so stub only that browser primitive.
      await title.evaluate((element) => {
        (element as unknown as { setPointerCapture: () => void }).setPointerCapture = () => {};
      });
      const pointer = (pointerId: number, clientX: number, clientY: number) => ({
        pointerId,
        clientX,
        clientY,
        button: 0,
        bubbles: true,
      });
      await title.dispatchEvent('pointerdown', pointer(11, reset.x + 20, reset.y + 20));
      await title.dispatchEvent('pointerdown', pointer(22, reset.x + 30, reset.y + 30));
      await title.dispatchEvent('pointermove', pointer(22, reset.x + 90, reset.y + 90));
      expect(await windowPanel.boundingBox()).toEqual(reset);
      for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) {
        await title.dispatchEvent(event, pointer(22, 0, 0));
      }
      await title.dispatchEvent('pointermove', pointer(11, reset.x + 36, reset.y + 36));
      const moved = (await windowPanel.boundingBox())!;
      expect(moved.x).toBe(reset.x + 16);
      expect(moved.y).toBe(reset.y + 16);
      await title.dispatchEvent('pointerup', pointer(11, 0, 0));
      await title.dispatchEvent('pointermove', pointer(11, reset.x + 80, reset.y + 80));
      expect(await windowPanel.boundingBox()).toEqual(moved);
      await title.dispatchEvent('pointerdown', pointer(33, moved.x + 20, moved.y + 20));
      await title.dispatchEvent('pointercancel', pointer(33, 0, 0));
      await title.dispatchEvent('pointermove', pointer(33, moved.x + 80, moved.y + 80));
      expect(await windowPanel.boundingBox()).toEqual(moved);

      for (const edge of ['w', 'n']) {
        await page.getByRole('button', { name: 'Restablecer posición', exact: true }).click();
        const beforeResize = (await windowPanel.boundingBox())!;
        const handle = page.locator(`.panel-window-resize-${edge}`);
        await handle.evaluate((element) => {
          (element as unknown as { setPointerCapture: () => void }).setPointerCapture = () => {};
        });
        await handle.dispatchEvent('pointerdown', pointer(44, 100, 100));
        await handle.dispatchEvent('pointermove', pointer(44, 2100, 2100));
        await handle.dispatchEvent('pointerup', pointer(44, 2100, 2100));
        const afterResize = (await windowPanel.boundingBox())!;
        expect(afterResize.x + afterResize.width).toBe(beforeResize.x + beforeResize.width);
        expect(afterResize.y + afterResize.height).toBe(beforeResize.y + beforeResize.height);
        expect(edge === 'w' ? afterResize.width : afterResize.height).toBe(
          edge === 'w' ? PANEL_WINDOW_MIN_WIDTH_PX : PANEL_WINDOW_MIN_HEIGHT_PX,
        );
      }
      await page.close();
    }
    for (const storage of ['corrupt', 'unavailable']) {
      const page = await browser.newPage({ viewport: { width: 1024, height: 844 } });
      await page.route('**/*', (route) =>
        route.request().isNavigationRequest()
          ? route.fulfill({ contentType: 'text/html', body: html })
          : route.abort(),
      );
      await page.goto('http://office-window.test/');
      await page.evaluate(
        storage === 'corrupt'
          ? `localStorage.setItem(${JSON.stringify(PANEL_WINDOW_STORAGE_KEY)}, '{broken')`
          : `Object.defineProperty(window, 'localStorage', { get() { throw new Error('storage unavailable'); } })`,
      );
      await page.addScriptTag({ content: script });
      await boot(page);
      await page.getByRole('button', { name: 'Trabajo pendiente', exact: true }).click();
      const box = (await page.locator('[data-testid="panel-window"]:visible').boundingBox())!;
      expect(box.x).toBe(64);
      expect(box.width).toBe(PANEL_WINDOW_DEFAULT_WIDTH_PX);
      await page.locator('.panel-window-title').focus();
      await page.keyboard.press('ArrowRight');
      expect((await page.locator('[data-testid="panel-window"]:visible').boundingBox())!.x).toBe(
        box.x + PANEL_WINDOW_MOVE_STEP_PX,
      );
      await page.keyboard.press('Escape');
      expect(await page.locator('[data-testid="panel-window"]:visible').count()).toBe(0);
      await page.close();
    }

    const focusPage = await browser.newPage();
    await focusPage.route('**/*', (route) =>
      route.request().isNavigationRequest()
        ? route.fulfill({
            contentType: 'text/html',
            body: html + '<button id="probe-opener">Open</button>',
          })
        : route.abort(),
    );
    await focusPage.goto('http://office-window.test/');
    await focusPage.addScriptTag({ content: script });
    await boot(focusPage);
    await focusPage.locator('#probe-opener').focus();
    await focusPage.evaluate("window.showFocusProbe('idea')");
    await expectModalFocus(focusPage, 'Nueva idea');
    // Close one modal and open another in a single commit. Its connected opener
    // must not steal focus back after the new modal's layout effect focuses it.
    await focusPage.evaluate("window.showFocusProbe('plan')");
    await expectModalFocus(focusPage, 'Plan de funcionalidad');
    await focusPage.getByRole('dialog', { name: 'Plan de funcionalidad', exact: true }).focus();
    await focusPage.evaluate('window.showStackedFocusProbe()');
    await expectModalFocus(focusPage, 'Nueva idea');
    await focusPage.evaluate('window.closeStackedFocusProbe()');
    await focusPage.evaluate('new Promise(resolve => requestAnimationFrame(resolve))');
    // The queued restore from Nueva idea must preserve deliberate focus inside
    // the surviving plan, rather than returning to that dialog's root.
    expect(
      await focusPage
        .getByRole('button', { name: 'Cerrar', exact: true })
        .evaluate(isFocusedElement),
    ).toBe(true);
    await expectModalFocus(focusPage, 'Plan de funcionalidad');
    await focusPage.close();
  } finally {
    await browser.close();
  }
}, 120_000);

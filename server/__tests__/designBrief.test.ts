import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { describe, expect, it, vi } from 'vitest';

import type { DesignBrief } from '../../core/src/designBrief.js';
import type { ProjectConfig } from '../../core/src/project.js';
import { validateDesignBrief } from '../src/designBrief.js';
import { draftDesignBrief } from '../src/designBriefDraft.js';
import { runDesignBrief } from '../src/designPipeline.js';
import { DESIGN_MAX_TOKENS } from '../src/designReviewLoop.js';
import type { FeatureRunState, TaskRecord } from '../src/workstore/WorkStore.js';

const MOCKUP =
  '<div role="dialog"><h2>Tareas</h2><ul><li>Revisar <button>Abrir</button></li></ul></div>';
const brief = (mockup = MOCKUP): DesignBrief => ({
  purpose: 'Ver qué tareas esperan una respuesta',
  primaryAction: 'Abrir la tarea',
  screens: [
    {
      id: 'tasks',
      title: 'Tareas',
      regions: [{ name: 'Lista', piece: 'Lista de filas', content: 'Una fila por tarea' }],
      copy: [{ where: 'Vacío', text: 'No hay tareas pendientes.' }],
      states: [{ state: 'vacío', shows: 'Mensaje y acción para crear una' }],
    },
  ],
  rejected: [{ option: 'Tarjetas sueltas', reason: 'Botones desalineados' }],
  mockup,
});

describe('DesignBrief (SA-184)', () => {
  it.for([
    ['<script>alert(1)</script><div role="dialog"></div>', 'no scripts'],
    ['<div role="dialog" onclick="x()"></div>', 'no scripts'],
    ['<div role="dialog"><img src="https://example.com/a.png"></div>', 'remote'],
    ['<style>@import url(x.css)</style><div role="dialog"></div>', 'no scripts'],
    ['<div>sin ventana</div>', 'role="dialog"'],
  ])('refuses an active or unmarked mock-up: %s', ([mockup, message]) => {
    expect(() => validateDesignBrief(JSON.stringify(brief(mockup)))).toThrow(message);
  });

  it('accepts a static mock-up', () => {
    expect(validateDesignBrief(JSON.stringify(brief())).primaryAction).toBe('Abrir la tarea');
  });

  it('asks once more with the measured faults, then keeps what is left', async () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'pxl-brief-'));
    const ask = vi.fn(async () => JSON.stringify(brief()));
    const render = vi.fn(async () => ({ images: ['m.png'], layout: ['1440|ragged-actions|ul|2'] }));
    const drafted = await draftDesignBrief(
      { task: { key: 'T', title: 't', description: 'd' }, tree: 'tree' },
      directory,
      ask,
      render,
    );
    expect(ask).toHaveBeenCalledTimes(2);
    expect(ask.mock.calls[1]).toEqual([
      expect.objectContaining({ operation: 'brief', mockupFaults: ['1440|ragged-actions|ul|2'] }),
    ]);
    expect(drafted.layout).toEqual(['1440|ragged-actions|ul|2']);
    expect(fs.readFileSync(path.join(directory, 'mockup.html'), 'utf8')).toBe(MOCKUP);
  });
});

describe('runDesignBrief (SA-184)', () => {
  const fixture = (declaration: object) => {
    const state = { designReviews: {} } as FeatureRunState;
    const task = { key: 'T1', declaration: JSON.stringify(declaration) } as TaskRecord;
    const config = { repoRoot: 'repo', operator: { orchestrator: {} } } as ProjectConfig;
    return { state, task, config, save: vi.fn(async () => {}), report: vi.fn() };
  };
  const screen = { title: 'Lista', description: 'Ver tareas', changeZones: ['webview-ui/src/'] };

  it('skips tasks without screens', async () => {
    const f = fixture({ title: 'x', description: 'y', changeZones: ['server/src/'] });
    const command = vi.fn();
    await runDesignBrief(f.config, f.state, f.task, f.save, f.report, command);
    expect(command).not.toHaveBeenCalled();
  });

  it('drafts once and keeps the plan for the developer', async () => {
    const f = fixture(screen);
    const drafted = { brief: brief(), mockupImages: ['m.png'], layout: [], evidenceDirectory: 'd' };
    const command: Parameters<typeof runDesignBrief>[5] = vi.fn(
      async (args, _cwd, log, options) => {
        expect(args[0]).toBe('brief');
        expect(options!.pipeline!.briefFor!.task.title).toBe('Lista');
        await options!.pipeline!.onUsage(50);
        log!(JSON.stringify(drafted));
      },
    );
    await runDesignBrief(f.config, f.state, f.task, f.save, f.report, command);
    await runDesignBrief(f.config, f.state, f.task, f.save, f.report, command);
    expect(command).toHaveBeenCalledTimes(1);
    expect(f.state.designReviews!.T1).toMatchObject({ tokens: 50, brief: drafted });
  });

  it('records a failure instead of hiding it, and does not retry', async () => {
    const f = fixture(screen);
    const command = vi.fn(async () => {
      throw new Error('Design token cost limit exhausted');
    });
    await runDesignBrief(f.config, f.state, f.task, f.save, f.report, command);
    await runDesignBrief(f.config, f.state, f.task, f.save, f.report, command);
    expect(command).toHaveBeenCalledTimes(1);
    expect(f.state.designReviews!.T1.briefFailure).toBe('Design token cost limit exhausted');
    expect(f.report).toHaveBeenLastCalledWith(expect.stringContaining('limit exhausted'));
  });

  it('records a crash mid-draft instead of drafting again', async () => {
    const f = fixture(screen);
    f.state.designReviews = { T1: { rounds: 0, tokens: 0, history: [], briefPending: true } };
    const command = vi.fn();
    await runDesignBrief(f.config, f.state, f.task, f.save, f.report, command);
    expect(command).not.toHaveBeenCalled();
    expect(f.state.designReviews.T1).toMatchObject({
      briefFailure: 'Design brief interrupted; no plan was drafted',
      tokens: DESIGN_MAX_TOKENS,
    });
    expect(f.state.designReviews.T1.briefPending).toBeUndefined();
  });
});

import * as fs from 'fs';
import * as path from 'path';

import type { DesignBrief } from '../../core/src/designBrief.js';
import { validateDesignBrief } from './designBrief.js';
import { renderMockup } from './designCapture.js';

/** SA-184: what the designer plans before the Developer writes any code. */
export interface DesignBriefRequest {
  task: { key: string; title: string; description: string };
  /** Built tree whose CLI photographs the mock-up in the isolated capture process. */
  tree: string;
}
export interface DraftedBrief {
  brief: DesignBrief;
  mockupImages: string[];
  /** Composition faults still measured on the final mock-up; empty when it is clean. */
  layout: string[];
}
/** The approved plan a later step builds and reviews against. */
export type ApprovedBrief = Pick<DraftedBrief, 'brief' | 'mockupImages'>;

/** One draft, and one correction if the photographed mock-up breaks the composition rules. */
export const DESIGN_BRIEF_ATTEMPTS = 2;
const BRIEF_INSTRUCTION =
  'Plan this screen before any code exists. Read docs/design/catalogo.md and docs/design/gusto.md, compose only from catalogue pieces, and return DesignBrief with a static HTML+CSS mock-up (no scripts, no remote resources; every window has role="dialog") in real Spanish copy, showing the main state. The runtime photographs it at 1440 and 390 px and measures the same layout rules as the build.';

export async function draftDesignBrief(
  request: DesignBriefRequest,
  directory: string,
  ask: (task: object) => Promise<string>,
  render = renderMockup,
): Promise<DraftedBrief> {
  let mockupFaults: string[] = [];
  for (let attempt = 1; ; attempt++) {
    const brief = validateDesignBrief(
      await ask({
        operation: 'brief',
        instruction: BRIEF_INSTRUCTION,
        designTask: request.task,
        ...(mockupFaults.length ? { mockupFaults } : {}),
      }),
    );
    fs.writeFileSync(path.join(directory, 'mockup.html'), brief.mockup);
    const rendered = await render(request.tree, { html: brief.mockup, directory });
    if (!rendered.layout.length || attempt >= DESIGN_BRIEF_ATTEMPTS)
      return { brief, mockupImages: rendered.images, layout: rendered.layout };
    mockupFaults = rendered.layout;
  }
}

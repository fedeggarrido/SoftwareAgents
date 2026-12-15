import { readdirSync, readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';

import * as schema from '../../core/schemas/agent-spec.schema.json';
import * as marketSchema from '../../core/schemas/market-brief.schema.json';
import type { AgentSpec } from '../../core/src/agentSpec.js';
import { compileSchema, validateSchema } from '../src/schemaValidation.js';

const directory = new URL('../../agents/templates/', import.meta.url);
const validate = compileSchema<AgentSpec>(schema);
const roles = [
  { id: 'requirements-analyst', profile: 'brain_write', outputs: ['FeatureSpec'] },
  { id: 'architect', profile: 'brain_write', outputs: ['TechnicalDesign', 'ADR', 'TaskDAG'] },
  { id: 'developer', profile: 'branch_write', outputs: ['commits', 'tests'] },
  { id: 'integrations', profile: 'branch_write', outputs: ['commits', 'tests'] },
  { id: 'qa-author', profile: 'branch_write', outputs: ['commits', 'tests'] },
  { id: 'reviewer', profile: 'read_only', outputs: ['ReviewReport'] },
  { id: 'qa', profile: 'read_only', outputs: ['TestReport'] },
  { id: 'product-designer', profile: 'read_only', outputs: ['DesignReport'] },
  { id: 'researcher', profile: 'read_only', outputs: ['ResearchReport'] },
  { id: 'web-scout', profile: 'read_only', outputs: ['WebScoutCandidates'] },
  { id: 'tech-lead', profile: 'read_only', outputs: ['StackProposal'] },
  { id: 'market-analyst', profile: 'research_web', outputs: ['MarketBrief'] },
  { id: 'agentless', profile: 'read_only', outputs: ['localization', 'candidate-patches'] },
] as const;

describe('platform AgentSpec templates', () => {
  it('ships exactly the pipeline roles including QA author', () => {
    expect(readdirSync(directory).sort()).toEqual(roles.map(({ id }) => id + '.yaml').sort());
  });

  it.each(roles)(
    'validates $id and preserves its permission boundary',
    ({ id, profile, outputs }) => {
      const value: unknown = parse(readFileSync(new URL(id + '.yaml', directory), 'utf8'));
      const spec = validateSchema(validate, value);
      expect(spec.metadata.id).toBe(id);
      expect(spec.identity.role).toBe(id);
      expect(spec.permissions.profile).toBe(profile);
      expect(spec.outputs).toEqual(outputs);
      // Advisory roles (designer, researcher) cannot merge or touch the repo; they only
      // escalate permission expansion (and the designer, art direction).
      const advisory = [
        'product-designer',
        'researcher',
        'web-scout',
        'tech-lead',
        'market-analyst',
      ].includes(id);
      expect(spec.escalation.humanRequired).toEqual(
        expect.arrayContaining(
          advisory
            ? ['permission_expansion']
            : [
                'irreversible_or_high_risk_decision',
                'merge_pr',
                'touch_protected_path',
                'use_new_secret',
                'change_autonomy',
                'permission_expansion',
              ],
        ),
      );
      if (profile === 'read_only' && !advisory) {
        expect(spec.identity.principles.join(' ')).toContain('never edit project files');
        expect(spec.identity.principles.join(' ')).toContain('Execution results');
      }
    },
  );

  it('labels Mercado principles with every reference its brief contract accepts', () => {
    const value: unknown = parse(readFileSync(new URL('market-analyst.yaml', directory), 'utf8'));
    const labels = validateSchema(validate, value).identity.principles.map(
      (principle) => principle.split(' · ', 1)[0],
    );
    expect(labels).toEqual(marketSchema.properties.principleRefs.items.enum);
  });
});

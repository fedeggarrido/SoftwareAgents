import type { MarketOperatorConfig } from '../../core/src/project.js';
import { MARKET_DEFAULTS } from './constants.js';
export const marketConfigSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    enabled: { type: 'boolean' },
    webMode: { enum: ['public', 'off'] },
    webAllowlist: {
      type: 'array',
      uniqueItems: true,
      items: { type: 'string', pattern: '^[a-z0-9]+(?:[.-][a-z0-9]+)*$' },
    },
    maxMinutesPerRun: { type: 'number', exclusiveMinimum: 0 },
    maxWebCalls: { type: 'integer', minimum: 0 },
    maxRunsPerDay: { type: 'integer', minimum: 0 },
  },
};

export function marketConfig(config?: Partial<MarketOperatorConfig>): MarketOperatorConfig {
  return { ...MARKET_DEFAULTS, ...config, webAllowlist: [...(config?.webAllowlist ?? [])] };
}

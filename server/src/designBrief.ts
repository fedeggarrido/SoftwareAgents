import type { DesignBrief } from '../../core/src/designBrief.js';
import { TASK_CLI_INPUT_BYTES } from './constants.js';
import { compileSchema, SchemaValidationError, validateSchema } from './schemaValidation.js';

/** Mock-ups are pictures of a screen, not programs: small, static and offline. */
export const DESIGN_MOCKUP_MAX_BYTES = 60_000;
const text = { type: 'string', minLength: 1, maxLength: 4000 } as const;
const list = (properties: Record<string, unknown>, maxItems: number, minItems = 1) => ({
  type: 'array',
  minItems,
  maxItems,
  items: {
    type: 'object',
    additionalProperties: false,
    required: Object.keys(properties),
    properties,
  },
});

export const DESIGN_BRIEF_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['purpose', 'primaryAction', 'screens', 'rejected', 'mockup'],
  properties: {
    purpose: text,
    primaryAction: text,
    screens: list(
      {
        id: text,
        title: text,
        regions: list({ name: text, piece: text, content: text }, 12),
        copy: list({ where: text, text }, 30, 0),
        states: list({ state: text, shows: text }, 8),
      },
      6,
    ),
    rejected: list({ option: text, reason: text }, 3),
    mockup: { type: 'string', minLength: 1, maxLength: DESIGN_MOCKUP_MAX_BYTES },
  },
} as const;

const validator = compileSchema<DesignBrief>(DESIGN_BRIEF_SCHEMA);
// Rendering runs with scripts off and the network cut; refusing these keeps the intent plain.
const ACTIVE_CONTENT =
  /<\s*(script|iframe|object|embed|link|meta|base|form)\b|\bon[a-z]+\s*=|@import|javascript:|(?:src|href)\s*=\s*["']?\s*(?:https?:)?\/\//i;

export function validateDesignBrief(source: string): DesignBrief {
  if (Buffer.byteLength(source) > TASK_CLI_INPUT_BYTES)
    throw new SchemaValidationError(['DesignBrief exceeds 1 MiB']);
  let value: unknown;
  try {
    value = JSON.parse(source);
  } catch {
    throw new SchemaValidationError(['Designer must return JSON']);
  }
  const brief = validateSchema(validator, value);
  const errors: string[] = [];
  if (ACTIVE_CONTENT.test(brief.mockup))
    errors.push(
      'Mock-up must be static HTML and CSS: no scripts, handlers, forms or remote resources',
    );
  if (!/role\s*=\s*["']dialog["']/i.test(brief.mockup))
    errors.push('Mock-up must mark each window with role="dialog"');
  if (errors.length) throw new SchemaValidationError(errors);
  return brief;
}

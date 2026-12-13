import type { DockerSandboxConfig } from '../../core/src/project.js';
import { DOCKER_SANDBOX_DEFAULTS } from './constants.js';
import { compileSchema, validateSchema } from './schemaValidation.js';

export const sandboxConfigSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['kind'],
  properties: {
    kind: { const: 'docker' },
    image: { type: 'string', pattern: '^[a-zA-Z0-9][a-zA-Z0-9._/:@-]*$' },
    cpus: { type: 'number', exclusiveMinimum: 0 },
    memoryMb: { type: 'integer', minimum: 64 },
    pidsLimit: { type: 'integer', minimum: 1 },
    network: { enum: ['none', 'default'] },
  },
};
const validate = compileSchema<DockerSandboxConfig>(sandboxConfigSchema);
export function sandboxConfig(config: DockerSandboxConfig): Required<DockerSandboxConfig> {
  return { ...DOCKER_SANDBOX_DEFAULTS, ...validateSchema(validate, config) };
}

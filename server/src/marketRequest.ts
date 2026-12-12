import { parseDocument } from 'yaml';

import * as contract from '../../core/schemas/market-request.schema.json';
import type { MarketRequestMetadata } from '../../core/src/marketBrief.js';
import { MARKET_REQUEST_FIELDS, MARKET_YAML_MAX_ALIASES } from './constants.js';
import { compileSchema, validateSchema } from './schemaValidation.js';

const validator = compileSchema<Partial<MarketRequestMetadata>>(contract);

/** Reads only optional metadata; the SA-040 free-form body remains untouched. */
export function parseMarketRequestMetadata(source: string): MarketRequestMetadata {
  const match = /^---\r?\n((?:.*\r?\n)*?)---(?:\r?\n|$)/.exec(source);
  if (!match) {
    if (source.startsWith('---\n') || source.startsWith('---\r\n'))
      throw new Error('Unclosed request front matter');
    return { confidentiality: 'confidential' };
  }
  const document = parseDocument(match[1], { uniqueKeys: true });
  if (document.errors.length)
    throw new Error(document.errors.map((error) => error.message).join('\n'));
  const raw: unknown = document.toJS({ maxAliasCount: MARKET_YAML_MAX_ALIASES });
  // Other request metadata belongs to its existing parser; validate only market fields.
  const fields =
    raw && typeof raw === 'object'
      ? Object.fromEntries(Object.entries(raw).filter(([key]) => MARKET_REQUEST_FIELDS.has(key)))
      : raw;
  const metadata = validateSchema(validator, fields ?? {});
  return { ...metadata, confidentiality: metadata.confidentiality ?? 'confidential' };
}

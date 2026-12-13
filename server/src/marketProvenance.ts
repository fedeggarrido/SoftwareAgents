import type { MarketBrief } from '../../core/src/marketBrief.js';
import { MARKET_ATTENTION_TEXT } from './constants.js';
import type { ExecutionEvent } from './executors/executor.js';
import { normalizeMarketBrief, validateMarketBrief } from './marketBrief.js';

/** Observations come exclusively from adapter events, never the agent's final prose. */
export class MarketRetrieval {
  constructor(private brainPaths: readonly string[] = []) {}

  /** Replace the compiler-supplied documents without losing observed web retrievals. */
  setInternalContext(paths: readonly string[]): void {
    this.brainPaths = [...paths];
  }
  private fetched = new Set<string>();
  private searched = new Set<string>();
  private searches = new Set<string>();

  observe(event: ExecutionEvent): void {
    if (event.type === 'toolUse') {
      if (event.toolName === 'WebSearch') this.searches.add(event.toolId);
      if (event.toolName === 'WebFetch' && event.input && typeof event.input === 'object') {
        const url = Object.entries(event.input).find(([key]) => key === 'url')?.[1];
        if (typeof url === 'string') this.fetched.add(url);
      }
    }
    if (event.type === 'toolResult' && this.searches.has(event.toolId) && !event.isError) {
      for (const url of (JSON.stringify(event.content) ?? '').match(/https?:\/\/[^\s"<>\\]+/g) ??
        [])
        this.searched.add(url);
    }
  }

  apply(brief: MarketBrief): MarketBrief {
    return {
      ...brief,
      evidence: brief.evidence.map((item) => ({
        ...item,
        retrievalStatus:
          item.source.docPath && this.brainPaths.includes(item.source.docPath)
            ? 'internal'
            : item.source.url && this.fetched.has(item.source.url)
              ? 'fetched'
              : item.source.url && this.searched.has(item.source.url)
                ? 'seen_in_search'
                : 'not_retrieved',
      })),
    };
  }
}

/** Exempt only the two attribution fields; all other free text is checked recursively. */
export function rejectMarketReferents(value: unknown, names: readonly string[], path = ''): void {
  if (/^evidence\.\d+\.source\.(url|title)$/.test(path)) return;
  if (typeof value === 'string') {
    const text = value.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase();
    if (
      names.some((name) =>
        text.includes(name.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase()),
      )
    )
      throw new Error('Free text contains a provenance referent; paraphrase without attribution.');
  } else if (value && typeof value === 'object') {
    for (const [key, child] of Object.entries(value))
      rejectMarketReferents(child, names, path ? `${path}.${key}` : key);
  }
}

export function finalizeMarketBrief(
  raw: unknown,
  runtime: Pick<MarketBrief, 'key' | 'projectId' | 'requestRef' | 'createdAt' | 'validUntil'> & {
    trace: NonNullable<MarketBrief['trace']>;
  },
  retrieval: MarketRetrieval,
  names: readonly string[],
): MarketBrief {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw))
    throw new Error('Expected MarketBrief object');
  const brief = normalizeMarketBrief({ ...raw, ...runtime });
  rejectMarketReferents(brief, names);
  return validateMarketBrief({ ...retrieval.apply(brief), trace: runtime.trace });
}

export function marketTraceability(brief: MarketBrief): string {
  const count = (status: string) =>
    brief.evidence.filter((item) => item.retrievalStatus === status).length;
  return `${count('fetched')} fetched / ${count('seen_in_search')} seen_in_search / ${count('not_retrieved')} not_retrieved`;
}

export function renderMarketBrief(brief: MarketBrief): string {
  return [
    brief.recommendation.attention ? MARKET_ATTENTION_TEXT : '',
    `# ${brief.key}`,
    marketTraceability(brief),
    '```json',
    JSON.stringify(brief, null, 2),
    '```',
    '',
  ]
    .filter((line) => line !== '')
    .join('\n');
}

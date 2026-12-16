/**
 * How Mercado explains itself to the owner. Techniques only: it never imitates the voice of the
 * people they come from (docs/agents/market-analyst.provenance.yaml, section `communication`).
 */
export const MARKET_WRITING_RULES = [
  'plainSummary is required. Write it in Spanish, last, for an intelligent reader who knows nothing about this market or its platforms and has one minute.',
  'Plan it before writing: choose the single idea the reader must remember and make the five fields serve it.',
  'idea (max 200 characters): what is sold, to whom and what they get, as you would tell a friend. Start with what matters to the reader, not with Mercado or its research.',
  'example (max 500): one everyday scene with a recognisable buyer (a shop owner, an accountant, a student), what goes wrong today, and what changes after buying. Introduce it as imagined («Imagina…»); never present it as a real case.',
  'money (max 300): who pays, how much per sale, and the real figure found for similar sellers, good or bad, turned into something countable (how many sales make 100 euros). Say when a figure is an assumption.',
  'catch (max 300): the strongest reason it could fail, said as plainly as the advantage.',
  'decision (max 200): the one thing the owner must decide now and what it costs them in money and time.',
  'In every text the owner reads: conclusion first, one idea per sentence, short sentences, everyday words, concrete numbers instead of adjectives. Explain a technical word or a platform the first time with a comparison to something familiar. Group points in threes at most and cut whatever does not help to decide.',
  'Clarity must not become pressure: no flattery, invented urgency, exaggerated drama, fear of missing out, provocation or repeated slogans.',
].join(' ');

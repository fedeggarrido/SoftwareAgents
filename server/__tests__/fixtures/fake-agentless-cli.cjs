// Protocol fixture: no model calls or authentication access.
const fs = require('fs');
const args = process.argv.slice(3);
let prompt = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (chunk) => {
  prompt += chunk;
});
process.stdin.on('end', () => {
  const stage = prompt.includes('selecting relevant files')
    ? 'localize'
    : prompt.includes('independent small patches')
      ? 'repair'
      : 'developer';
  fs.appendFileSync(process.env.SA_EVAL_FAKE_LOG, JSON.stringify({ stage, args }) + '\n');
  const mode = process.env.SA_AGENTLESS_FAKE_MODE;
  const patch = (value, file = 'answer.txt') =>
    `diff --git a/${file} b/${file}\n--- a/${file}\n+++ b/${file}\n@@ -1 +1 @@\n-broken\n\\ No newline at end of file\n+${value}\n\\ No newline at end of file\n`;
  let result;
  if (stage === 'localize') result = { files: ['answer.txt'] };
  else if (stage === 'repair')
    result = {
      patches:
        mode === 'malformed'
          ? ['bad', 'bad']
          : mode === 'protected'
            ? [patch('fixed', 'CLAUDE.md'), patch('fixed')]
            : [patch('wrong'), patch(mode === 'none-pass' ? 'wrong' : 'fixed'), patch('wrong')],
    };
  else {
    fs.writeFileSync('answer.txt', 'fixed');
    result = {};
  }
  const emit = (event) => console.log(JSON.stringify(event));
  emit({
    type: 'system',
    subtype: 'init',
    session_id: `fake-${stage}`,
    model: 'claude-test',
    tools: stage === 'developer' ? ['Read', 'Write'] : [],
  });
  emit({
    type: 'result',
    subtype: 'success',
    result: JSON.stringify(result),
    is_error: false,
    usage: {
      input_tokens: 10,
      output_tokens: 5,
      cache_read_input_tokens: 4,
      cache_creation_input_tokens: 2,
    },
  });
});

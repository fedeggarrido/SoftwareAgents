// Injected Docker transport only: execute the existing CLI fixtures locally, translating
// bind targets back to their sources. This tests adapter contracts, not kernel isolation.
const { spawn } = require('child_process');
const args = process.argv.slice(2);
const mounts = [];
for (let index = 0; index < args.length; index++) {
  if (args[index] !== '--mount') continue;
  const fields = Object.fromEntries(args[++index].split(',').map((field) => field.split('=')));
  mounts.push([fields.target, fields.source]);
}
const image = args.indexOf('pixel-agents-executor:sa-058');
if (image < 0) throw new Error('Missing fixture image');
if (args[image + 3] === 'codex') {
  const profile = mounts.find(([target]) => target === '/home/agent')[1];
  process.env.CODEX_HOME = require('path').join(profile, '.codex');
}
const command = args.slice(image + 4).map((arg) => {
  for (const [target, source] of mounts) {
    if (arg === target || arg.startsWith(target + '/')) return source + arg.slice(target.length);
  }
  return arg;
});
const child = spawn(process.execPath, command, { stdio: 'inherit', env: process.env });
child.on('error', () => process.exit(1));
child.on('close', (code) => process.exit(code ?? 1));

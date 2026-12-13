import { CliUsageError } from '../cliErrors.js';
import { confirmHumanIngress } from '../featureIngress.js';
import {
  OpportunityPublicationNeedsHuman,
  resumeOpportunityPublication,
} from '../opportunityPublication.js';
import type { OpportunityOptions } from '../opportunityWorker.js';
import { loadProjectConfig } from '../projectConfig.js';
import { runWorker } from '../worker.js';
import { openWorkStore } from '../workstore/SqliteWorkStore.js';

export async function runOpportunityCommand(
  argv: string[],
  cwd = process.cwd(),
  log = console.log,
  options: OpportunityOptions = {},
): Promise<void> {
  argv = await confirmHumanIngress(argv);
  if (
    argv.length !== 2 ||
    !(
      (argv[0] === 'check' && /^(FEAT|IDEA)-\d{3}$/.test(argv[1])) ||
      (argv[0] === 'publish' && /^OPP-\d{3}$/.test(argv[1]))
    )
  )
    throw new CliUsageError(
      'Usage: pixel-agents opportunity check <FEAT-###|IDEA-###> | publish <OPP-###> [--confirm]',
    );
  const config = loadProjectConfig(cwd, true);
  if (!config) throw new Error('opportunity requires a bound Git Project');
  const store = await openWorkStore({
    repositoryPath: config.repoRoot,
    projectId: config.project.id,
  });
  try {
    if (argv[0] === 'publish') {
      const result = await resumeOpportunityPublication(argv[1], config, store, options.publish);
      process.exitCode = 0;
      log(`${result.key}: ${result.status} (${result.pr})`);
      return;
    }
    const outcome = await runWorker(
      { task: argv[1] },
      { opportunity: { requestRef: argv[1], config, store, options } },
    );
    const result = outcome.opportunity;
    if (!result) throw new Error('Opportunity worker returned no outcome');
    process.exitCode = result.status === 'skipped' ? 3 : 0;
    log(`${result.key}: ${result.status}${result.pr ? ` (${result.pr})` : ''}`);
  } catch (error) {
    if (!(error instanceof OpportunityPublicationNeedsHuman)) throw error;
    process.exitCode = 3;
    log(error.message);
  } finally {
    store.close();
  }
}

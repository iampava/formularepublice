// What Vercel runs to build the site (see vercel.json). Every deploy first brings its database up to date with
// `prisma migrate deploy`; if a migration fails, the build fails and nothing is deployed.
//
// Which database that is comes from the environment's DIRECT_URL. Give preview deploys a database of their own:
// one that shares production's would get the migrations of branches that are never merged.
import { spawnSync } from 'node:child_process';
// Importing it checks every variable, so a deploy that misses one fails here, before anything is built.
import { envServer } from '../src/lib/env-server.ts';

console.log(`Migrating the database at ${new URL(envServer.DIRECT_URL).host}`);
runCommand('prisma', ['migrate', 'deploy']);
runCommand('astro', ['build']);

/** Runs a command from node_modules/.bin, showing its output, and stops the build if it fails. */
function runCommand(
  /** The command, like `prisma`. */
  commandName: string,
  /** Its arguments. */
  commandArguments: readonly string[],
): void {
  const commandRun = spawnSync('pnpm', ['exec', commandName, ...commandArguments], { stdio: 'inherit' });
  if (commandRun.error != null) throw commandRun.error;
  if (commandRun.status !== 0) {
    console.error(`${commandName} ${commandArguments.join(' ')} failed with exit code ${commandRun.status ?? 'none'}`);
    process.exit(commandRun.status ?? 1);
  }
}

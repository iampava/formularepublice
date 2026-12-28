// Every environment variable the site uses, checked in one place. Read them from `envServer`, never from `process.env`,
// so this file is the full list of what a deploy needs. All are required, even those only one step uses, so a missing
// one fails the build instead of a later step.
// Only server code and build scripts may import this file: the values are secret and must not end up in the browser.
import { z } from 'zod';

const postgresUrlSchema = z.url({
  protocol: /^postgres(ql)?$/,
  error: (issue) => (issue.input === undefined ? 'Not set. Add it to this environment (on Vercel: Settings → Environment Variables)' : 'Must be a postgresql:// connection string'),
});

const envServerSchema = z.object({
  /** What the site uses to read and write. On Supabase, the transaction pooler (port 6543), which suits serverless functions. */
  DATABASE_URL: postgresUrlSchema,
  /** What migrations use. On Supabase, the session pooler or the direct connection (port 5432): the transaction pooler cannot run them. */
  DIRECT_URL: postgresUrlSchema,
});

type EnvServer = z.output<typeof envServerSchema>;

export const envServer: EnvServer = parseEnvServer();

/** Parses `process.env`, and on failure throws one message that names every missing or bad variable. */
function parseEnvServer(): EnvServer {
  const envServerResult = envServerSchema.safeParse(process.env);
  if (!envServerResult.success) throw new Error(`Bad server environment variables:\n${z.prettifyError(envServerResult.error)}`);
  return envServerResult.data;
}

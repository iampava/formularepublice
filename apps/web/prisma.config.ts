// Settings for the Prisma CLI (generate, migrate). The site connects on its own, in src/lib/database.ts.
import { defineConfig } from 'prisma/config';

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  // DIRECT_URL is declared and checked in src/lib/env-server.ts, like every variable; scripts/vercel-build.ts checks it
  // before migrating. This is the one place that reads process.env itself: importing envServer here would make
  // `prisma generate`, which runs on every `pnpm install` and needs no database, demand database credentials.
  datasource: { url: process.env.DIRECT_URL ?? '' },
});

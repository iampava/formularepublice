// The one way the site reaches Postgres: Prisma over node-postgres. Supabase is only the host of the database.
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma/client';

export type DatabaseClient = PrismaClient;

/** Opens a pool of connections. Call `$disconnect()` on it when done. */
export function createDatabaseClient(
  /** A `postgresql://` connection string; the server passes `envServer.DATABASE_URL`. */
  databaseUrl: string,
): DatabaseClient {
  // Each request runs one insert, so one connection per function instance is enough. Many instances each holding
  // node-postgres' default of 10 would use up the Supabase pooler's client limit; idle ones are let go after 5 seconds.
  const databaseAdapter = new PrismaPg({ connectionString: databaseUrl, max: 1, idleTimeoutMillis: 5000, connectionTimeoutMillis: 5000 });
  return new PrismaClient({ adapter: databaseAdapter });
}

import type { DrizzleD1Database } from 'drizzle-orm/d1';
import type * as schema from './db/schema';

export interface Env {
  DB: D1Database;
  ASSETS?: Fetcher;
}

export interface SessionUser {
  id: string;
  role: schema.Role;
  name: string;
  mustChangePassword: boolean;
  sessionId: string;
}

export type AppEnv = {
  Bindings: Env;
  Variables: {
    db: DrizzleD1Database<typeof schema>;
    user: SessionUser | null;
  };
};

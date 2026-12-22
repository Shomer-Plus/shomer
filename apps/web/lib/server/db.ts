import { Pool } from "pg";

declare global {
  var __shomerPgPools: Map<string, Pool> | undefined;
}

const schemaPromises = new WeakMap<Pool, Promise<void>>();

export function createPool(connectionString: string): Pool {
  const pool = new Pool({
    connectionString,
    max: 10,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 5_000,
    statement_timeout: 10_000,
  });
  // Prevent unhandled EventEmitter 'error' from crashing Node.js when Neon/Render drops idle sockets
  pool.on("error", (err) => {
    console.error("[shomer-db] Idle pool client error:", err.message);
  });
  return pool;
}

export function getDbPool(connectionString: string = process.env.DATABASE_URL ?? ""): Pool {
  if (!connectionString) {
    throw new Error("DATABASE_URL is not configured.");
  }
  if (!globalThis.__shomerPgPools) {
    globalThis.__shomerPgPools = new Map<string, Pool>();
  }
  let pool = globalThis.__shomerPgPools.get(connectionString);
  if (!pool) {
    pool = createPool(connectionString);
    globalThis.__shomerPgPools.set(connectionString, pool);
  }
  return pool;
}

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS resellers (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  contact_email TEXT NOT NULL,
  seat_quota INT NOT NULL DEFAULT 10,
  status TEXT NOT NULL DEFAULT 'active',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS families (
  id TEXT PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  account_type TEXT NOT NULL DEFAULT 'family',
  reseller_id TEXT NULL REFERENCES resellers(id) ON DELETE SET NULL,
  password_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE families ADD COLUMN IF NOT EXISTS account_type TEXT NOT NULL DEFAULT 'family';
ALTER TABLE families ADD COLUMN IF NOT EXISTS reseller_id TEXT NULL REFERENCES resellers(id) ON DELETE SET NULL;

CREATE TABLE IF NOT EXISTS operators (
  id TEXT PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL,
  reseller_id TEXT NULL REFERENCES resellers(id) ON DELETE CASCADE,
  household_id TEXT NULL REFERENCES families(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  family_id TEXT NOT NULL REFERENCES families(id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS devices (
  id TEXT PRIMARY KEY,
  family_id TEXT NOT NULL REFERENCES families(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  platform TEXT NOT NULL,
  device_token_hash TEXT UNIQUE NOT NULL,
  policy_version INT NOT NULL DEFAULT 1,
  policy JSONB NOT NULL,
  enforcement_mode TEXT NOT NULL DEFAULT 'dns_only',
  unlock_available_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_synced_at TIMESTAMPTZ NULL
);

ALTER TABLE devices ADD COLUMN IF NOT EXISTS enforcement_mode TEXT NOT NULL DEFAULT 'dns_only';

CREATE TABLE IF NOT EXISTS provisioning_sessions (
  id TEXT PRIMARY KEY,
  reseller_id TEXT NOT NULL REFERENCES resellers(id) ON DELETE CASCADE,
  household_id TEXT NOT NULL REFERENCES families(id) ON DELETE CASCADE,
  device_name TEXT NOT NULL,
  platform TEXT NOT NULL,
  enforcement_mode TEXT NOT NULL,
  profile_preset TEXT NOT NULL DEFAULT 'kosher_business',
  token_hash TEXT UNIQUE NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  enrolled_device_id TEXT NULL REFERENCES devices(id) ON DELETE SET NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS pairing_codes (
  code TEXT PRIMARY KEY,
  family_id TEXT NOT NULL REFERENCES families(id) ON DELETE CASCADE,
  device_name TEXT NOT NULL,
  platform TEXT NOT NULL,
  target_device_id TEXT NULL REFERENCES devices(id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE IF NOT EXISTS guardian_requests (
  id TEXT PRIMARY KEY,
  family_id TEXT NOT NULL REFERENCES families(id) ON DELETE CASCADE,
  device_id TEXT NOT NULL REFERENCES devices(id) ON DELETE CASCADE,
  device_name TEXT NOT NULL,
  reason TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  resolved_at TIMESTAMPTZ NULL
);

CREATE TABLE IF NOT EXISTS subscriptions (
  id TEXT PRIMARY KEY,
  owner_type TEXT NOT NULL,
  owner_id TEXT NOT NULL,
  plan_code TEXT NOT NULL DEFAULT 'community_free',
  seat_limit INT NOT NULL DEFAULT 3,
  status TEXT NOT NULL DEFAULT 'free',
  grace_until TIMESTAMPTZ NULL,
  provider_ref TEXT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (owner_type, owner_id)
);

CREATE INDEX IF NOT EXISTS idx_sessions_family_id ON sessions(family_id);
CREATE INDEX IF NOT EXISTS idx_sessions_expires_at ON sessions(expires_at);
CREATE INDEX IF NOT EXISTS idx_devices_family_id ON devices(family_id);
CREATE INDEX IF NOT EXISTS idx_pairing_codes_family_id ON pairing_codes(family_id);
CREATE INDEX IF NOT EXISTS idx_guardian_requests_family_device ON guardian_requests(family_id, device_id);
CREATE INDEX IF NOT EXISTS idx_guardian_requests_device_created ON guardian_requests(device_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_guardian_requests_device_pending ON guardian_requests(device_id) WHERE status = 'pending';
CREATE INDEX IF NOT EXISTS idx_guardian_requests_family_created ON guardian_requests(family_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_families_reseller_id ON families(reseller_id);
CREATE INDEX IF NOT EXISTS idx_operators_reseller_id ON operators(reseller_id);
CREATE INDEX IF NOT EXISTS idx_provisioning_sessions_reseller ON provisioning_sessions(reseller_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_provisioning_sessions_household_status ON provisioning_sessions(household_id, status);
CREATE INDEX IF NOT EXISTS idx_provisioning_sessions_reseller_household ON provisioning_sessions(reseller_id, household_id, created_at DESC);
`;

const SCHEMA_ADVISORY_LOCK_ID = 742910384;

export function ensureSchema(pool: Pool): Promise<void> {
  const existing = schemaPromises.get(pool);
  if (existing) return existing;

  const init = (async () => {
    const client = await pool.connect();
    try {
      await client.query("SELECT pg_advisory_lock($1)", [SCHEMA_ADVISORY_LOCK_ID]);
      // Fast-path: skip DDL completely when all latest tables/columns already exist,
      // preventing ACCESS EXCLUSIVE locks from racing with concurrent DML workers.
      const check = await client.query<{ ready: boolean }>(`
        SELECT (
          to_regclass('public.subscriptions') IS NOT NULL
          AND to_regclass('public.provisioning_sessions') IS NOT NULL
          AND EXISTS (
            SELECT 1 FROM information_schema.columns
            WHERE table_schema = 'public' AND table_name = 'families' AND column_name = 'reseller_id'
          )
          AND EXISTS (
            SELECT 1 FROM information_schema.columns
            WHERE table_schema = 'public' AND table_name = 'devices' AND column_name = 'enforcement_mode'
          )
          AND to_regclass('public.idx_guardian_requests_device_created') IS NOT NULL
          AND to_regclass('public.idx_provisioning_sessions_household_status') IS NOT NULL
          AND to_regclass('public.idx_sessions_expires_at') IS NOT NULL
        ) AS ready
      `);
      if (!check.rows[0]?.ready) {
        await client.query(SCHEMA_SQL);
      }
    } finally {
      await client.query("SELECT pg_advisory_unlock($1)", [SCHEMA_ADVISORY_LOCK_ID]).catch(() => undefined);
      client.release();
    }
  })().catch((err) => {
    schemaPromises.delete(pool);
    throw err;
  });

  schemaPromises.set(pool, init);
  return init;
}

export async function checkPostgresHealth(
  connectionString: string = process.env.DATABASE_URL ?? ""
): Promise<{ connected: boolean; latencyMs?: number; error?: string }> {
  if (!connectionString) {
    return { connected: false, error: "DATABASE_URL not set" };
  }
  const start = Date.now();
  try {
    const pool = getDbPool(connectionString);
    await ensureSchema(pool);
    await pool.query("SELECT 1");
    return { connected: true, latencyMs: Date.now() - start };
  } catch (err) {
    return {
      connected: false,
      latencyMs: Date.now() - start,
      error: err instanceof Error ? err.message : "Database connection failed",
    };
  }
}

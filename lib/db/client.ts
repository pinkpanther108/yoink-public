import { Pool } from 'pg';

// Phase 1: GHOST_DB_URL set after provisioning flik-db via Ghost MCP
export const db = new Pool({
  connectionString: process.env.GHOST_DB_URL,
  ssl: { rejectUnauthorized: false },
  max: 5,
});

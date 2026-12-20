import { createAuth } from "../src/auth/server";
import { closePool, getPool } from "../src/db/pool";

const email = process.env.E2E_OWNER_EMAIL;
const password = process.env.E2E_OWNER_PASSWORD;
async function seedOwner() {
  if (!email || !password) throw new Error("E2E_OWNER_EMAIL and E2E_OWNER_PASSWORD are required for owner visuals");
  const pool = getPool();
  if (!pool) throw new Error("DATABASE_URL is required for owner visuals");
  try {
    const existing = await pool.query<{ id: string }>("SELECT id::text FROM users WHERE email = $1", [email]);
    if (existing.rows.length === 0) {
      const origin = process.env.AUTH_URL;
      if (!origin) throw new Error("AUTH_URL is required for owner visuals");
      const response = await createAuth(pool).handler(new Request(`${origin}/api/auth/sign-up/email`, {
        method: "POST",
        headers: { "content-type": "application/json", origin },
        body: JSON.stringify({ name: "Visual owner", email, password }),
      }));
      if (!response.ok) throw new Error(`Owner sign-up failed: ${response.status}`);
    }
    const owner = await pool.query<{ id: string }>("SELECT id::text FROM users WHERE email = $1", [email]);
    if (owner.rows.length !== 1) throw new Error("Owner account was not created");
    process.stdout.write(owner.rows[0].id);
  } finally {
    await closePool();
  }
}

void seedOwner();

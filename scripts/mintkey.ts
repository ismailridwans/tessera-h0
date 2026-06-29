import "dotenv/config";
import { pool } from "../db/client";
import { getDefaultTenantId } from "../lib/tenant";
import { mintApiKey } from "../lib/auth";

/** Mint an API key for the demo tenant without wiping data (unlike db:seed). */
async function main() {
  const tenantId = await getDefaultTenantId();
  const key = await mintApiKey(tenantId, process.argv[2] ?? "dev key");
  console.log(key.raw);
  await pool.end();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

import type { Config } from "drizzle-kit";

// NOTE: We do NOT use `drizzle-kit push` against Aurora DSQL. DSQL allows only
// ONE DDL statement per transaction and requires `CREATE INDEX ASYNC`, which the
// generated SQL does not emit. Schema is applied by our custom runner in
// db/migrate.ts. This config is kept for `drizzle-kit generate` (to inspect SQL)
// and for type tooling only.
export default {
  schema: "./db/schema.ts",
  out: "./db/drizzle",
  dialect: "postgresql",
} satisfies Config;

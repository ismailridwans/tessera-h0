import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Keep native/Node-only DB packages out of the bundle so they run correctly
  // inside Vercel Node functions (and Fluid Compute) rather than being traced.
  serverExternalPackages: [
    "pg",
    "@aws/aurora-dsql-node-postgres-connector",
    "@aws-sdk/dsql-signer",
    "@aws-sdk/credential-providers",
    "@electric-sql/pglite",
  ],
};

export default nextConfig;

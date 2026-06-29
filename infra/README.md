# Tessera infrastructure (Terraform)

Provisions the **keyless auth path** between Vercel and Aurora DSQL:

- a Vercel **OIDC identity provider** in your AWS account, and
- an **IAM role** your Vercel functions assume (via OIDC) to mint short-lived
  Aurora DSQL auth tokens — no stored AWS keys, no DB password.

Aurora DSQL itself is created through the **Vercel Marketplace** integration (that
flow produces the *Storage Configuration* screen the hackathon requires), so it's
deliberately not managed here.

## Usage

```bash
cd infra
terraform init
terraform apply \
  -var="vercel_team_slug=YOUR_VERCEL_TEAM_SLUG" \
  -var="dsql_cluster_id=YOUR_DSQL_CLUSTER_ID"     # or omit for "*" (demo only)
```

Then copy the `role_arn` output into your Vercel project:

```
AWS_ROLE_ARN = arn:aws:iam::<account>:role/tessera-vercel-dsql
AWS_REGION   = us-east-1
DSQL_ENDPOINT = <cluster>.dsql.us-east-1.on.aws
```

> Verify the OIDC `thumbprint_list` against Vercel's current cert chain. AWS
> validates tokens against the issuer JWKS, but the provider resource requires a
> thumbprint to be present.

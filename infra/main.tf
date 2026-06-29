###############################################################################
# Tessera infrastructure — the keyless auth path between Vercel and Aurora DSQL.
#
# This provisions the AWS side of Vercel OIDC federation: an OIDC identity
# provider trusting your Vercel team, plus an IAM role your Vercel functions
# assume (no stored AWS keys, no DB password) to mint short-lived DSQL tokens.
#
# Aurora DSQL itself is provisioned through the Vercel Marketplace integration
# (that's what produces the Storage Configuration screen the hackathon asks for),
# so it is intentionally NOT created here.
#
#   terraform init
#   terraform apply -var="vercel_team_slug=YOUR_TEAM" -var="dsql_cluster_id=YOUR_CLUSTER"
###############################################################################

terraform {
  required_version = ">= 1.6.0"
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.0"
    }
  }
}

provider "aws" {
  region = var.aws_region
}

variable "aws_region" {
  type    = string
  default = "us-east-1"
}

variable "vercel_team_slug" {
  type        = string
  description = "Your Vercel team slug (the OIDC issuer is oidc.vercel.com/<slug>)."
}

variable "dsql_cluster_id" {
  type        = string
  description = "Aurora DSQL cluster id to grant connect on. Use \"*\" to allow all (demo only)."
  default     = "*"
}

variable "project_name" {
  type    = string
  default = "tessera"
}

data "aws_caller_identity" "current" {}

# Vercel's OIDC issuer for your team.
resource "aws_iam_openid_connect_provider" "vercel" {
  url             = "https://oidc.vercel.com/${var.vercel_team_slug}"
  client_id_list  = ["https://vercel.com/${var.vercel_team_slug}"]
  # Vercel uses a public CA; AWS validates tokens against the issuer's JWKS, not
  # this thumbprint. Verify/refresh if Vercel rotates their cert chain.
  thumbprint_list = ["9e99a48a9960b14926bb7f3b02e22da2b0ab7280"]
}

data "aws_iam_policy_document" "trust" {
  statement {
    effect  = "Allow"
    actions = ["sts:AssumeRoleWithWebIdentity"]

    principals {
      type        = "Federated"
      identifiers = [aws_iam_openid_connect_provider.vercel.arn]
    }

    condition {
      test     = "StringEquals"
      variable = "oidc.vercel.com/${var.vercel_team_slug}:aud"
      values   = ["https://vercel.com/${var.vercel_team_slug}"]
    }

    # Restrict to this team's deployments (production + preview).
    condition {
      test     = "StringLike"
      variable = "oidc.vercel.com/${var.vercel_team_slug}:sub"
      values   = ["owner:${var.vercel_team_slug}:project:*:environment:*"]
    }
  }
}

resource "aws_iam_role" "vercel_dsql" {
  name               = "${var.project_name}-vercel-dsql"
  assume_role_policy = data.aws_iam_policy_document.trust.json
}

data "aws_iam_policy_document" "dsql_connect" {
  statement {
    effect  = "Allow"
    actions = ["dsql:DbConnect", "dsql:DbConnectAdmin"]
    resources = [
      var.dsql_cluster_id == "*"
      ? "*"
      : "arn:aws:dsql:${var.aws_region}:${data.aws_caller_identity.current.account_id}:cluster/${var.dsql_cluster_id}"
    ]
  }
}

resource "aws_iam_role_policy" "dsql_connect" {
  name   = "${var.project_name}-dsql-connect"
  role   = aws_iam_role.vercel_dsql.id
  policy = data.aws_iam_policy_document.dsql_connect.json
}

output "role_arn" {
  description = "Set this as AWS_ROLE_ARN in your Vercel project env vars."
  value       = aws_iam_role.vercel_dsql.arn
}

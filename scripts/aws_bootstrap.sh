#!/usr/bin/env bash
# One-time AWS + GitHub setup for .github/workflows/deploy.yml. Run once with admin credentials for the demo account:
#   ./scripts/aws_bootstrap.sh
# Creates (if missing): the GitHub OIDC identity provider; role aarohan-github-deploy, which only this repo's
# main and deploy branches can assume; the Amplify app with SPA rewrites. Then sets the repo variables and the
# DEV_JWT_SECRET secret with gh (the secret is generated here and never printed). Safe to re-run.
set -euo pipefail
REGION=ap-south-1  # D-51
REPO=kunal-10-cloud/AAROHAN
ROLE=aarohan-github-deploy
ACCOUNT=$(aws sts get-caller-identity --query Account --output text)
OIDC=arn:aws:iam::$ACCOUNT:oidc-provider/token.actions.githubusercontent.com
IDS=$(gh api "repos/$REPO" -q '"\(.owner.login)@\(.owner.id)/\(.name)@\(.id)"')  # immutable OIDC subject (repos after Jul 2026)

aws iam get-open-id-connect-provider --open-id-connect-provider-arn "$OIDC" >/dev/null 2>&1 ||
  aws iam create-open-id-connect-provider --url https://token.actions.githubusercontent.com \
    --client-id-list sts.amazonaws.com >/dev/null

subs() { for b in main deploy; do printf '"repo:%s:ref:refs/heads/%s","repo:%s:ref:refs/heads/%s",' "$REPO" "$b" "$IDS" "$b"; done; }
TRUST=$(cat <<JSON
{"Version":"2012-10-17","Statement":[{"Effect":"Allow","Principal":{"Federated":"$OIDC"},
 "Action":"sts:AssumeRoleWithWebIdentity","Condition":{
 "StringEquals":{"token.actions.githubusercontent.com:aud":"sts.amazonaws.com"},
 "ForAnyValue:StringEquals":{"token.actions.githubusercontent.com:sub":[$(subs | sed 's/,$//')]}}}]}
JSON
)
if aws iam get-role --role-name "$ROLE" >/dev/null 2>&1; then
  aws iam update-assume-role-policy --role-name "$ROLE" --policy-document "$TRUST"
else
  aws iam create-role --role-name "$ROLE" --assume-role-policy-document "$TRUST" --max-session-duration 3600 >/dev/null
fi
# Everything except IAM (PowerUser), plus IAM only on the stack's own roles (CAPABILITY_IAM names them aarohan-demo-*).
aws iam attach-role-policy --role-name "$ROLE" --policy-arn arn:aws:iam::aws:policy/PowerUserAccess
aws iam put-role-policy --role-name "$ROLE" --policy-name stack-roles --policy-document "$(cat <<JSON
{"Version":"2012-10-17","Statement":[{"Effect":"Allow","Action":["iam:CreateRole","iam:DeleteRole","iam:GetRole",
 "iam:PassRole","iam:TagRole","iam:UntagRole","iam:AttachRolePolicy","iam:DetachRolePolicy","iam:PutRolePolicy",
 "iam:DeleteRolePolicy","iam:GetRolePolicy","iam:UpdateAssumeRolePolicy"],
 "Resource":"arn:aws:iam::$ACCOUNT:role/aarohan-demo-*"}]}
JSON
)"

APP_ID=$(aws amplify list-apps --region "$REGION" --query "apps[?name=='aarohan'].appId | [0]" --output text)
if [ "$APP_ID" = None ]; then
  RULES='[{"source":"</^[^.]+$|\\.(?!(css|gif|ico|jpg|js|png|txt|svg|woff|woff2|ttf|map|json|webmanifest)$)([^.]+$)/>","target":"/index.html","status":"200"}]'
  APP_ID=$(aws amplify create-app --region "$REGION" --name aarohan --platform WEB --custom-rules "$RULES" \
    --query app.appId --output text)
fi
aws amplify get-branch --region "$REGION" --app-id "$APP_ID" --branch-name demo >/dev/null 2>&1 ||
  aws amplify create-branch --region "$REGION" --app-id "$APP_ID" --branch-name demo >/dev/null

gh variable set AWS_DEPLOY_ROLE_ARN --repo "$REPO" --body "arn:aws:iam::$ACCOUNT:role/$ROLE"
gh variable set AMPLIFY_APP_ID --repo "$REPO" --body "$APP_ID"
gh secret list --repo "$REPO" | grep -q '^DEV_JWT_SECRET' || openssl rand -hex 32 | gh secret set DEV_JWT_SECRET --repo "$REPO"
echo "bootstrap: ok (account $ACCOUNT, Amplify app $APP_ID; site will be https://demo.$APP_ID.amplifyapp.com)"

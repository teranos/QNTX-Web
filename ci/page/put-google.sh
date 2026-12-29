#!/usr/bin/env bash
# 「[Opus 5.6] QNTX-Web's `built.yml` also puts each new page on G's Firebase, next to where it does Z and A.」
# "these are real issues."
# 「[Opus 5.6] Puts a page on the site SITE at Firebase, as the build itself, as put.sh does at Azure: GitHub says」
# 「[Opus 5.6] which build this is, Google trades that for a login as ACCOUNT, and no token is kept.」
#
#   「[Opus 5.6] SITE=… PROVIDER=projects/…/providers/… ACCOUNT=… ci/page/put-google.sh <page>」
set -euo pipefail
page=$(realpath "$1")
test -s "$page/index.html"
work=$(mktemp -d)

# 「[Opus 5.6] What was refused is said as Google said it.」
ask() {
  curl -sS --fail-with-body -o "$work/answer" "$@" || { cat "$work/answer" >&2; return 1; }
  cat "$work/answer"
}

said=$(ask -H "Authorization: bearer $ACTIONS_ID_TOKEN_REQUEST_TOKEN" \
  "$ACTIONS_ID_TOKEN_REQUEST_URL&audience=https://iam.googleapis.com/$PROVIDER" | jq -r .value)
echo "::add-mask::$said"
traded=$(jq -n --arg said "$said" --arg provider "//iam.googleapis.com/$PROVIDER" '{
    grantType: "urn:ietf:params:oauth:grant-type:token-exchange",
    requestedTokenType: "urn:ietf:params:oauth:token-type:access_token",
    subjectTokenType: "urn:ietf:params:oauth:token-type:jwt",
    scope: "https://www.googleapis.com/auth/cloud-platform",
    audience: $provider, subjectToken: $said }' |
  ask -H 'Content-Type: application/json' --data-binary @- https://sts.googleapis.com/v1/token | jq -r .access_token)
echo "::add-mask::$traded"
login=$(ask -H "Authorization: Bearer $traded" -H 'Content-Type: application/json' \
  --data-binary '{"scope":["https://www.googleapis.com/auth/cloud-platform"],"lifetime":"600s"}' \
  "https://iamcredentials.googleapis.com/v1/projects/-/serviceAccounts/$ACCOUNT:generateAccessToken" | jq -r .accessToken)
echo "::add-mask::$login"

hosting=https://firebasehosting.googleapis.com/v1beta1
google() { ask -H "Authorization: Bearer $login" -H 'Content-Type: application/json' "$@"; }

# 「[Opus 5.6] A file is named by the sum of what is sent of it, and Google asks for those it does not hold.」
mkdir "$work/held"
(cd "$page" && find . -type f ! -name staticwebapp.config.json -print0) | while IFS= read -r -d '' file; do
  gzip -9 -n -c "$page/$file" > "$work/one"
  sum=$(sha256sum "$work/one" | cut -d ' ' -f 1)
  mv "$work/one" "$work/held/$sum"
  jq -n --arg file "/${file#./}" --arg sum "$sum" '{($file): $sum}'
done | jq -s '{files: add}' > "$work/files"

version=$(google --data-binary '{
    "config": {
      "rewrites": [{ "glob": "!/@(js|css|fonts|img|g)/**", "path": "/index.html" }],
      "headers": [{ "glob": "**", "headers": { "Cache-Control": "public, must-revalidate, max-age=30" } }]
    }
  }' "$hosting/sites/$SITE/versions" | jq -r .name)
google --data-binary "@$work/files" "$hosting/$version:populateFiles" > "$work/wanted"
to=$(jq -r .uploadUrl "$work/wanted")
jq -r '.uploadRequiredHashes // [] | .[]' "$work/wanted" | while read -r sum; do
  ask -H "Authorization: Bearer $login" -H 'Content-Type: application/octet-stream' \
    --data-binary "@$work/held/$sum" "$to/$sum" > /dev/null
done
google -X PATCH --data-binary '{"status":"FINALIZED"}' "$hosting/$version?updateMask=status" > /dev/null
google -X POST --data-binary '{}' "$hosting/sites/$SITE/releases?versionName=$version" > /dev/null

for file in index.html js/main.js; do
  for try in $(seq 1 12); do
    curl -sSf "https://$SITE.web.app/$file" | cmp - "$page/$file" && break
    test "$try" -lt 12
    sleep 5
  done
done
echo "$SITE serves this page: $(jq '.files | length' "$work/files") files, $(jq '.uploadRequiredHashes // [] | length' "$work/wanted") of them new"

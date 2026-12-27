#!/usr/bin/env bash
# 「[Opus 5.6] Puts a page on each static site at Azure that PAGES names, a resource id a line, as the build itself:」
# 「[Opus 5.6] GitHub says which build this is, Azure trades that for a login, and no token is kept.」
#
#   PAGES=… AZURE_CLIENT=… AZURE_TENANT=… ci/page/put.sh <page>
set -euo pipefail
page=$(realpath "$1")
test -s "$page/index.html"

said=$(curl -sSf -H "Authorization: bearer $ACTIONS_ID_TOKEN_REQUEST_TOKEN" \
  "$ACTIONS_ID_TOKEN_REQUEST_URL&audience=api://AzureADTokenExchange" | jq -r .value)
echo "::add-mask::$said"
az login --service-principal --username "$AZURE_CLIENT" --tenant "$AZURE_TENANT" \
  --federated-token "$said" --allow-no-subscriptions --output none

work=$(mktemp -d)
curl -sSfL https://aka.ms/swalocaldeploy | jq '.[] | select(.version == "stable").files["linux-x64"]' > "$work/stable.json"
curl -sSfL -o "$work/client" "$(jq -r .url "$work/stable.json")"
echo "$(jq -r .sha "$work/stable.json")  $work/client" | sha256sum --check
chmod +x "$work/client"

cd "$(dirname "$page")"
while read -r site; do
  test -n "$site" || continue
  key=$(az rest --method post --url "https://management.azure.com$site/listSecrets?api-version=2024-11-01" \
    --query properties.apiKey --output tsv)
  test -n "$key"
  echo "::add-mask::$key"
  DEPLOYMENT_TOKEN=$key DEPLOYMENT_ACTION=upload DEPLOYMENT_PROVIDER=SwaCli \
    REPOSITORY_BASE=$PWD SKIP_APP_BUILD=true SKIP_API_BUILD=true \
    APP_LOCATION=$(basename "$page") OUTPUT_LOCATION='' CONFIG_FILE_LOCATION=$(basename "$page") \
    "$work/client" < /dev/null
  served=$(az rest --method get --url "https://management.azure.com$site?api-version=2024-11-01" \
    --query properties.defaultHostname --output tsv)
  for file in index.html js/main.js; do
    for try in $(seq 1 12); do
      curl -sSf "https://$served/$file" | cmp - "$page/$file" && break
      test "$try" -lt 12
      sleep 5
    done
  done
  echo "$(basename "$site") serves this page"
done <<< "$PAGES"

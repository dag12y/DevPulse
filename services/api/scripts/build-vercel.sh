#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "${BASH_SOURCE[0]}")/.."
api_root=$PWD

(
  cd ../..
  npm exec --yes --package=pnpm@10.34.5 -- pnpm --filter @devpulse/tracker install --frozen-lockfile
  npm exec --yes --package=pnpm@10.34.5 -- pnpm --filter @devpulse/tracker build
  cp packages/tracker/dist/analytics*.js "$api_root/internal/tracker/bundle/"
)

target=${VERCEL_OUTPUT_FILE:-bin/server}
mkdir -p "$(dirname "$target")"
go build -trimpath -ldflags '-s -w' -o "$target" ./cmd/server

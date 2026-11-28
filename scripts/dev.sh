#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
[[ -f .env ]] || cp .env.example .env
# Ask Compose for the interpolated port so shell and .env overrides agree.
port=$(docker compose config --format json | node -e 'let s="";process.stdin.on("data",c=>s+=c).on("end",()=>console.log(JSON.parse(s).services.api.ports[0].published))')
api="http://localhost:$port"
if [[ ! -x apps/dashboard/node_modules/.bin/next || ! -x packages/tracker/node_modules/.bin/esbuild ]]; then
  if pnpm --version >/dev/null 2>&1; then
    pnpm install --frozen-lockfile
  else
    package_manager=$(node -p "require('./package.json').packageManager")
    npm exec --yes --package="$package_manager" -- pnpm install --frozen-lockfile
  fi
fi
npm --prefix packages/tracker run build
if ! curl -fsS --max-time 2 "$api/ready" >/dev/null 2>&1; then
  docker compose up -d --build --wait postgres api
fi
curl -fsS "$api/analytics.js" >/dev/null
export NEXT_PUBLIC_API_URL="${NEXT_PUBLIC_API_URL:-$api}"
exec npm --prefix apps/dashboard run dev -- "$@"

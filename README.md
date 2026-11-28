# DevPulse

DevPulse is a lightweight, privacy-conscious web analytics platform for developers. Website owners add a small tracking script and view traffic analytics in a simple dashboard. No fingerprinting, no cross-site tracking, no ad profiles.

## Status

Working end to end on `main`:

- **Ingestion**: `POST /v1/analytics/events` validates, bot-filters, enriches (device, browser, OS, country/region via MaxMind when configured), and rate-limits per project+IP. The tracker never blocks the host site.
- **Auth**: workspace API keys (`dpk_…`) and human login sessions (`dps_…`) with owner/admin/viewer roles, workspace isolation on private routes, and member management with last-owner guards. Signups verify their email through a one-time link from Resend (printed to the API log in development). Password reset revokes existing sessions. Optional GitHub and Google login uses PKCE. Accounts with an authenticator enabled must enter a code after either password or social sign-in. The dashboard uses an `HttpOnly` session cookie through its same-origin `/api` proxy. Direct API clients use `Authorization: Bearer <token>`.
- **Reports**: summary with previous-period comparison, traffic, top pages, sources, countries, devices, goals, funnels, and 15s real-time. Reports are scoped to a project and use its timezone. Historical reports support preset or custom date ranges, and supported reports offer campaign, country, and device filters.
- **Saved reports**: workspace owners and admins can save a report with its current filters and date range. Everyone with access to the project can reopen it from **Saved reports**. Preset ranges such as 7D stay relative, and custom dates stay fixed.
- **Dashboard**: project + workspace switchers (persisted to URL/localStorage), install screen with copyable script tag, login/register/account pages.
- **Privacy/retention**: raw IPs never stored, per-project retention (30/90/180/365d) enforced hourly by a cleanup worker with observable `retention_runs`.
- **CI**: vet, gofmt, full Go suite with `-race` (unit + Postgres integration), tracker typecheck/tests/bundle, dashboard lint/build, and production image build.

## Quickstart

Requirements: Node.js + pnpm, Go, Docker + Docker Compose.

```bash
npm run dev                  # builds tracker, starts backend, then dashboard
```

Create your first account in the dashboard (**Register**), or via the API:

```bash
curl -X POST localhost:5000/v1/auth/register \
  -H 'Content-Type: application/json' \
  -d '{"email":"you@example.com","password":"choose-12-plus-chars","workspace_name":"My workspace"}'
# → "verification_required": true. A one-time link is emailed; in dev
#   it is printed to the API log instead. Consume it:
curl -X POST localhost:5000/v1/auth/verify-email \
  -H 'Content-Type: application/json' \
  -d '{"token":"dpt_…"}'
# then log in (login refuses unverified accounts):
curl -X POST localhost:5000/v1/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"you@example.com","password":"choose-12-plus-chars"}'
# → save the "token", send it as: Authorization: Bearer <token>
#   plus: X-Workspace-ID: <workspace_id>
```

Add one tag to your site (see **Install** in the dashboard for your tracking ID —
the endpoint is derived from the tracker's own origin, so no `data-endpoint` needed):

```html
<script src="https://analytics.example.com/analytics.js" data-project="dp_xxx" defer></script>
```

Optional geography: place `GeoLite2-City.mmdb` in `./geoip/` and set `GEOIP_DB_PATH=/geoip/GeoLite2-City.mmdb` (see `docs/tracking.md`). Without it, countries report as `Unknown`.

## Layout

```text
apps/dashboard/     Next.js dashboard
packages/tracker/   browser tracker (Tracker API, SPA-aware)
services/api/       Go API (migrations embed in binary, run at startup)
docs/               architecture, tracking, privacy notes
docker-compose.yml  local PostgreSQL + API
```

## Testing

```bash
cd services/api && go test ./...        # unit tests
# integration tests need Postgres:
# TEST_DATABASE_URL=postgres://devpulse:devpulse_dev_password@localhost:5433/devpulse_test?sslmode=disable go test ./...
pnpm --filter @devpulse/tracker test
pnpm --filter dashboard lint && pnpm --filter dashboard build
pnpm --filter dashboard exec playwright install chromium
pnpm --filter dashboard test:e2e
```

For a live onboarding check, start the local stack on port 3000, set `DEMO_EMAIL` and `DEMO_PASSWORD` for a verified development account, and run `node apps/dashboard/scripts/demo.mjs`. The check creates a labeled sample project, loads its tracker in Chromium, and verifies six page views on the overview. Set `PLAYWRIGHT_CHROMIUM_EXECUTABLE` to use a system Chromium installation.

Pushes to `main` run all of this in GitHub Actions (`.github/workflows/ci.yml`).

## Principles

- Privacy by default and data minimization
- Simple architecture and reliable tracking
- Fast aggregated queries, trustworthy numbers
- Self-hosting and developer control

## License

MIT — see [LICENSE](LICENSE).

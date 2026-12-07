# Local development
Requires Node.js 22.13+ (Node 24 recommended). No third-party runtime dependencies.
Run `npm test`, then `npm start`; visit http://127.0.0.1:3000. SQLite creates a local database on first run. Set DATABASE_PATH and PORT to override defaults.
For a Cloudflare Worker deployment, backend/worker.js is the entry point; bind D1 as DB and apply db/migrations/0000_core.sql before starting. Deployment credentials and IDs are intentionally excluded.

## Architecture
- frontend/page.js: responsive browser UI, role navigation, charts and record editor.
- backend/worker.js: API, sample seed data, role-scoped demo reads/writes, versioning and audit.
- backend/server.js and sqlite.js: local HTTP and persistent SQLite adapter.
- db/migrations: database schema and uniqueness constraint.
- tests: basic API and database tests.

## API
GET /api/data; POST /api/record; GET /api/audit (admin demo profile).
Demo role and region headers simulate persona scopes. They are NOT authentication credentials.
Do not expose this server to the public or load actual customer data. Production release requires validated server-owned identity, RBAC, safe routing, offline sync, attachment storage, privacy and security reviews, client integrations and approved AI provider. RouteIQ uses supplied example distances; intelligence is rule-based. No live Mondelēz records are included.

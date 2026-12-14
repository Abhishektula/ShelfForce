# Deployment and operations
## Local
Use Node 24 LTS-compatible runtime. No dependency install required. Generate OS_KEY_HEX with a cryptographic RNG. Do not commit it, copy it into issue comments, or expose in browser. Store persistent database on encrypted storage. The default runtime is the secure OS; original demo files are not routed.

## Docker deployment candidate
Build `docker build -t shelfforce-os:2 .`. Run as non-root with a read-only app filesystem, writable encrypted /data volume, cap-drop ALL and a private container network. Supply OS_KEY_HEX from a reviewed secret manager and PUBLIC_ORIGIN=https://your-approved-domain. The Docker image binds 0.0.0.0 internally; never expose port 3000 on the public internet. Put a controlled reverse proxy on the private network, enforce HTTPS, HSTS and WAF, and configure DNS/certificates. The runtime accepts requests as configured origin rather than accepting user-supplied host headers, and does not trust X-Forwarded-For. Behind a proxy IP-level throttles are shared; use reviewed per-IP rate limiting at proxy and test onboarding throughput. No production deployment has been performed by this commit.

Bootstrap inside the environment with `node scripts/bootstrap.js tenant project admin01 "KTS Admin" All`. Invitation tokens expire after 24h; communicate via authorised channel. Authenticator enrolment requires TOTP verification. Users then sign in with tenant ID, username, password and a new authenticator code. Admin creates role-based invitations; separate users for maker/checker. An operator must manage lost MFA devices through controlled re-enrolment (currently no self-service recovery). To prevent fraudulent accounts, verify real identity externally before issuing access.

## AI
Set AI_ENABLED=true, OPENAI_API_KEY and OPENAI_MODEL through secret/config management. Project admin must also approve AI aggregate processing in Project Settings. Default fallback works without keys. No free-form personal data is sent. Evaluate provider agreements and model outputs before production; API availability and supported models depend on the configured account. Never use real project data in automated test fixtures.

## Operations
- Run `npm run check` and `npm test` before deployment; CI workflow where enabled.
- Monitor health endpoint; collect safe status, latency and resource metrics at the proxy. Keep raw request payloads out of logs.
- Audit: `node scripts/maintenance.js verify-audit` and independently checkpoint head digest.
- Transient cleanup: `node scripts/maintenance.js prune-transient` (dry run); `--apply` removes only expired sessions, invites, share tokens, throttle entries and idempotency entries older than 30 days. Offline drafts have 24h expiry. Schedule in authorised maintenance environment.
- Backup SQLite through supported online backup mechanism or stop app and take consistent encrypted snapshot including WAL state. Never copy only the DB file while writes are active. Maintain key escrow and test restoration. Recovery and retention policy require operator approval.
- Encrypted payload records do not remove the need for disk encryption, network boundary, KMS, durable backups or infrastructure audits.
- For scaling beyond single-instance SQLite, implement reviewed Postgres/HA adapter, distributed rate limits, durable job queue, and integration/analytics services. Benchmark before committing SLAs.

## Migration
The earlier demo uses a different records schema and simulated roles. No automatic migration of its unchecked sample records or role identities. New database is empty; create projects and identities explicitly, load manager-approved data through the bulk-import tool, configure milestones and policy, and validate counts. Do not import mock data into production.

## Rollback
Retain prior artifacts and encrypted snapshot. The new runtime writes separately from the old demo. If rollback is necessary, stop writes and restore the approved version and database snapshot on isolated staging. Never expose demo runtime as replacement production service.

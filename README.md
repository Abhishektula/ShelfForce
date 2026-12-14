# ShelfForce OS v2 — KTS Field Transformation Intelligence

A security-oriented, low-bandwidth, multi-tenant/multi-project field execution application. Project SETU is the starting use case, not a hardcoded customer deployment.

**Status:** runnable integration release / production candidate. It is not an independently security-certified, load-certified or DPDP-compliant production service. Do not onboard real personal or customer data until the release gates in [security and privacy](docs/SECURITY_PRIVACY.md) are completed.

## Run locally (Node.js 24+; no package installation necessary)

```sh
export OS_KEY_HEX="$(node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))")"
export PUBLIC_ORIGIN=http://localhost:3000
export OS_DATABASE=shelfforce-os.sqlite
npm run bootstrap -- kts setu admin01 "KTS Admin" All
npm start
```

Save the randomly generated key in an approved secret manager: losing it makes encrypted records unreadable. Open http://localhost:3000, select **Activate invitation**, enter the one-time secret printed by the bootstrap command, and set up your authenticator and password. Invite actual role accounts from Access Management. No default users or seeded production data. Provision additional project administrators using the CLI; do not re-use an existing username in the same tenant.

## Features
- Nine actual user profiles, authentication with scrypt + replay-protected TOTP MFA, server-side access checks and per-project/region/owner visibility.
- RD universe and bulk import, readiness, RouteIQ and PlanIQ capacity proposals, journey approvals, field attendance, tasks, training, MIS validation and independent certification.
- Hypercare tickets, issues, exceptions, changes, expenses, milestones, invoice approval, UAT, SOPs, project configuration, coverage reports, reward points/streaks, revocable short-lived affiliation links.
- Twelve role-filtered intelligence agents. Safe rules fallback; live OpenAI integration opt-in by environment and project administrator. Numerical aggregates only, no autonomous changes.
- Lightweight, responsive, installable web app; encrypted opt-in offline draft vault for field users; app-shell cache only, replay-safe sync with server validation.
- Audit chain, encrypted record payloads and MFA secrets, short-lived sessions, privacy requests and self-export, incident register, Docker and tests.

## Test and operate
```sh
npm run check
npm test
npm run demo:test
node scripts/maintenance.js verify-audit
node scripts/maintenance.js prune-transient  # dry run
```

See [architecture and release matrix](docs/OS_V2.md), [security and DPDP controls](docs/SECURITY_PRIVACY.md), and [deployment runbook](docs/DEPLOYMENT.md). The original demo implementation is retained for regression history; it is not served by npm start or the Docker image. Do not expose it.

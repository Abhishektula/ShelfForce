# ShelfForce OS v2 — implementation contract and status

## Intended model
A distribution transformation programme is tenant + project → national/region/ASM → RD and trainer assignment → readiness → journey → attendance/training → MIS validation → certification → verified coverage and milestone → Hypercare and knowledge → management review. Never infer contract scope from demonstration data. Configure the mutually approved baseline and work policy before planning; SETU's 2,177 vs 3,500-node scope discrepancy must be resolved with the client. The 100 km radius and 17 workdays are fallback planning assumptions, not signed commitments.

## Runtime
```
Browser/PWA -- same-origin HTTPS --> Node HTTP server -- API authorization
                                                    |-- domain workflow rules
                                                    |-- transactional SQLite/WAL
                                                    |-- audit HMAC chain
                                                    |-- optional AI aggregate adapter
```
No external browser assets, analytics, client-side AI key, CDN scripts, or framework runtime dependencies. Browser supports current evergreen Android/iOS/desktop browsers; installation depends on browser PWA support. Not a native APK/IPA. Server compresses public assets and larger JSON responses. Main JavaScript/CSS shell is small; no images or media preloaded. Actual network, device and browser performance must be measured in pilot. Records list pages by opaque ID cursor. References are bounded to 5,000 records; filter and segmentation upgrades needed for larger universes.

## Roles and actions

| Profile | Core write authority | Scope |
|---|---|---|
| Deployment Trainer | Own attendance, draft tasks/training/issues/expenses/change | Assigned region; assigned journeys and RDs; own operational records |
| Regional Lead | RD master, resources, journeys, task allocation, issue/change/expense approvals | Assigned region; no self-approval |
| National Lead | Cross-region rollout, capacity, milestones, issues and certification | Project only |
| Regional MIS | Return/validate submitted training, exception register | Assigned region, cannot alter submitted evidence |
| National MIS | Validation and certification, exception register | Project only |
| Client | Read masked RD, certified training, milestones, project-level support aggregates, privacy request | Project only; no personal or expense/invoice data |
| KTS Admin | Scoped accounts, project configuration, audit, commercial, privacy/incident operations | Project only, no blanket override |
| Hypercare | Readiness checklist, calls/tickets, online training, actions and knowledge drafts | Assigned region |
| UAT | Test cases, defects, SOP drafts | Project only |

User record access is server-derived; role headers from demo are not accepted. Separate project accounts use unique usernames per tenant; multisite SSO and simultaneous memberships are future extensions.

## Key business rules
- RD code unique within project. Five readiness checks before Ready. Road distance and its source/date mandatory. Radius comparison uses <=100 by default; overnight flag overrides classification. No mapping or booking API is silently fabricated.
- Resource monthly capacity, TTT certification and backup flag. Planner groups by ASM base, prioritises verified distance, filters blocked/certified or already planned RDs, chooses available region and compatible base first, reserves non-overlapping calendar slots and returns explicit unallocated list. It is deterministic greedy scheduling, not an exact vehicle routing solver. Calendar-day approximation must be checked for holidays, rest, safe travel and multi-leg routing. No automatic travel purchase.
- Journey Draft → Submitted → independent Approved; creator cannot approve; RD ready, matching duration, outstation travel day, monthly availability and overlap gates. Approved journey changes require cancellation and new proposal; approved change request is a decision record, not automatic schedule mutation.
- Onsite training requires matching approved/completed journey and owner. Modules, participant count, sign-off and evidence reference mandatory on submission. MIS cannot amend source evidence; validated session is certified separately by national MIS/lead. One certification per RD. Actual binary evidence, client DMS feeds or e-signature verification are not yet connected.
- Role-appropriate approval locks, version checks, reference validation, unique daily attendance, idempotency key. Client receives masked records. Certified RD counts count distinct IDs. Report delivery-date monthly and cumulative counts; client cannot infer individual trainer status through report. Scope denominator only when approved project policy set.
- XP = 100 per certified RD and 5 per approved attendance date; best consecutive calendar-day streak. Project-scoped pseudonymous leaderboard, no personal names publicly. Criteria should be evaluated for fairness across travel/territory difficulty; no financial payouts. Trainer can voluntarily share an affiliation link for 24 hours; verifying it returns label/issuer/expiry/pseudonymous reference only, checks current credential and active user. Brand use needs external brand authorisation; link is not proof of identity.
- Hypercare tickets include priority, due, first-contact resolution, channel and resolution. Issues include accountable function, action and escalation. No telephony/webhooks or SLA timers yet. Knowledge approval and UAT state are persisted. Expense and invoice workflows are references, not accounting/financial systems.

## Nexus AI agents
RouteIQ, PlanIQ, FieldIQ, ReadinessIQ, LearningIQ, HypercareIQ, MIS Intelligence, GovernanceIQ, CommercialIQ, TalentIQ, QualityIQ, PrivacyIQ. They can be used by the authorised profiles declared in backend/os/intelligence.js. Default rules-based mode is deterministic. Optional live provider request uses a fixed system task with whitelisted numeric fields, no free text, no identity, no record IDs; uses store:false, timeout and bounded output. No raw client record ingestion, model training, external tools or automatic approvals. User feedback persisted for authorised offline evaluation. Model upgrade and action autonomy must be governed, evaluated and explicitly released; no self-modifying code.

## API surface
GET /api/health; POST login, enroll/start, enroll/finish, logout. GET me, records (kind, limit, after), refs, dashboard, reports (month), route (month), rewards, notice, users, audit, privacy/export. POST records (idempotency-key + CSRF), import/rd, ai, ai/feedback, users/invite, users/revoke, credential/share, credential/unshare, credential/verify. Public verification accepts token in POST body only. Every authenticated mutation requires same-origin and CSRF token. All errors are explicit; 409 indicates state/version conflicts.

## Data structure
projects(tenant,id), users(id,tenant,project,username,role,region,encrypted MFA,password hash,active), invites(hash,scope,profile,encrypted MFA,expiry), sessions(hash,user,csrf,expiry,last seen), os_records(id,tenant,project,kind,region,owner,status,encrypted body,version,created,updated), os_audit(seq,scope,actor,action,object,at,previous,digest), mutations(user,key,fingerprint,response,created), throttles(key,count,until), ai_feedback(scope,agent,rating), credential_shares(hash,scope,credential,owner,expiry). FK and scoped indexes, transaction on writes. Typed schemas are in domain.js; encrypted payload includes title, creator and validated fields. Relational extension for dedicated high-volume analytical facts and evidence recommended.

## Release matrix
| Complete in this code | External/configuration dependency | Not yet complete |
|---|---|---|
| Identity, MFA, role/scope, project provisioning CLI | Secret manager, TLS, reverse proxy, identity recovery operator | Enterprise SSO/SCIM, full multi-project memberships |
| RD import, readiness, capacity planner, journeys, field/MIS workflows | Verified distance source; actual client master data | Live routing/holiday feeds, exact optimisation, GPS/evidence, file security pipeline |
| Reports, milestones, expenses, Hypercare, UAT, SOPs, rewards and share links | Approved KPI and commercial rules | Full billing reconciliation, telephony, external DMS/SFA/LMS integrations, notification delivery |
| Rules agents, live provider adapter, feedback | Client-approved AI contract and provider key/model | RAG over approved documents, evaluated tool-calling and operational-learning pipeline |
| PWA and encrypted draft queue | HTTPS, managed device, compatible browser | Background sync on restart, cross-browser/device field validation, native apps, localisation |
| SQLite scoped records, audit, privacy workflows | Encrypted host/storage, backups, retention and privacy owner | HA/replicated DB, central monitoring/SIEM, independent security validation |

## QA
npm test exercises all nine profiles, enrollment and OTP replay, cross-tenant and region isolation, spoofed role headers, CSRF, readiness and certification gates, schedule creation, optimistic conflicts, idempotency, credential revocation, privacy requests, masking, AI adapter with mocked provider and audit immutability. npm run demo:test preserves historical demo regression. Not evidence of complete system penetration testing or third-party approval.

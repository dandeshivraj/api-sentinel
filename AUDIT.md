# Assessment review · 15 December 2026

## Findings before changes

Baseline [f665d16](https://github.com/dandeshivraj/api-sentinel/commit/f665d16fb0d534e8e006b911b19108d135e3ba2f) matched public main. The working tree was clean. This section records the initial inspection. The verification section below records retests separately.

| Area | Evidence and priority |
| --- | --- |
| Test isolation | High. Running `npm test -- tests/api.test.js -t "inventory scopes"` alone failed with HTTP 401. The suite shared agents, one URL and earlier tests' data. Seven samples did not exercise the claimed 32-record cutoff. |
| Incident identity | High. An edit could replace the monitored URL while an unresolved incident remained attached to that ID. Results from a different target could then resolve it. Preserve history and require closure before changing targets. |
| Credentials | High. Headers are encrypted, but endpoint URLs are visible to their owner. Reject recognized credential-bearing query parameters before storage or transport. Review browser origins and cookie revocation. |
| Monitoring | Source review confirms Node HTTP(S) transport, timeout, DNS checks, database leases, a partial unique incident index and three-check thresholds. Test interrupted recovery, overlapping schedules and actual network measurements separately from the mock suite. |
| MERN and access | React uses Axios and authenticated Socket.IO refreshes. Express scopes queries by owner. Five Mongoose models back results, incidents, public pages and aggregation. Expand coverage of manual checks, history, analytics and incident access from a second account. |
| Evidence | Eight screenshots include a seeded dashboard. The add form and dedicated healthy and failed detail views are missing. Code0 is absent from the VS Code extension list. No Code0 usage can be credited. |
| Deployment | The app serves a combined origin locally. Vercel route fallback, Render startup, Atlas connectivity and same-site cookie requirements need explicit instructions. Standalone MongoDB does not guarantee multi-document rollback. No hosted deployment was verified. |

## Completed and verified locally

| Area | Evidence |
| --- | --- |
| Accounts and data isolation | Registration, bcrypt storage, login, session controls, rate limiting and cross-account access tests. Express restricts records by owner. Public responses omit private configuration. |
| Endpoints and history | Create, edit, delete, manual checks and latest 32 of 33 records. An unresolved incident now blocks URL replacement with HTTP 409. |
| Scheduling | Scheduled execution, competing claims, overlap prevention, stale results and replica-set rollback tested. Database claims protect writes. This does not guarantee exactly one network request after a worker crash or lease expiry. |
| Monitoring and incidents | Success, status mismatch, timeout, failure threshold, duplicate prevention, interrupted recovery, automatic closure and recurrence tested. |
| Presentation | Analytics calculations, authenticated Socket.IO isolation, public status, React forms and literal rendering of untrusted markup checked. |
| Network and secrets | Reviewed origin checks, cookie flags, redacted headers, bounded requests, DNS validation, private address blocking and redirect refusal. Common query credential names now fail before storage and before probing. Object-shaped injection inputs are covered. Existing stored URLs require separate review if previously used with secrets. |

### Controlled live run

A writable test account used a disposable MongoDB process and the local Express scheduler. Chrome opened the form and result views. Two public repository files returned HTTP 200. The icon passed twice. The README monitor deliberately expected 204 for three consecutive checks. One incident opened. After acknowledgement, setting the same target to expect 200 yielded two successes while still acknowledged and closure on the third. Both scheduled and manual checks contributed. Eight records gave five successes, 62.5% uptime and a mean of 115.69 ms (97.9–126.5 ms). This exercise measured status validation. It makes no claim about GitHub availability.

### Reproduction and results

- The isolated inventory test passed after giving API tests independent fixtures and sessions. The shuffled suite passed 29 tests before the final React rendering case was added.
- `npm run lint` passed. `npm test` passed 30 tests across five files. Automated probes use controlled responses. The separate HTTPS exercise above used real traffic.
- `npm run build` passed with two nonblocking Zod annotation warnings. `npm run smoke` verified readiness, SPA fallback, assets, CSP presence, production cookie options and closure of HTTP and Mongoose.
- `npm run screenshots -- --verify-only` passed on the local demo server. [All eight requested views](screenshots/README.md) are available. `npm audit` reported zero known vulnerabilities at review time.

## Completed but not verified

The [deployment instructions](DEPLOYMENT.md) and SPA rewrite are prepared. Hosted routing, cookies, WebSockets, proxy rate limits and network access still require a provider test.

## Pending user action

Complete the five [Code0 activities](CODE0_DEVELOPMENT_LOG.md) with genuine evidence before submission. For the walkthrough, explain a check from database claim to saved result, why streaks reset, and how owner filtering differs from public projection.

## Not implemented

No hosted deployment was performed. Cross-instance Socket.IO distribution and a separate durable job queue are outside this single-process implementation. Before wider use, prioritize outbound firewall rules and tests under sustained load.

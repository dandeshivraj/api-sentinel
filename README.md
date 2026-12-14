# API Sentinel

**Monitor. Detect. Resolve.**

API Sentinel is a MERN application for monitoring public HTTP APIs. It combines scheduled checks, performance analytics, incident management and public status pages in one workspace.

[Quick start](#run-locally) | [Architecture](#architecture) | [API reference](#api-guide) | [Tests](#verification) | [Assessment evidence](AUDIT.md) | [Deployment](DEPLOYMENT.md) | [Code0 log](CODE0_DEVELOPMENT_LOG.md)

## The problem

A developer can get a successful response now and still miss an outage that happened overnight. API Sentinel checks public HTTP endpoints on a schedule, records timing and status, groups repeated failures into incidents and publishes a selected view for service users.

## Key features

- **Monitoring** - Configure expected HTTP codes, encrypted headers, timeouts and intervals. Pause, resume or run a manual check.
- **Performance** - Compare uptime and response times across endpoints over 24 hours, 7 days or 30 days.
- **Incident management** - Open incidents after three consecutive failures, acknowledge them and track recovery.
- **Live updates** - Refresh private views through account-specific Socket.IO rooms.
- **Public communication** - Share selected service names, health, availability and incident summaries through a public link.

## Screenshots

These views use a read-only local demonstration account with simulated check history.

![Dashboard showing a labeled read-only demo](screenshots/dashboard.png)

[Login](screenshots/login.png) · [Endpoints](screenshots/endpoints.png) · [Analytics](screenshots/analytics.png) · [Incident timeline](screenshots/incident.png) · [Public status](screenshots/public.png) · [Tablet](screenshots/tablet.png) · [Mobile](screenshots/mobile.png)

### Live HTTPS validation

| [Add endpoint](screenshots/add-endpoint.png) | [Healthy checks](screenshots/healthy.png) | [Failed checks](screenshots/failed.png) |
| --- | --- | --- |
| ![Configure a public GET](screenshots/add-endpoint.png) | ![Two successful checks](screenshots/healthy.png) | ![Three status mismatches](screenshots/failed.png) |

These three captures use an isolated account and real requests to public repository files. The failed monitor deliberately expected 204 and received 200. The [assessment report](AUDIT.md) describes recovery and measured uptime.

## Technology stack

| Layer    | Tools                                                                                |
| -------- | ------------------------------------------------------------------------------------ |
| Frontend | React 19, Vite, Tailwind CSS, React Router, Axios, Recharts, Lucide, React Hook Form |
| Backend  | Node.js, Express 5, Socket.IO, Zod, JWT, bcryptjs                                    |
| Data     | MongoDB, Mongoose, aggregation pipelines, retention indexes                          |
| Quality  | Vitest, React Testing Library, Supertest, Playwright Core, ESLint                    |

## Run locally

Use Node 24 LTS or newer, npm and either a running MongoDB service or an Atlas database. Development connects to the real database with Mongoose. Only the automated integration and smoke tests use mongodb-memory-server-core and may download a MongoDB binary on first use.

Clone the repository and open its root directory. Both the frontend and backend use the root package manifest. On Windows with MongoDB installed as a service, run the following in PowerShell.

```powershell
Get-Service -Name MongoDB
# If stopped, run Start-Service -Name MongoDB in an elevated PowerShell.
npm.cmd ci
```

### Start the frontend and backend together

```powershell
npm.cmd run dev
```

Open **http://localhost:5173**. This command starts Express, Vite, Socket.IO and the scheduler. Check API readiness from a second terminal with `Invoke-RestMethod http://localhost:5173/health`. Stop with Ctrl+C before starting another copy. Restart after editing server files or environment settings.

Development uses the `sentinel` database on loopback port 27017 when no URI is set. A missing .env is fine. The development signing key persists in ignored `.local/key`. Preserve that file if you have encrypted headers. The app does not manage the Windows service and never starts a replacement database after connection failure.

For Atlas, copy `.env.example` to `.env` if the file does not yet exist, then set MONGO_URI to your Atlas connection string with a database name. Use a dedicated database user, URL-encode credentials and allow your client IP in Atlas. Never put the URI in a VITE_ variable. If no database name is supplied, the app uses sentinel. Shell variables override matching .env keys.

Older installations may have WiredTiger files in `.local/db`. These files are left in place. Switching URIs does not import them automatically. Preserve a backup and migrate data from the old instance before retiring it. Never point two MongoDB processes at one data directory.

Register with an email and a password of at least 10 characters and at most 72 UTF-8 bytes. Add a public health URL you control. The first check is due immediately. Open the endpoint to see results, run a check, pause, edit or delete. Deleting also removes associated check history and incidents. Only configure methods safe to repeat. There is no request body.

### Optional local demonstration

For a fresh local demo, set `DEMO_PASSWORD` in a private `.env` file. Choose a unique password between 10 characters and 72 UTF-8 bytes. With the default local database running, execute `npm.cmd run seed` once in a second terminal. Sign in as **demo@sentinel.test** using that password. The account is read-only, has six simulated services, a week of generated history, example incidents and a public demo page. Its example URLs use the reserved .invalid domain and are scheduled outside the demo lifetime. The sample ages as time passes. Select 7 or 30 days for older history. The script refuses production, any URI other than the exact default loopback URI and existing demo accounts. Use a separate registration for actual measurements.

## Architecture

```mermaid
flowchart LR
  UI[React + Vite] -->|Axios and cookie| API[Express routes]
  API -->|Mongoose| DB[(MongoDB)]
  API -->|manual check| Engine[Monitoring engine]
  Tick[One second scheduler] -->|due endpoints| Engine
  Engine --> Guard[URL and DNS validation]
  Guard -->|pinned HTTP request| Target[Public API]
  Engine -->|result and streaks| DB
  Engine --> Incidents[Incident lifecycle]
  Incidents --> DB
  Engine --> IO[Socket.IO account room]
  API --> IO
  IO -->|refresh| UI
  Visitor[Anonymous visitor] --> Public[Public projection]
  Public --> DB
```

React Router handles private and public views. React Hook Form, Zod, Tailwind CSS, Lucide and Recharts provide forms and visuals. The Express 5 API uses Mongoose, bcryptjs and signed JWT cookies. The process polls indexed due times instead of creating a separate timer per endpoint. A single worker suffices for local and small single-instance deployments.

## Project structure

```text
api-sentinel/
|-- server/          Express API, database, monitoring and scheduler
|-- src/             React application and styles
|-- tests/           Automated checks and screenshot runner
|-- screenshots/     Browser captures
|-- .env.example     Environment template
|-- index.html       Browser entry point
|-- package.json     Shared npm scripts and dependencies
+-- vite.config.js   Frontend build and Vitest configuration
```

### Source guide

| Directory                                                          | Responsibilities                                                                   |
| ------------------------------------------------------------------ | ---------------------------------------------------------------------------------- |
| server/local.js, env.js, database.js, start.js, app.js             | Development database, lifecycle, middleware, HTTP and socket authentication        |
| server/models.js, auth.js                                          | Schemas, identity, password hashing and revocation                                 |
| server/endpoints.js, probe.js, engine.js, writes.js                | Owner-scoped CRUD, encrypted headers, DNS checks, scheduling and streaks           |
| server/analytics.js, incidents.js, pages.js                        | Time windows, incident timeline, public projections                                |
| server/seed.js                                                     | Optional local sample account                                                      |
| src/main.jsx, ui.jsx, style.css                                    | Shell, routes, shared state, formatting and responsive design                      |
| src/forms.jsx, endpoints.jsx, charts.jsx, incidents.jsx, pages.jsx | Product views and controls                                                         |
| tests/                                                             | API integration, probe and component suites, production smoke and browser captures |
| screenshots/                                                       | Chrome captures and checklist                                                      |

## Database structure

| Collection model | Important fields and indexes                                                                                                                                  |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| User             | Unique normalized email, bcrypt hash, session version and demo flag                                                                                           |
| Endpoint         | Owner, method, URL, interval, expected codes, timeout, encrypted headers, counters, current state. Indexed by owner and by active/due time                    |
| MonitoringResult | Owner and endpoint references, completion time, status, elapsed ms, success and error. Indexed by owner, endpoint and time. TTL of 35 days                    |
| Incident         | Owner and endpoint, severity, start, detection, acknowledgement, resolution and duration. A partial unique index limits each endpoint to one ongoing incident |
| StatusPage       | Owner, unique random slug, page name and explicitly selected endpoint references                                                                              |

## Monitoring engine

1. Every second the scheduler finds due active endpoints with a shared cap of 12 manual and scheduled checks per process. A conditional MongoDB update claims an endpoint for 60 seconds. Competing requests return 409, while expired claims can be reclaimed. Manual checks are limited to 30 per account per minute and return 429 when capacity or rate limits are reached. The next interval begins at completion.
2. The engine measures DNS through response headers or failure with a monotonic clock. It discards bodies and records elapsed milliseconds as both latency and check duration. A match against the configured HTTP codes counts as success. A slow success of at least 1 second counts toward uptime and displays degraded health.

### Incident detection and recovery

1. One or two failures mark a service degraded. Three consecutive failures mark it down and open an incident dated to the first failure. A timeout or connection failure is critical, 5xx is high, 4xx medium and other unexpected codes low. Acknowledgement leaves the incident ongoing.
2. Three consecutive successes close the incident. Until then recovery is degraded. A new failure resets the recovery counter. Manual closure is available. Manual resolution resets both streaks. A new incident requires three fresh failures and starts at the first of those failures. Changing the URL, method or expected codes resets the latest reading and streaks. Existing incident history stays attached to the endpoint.

### Performance analytics

Uptime is 100 × successful checks / recorded checks. It is sample-weighted across endpoints. Pauses and missed checks add no samples. No samples show a dash. Latency includes failures. MongoDB groups results into UTC hour, six-hour or daily buckets over rolling 24-hour, 7-day and 30-day windows. Performance charts leave gaps for unmeasured intervals. The incident chart shows zero for intervals without incident starts. Endpoint status and active incident counts always reflect current state.

Authenticated socket updates carry only a refresh signal. The client reloads account-scoped data and polls every 30 seconds if disconnected. Public pages refresh every 30 seconds.

## API guide

All paths below use the `/api` prefix except `GET /health`. Requests and success responses use JSON objects or lists. Errors use `{"error":"message"}`. Private routes require the session cookie. List routes accept `limit` from 1 to 100 and `skip` from 0 to 100000. Default page size is 50.

| Method           | Path                                                                      | Purpose                                                                                                    |
| ---------------- | ------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| POST             | /auth/register, /auth/login                                               | Supply email and password. Returns profile and cookie                                                      |
| GET, POST        | /auth/me, /auth/logout respectively                                       | Current profile or revoke all account sessions                                                             |
| GET, POST        | /endpoints                                                                | List or create, up to 100 per account                                                                      |
| GET, PUT, DELETE | /endpoints/:id                                                            | Read, replace configuration or remove                                                                      |
| PATCH            | /endpoints/:id/pause, /endpoints/:id/resume                               | Disable or re-enable scheduling                                                                            |
| POST             | /endpoints/:id/check                                                      | Execute now and return the result                                                                          |
| GET              | /dashboard/inventory                                                      | Lightweight data for view=endpoints, pages or incidents. Endpoint history is limited to the last 32 checks |
| GET              | /dashboard/overview, /dashboard/health-history                            | Shared snapshot with items, summary, trend, comparison, active and events. Pass days=1, 7 or 30            |
| GET              | /dashboard/activity, /monitoring/results, /monitoring/results/:endpointId | Newest checks first                                                                                        |
| GET              | /monitoring/analytics/:endpointId                                         | Single-service snapshot with the same days filter                                                          |
| GET              | /incidents, /incidents/:id                                                | Filter by state and severity or get an incident with related checks                                        |
| PATCH            | /incidents/:id/acknowledge, /incidents/:id/resolve                        | Record a transition                                                                                        |
| GET, POST        | /status-pages                                                             | List or publish with name and services array of owned endpoint IDs                                         |
| PUT, DELETE      | /status-pages/:id                                                         | Change selection or unpublish                                                                              |
| GET              | /public/status/:slug                                                      | Anonymous public data for /status/:slug                                                                    |

Example endpoint payload, with an illustrative URL to replace with your own service

```json
{
  "name": "Orders",
  "url": "https://api.example.com/health",
  "description": "Readiness check",
  "method": "GET",
  "interval": 60,
  "timeout": 10,
  "expected": [200, 204],
  "headers": { "Accept": "application/json" }
}
```

Supported methods include GET, HEAD, OPTIONS, POST, PUT, PATCH and DELETE. Interval is 30–86400 seconds. Timeout is 1–20 seconds. Send a JSON header object over HTTPS only. Omitting headers preserves them for an unchanged URL. An empty object clears them. A URL change returns HTTP 409 while an incident is open or acknowledged. Resolve it first. Changing the URL clears old headers unless explicitly replaced.

## Security and configuration

- Seven-day HttpOnly SameSite=Lax session cookie. Production uses a Secure, host-only `__Host-session` cookie. Logout increments the account token version and disconnects sockets. Passwords use bcrypt cost 12.
- Helmet, exact-origin CORS and origin checks, rate limits, bounded JSON bodies, validated identifiers and typed filters. Private records use the authenticated owner. React renders server values as text.
- Only HTTP and HTTPS default ports are permitted. Redirects, embedded credentials and common credential query keys such as api_key and access_token are rejected. Custom parameters and paths can still contain sensitive values. Each hostname check uses an absolute DNS name, rejects mixed or nonpublic answers and pins the selected address while retaining the original hostname for TLS. Host interface addresses at startup and configured PROBE_DENY_CIDRS are blocked. Validate deployment-specific egress rules separately. A publicly routable address can still point at infrastructure owned by the operator.
- Header values use AES-256-GCM with an HKDF-derived key. They are excluded from responses. Request logs record methods, route templates and status. Keep secrets out of URLs, descriptions and service names. The owner can see URLs. Public pages expose the page name, selected service names and states, combined uptime and up to 20 incident state/date summaries.
- Copy `.env.example` to `.env` only to override defaults. Keep real secrets out of Git. Rotating JWT_SECRET invalidates sessions and requires re-entering encrypted headers.

| Variable         | Usage                                                                                                                        |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| NODE_ENV         | Set to production for npm start                                                                                              |
| MONGO_URI        | Local or Atlas MongoDB URI. Required in production. MONGODB_URI remains a legacy alias when MONGO_URI is unset.              |
| JWT_SECRET       | Stable server-only secret. Generate with node -e "console.log(require('node:crypto').randomBytes(48).toString('hex'))"       |
| ORIGIN           | Exact browser origin without trailing slash. Defaults to http://localhost:5173 locally. Production requires HTTPS            |
| PROBE_DENY_CIDRS | Optional comma-separated IPv4 and IPv6 networks to block, including publicly routed internal services. Restart after changes |
| DEMO_PASSWORD    | Private local seed and screenshot password. Leave unset in production.                                                       |
| PORT             | HTTP listener, default 5173                                                                                                  |
| VITE_API_URL     | Public build-time API prefix. Defaults to /api. Use an absolute URL ending in /api for separate same-site hosting            |

### Production build and startup

Use one always-running Node web service and a dedicated MongoDB database, for example a Node host with Atlas. Build with `npm ci --include=dev && npm run build` and start with `npm start`. Configure HTTPS termination, production variables, WebSocket forwarding, restricted database access and health checks on `/health`. Set the application origin to the browser-facing domain. Serve the built SPA and API together for the simplest cookie configuration. A separate static host needs SPA rewrites, a same-site API domain, and a rebuilt VITE_API_URL. Verify proxy IP handling before relying on per-client rate limits. SIGTERM and SIGINT stop scheduling, drain checks and close database connections. No external deployment has been performed.

## Verification

```sh
npm run lint
npm test
npm run build
npm run smoke
```

Vitest, Supertest and React Testing Library cover sessions, ownership, configuration changes, scheduled execution, overlap prevention, timeout and HTTP classifications, DNS checks, recovery, aggregation, socket isolation, public redaction, forms, loading and errors. Tests use a disposable standalone MongoDB server and a single-member replica set with mocked outbound probes. The suite covers competing claims, stale workers, transaction rollback and manual incident recurrence. The smoke command uses an isolated production configuration and the built frontend. With Chrome installed and the seeded dev server running, `npm run screenshots` refreshes the eight standard images. Add `-- --verify-only` to preserve captures. To check test independence run `npm test -- --sequence.shuffle --sequence.seed=2512`. See [capture checklist](screenshots/README.md).

## Known limitations

- Deploy one instance. Endpoint claims are database-backed, but account inventory serialization, rate limits, concurrency budgets and socket rooms are process-local. Multi-instance deployment needs coordinated quotas and socket delivery.
- Use a MongoDB replica set or mongos for transactional check results, incident transitions and endpoint deletion. The standalone local database supports individual atomic writes only. An interruption between related writes can leave partial state. External HTTP requests cannot be rolled back, so monitoring targets must be safe to call repeatedly.
- Restrict signups and outbound network access before opening an untrusted public monitoring service. Add destination verification, workload quotas, private infrastructure deny rules and operational alerts. A sleeping host cannot provide continuous monitoring.
- No body matching, custom request payloads, notifications or multiple probe locations. DNS lookup time is bounded for the check but the underlying OS lookup can finish later. Only the first validated address is tried.
- The seed is a static snapshot. Its measurements expire under the same retention policy. The dashboard shows the latest five endpoints and eight checks. Tables and longer histories are available via the relevant routes.
- Local Windows verification covered Chrome and mocked monitoring. External target reachability, hosting provider configuration and multi-browser compatibility remain deployment checks.

## Future enhancements

- Surface stale checks and scheduler delays separately from service failures.
- Add notification channels and destination ownership verification.
- Benchmark long analytics windows and evaluate pre-aggregated history.
- Add continuous integration for installation, tests, build and smoke checks.

## AI development experience and Code0

OpenAI Codex assisted with implementing the monitoring workflow, reviewing the database and scheduler, and running regression tests. Examples include the stale-worker and transaction rollback cases in [the engine suite](tests/engine.test.js). No Code0 sessions were recorded for this implementation. The [development log](CODE0_DEVELOPMENT_LOG.md) contains installation instructions and five pending activities. Record actual prompts, suggestions, independent edits and verification before claiming Code0 experience.

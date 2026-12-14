# Deployment runbook

Prepared for a single always-on Node service. Hosted deployment is unverified. Redis is unnecessary for this topology. Scheduling and live notifications run inside the API process.

## Choose domains first

Use HTTPS on sibling domains you control, such as app.example.com for Vercel and api.example.com for Render. The secure session cookie is host-only and uses SameSite=Lax. The default vercel.app and onrender.com domains are cross-site and can prevent authenticated browser requests. Without a shared domain, serve both the built frontend and API on Render, use its HTTPS origin for ORIGIN and build with VITE_API_URL=/api. Skip Vercel in that case.

## MongoDB Atlas

1. Create an [Atlas cluster and database user](https://www.mongodb.com/docs/atlas/connect-to-database-deployment/). Grant readWrite on a dedicated sentinel database only.
2. Create the Render service and allow its [outbound IP ranges](https://render.com/docs/outbound-ip-addresses/) in Atlas. Avoid unrestricted network access.
3. Select the Node driver connection string. Encode credentials, include the sentinel database name before the query string and save the result only as MONGO_URI in Render. Keep TLS enabled.

## Render backend

Create a [Node web service](https://render.com/docs/web-services) from main at the repository root. Use Node 24, one instance and an [always-on plan](https://render.com/docs/free) to avoid missed checks during idle periods.

- Build with `npm ci --include=dev && npm run build`. Start with `npm start`. Keep the provider PORT and set health checks to `/health`.
- Set NODE_ENV=production, ORIGIN=https://app.example.com (exact browser origin without trailing slash), MONGO_URI and JWT_SECRET. Generate a unique stable secret locally with `node -e "console.log(require('node:crypto').randomBytes(48).toString('hex'))"`. Keep it private. Rotation also affects encrypted monitoring headers. Omit DEMO_PASSWORD.
- Attach the API domain. Allow WebSockets on /socket.io/. Set PROBE_DENY_CIDRS for sensitive public infrastructure and restrict network egress independently. Verify how the proxy reports client IPs before relying on rate limits.

## Vercel frontend

Import the repository as [Vite on Vercel](https://vercel.com/docs/frameworks/frontend/vite) with root at the repository, Node 24, install command `npm ci --include=dev`, build command `npm run build` and output directory `dist`. Attach the frontend domain. Set only the public VITE_API_URL=https://api.example.com/api for the client and rebuild after changes. The included vercel.json handles deep links. Configure security headers at the static host separately since Express only sets headers on responses it serves.

## Verify after deployment

Check that /health returns ready=true on the API. In a browser register, reload /analytics, confirm the session persists and check for a live socket. Add a safe endpoint you control, wait for a scheduled check, confirm another tab updates and verify the public link in a private window. Restart Render and verify persisted history and resumed scheduling. Check logs for connection errors without printing credentials.

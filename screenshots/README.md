# Capture checklist

- [x] [Login](login.png)
- [x] [Main dashboard](dashboard.png) at 1440 px
- [x] [Add endpoint form](add-endpoint.png)
- [x] [Healthy API and check history](healthy.png)
- [x] [Failed status validation](failed.png)
- [x] [Incident management and timeline](incident.png)
- [x] [Seven-day analytics](analytics.png)
- [x] [Public status after clearing cookies](public.png)

Additional views include [searchable endpoints](endpoints.png), [tablet at 820 px](tablet.png) and [mobile at 390 px](mobile.png).

## Refresh the evidence

Follow the [local demo instructions](../README.md#optional-local-demonstration) with a private DEMO_PASSWORD and Chrome installed. Running `npm run screenshots` replaces the eight standard captures including the read-only simulated history. Use `npm run screenshots -- --verify-only` to exercise those views without replacing images.

The form, healthy and failed captures came from a separate writable test account. To reproduce them, open Endpoints, fill the form with a public test URL you control and capture before saving. Save and open the detail view after two successful checks. For a second URL that returns 200, intentionally expect 204 for three checks and capture the failed history. Restore the expected status and verify recovery. This measures validation behavior, not an upstream outage.

Review each new image for names, credentials and private URLs before publishing.

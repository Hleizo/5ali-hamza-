# Daftari deployment settings

No deployment is needed for local development. Keep the source checkout private. The two processes use separate lockfiles and Node 24. Both builds need the repository root as the working directory because the API shares the frontend's accounting, search, reminders and model source.

## Future Render configuration

| Setting | Backend | Frontend |
| --- | --- | --- |
| Service type | Web Service, Node | Static Site |
| Root directory | Leave blank | Leave blank |
| Build command | `npm ci --prefix backend --include=dev && npm run build --prefix backend` | `npm ci --include=dev && npm run build` |
| Start command | `npm start --prefix backend` | None |
| Publish directory | None | `out` |
| Health check | `/health` | None |
| Node version | `NODE_VERSION=24` | `NODE_VERSION=24` |

Set NODE_ENV to production on the API. Let Render provide PORT. Set SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY and OWNER_USER_ID privately on the API from the existing configuration. Use FRONTEND_URL for the exact HTTPS origin of the static site. Do not upload backend/.env or put those settings in the frontend. The application uses the owner's access token to reach Supabase under RLS. There is no service role key to configure.

Use same-site HTTPS hostnames such as app.example.com and api.example.com. Set NEXT_PUBLIC_API_URL on the static site to the API origin without a trailing slash, for example https://api.example.com. Build again after any address change. Use an existing domain or the same-origin option below. Cross-site cookies can be blocked by mobile browsers.

For a single origin, leave NEXT_PUBLIC_API_URL unset and configure these two static-site rewrites to the API's HTTPS address. Keep the wildcard path. Confirm the hosting proxy forwards cookies, Set-Cookie, Origin and POST/PUT bodies. If it does not, use the same-site hostnames above.

| Source | Destination example | Action |
| --- | --- | --- |
| /api/* | https://api.example.com/api/* | Rewrite |
| /auth/* | https://api.example.com/auth/* | Rewrite |

Never apply a site-wide rewrite to index.html. The /admin/ and /manager/ entry pages are included in the static export. Keep any custom CSP connect-src directive consistent with the chosen API origin. Only publish out/. Neither build runs migrations.

## Before use

1. Check GET /health and verify an unauthenticated request to /api/book is rejected.
2. Sign in privately from the final frontend origin. Confirm reload, session renewal and logout on each target browser.
3. If an existing book needs importing, keep the destination empty. Use the browser and origin where the IndexedDB book lives for the preview, or use its exported JSON on the new origin. Browser storage is isolated by scheme, host and port.
4. Keep a private offline backup. Verify totals per warehouse before authorizing an import. Check document downloads and reports after reconciliation. Do not use real transactions as test fixtures.

See [Render web services](https://render.com/docs/web-services), [static sites](https://render.com/docs/static-sites) and [monorepo support](https://render.com/docs/monorepo-support).

# Daftari backend

Use Node 24 from this directory. Keep the six environment settings in the untracked .env file or the host environment. Process settings take precedence. The frontend continues to use IndexedDB. Nothing here imports, replaces or syncs a local book.

## Commands

- `npm ci` installs the locked dependencies on a fresh checkout.
- `npm run dev` starts the watch server.
- `npm run check` type checks. `npm test` builds and runs HTTP tests with an injected identity verifier and disposable in-memory PostgreSQL tests with simulated Auth and Storage schemas. No live credentials are needed for tests.
- `npm run build` compiles TypeScript. `npm start` runs the compiled server.
- After building, `npm run check:connection` checks the Auth settings endpoint using the publishable key. It does not sign in, validate the configured owner's identity or access application tables.

## Session and requests

GET /health checks liveness. POST /auth/login accepts email and password from the configured frontend origin. POST /auth/refresh rotates the session. POST /auth/logout clears cookies and requests local session revocation. Auth routes require a matching Origin. The backend stores session credentials in HTTP-only browser cookies, secure in production. Never put a service key in the frontend. Protected routes also accept a Supabase access token in the Authorization Bearer header.

GET /api/session checks the verified Supabase user against OWNER_USER_ID. Missing or invalid credentials return 401, other users receive 403, and verification failures return 503. There is no signup route. A separate, isolated demo remains available at /?demo.

## API contract

- GET /api/book returns a Book and the server ledger. Pass since with the last revision for a lightweight check. Unchanged results return 204. Private responses use no-store.
- POST /api/book accepts rev, key (one UUID per operation), action, optional reason, patch and optional importing. The patch contains complete changed records keyed by collection, a profile when changed, seen keys and retired task IDs. The backend verifies the proposed state and applies it in one transaction. Use this endpoint for related changes such as a new contact plus sale, payment, and task. Retries must reuse the exact payload and key. A stale revision or conflicting retry returns 409.
- GET /api/{collection} supports offset, limit (1–200), id, q, w, from and to where applicable. Lists return rev, total and items. GET /api/reports and /api/dashboard also support account and category. GET /api/search accepts a local Arabic question via q. GET /api/backup returns the currently committed structured records. The browser includes private file bytes in the downloadable backup.
- POST /api/{resource} supports individual master records, tasks, documents and transactions. Supply rev, key and data in the shared model shape. The resource can specify the transaction kind. POST /api/reverse accepts data.id and a reason. Use the batch path for simultaneous edits. Transactions are reversed and corrected with history retained. Use archives for business records.
- PUT /api/files/{hash} takes the binary body and its matching MIME type. GET on the same path streams the verified file. Use a SHA-256 hex digest. Private paths are scoped to the owner. File metadata is committed separately from object transfer. A retry reuses the same object. Failed metadata writes can leave an unlinked private file.
- Monetary values on the wire are integer fils. Decimal fields such as unit prices and quantities are strings. The API converts to exact JOD for PostgreSQL. Database balances are compared with the server ledger before returning the book. The browser uses that ledger for reports and runs the same domain code for form previews.
- The shared TypeScript modules are generated from the root src directory by scripts/domain.mjs on build, dev startup and check. Restart backend development after editing the shared sources.

## Database

The two applied migrations live in supabase/migrations. Never replay or edit applied migrations. Keep daftari_private outside exposed schemas and RLS enabled. Confirm the project reference before running remote CLI operations.

- database/verify_catalog.sql reads metadata. Pipe the CLI JSON result of db query with --read-only to node tests/compare-catalog.mjs to compare against a fresh in-memory installation.
- database/verify_access_and_posting.sql and database/verify_sync.sql exercise simulated database claims with rolled-back fixtures on an empty installation only. Sequences can advance. Never run test fixtures against actual books.
- Tests use disposable PostgreSQL and simulated Auth and object storage. Browser tests require a compiled backend and locally served frontend. Run node tests/sync.mjs from the project root to test migration approval, session renewal and two contexts.

See [the integration report](INTEGRATION.md) and [Render settings](DEPLOYMENT.md).

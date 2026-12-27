# Daftari integration and verification report

## What the application uses

The owner workspace opens only after authenticated access. The browser loads one consistent snapshot through Remote in src/remote.ts. Every owner mutation goes through a single save path. Changes are sent as a patch with a revision and an operation UUID. The backend validates the proposed book and computes balances with the same exact decimal code used for previews. PostgreSQL commits related changes together, checks the balances and retains audit history. The browser waits for the committed snapshot. Failed writes do not switch to IndexedDB.

The common snapshot avoids separate calls for every card, filter or navigation action. The API returns 204 for an unchanged revision. The visible workspace polls every 30 seconds and on reconnection or visibility changes. An open dirty form blocks replacement with another device's copy. Stale commits are rejected. Leave the form and review the latest data before entering a conflicting change again.

## Feature checklist

All owner data below uses GET and POST /api/book. The resource names in the third column are additional REST views or commands under /api. The browser also uses /auth, /api/files and /api/backup directly.

| Frontend feature | Implementation | Resource or operation |
| --- | --- | --- |
| Arabic login, session renewal, logout, protected routes | Supabase Auth, owner UUID verification, HTTP-only cookies and per-request user tokens | /auth/login, /auth/refresh, /auth/logout, session |
| Setup, business details, logo, terms and templates | Singleton profile, private attachment, initial warehouse, cashbox and optional opening in one transaction | owner, profile, settings, admin |
| Numbering, taxes, period locking, display and alert settings | Persisted profile with lock enforced during posting | profile, settings |
| Independent warehouses, activities, fields, units and expense categories | Warehouse-scoped catalog and archive status | warehouses, categories |
| Stock, SKUs, costs, thresholds and transfers | Product scope, weighted-average carrying value and movement ledger | inventory, products, stock, moves, movements |
| Customers, suppliers, company logos, credit terms, contact statements | Shared contacts directory, as used by the original UI. Customer and supplier endpoints expose this same directory | contacts, customers, suppliers, companies |
| Cashboxes, bank and shared accounts | Ledger balances, cash count differences, owner deposits and withdrawals | accounts, cashboxes, banks, counts, deposits, withdrawals |
| Opening cash, opening debts and financial transfers | Source account checks, paired journals and consolidation | opening, receivables, payables, transfers |
| Sales, purchases, taxes, discounts and returns | Posted invoices and lines with original references and stock safeguards | sales, purchases, invoices, items, returns, purchaseReturns |
| Credit, partial settlement and installments | Obligations, schedule, allocations, generated initial payments and checked remaining amounts | payments, receipts, receivables, payables, balances |
| Expenses and repeating expense reminders | Posting and linked task in one save | expenses, tasks |
| Drafts, corrections, reversals and audit | Drafts excluded from balances. Corrections retain original entries, reason and operation history | entries, transactions, reverse, journal, audit |
| Invoice copies, receipts, quotations, statements and company datasheets | Versioned records and immutable print snapshots, with logos and images linked by ID | documents, receiptDocuments, quotations, datasheets |
| Camera, image and PDF attachments, OCR | Authenticated private object storage by owner and content hash. Recognition and user review stay on device | files, attachments |
| Manager, calendar, appointments, repeats, reminders, seen state | Stored tasks and reminder receipts. Notifications run while the app is open | tasks, appointments, reminders, seen |
| Dashboard, debt aging, projections, reports, charts, dates and filters | Server ledger checked against database balances. Interactive filtering and drawing remain on the device | dashboard, reports, balances |
| Search and Arabic question interface | Search remains local. The owner assistant sends questions to the authenticated backend, where Cloudflare Workers AI classifies intent and deterministic ledger logic supplies answers and draft previews. Online demo questions go to a public, read-only endpoint that evaluates only the generated synthetic sample book; offline demo search remains local. | search, /api/assistant/ask, /api/assistant/demo/ask |
| Printing, PDF, sharing, spreadsheet and calendar exports | Existing device renderers use connected records and downloaded assets | documents, reports, tasks |
| Backup, preview, restore and IndexedDB migration | Full structured backup plus private files. Hash, duplicate, reference, and financial checks, confirmation and result counts | backup, files, book |
| Demo, animations, RTL, mobile controls and navigation | Separate synthetic demo; AI demo access is read-only, rate-limited, and capped at 1,000 estimated Cloudflare units per backend process per UTC day. It never receives or stores owner book data. Offline search remains local. | /?demo, /api/assistant/demo/* |

## Tests and evidence

| Environment | Result |
| --- | --- |
| Live owner sign-in | Owner confirmed private login opened setup. No credentials were collected. |
| Live Supabase CLI | Two matching migrations, no pending changes. 22 tables, 235 columns, 4 views, 66 foreign keys, 85 other constraints, 54 indexes, 14 triggers, 14 functions, 20 business policies, 4 storage policies, one private bucket and effective grants matched a clean installation. |
| Live PostgreSQL rollback checks | Owner and non-owner simulated claims, anonymous denial, posting, exact balances, partial payments, retries, overpayment, inventory, warehouse isolation, setup, manager estimates, stale revisions, and rollback passed. Sequence numbers can advance. |
| Live Storage | CLI upload and download of a uniquely named public icon matched byte for byte. Anonymous download was denied. The test object was removed. |
| Cleanup | One matching owner. Zero profiles, entries, warehouses, tasks, attachments, stored objects or audit records at verification. |
| Local servers | Both development servers responded. Health returned 200. A missing token returned 401 and an untrusted origin returned 403. |
| Backend | TypeScript, production compilation and all five test groups passed. Tests use isolated PostgreSQL, simulated identity and storage, and a mocked network transport for the real SDK adapter. |
| Frontend | TypeScript, lint, static production build and all 13 unit tests passed. |
| Browser | Design, mobile, deterministic assistant, activity, reminders, CSP, offline demo, OCR, documents, owner flow and two-context sync passed. The owner test exercised a logo, partial sale, balance, backup, restore, 30 warehouses, a long invoice and PDF download. |
| Isolated migration | No writes on preview. Confirmed import into a disposable database preserved IndexedDB and the second browser received the balance. Refresh and logout passed. |

## Limits and operating decisions

- No customer book has been imported. Opening a new warehouse or saving an attachment initializes the destination. If the old local book is required, preview it before doing either. Use the original browser origin or an exported backup. Download the backup, compare totals and only confirm when ready. Populated remote books cannot be overwritten or merged automatically.
- Browser restore rejects backups of 300 MiB or larger. API JSON requests are limited to 16 MiB, excluding separately uploaded attachments of up to 15 MiB each. Large imports may need a separately designed staged importer. Attachments uploaded before a failed transaction can remain private and unlinked.
- A complete changed snapshot is transferred after commits. Filtered lists support pagination. Very large books still incur full-snapshot processing. No high-concurrency load benchmark was performed.
- A real owner browser upload, session renewal and logout were not exercised against the production account. The CLI storage test and isolated session tests cover different parts of that path. No browser data from the user's authenticated session was inspected.
- The service worker caches the application shell and supports the separate demo. Owner writes require connectivity. API addresses, trusted origins and secure cookies must be configured for the final hosts. See [deployment settings](DEPLOYMENT.md).
- No Render deployment, public publishing, paid service, OpenAI or WhatsApp integration was performed.

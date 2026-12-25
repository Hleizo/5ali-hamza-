# Verification notes

All checks used fictional records in separate browser contexts. Local time zone was Asia/Amman. The static export was served at http://127.0.0.1:4173/.

## Accounting and persistence

- TypeScript, ESLint, static export and 13 Node tests passed. The Node tests include fake IndexedDB transactions. Browser runs use real IndexedDB.
- The sample journal balanced. Cash 960.000, receivables 120.000, payables 200.000, projected cash 760.000, net cash movement −40.000, inventory 7 units at 210.000 and profit 90.000 JOD. Correcting transport from 20.000 to 25.000 retained the original and produced cash 955.000 and profit 85.000.
- Tested preserved stock value, incompatible transfers, shared accounts, dates, draft isolation, 0.125 JOD, half-up rounding, missing cost suppression, taxes, split allocations, overpayment, reversal dependencies, period lock, returns, installments, idempotency and all seven Arabic queries.

## Browser checks

- Chromium and WebKit in Playwright touch emulation, reduced motion, 320, 360, 390 and 430px Home, warehouse sheet and browser back, ledger, projection, payment validation, Arabic digits, invoice PDF download, manager, admin, save and reload. Tested a reduced viewport for keyboard space. WebKit ignores the Chromium keyboard viewport setting.
- Inspected screenshots of Home, privacy, setup, empty cashbook, warehouse picker, cash statement, payment, manager, admin and preview. Checked grayscale with icons hidden, 200% text at 320px, a long company name, long amounts including −1,234,567.890, 30 warehouses, 210 extra history entries, header hide/reveal and pagination. Reviewed a rendered four-page A4 invoice with a logo and a long Arabic name.
- Chromium offline checks include a slowed first load, cached navigation and direct URLs, a correction, reporting, PDF and XLSX downloads, questions, offline OCR on images and a synthetic Arabic and English scanned PDF, embedded PDF text, duplicate warning, drafts, English datasheet saving and duplication, agenda completion, double submission, simulated storage failure with retry and reload, and validated backup restoration with original attachments in a second context. The tests monitor application requests for off-origin HTTP traffic.
- The design suite checks touch swipes in the illustrated setup, pause and resume, cash and debt chart switching, privacy masking, drag and button dismissal, Escape, and the reduced-motion preference. It also checks for horizontal overflow at phone, tablet and desktop sizes. The separate preview script records a payment of 50.000 JOD in a clean demo context.
- `tests/activity.mjs` exercises the month calendar, year rollover, appointment date, report filtering, comparisons, cash timeline, donut drill-down, alert dismissal and reload in Chromium and WebKit. `tests/alerts.mjs` advances the clock during a draft and an open sheet, checks for a single notification and verifies that dismissal preserves unsaved changes.
- Reproduce using the README commands. Test artifacts are local in `test-results/` and are excluded from version control.

## OCR observation

The synthetic image-only PDF produced the correct company and amount. The reference was read as `7X-486` instead of `ZX-486` after the English recognition pass. The scan test verifies text extraction and logs field accuracy separately. Always check references against the original. No unreviewed import posts a journal entry.

## Limits

Browser emulation cannot establish physical iPhone or Android keyboard, safe-area, camera, install or native share behavior. OCR and local question matching depend on layout and phrasing. Review extracted fields before saving. Large histories are paginated for display, but the current local adapter reads and validates a whole book. Storage and practical backup size depend on device memory and browser quota. No real owner data or production deployment was used.

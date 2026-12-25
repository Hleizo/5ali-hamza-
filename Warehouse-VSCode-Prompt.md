# Build دفتري | Mobile warehouse and cash management for a Jordanian business

Read this entire file before editing. This is the complete task for the VS Code coding agent. Everything needed to decide the layout, copy, interactions, features and tests is included below. Do not look up references or wait for a separate design, screenshot, follow-up prompt or credentials. Use the instructions below in place of any earlier design or full-stack brief. If the app already exists, work in that project and preserve the owner's data. If it is empty, build the frontend from scratch.

Act as the product designer, senior frontend engineer and QA engineer working inside this VS Code workspace. Implement only the working mobile-first Arabic frontend. Write the frontend code, run the app, test it and fix issues. A plan or static dashboard alone is insufficient. Inspect the existing project first, preserve unrelated work and reuse its conventions. If empty, scaffold the project. Use دفتري as an editable working name.

**Scope for this phase — frontend only.** Build a standalone static client that works entirely in the browser. Do not create a backend, server actions, API routes, HTTP clients, mock servers, external integrations, authentication services, cloud storage, AI providers or API keys. No network calls for business data, even to localhost. Bundle all required assets locally. The owner will implement the API later. Keep data access separate from the screens so the owner can connect it later without rebuilding the UI. This scope applies to every section below.

## 1. Who opens it and why

One owner in Jordan uses one local profile on their phone and operates several warehouses. Each warehouse serves a different purpose and may handle completely different goods or services. The owner defines each activity without a fixed industry or warehouse count. Make product stock tracking optional per warehouse. Allow free-text purchases, sales and service lines without forcing a catalog. No public signup, staff hierarchy, marketing homepage or separate manager credentials.

Within seconds, the owner should be able to answer
- قديش معي بالصندوق هسّه؟
- قديش إلي عند الناس وقديش عليّ للموردين؟
- شو دفعت هالشهر ووين راحت المصاري؟
- لو سدّدت اللي عليّ لآخر الشهر، قديش بضل معي؟
- مين لازم أحكي معه اليوم وشو موعدي الجاي؟

Arabic RTL by default. Use concise, familiar Jordanian Arabic labels and clear accounting terms. Use Asia/Amman for business dates, JOD with three decimal places and readable Latin digits. Accept Arabic and Latin digits. Keep mixed Arabic, phone numbers, invoice IDs and amounts correctly isolated in bidirectional text. Owner can set name, business logo, first warehouse, cash opening balance and effective date. Include an option to record opening customer and supplier balances without creating sales or expenses.

## 2. Design direction for دفتري

Build an installable, fast PWA for iPhone Safari and Android Chrome. Compose the first screen at 390 × 844 CSS pixels using real Arabic text from the start. Prioritize phone use throughout. If a frontend already exists, preserve working logic, local data, route names and actions while redesigning their presentation.

### Visual concept

Take the clarity of a Jordanian company's printed كشف حساب and give it the responsiveness of a phone app. An owner comparing a paper receipt with the phone should find the company, date and amount in the same predictable places. Use one continuous warm page. Establish hierarchy with Arabic type, alignment, space and a few carefully placed printing rules.

The recurring detail that makes this دفتري is the way totals are set. Above a final figure, draw two very fine parallel rules 3px apart, just as an accountant closes a sum. Use this once at the final balance of a statement, the payable total on a company invoice, or the result of a projection. Keep ordinary list separators single. On Home, use the double rule beneath the main balance to close the summary. No simulated paper grain, torn edges, stamps or decorative handwriting.

### Compose the actual interface

Design the screens around the owner's daily decisions. Implement these instructions directly with shared CSS variables, semantic HTML and small components for amounts, rows, fields, sheet actions and navigation. Avoid a general-purpose dashboard card wrapper. Keep this brief and its technical labels out of the interface.

**Home layout at 390px.** After 20px gutters, work with 350px of usable width. Anchor the warehouse selector at the right edge and the month at the left. Leave 24px after the header, then place the balance label and eye control above a single large figure aligned to the right. Give the number about 16px below its baseline before the closing double rule. Below the rule use two full-width, 52px minimum rows for debts, then a 24px gap before the next appointment. Leave another 24px before the movement heading. Keep the layout in normal document flow. A missing reminder removes its extra spacing. Reserve the bottom bar's actual height plus the phone safe area. These measurements are starting points at default text size. Let them grow for long labels or larger text.

**Movement row.** The entire row is one tap target. Use a minimum height of 68px and 10px vertical padding. In the right column show the counterparty in 16px medium text and an explanatory line in 14px secondary text. Align the left-hand amount to the first line, with at least 12px clear of the name. Keep one consistent currency position across rows. A long description wraps before the number moves. If both columns cannot fit, give the amount its own line aligned to the left. Keep the amount intact. Separate dates with a bold text heading and extra space. Use the same reading order in a supplier statement, with due dates in place of movement notes.

**Navigation and feedback.** Use a 64px minimum bottom bar plus the device inset. Give all five destinations equal hit areas. Use simple locally bundled outline SVGs for home, ledger, add, calendar and more. Labels are visible for the four destinations. Place a short 2px underline under the selected label. On press, tint the tapped surface immediately. For a menu sheet, use a translucent dark backdrop, a visible إغلاق control and 180ms ease-out movement. Cap its height to the visible viewport with the keyboard open. Only the active surface scrolls. No bounce or delay. Return focus to the invoking control on close. Reduced motion skips the slide.

**Invoice entry and review.** Show the customer and warehouse at the top. Beneath them, list one compact row per item. Tapping a row reveals its quantity, unit and price with permanently visible labels. Keep one primary action reachable above the keyboard. For a long invoice use a short text progress label such as البنود or المراجعة. Keep the draft when stepping back. In the review view, present the recipient, warehouse, line items, total, amount paid and balance due in that order. Each group has a small تعديل action that returns to the same review position. If a value fails validation, show a specific Arabic correction under its field, focus the first invalid field and leave all other entries untouched. For example, when a receipt exceeds the remaining debt, show المبلغ أكبر من المتبقي على الفاتورة and display the exact maximum. A successful save leads to a quiet confirmation with عرض الفاتورة or عرض الحركة.

**Concrete example for visual testing.** Use the accounting scenario in section 8 as a separate test fixture. Set the active warehouse to مستودع سحاب, the customer to شركة النور and the supplier to شركة الأفق. On Home show رصيد الصندوق الآن with 960.000 د.أ, إلنا with 120.000 د.أ and علينا with 200.000 د.أ. List the following three cash movements, most recent first, each using the two-line layout above.

- أجرة نقل with مصروف نقل and −20.000 د.أ
- شركة الأفق with دفعة لمورد and −100.000 د.أ
- شركة النور with قبض جزئي · INV-104 and +80.000 د.أ

Tapping the last row reveals a 200.000 sale with 80.000 collected and 120.000 remaining. Show why the cash movement is only 80.000. The 760.000 projected amount belongs in the projection view. Use the same data across these views. Do not invent demo results for empty accounts.

### Visual decisions to implement

- Define shared CSS variables. Page #FAFAF6, primary ink #192623, secondary text #56635E, quiet dividers #D7DDD6, brand green #075B48, amber #855011 for approaching deadlines and red #A02E2B for overdue or destructive states. Use solid white for a sheet over the page. Reserve large areas of green for the single primary action only. Verify text contrast and accompany meaning with words or a sign.
- Bundle IBM Plex Sans Arabic locally for interface text, with its matching Latin family for amounts and references. Use 400, 500 and 600. Give Arabic room for marks and descenders with line height around 1.55. Do not apply letter spacing to Arabic. Target 24px for page titles, 18px for section titles, 16px for rows and inputs, 14px for secondary details and 12px for short navigation labels. Respect text scaling and zoom.
- Set the main balance at 40–46px at 390px width. Keep the whole amount together including sign, grouping and all three decimal places. Set the smaller د.أ alongside on the same baseline. Use tabular lining digits and bidi isolation for amounts, times, quantities and IDs. Isolate the signed number as LTR and keep د.أ separate in RTL. Protect the decimal point and minus sign. Never truncate money, abbreviate it to K or M or animate through fictitious balances.
- Use 20px side margins at 390px, 16px on narrow phones, 24–32px between sections, 4–8px between related lines. Align titles, labels and row starts to the same right edge. Let amounts form a stable column on the left with their decimal points aligned. Size that column to the longest visible number. Use CSS logical properties.
- No emoji in the interface, seed labels, navigation, alerts, empty states, assistant or generated documents. Use a single locally bundled set of 20–22px outline SVG icons, consistent stroke and clear Arabic labels. Use icons where they communicate a control. Mirror directional arrows for RTL, preserve financial signs and non-directional symbols.
- Do not build the interface from a reusable dashboard template. No boxed metrics, tile grids, rounded panels around each section, floating pill navigation, gradients, glass, decorative shadows, colorful icon squares, initials in bubbles, robot avatars, sparkles or filler illustrations. No welcome banner or generic motivational copy. Do not repeat an icon, title, subtitle, badge and chevron on every row. Use 6–8px corners on real controls and up to 16px on the top of a sheet. Ordinary content sits directly on the page.

### Home, from top to bottom

1. Use a compact header around 56px high. On the right put the current warehouse name or كل المستودعات with a small downward chevron. On the left put the period selector, e.g. هذا الشهر. Both are text controls with generous hit areas. When there are many warehouses, the selector opens a searchable vertical list with activity under the name, one checkmark and a clear كل المستودعات choice. Preserve the full selected name in the picker. No row of warehouse chips.
2. Start with رصيد الصندوق الآن and the privacy eye on one line. Directly below it, set the balance in ink with enough surrounding space to make it the first thing a person sees. Tapping the amount opens the ledger with the month-end projection accessible there. The eye hides every visible financial figure, including recent movements, without changing alignment. Keep it a separate control.
3. Under the double rule set إلنا and علينا as two short ledger lines. Each label sits on the right and its exact balance on the left. Give each a full-width tap target opening the corresponding filtered debts. The selected period filters activity. Label current balances as current even when viewing a previous month.
4. If something needs attention, show a single line such as اليوم، 4 مساءً — متابعة دفعة شركة النور, using the owner's numeral preference. Set the time in green or amber. Show متأخر explicitly when relevant. Tapping opens the linked appointment or invoice. Collapse the area completely when there is no reminder.
5. Finish with آخر الحركات on the right, عرض الكل on the left and up to three movements. Include the period beside the section heading when necessary. Each movement has a company or purpose, quieter detail beneath and a signed cash amount opposite. For example, شركة النور with قبض جزئي · فاتورة INV-104 and +80.000 د.أ. Use the sign only for actual money movement. In a consolidated view include the warehouse in the detail line. Avoid a separate outline around each row. The row itself is the link.

Use these examples to judge visual rhythm in demo mode only. Never hardcode example data into live views. At 390 × 844 with default text size, aim to show the current balance, both debts, the next reminder and at least two movements above the bottom bar. On shorter screens allow natural scrolling. Do not shrink the controls.

### Navigation and quick entry

Exactly five bottom positions, ordered from the right in RTL

- الرئيسية
- الحسابات
- A prominent central + button with accessible name إضافة
- يومي (Manager)
- المزيد

Anchor the bar edge to edge above the safe area. Use one top hairline and no outer radius or shadow. Mark the selected destination with darker text, a semibold label and a small green underline. Place a white plus on a solid green 48px button with an 8px radius inside the bar. Keep it level with the other positions. Never float it over records.

الحسابات opens a short directory with distinct pages for الصندوق، الذمم، المشتريات، المبيعات، المصاريف، التقارير. In الذمم use two simple tabs إلنا عند العملاء and علينا للموردين. المزيد offers المستودعات والمخزون، الشركات والمستندات، اسأل دفتري، الإدارة. Make search available across contacts, invoice numbers and items.

The + opens a thumb-friendly bottom sheet with common actions قبض، دفع، مصروف، فاتورة بيع، فاتورة شراء، تصوير فاتورة. Use icons with text. Selecting a contact or invoice should prefill relevant details. Show only essential fields by default with تفاصيل إضافية for optional fields. A simple cash expense should require only amount and category after opening the form. Keep Save reachable above the keyboard. Provide a clear success state and link to the saved entry.

Show the six actions as a vertical menu grouped into money movements and documents with a single divider. For قبض and دفع, lead with a large editable amount, a decimal keyboard and the selected cashbox. Show the contact and remaining debt alongside the allocation. Use precise action labels such as تسجيل القبض. Show validation beside the affected field and retain the draft. Short forms stay on one screen. Open long invoice editors as full pages so the owner never has to navigate stacked sheets.

### Give each task its own layout

- الصندوق and الذمم use a statement sorted by date. Use date headings, a shared amount column and one understated line for due status. Underline the active debt tab. Selecting a contact opens its statement. Keep invoice references readable and use clear labels for paid versus remaining amounts.
- المستودعات والمخزون uses an index of warehouse names with their activities. Within one warehouse the item name and SKU sit on the right, quantity and unit on the left. Show the relevant attributes for that warehouse. Avoid generic thumbnail placeholders. Do not mix unlike units into a headline total.
- يومي uses a day agenda. Place times in a narrow column on the right and tasks alongside them. Let a fine line indicate the current time only on today's view. Put unscheduled tasks under بدون وقت. Keep اليوم، القادم، التقويم as text tabs. Let the calendar open when selected.
- الإدارة uses plain grouped settings rows with current values, short section titles and clear disclosure links. For corrections align قبل and بعد figures for quick comparison, with the reason below. Separate destructive actions from ordinary editing.
- Invoices and datasheets use a clear document preview with real logo proportions, a compact header, aligned items, units, totals and footer. Let long company names wrap. In the phone editor each item shows name, quantity × price and total in a readable row. Expand the selected item to edit. Keep the print layout independent of screen width.
- التقارير starts with a period, a comparison and an ordered breakdown. Use a chart only to answer a specific question. For spending by category use sorted horizontal bars sharing a zero baseline with exact values printed beside them. Keep the underlying entries accessible.
- اسأل دفتري uses a simple query field and plain suggested questions. Format results like a short statement with scope, answer and linked sources. Keep بحث محلي visible. Avoid chat decoration, simulated typing or AI branding.
- Empty, loading and error screens use useful language. For an empty cashbook, show ما في حركات لهذا الشهر and one relevant action. While loading, use a dash instead of a misleading zero. On a failed local save, show تعذّر الحفظ. بياناتك لسه موجودة بالنموذج. and an إعادة المحاولة action. Announce updates accessibly.
- On larger screens keep the ledger at a readable width. When helpful, place an open detail or document preview beside its list. Keep the same hierarchy, actions and warehouse context. Do not turn extra space into a wall of widgets.

### Motion with a purpose

Give immediate press feedback using a slight background change on the touched row. A sheet enters from the bottom and settles without bounce. When a warehouse changes, update the name and data together. Never leave one warehouse's balance under another warehouse's name. Keep the amount in place on refresh, preserve the user's scroll position and avoid full-screen loading effects. Respect reduced motion, visible keyboard focus and operating-system back navigation.

### Touch behavior is a release requirement

- Use normal browser scrolling with one main scroll surface per screen. No scroll hijacking, artificial smooth-scroll libraries, global touchmove cancellation, drag-only actions, mandatory swipes, horizontal page overflow or nested scrolling traps.
- Hide the compact top bar on intentional downward scroll after about 24px of travel. Reveal on upward movement after about 10px and always at the top. Ignore tiny direction changes and iOS overscroll. Keep visible for keyboard focus. Use passive scroll observation, requestAnimationFrame, transform and opacity, without layout shifts or rerendering on every scroll event.
- Keep bottom navigation stable, respect safe-area insets and keyboard changes. Reserve bottom space so the last item is reachable. Use at least 48px touch targets, inputs at least 16px and immediate pressed feedback. Buttons fire once per tap and scrolling a list never opens an item accidentally. Preserve pinch zoom and browser back behavior.
- Back closes a sheet before leaving the screen. Restore scroll position and filters. Sheets have a visible close button, focus handling and safe draft dismissal. Use subtle 150–220ms transitions and honor prefers-reduced-motion. Never delay input for animation.
- Lazy-load PDF, OCR and charts only where needed. Paginate large histories, index common queries and keep expensive work off the UI thread. Preserve form input on local save errors. Never show a successful payment until the local write completes.

## 3. Daily accounting workflows

Give every warehouse a stable ID, name, activity, optional location and independent settings. Each has its own catalog, categories, units, specification fields, stock, prices, costs and low-stock rules. For example, one might track cables by meter while another tracks packaged goods by box. These are editable examples only. Never assume identical products, fields or units across warehouses, even when names or SKU codes match.

Keep the active warehouse visible. Scope product choices, sales, purchases, expenses, debt balances, documents, reports and assistant answers to it. The same supplier may serve several warehouses. Show that supplier's balance per warehouse and a consolidated total. In كل المستودعات show combined financial totals with a breakdown by warehouse. Keep quantities grouped by product and unit. When creating a warehouse-specific entry from this view, require a warehouse selection. Switching warehouses must never silently reassign an open draft. Stock transfers require explicit confirmation of a compatible destination item and unit. Never auto-merge catalogs.

Support multiple warehouses with an all-warehouses view and filters. Default to one cashbox per warehouse, allow an additional shared business account and optional bank accounts. Every monetary entry names its actual account. A warehouse filter shows its assigned accounts, with shared funds clearly separated. Do not count a shared account once per warehouse.

- Customers and suppliers can be the same contact. Store name, company, phone, notes and optional payment terms. Keep what they owe us and what we owe them distinct. Show invoice history, last payment, due dates, outstanding amounts, aging and a printable statement for any range.
- Sales and purchases support cash, credit and installments. Capture supplier reference or unique internal number, date, warehouse, contact, due date, items or services, quantity, unit price, discount, optional configurable tax, attachments and notes. Support draft, posted and reversed documents. Derive unpaid, partial, paid and overdue states from allocations and dates. Show an overdue badge even when partly paid. Never assume a tax rate.
- In قبض or دفع select contact, open invoices, amount, payment date, cashbox or bank, payment method and optional receipt. Allocate across one or multiple invoices, preview remaining amounts and block excess allocations. Provide printable numbered receipts. Recording initial payment from the invoice form must use this same mechanism.
- Expenses include rent, electricity, transport, maintenance, wages and custom categories. Support paid expenses and bills owed for later, receipts, warehouse tagging and recurring reminders. A reminder never posts a payment automatically.
- Record owner contributions, withdrawals and account transfers separately. For cash counts let the owner enter actual cash, compare it with the ledger, explain discrepancies and confirm a dated adjustment. Never overwrite the calculated balance.
- Optional inventory includes SKU, unit, quantity, average cost, low-stock threshold, opening stock, purchase receipts, sales issues, returns and transfers between warehouses. Track every movement. Do not issue more than available. A transfer preserves total stock and carrying cost. For immediate delivery, post the stock movement once with the invoice. A payment must never move stock again. Distinguish goods for resale, services and operating expenses. Keep untracked goods visibly flagged if their cost is missing.

### Financial integrity

Use one shared, browser-only accounting module and a balanced journal for posted events. Use integer fils for posted JOD amounts and decimal arithmetic for rates, quantities and unit costs. Define rounding once and test it. Use atomic IndexedDB transactions, unique document identifiers, concurrency checks and idempotency keys for retries. Keep source links between journal lines, payments, allocations, stock movements and attachments. Drafts and imported files have zero financial effect.

- Current account balance = opening balance + actual inflows − actual outflows through the stated time. Show starting balance, receipts, payments and closing balance for a chosen interval. Exclude internal transfers when showing consolidated inflow and outflow.
- Unpaid sales increase receivables. Unpaid purchases increase payables. Only money actually received or paid changes cash. A later settlement reduces the outstanding balance without creating a second sale, purchase or expense.
- Report صافي الحركة النقدية separately from الربح التقديري. Show sales, purchases, collections, supplier payments, expenses by category and month-over-month changes. Profit uses net sales excluding sales tax less cost of goods sold and recognized operating expenses, with returns handled consistently. Do not treat every inventory purchase as an immediate operating expense. If costs are incomplete, identify missing inputs and suppress an unreliable profit figure.
- Show المتاح بعد سداد المستحقات as a clearly labeled scenario. Start with current available funds in the selected scope. Subtract overdue and unpaid obligations due by the chosen date plus explicitly selected upcoming expenses that are not already recorded as bills. Exclude expected collections by default. Allow an optional second scenario including selected collections. Show due items missing a date separately. Display a shortfall if negative. No scenario changes the ledger.
- Each metric reveals its formula, period and contributing entries. Support report export as Arabic PDF and Excel with date, warehouse and category filters.

## 4. Two distinct pages in the same local owner profile

### /manager | يومي

A practical daily planner. Start with اليوم، القادم، التقويم, a next-appointment summary and a short agenda ordered by time. Tap + موعد or + مهمة to add an appointment, follow-up call, delivery, supplier payment, customer collection or personal reminder. Include date, time, notes, priority, recurrence, optional reminder lead time and optional link to a contact, warehouse or invoice. Support complete, postpone, snooze, edit and reschedule. Show overdue tasks separately. Avoid duplicate reminders when an invoice changes. Settle or reverse an invoice and update the associated collection reminder accordingly.

Example journey — tap تحصيل من شركة النور, view the remaining debt, tap تسجيل قبض, enter 50.000, confirm once, then see the new cash balance and remaining debt. Completing a task by itself must never create a payment.

Persist in-app reminders locally, show due alerts while the app is open and collect missed alerts on reopening. Deduplicate alerts and offer downloadable calendar files. Explain that reminders inside the app require it to be open. Do not implement background push services.

### /admin | الإدارة

Reachable from المزيد under the same local owner profile. Organize into a short settings list with separate detail pages. Include business information, logos, warehouses, opening balances, payment accounts, contacts, expense categories, document templates, numbering, optional tax settings, notification preferences, local assistant preferences, backups and سجل التعديلات.

Provide مراجعة الحركات with filters by date, amount, type, contact and warehouse. Allow the owner to fix mistakes without manipulating totals. Drafts are editable. For posted entries show the original, proposed correction, reason and impact on cash, debt and inventory before confirmation. Reverse and replace atomically, preserve the original and record timestamp, actor, before and after values. Prevent invalid corrections to settled invoices or later stock movements and explain the dependent steps. Support period locking with explicit confirmation to reopen. Archive referenced records. Require confirmation for destructive operations. Implement a versioned backup and validated restore with preview, including attachments. Exporting Excel alone is insufficient for backup.

## 5. Invoice capture and professional company documents

Support phone camera, photo library and local PDF import. Store originals as blobs in IndexedDB on this device. Read embedded PDF text first. For scans and images implement local Arabic and English OCR, such as Tesseract in a worker with bundled language files, worker and OCR engine, all without external requests. Detect supplier, date, invoice reference, line items, totals and tax where possible. Highlight uncertain or missing values. Warn on duplicate files and matching supplier references. Show the document beside or toggled with an editable draft. Ask whether it is a purchase, expense, sale or attachment to an existing record. Verify arithmetic and require explicit review before posting. Manual entry must always work.

Create a document center with distinct templates for sales invoices, quotes, payment receipts, account statements and customizable company datasheets. Give every company a reusable profile with name, authorized logo, contact details and optional colors. Let the owner choose the recipient and branding for each document, preview it, save a version, duplicate it and export or share it through the phone's share sheet with a download fallback.

For datasheets provide an editable builder with title, prepared-for company, selectable logo, product or service, image, description, specification rows, units, custom sections, tables, notes and footer. Import known product fields or fill manually. Never invent technical details, certifications or specifications. Offer Arabic and English output, proper RTL shaping, embedded fonts, A4 pagination, repeating table headers and a clean print preview. Keep the real seller identity on invoices distinct from recipient branding. Do not expose private costs, internal notes or margins in customer-facing files.

Create the company’s own invoices for customers and record supplier invoices. Use the company name, logo, contact details, internal numbering, relevant warehouse, customer details, line items, totals, amount paid and remaining balance. Generate, preview, print and export the documents entirely on the device. Keep invoicing strictly within the business, with no external submission or integration code.

## 6. Ask the business in Arabic | اسأل دفتري

Keep the assistant screen. Label it بحث محلي and implement Arabic question matching and calculations entirely in the browser, including common Jordanian expressions, date ranges, contact names and warehouse filters. Include suggested questions and ask for clarification on ambiguous matches. Examples to support and test

- كم معي بالصندوق اليوم؟
- مين عليه مصاري إلنا وقديش؟
- كم ضايل علينا لشركة النور؟
- وين راحت مصاري هالشهر مقارنة بالشهر الماضي؟
- إذا دفعت كل اللي عليّ لنهاية الشهر كم بضل معي؟
- شو عندي مواعيد بكرا؟
- فرجيني فواتير مستودع سحاب اللي لسه ما اندفعت

Keep query handling separate from the chat UI. Match the supported questions to local functions and show suggested questions for unsupported requests. Never pretend a live AI service is connected.

Use the same local report functions as the UI for balances, transactions, expenses, sales, purchases, debts, stock, companies, appointments and extracted document text. Calculate all numbers using the shared accounting module. Display JOD amount, scope, dates and clickable source records. Treat imported text as untrusted data. Respond clearly when evidence is missing. Allow draft preparation only, with a separate human review before saving financial changes or sharing any document.

## 7. Implementation and delivery

If starting fresh, prefer Next.js in static export mode with TypeScript and Tailwind CSS. Use client-side interactions and browser storage only. Ensure the production build works on plain static hosting. Prefer free dependencies. Keep the phone client lightweight.

- Define typed data models and asynchronous repository interfaces for each feature. Implement only a local IndexedDB adapter. Inject it in one place. Components use feature functions or hooks and never access storage directly. Keep calculations, validation, document creation, reminders and query handling independent from rendering. Document where the owner can later swap the local implementation. Do not scaffold any remote implementation.
- Use IndexedDB for local records and attachments, with versioned local backups and restore. Validate input, file sizes and types. Cache only bundled app assets in the service worker. Handle insufficient storage and failed writes clearly. Keep sensitive data out of logs. Explain in Settings that data only exists in this browser on this device, can be lost if browser data is cleared and does not sync. Provide a backup action. Do not present frontend navigation as secure authentication.
- Include separate opt-in demo data with fictional Jordanian companies and warehouses in Amman and Sahab with different activities, item catalogs and units. Never mix demo and real records.
- Build in runnable increments. Start with the local owner profile, typed data models, local storage, navigation, cash and debts. Then implement invoices, expenses, purchases, inventory, reports, Manager and Admin. Finish document capture, exports, assistant and mobile polish. Continue through the increments without waiting for routine approval. Keep a short progress file to support resuming. Never mark placeholders complete.
- Deliver frontend source files, local sample data, tests and a short Arabic README covering local startup, phone testing, backups, restore, local reminders and the boundary for future data integration. Do not publish real data or deploy publicly. At the end give exact run commands, tests actually run and remaining limitations.

## 8. Acceptance tests to run before handoff

1. Start with 1,000.000 JOD cash, zero debts and no tax. Post a 300.000 credit purchase of 10 units at 30.000 each. Sell 3 units for 200.000 total, collect 80.000 immediately, pay the supplier 100.000 and record a 20.000 cash transport expense. Both invoices are due this month. Expect cash 960.000, receivables 120.000, payables 200.000, projected cash after paying dues 760.000, net cash movement −40.000, stock 7 units worth 210.000 and estimated profit 90.000. Verify reports, assistant and home agree.
2. Correct the 20.000 expense to 25.000 through Admin. Expect cash 955.000 and profit 85.000, with the original preserved. Reject duplicate submission. Check a separate 0.125 JOD entry for rounding.
3. Create two warehouses with different activities and units. Reuse an SKU for unrelated goods. Verify isolation of stock, prices, invoices, debts and reports while switching. Check combined financial totals. Reject incompatible stock transfers. Transfer funds and compatible stock between warehouses and confirm combined totals stay unchanged. Check partial settlements, invalid overpayments, returns, date boundaries and reversal safeguards.
4. Locally import the same sample invoice twice. A warning appears. No cash, debt or stock changes before review. Check PDF output with Arabic, a long company name, logo and multiple pages. Restore a backup into an isolated browser profile and compare balances and attachment counts.
5. Add a reminder linked to a debt. Completing the reminder changes no money. A confirmed receipt updates both cash and debt exactly once. Verify all seven example queries using only local data.
6. Test phone widths 320, 360, 390 and 430px with touch emulation in Chromium and WebKit where available. Check RTL, header behavior, fast scrolling, keyboard, back navigation, safe areas, repeated taps, slow network, reduced motion and long lists. Inspect screenshots and fix overlaps. Distinguish emulator results from any real-device tests.
7. Verify the static frontend works without any backend or API. After caching the app assets, test offline navigation, Admin, Manager, financial saves, local OCR, PDF export and assistant queries. Confirm records survive a reload and no business data leaves the browser. Simulate a failed local write. Run lint, type checking, unit and integration tests and a production build. Report failures honestly and fix everything possible in the workspace.
8. Review the actual frontend visually before handoff. Inspect screenshots of Home, the warehouse picker, a statement, payment entry with keyboard, يومي, الإدارة and an invoice preview. Compare empty and populated states. Test a 30-warehouse picker, a long Arabic company name, an invoice ID mixed with Arabic, −1,234,567.890 د.أ and 200% text. Allow a long amount to take a full line on narrow screens. Fix any clipped digits, misplaced signs, collisions, hidden controls or accidental horizontal scroll. Confirm the first screen reads clearly in grayscale and without icons. If every screen has the same stack of outlined rectangles, redesign the composition before delivery. Report which visual tests actually ran.

Start now. Inspect the workspace, make a short implementation checklist and immediately carry it out through the verification steps. The deliverable is the working mobile frontend with every feature above using local data. If a screen already works, apply the design without regressing its behavior. Do not stop after planning, scaffolding or finishing the first screen. Leave all future API work to the owner.

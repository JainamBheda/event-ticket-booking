# TicketNest - Event Ticket Booking System

A full-stack event ticket booking application, built test-first.
Users browse and search upcoming events, top up a **demo wallet**, pay for tickets from it and manage their bookings;
admins create, update and delete events, add seats, and see the money coming in.

| | |
|---|---|
| **Backend** | Node.js, TypeScript, Express 5, SQLite (Node's built-in `node:sqlite`), JWT, zod |
| **Frontend** | React 19, TypeScript, Tailwind CSS v4, React Router, Vite |
| **Tests** | Vitest, Supertest, React Testing Library - **237 tests**, see the [test report](docs/TEST_REPORT.md) |

## Contents

- [Features](#features)
- [Screenshots](#screenshots)
- [Getting started](#getting-started)
- [Running the tests](#running-the-tests)
- [API reference](#api-reference)
- [Business rules](#business-rules)
- [Architecture and design decisions](#architecture-and-design-decisions)
- [Development process (TDD)](#development-process-tdd)
- [My AI Usage](#my-ai-usage)

---

## Features

**For everyone (after logging in)**
- Register and log in (JWT stored in the browser; expired sessions log you out automatically).
- Dashboard of all **upcoming** events, soonest first, as responsive cards with category, date, venue, price and seats left.
- **Search and filter** by name, venue, category, date range and price range (filters can be combined).
- **Demo wallet**: add play money with one click (**₹2,000 / ₹5,000 / ₹10,000**) or any amount up to ₹1,00,000, and see every top-up, payment and refund in the wallet history. The balance is always visible in the header. No real payment is involved.
- **Book** tickets from any event card: choose 1 to *seats available* tickets with a live total, then **pay from the wallet**. The dialog shows the balance before and after paying and blocks bookings the wallet can't cover, with a link to add money. The Book button is **disabled when the event is sold out or has already started**.
- **My bookings**: every booking with tickets, unit price, total paid and status. A **Cancel** button appears only on bookings that can still be cancelled, with a confirmation step; cancelling **refunds the amount paid to the wallet**.

**For admins** (the navigation shows only **Admin** and **Wallet**; admins land on the admin page and the customer pages redirect there)
- Admin panel with stats and an events table.
- **Create**, **edit** and **delete** events; **add seats** to an event. Deleting an upcoming event refunds its confirmed bookings.
- **Wallet = platform wallet**: where customers' ticket payments are credited. Shows money collected from bookings, refunds paid back to customers, the net balance (also shown in the header), and the most recent payments and refunds with the customer's name.

## Screenshots

| | |
|---|---|
| ![Login](docs/screenshots/login.png) **Login** | ![Events dashboard](docs/screenshots/events.png) **Events dashboard** |
| ![Search and filters](docs/screenshots/search.png) **Search and filters** | ![Booking dialog](docs/screenshots/booking.png) **Booking dialog** |
| ![My bookings](docs/screenshots/my-bookings.png) **My bookings** | ![Admin panel](docs/screenshots/admin.png) **Admin panel** |
| ![Event form](docs/screenshots/admin-form.png) **Create / edit event** | ![Mobile view](docs/screenshots/mobile.png) **Mobile view** |
| ![Wallet](docs/screenshots/wallet.png) **Demo wallet** | ![Platform wallet](docs/screenshots/admin-revenue.png) **Admin: platform wallet** |

## Getting started

### Prerequisites

- **Node.js 24 or newer** (developed and tested on Node 26). The backend uses Node's built-in
  `node:sqlite` module, so there is no native database driver to compile.
- npm (bundled with Node).

### 1. Backend (API on http://localhost:4000)

```bash
cd backend
npm install
cp .env.example .env        # Windows (cmd): copy .env.example .env
npm run seed                # creates the SQLite file, the admin account and demo events
npm run dev                 # starts the API with auto-reload
```

`npm run seed` is idempotent, so you can run it again at any time. It creates:

| Account | Email | Password |
|---|---|---|
| Admin | `admin@example.com` | `Admin@12345` |

(Change these with `ADMIN_EMAIL` / `ADMIN_PASSWORD` in `.env`.) Regular users sign up on the register page;
new wallets start at ₹0, so open **Wallet** and add some demo money before booking.
The seed also adds nine fictional upcoming events across every category, including one that is sold out.

The database schema is versioned (`PRAGMA user_version`): an existing database file from an older version is
upgraded automatically on start-up, keeping its data.

Environment variables (`backend/.env`):

| Variable | Default | Purpose |
|---|---|---|
| `PORT` | `4000` | API port |
| `DATABASE_PATH` | `./data/event-booking.db` | SQLite file (created automatically) |
| `JWT_SECRET` | dev-only value | Secret for signing tokens - **required** when `NODE_ENV=production` |
| `JWT_EXPIRES_IN` | `1d` | Token lifetime |
| `CORS_ORIGIN` | `*` | Allowed browser origin(s), comma-separated |
| `ADMIN_NAME` / `ADMIN_EMAIL` / `ADMIN_PASSWORD` | see `.env.example` | Admin account created by `npm run seed` |

### 2. Frontend (app on http://localhost:5173)

In a second terminal:

```bash
cd frontend
npm install
npm run dev
```

Open http://localhost:5173. In development Vite proxies `/api` to `http://localhost:4000`, so no extra configuration is needed.

### Production build

```bash
# backend
cd backend && npm run build && npm start          # runs dist/server.js
# frontend
cd frontend && VITE_API_URL=https://your-api.example.com npm run build   # static files in dist/
```

`VITE_API_URL` is only needed when the API is served from a different origin than the frontend.

## Running the tests

```bash
cd backend  && npm test               # 156 tests (API, business rules, payments, database, config)
cd frontend && npm test               # 81 tests (components, pages, API client)

npm run test:coverage                 # in either folder: adds a coverage table + HTML report in coverage/
npm run typecheck                     # strict TypeScript check
```

| Suite | Tests | Statements | Branches | Lines |
|---|---|---|---|---|
| Backend | 156 passing | 97.2% | 88.7% | 99.0% |
| Frontend | 81 passing | 91.0% | 85.5% | 93.7% |

The full list of test cases and coverage per file is in **[docs/TEST_REPORT.md](docs/TEST_REPORT.md)**.

Backend tests run the real Express app against a fresh SQLite database per test, using an injected clock so
date rules such as "event already started" are deterministic. The frontend tests render the whole app with a mocked API.

## API reference

All endpoints are under `/api`. Every route except register, login and health needs an
`Authorization: Bearer <token>` header. Money is sent and returned as a decimal amount (e.g. `49.99`); dates are ISO 8601 strings.

| Method | Path | Access | Description |
|---|---|---|---|
| `POST` | `/api/auth/register` | Public | `{ name, email, password }` → `201 { token, user }` |
| `POST` | `/api/auth/login` | Public | `{ email, password }` → `{ token, user }` |
| `GET` | `/api/auth/me` | User | Current user's profile |
| `GET` | `/api/events` | User | All upcoming events, soonest first |
| `GET` | `/api/events/search` | User | Query: `name`, `venue`, `category`, `from`, `to`, `minPrice`, `maxPrice` |
| `POST` | `/api/events` | **Admin** | `{ code, name, venue, category, startsAt, price, seatsAvailable }` → `201` |
| `PUT` | `/api/events/:id` | **Admin** | Any subset of `{ code, name, venue, category, startsAt, price }` |
| `DELETE` | `/api/events/:id` | **Admin** | `204`; confirmed bookings of an upcoming event are refunded, then removed with it |
| `POST` | `/api/events/:id/book` | User | `{ "tickets": 2 }` → `201 { booking }`; the total is paid from the wallet (`402` if it can't cover it) |
| `POST` | `/api/events/:id/add-seats` | **Admin** | `{ "seats": 50 }` → `{ event }` |
| `GET` | `/api/bookings/me` | User | The caller's bookings, newest first |
| `POST` | `/api/bookings/:id/cancel` | Owner | Cancels the booking and refunds it → `{ booking, refund }` |
| `GET` | `/api/wallet` | User | `{ balance, transactions }` - the caller's wallet and latest 50 entries, newest first |
| `POST` | `/api/wallet/top-up` | User | `{ "amount": 2000 }` (> 0, ≤ 1,00,000, max 2 decimals) → `201 { balance, transaction }` |
| `GET` | `/api/admin/revenue` | **Admin** | `{ collected, refunded, balance, transactions }` - platform totals and latest payments/refunds with the customer |
| `GET` | `/api/health` | Public | `{ status: "ok" }` |

Categories: `concert`, `conference`, `sports`, `theatre`, `comedy`, `workshop`.

**Errors** always have the same shape, with a stable `code` for clients and a readable `message`:

```json
{ "error": { "code": "INSUFFICIENT_SEATS", "message": "Not enough seats: only 3 seats are available for this event" } }
```

| Status | When | Example codes |
|---|---|---|
| 400 | Invalid input | `VALIDATION_ERROR` (with `details: [{ field, message }]`), `INVALID_JSON` |
| 401 | Missing or invalid credentials or token | `UNAUTHORIZED`, `INVALID_TOKEN`, `INVALID_CREDENTIALS` |
| 402 | The wallet can't cover the booking | `INSUFFICIENT_FUNDS` (the message states the cost and the balance) |
| 403 | Not allowed | `FORBIDDEN` (not an admin), `NOT_BOOKING_OWNER` |
| 404 | Not found | `EVENT_NOT_FOUND`, `BOOKING_NOT_FOUND`, `NOT_FOUND` |
| 409 | Breaks a business rule | `EMAIL_TAKEN`, `EVENT_CODE_TAKEN`, `INSUFFICIENT_SEATS`, `SOLD_OUT`, `EVENT_ALREADY_STARTED`, `BOOKING_ALREADY_CANCELLED` |

Example booking:

```json
{
  "id": 7, "userId": 3, "eventId": 1, "tickets": 2,
  "unitPrice": 49.99, "totalPrice": 99.98,
  "status": "confirmed", "bookedAt": "2030-01-01T12:00:00.000Z", "cancelledAt": null,
  "canCancel": true,
  "event": { "id": 1, "code": "ROCK-2030", "name": "Rock Night", "venue": "City Arena", "category": "concert", "startsAt": "2030-02-01T18:30:00.000Z" }
}
```

## Business rules

| Rule | How it is enforced | Tests |
|---|---|---|
| **Unique event code** | Checked on create and update (excluding the event itself), case-insensitively; the `UNIQUE COLLATE NOCASE` constraint catches races. Codes are stored in upper case. → `409 EVENT_CODE_TAKEN` | `tests/events.test.ts` |
| **Ticket count** must be a whole number ≥ 1 and ≤ seats available | zod rejects `0`, negatives, fractions, strings and `null` (400). Too many tickets → `409 INSUFFICIENT_SEATS`, or `SOLD_OUT` at 0 seats. **Seats are unchanged** when a request fails. | `tests/bookings.test.ts` |
| **No past events** | An event whose start time has been reached can't be booked → `409 EVENT_ALREADY_STARTED`. Events also can't be created or moved into the past. | `tests/bookings.test.ts`, `tests/events.test.ts` |
| **Booking record** | Stores user, event, tickets, **unit price copied at booking time**, total (= unit price × tickets, in integer cents), booked-at time and status. Later price changes don't alter existing bookings. | `tests/bookings.test.ts` |
| **Cancellation** | Owner only (`403`, even for admins), only before the event starts (`409`), only once (`409 BOOKING_ALREADY_CANCELLED`). Cancelling marks the booking `cancelled`, returns its tickets to the event and refunds the payment. | `tests/bookings.test.ts`, `tests/payments.test.ts`, `tests/unit/safetyNets.test.ts` |
| **Paying for a booking** *(extra feature)* | The total is taken from the wallet in the same transaction as the seat reservation. A wallet that can't cover it → `402 INSUFFICIENT_FUNDS` and **nothing changes** (seats, bookings, balance). A balance can never go negative. | `tests/payments.test.ts` |
| **Refunds** *(extra feature)* | The refund is what the ledger says is still held for the booking, so the exact amount paid comes back even if the price changed since, nothing is refunded twice, and bookings made before wallets existed (never paid) get nothing back. Deleting an upcoming event refunds its confirmed bookings. | `tests/payments.test.ts` |
| **Top-ups** *(extra feature)* | Demo money only: amount > 0, at most ₹1,00,000 per top-up, at most two decimals; validated on the server and mirrored in the form. | `tests/wallet.test.ts`, `WalletPage.test.tsx` |

## Architecture and design decisions

```
backend/src
├── app.ts                  composition root: wires repositories → services → routes
├── server.ts / config.ts   process entry point and environment config
├── domain/                 entities and pure rules (event, booking, user, money, wallet)
├── services/               business rules: AuthService, EventService, BookingService, WalletService (+ Payments interface)
├── repositories/           SQL only (SqliteUserRepository, ...EventRepository, ...BookingRepository, ...WalletRepository)
├── db/                     versioned schema migrations, connection, transactions, seed
├── auth/                   password hashing (bcrypt) and JWT token service
└── http/                   routes, zod request schemas, middleware (authenticate, requireAdmin, errors), presenters

frontend/src
├── api/                    typed fetch client + endpoint modules
├── auth/                   AuthContext (session in localStorage, auto-logout on 401)
├── wallet/                 WalletContext (one shared balance for the header, wallet page and booking dialog)
├── components/             EventCard, BookingDialog, EventFilters, BookingCard, PlatformWalletPanel, Modal, Toast, ...
├── pages/                  Events, My bookings, Wallet (customer), Platform wallet (admin), Admin, Login, Register
└── lib/                    formatting, availability rules, category styles
```

Request flow: **route** (parses and validates with zod) → **service** (business rules) → **repository** (SQL) → SQLite.

- **SOLID / dependency inversion:** services depend on repository interfaces, a `TokenService`, a `PasswordHasher`, a `TransactionRunner` and a `Clock`, never on Express or SQLite directly. `createApp()` wires the real implementations, and tests can swap in doubles (see `tests/unit/safetyNets.test.ts`).
- **No overselling:** booking runs in a `BEGIN IMMEDIATE` transaction and reserves seats with
  `UPDATE events SET seats_available = seats_available - ? WHERE id = ? AND seats_available >= ?`, so the check and the decrement are one atomic step. Cancellation flips the status with `... WHERE status = 'confirmed'`, so a booking can only be cancelled once even under concurrent requests.
- **Money in integer cents** in the database and calculations (`3 × 19.99 = 59.97` exactly); the API speaks decimals.
- **Injected clock:** every "now"-based rule uses a `Clock`, so tests can move time forward.
- **Admins are never self-registered:** `register` always creates a `user`; the admin comes from the seed script.
- **Seats change only through bookings, cancellations and `add-seats`**, which keeps the count traceable. `PUT /events/:id` uses a strict schema that rejects `seatsAvailable` with a helpful message.
- **Deleting an event deletes its bookings** (`ON DELETE CASCADE`). The brief doesn't define this; the admin UI warns about it before deleting, and customers with confirmed bookings for an upcoming event are refunded first.
- **Demo wallet as an append-only ledger:** each user has a balance (`CHECK >= 0`) and every top-up, payment and refund is a `wallet_transactions` row with the balance after it, written in the same transaction as the balance change. Debits are conditional (`... WHERE wallet_balance_cents >= ?`), so concurrent bookings can't overdraw. Descriptions are snapshots, so history survives event deletion.
- **Open/closed for payments:** `BookingService` depends on a small `Payments` interface (`chargeForBooking`, `refundBooking`), implemented by `WalletService`; event deletion runs `EventDeletionHook`s (the booking service refunds there) inside the delete transaction. Transactions are re-entrant, so services compose into one atomic unit.
- **Platform revenue** is derived from the ledger (payments minus refunds); top-ups are demo money entering the system, not revenue.
- **Same message for unknown email and wrong password**, so login can't be used to find out which emails are registered; JWTs are verified with the algorithm pinned to HS256.
- **Real database:** the app always runs on an SQLite file (WAL mode). Only the tests use `:memory:` for speed, and one test proves data survives reopening the file.
- **Colour system (90 / 10 rule):** black and white shades do 90% of the work (black header, hero and wallet cards; white cards and page); **lime green** is the 10% accent, reserved for what people should act on (primary buttons, the current page in the menu, the logo, "few seats left", a highlighted word in headlines). Lime is used as a background with black text (or as text only on black), never as thin text on white. Red appears only for errors and destructive actions. Headings use Space Grotesk. The palette lives in one place as Tailwind theme tokens (`ink`, `paper`, `lime`) in `frontend/src/index.css`.
- **Frontend mirrors server rules for UX only** (`getAvailability`, ticket limits, form checks); the API remains the authority, and its error messages are shown to the user.

## Development process (TDD)

The backend and most of the frontend were built in small **Red → Green → Refactor** slices, visible in the commit history:

1. `test(...)`: add failing tests for one behaviour (**RED**; the tests were run and failed before committing).
2. `feat(...)`: implement just enough to pass (**GREEN**).
3. `refactor(...)`: tidy up with the tests still green, e.g. `refactor(events): list upcoming events through the search query`.

Slices, in order: health and error format → database → registration → login and token authentication → create/list events → update/delete → search → booking and add-seats → my bookings and cancellation → config and seed → frontend helpers and API client → auth pages → events dashboard → my bookings → admin panel → *(extra feature)* demo wallet and schema migrations → paying for bookings, refunds and admin revenue → wallet UI and platform wallet panel → role-based navigation (admins: Admin + platform Wallet).

```bash
git log --oneline --reverse   # read the story commit by commit
```

## My AI Usage

> **Note to self:** this section is a first draft written with the AI's help. Before submitting, I'll rewrite it in my own words, especially the reflection, so it matches my own experience, and list any other AI tools I used.

### Tools used

- **Claude Code** (Anthropic's agentic coding CLI), running the **Claude Opus 5.5** model, in my terminal on Windows.
- The complete, unedited session history is in [`prompts/`](prompts/).

### How I used it

- **Understanding the brief and planning:** I gave Claude Code the assessment PDF and asked for a plan before writing any code. It summarised the requirements, proposed the stack (Express + `node:sqlite`, React + Tailwind v4, Vitest), a layered architecture, the data model and a TDD slice order. I reviewed the plan and confirmed the choices (TypeScript, repository layout, public GitHub repo).
- **Test-first implementation:** for each slice the AI wrote the failing tests first, ran them to confirm they failed, committed (RED), then wrote the implementation, ran the suite and type-checker, and committed (GREEN), plus refactors where useful. I watched each step and stopped or redirected it when needed (for example, asking it to create and push the GitHub repository before continuing).
- **Extending the brief:** after the required features were done, I asked for a demo wallet so that booking costs (play) money: customers top up ₹2,000 / ₹5,000 and pay from the wallet, and the admin sees the money come in. The AI proposed the ledger design, refund rules and schema migration, then built it in the same RED → GREEN slices.
- **Boilerplate and scaffolding:** project setup, tsconfig/Vitest/Vite configuration, Tailwind design utilities, the inline icon set and demo seed data.
- **Debugging:** it checked the exports of React Router 8 (newer than it knew well) before relying on them, fixed a Tailwind v4 `@apply` issue by switching to `@utility`, and worked around Windows PowerShell mangling quotes in commit messages by committing from a message file.
- **Verification:** it built the backend, seeded a real database file, started the server and exercised login, search and booking over HTTP before committing.
- **Documentation:** it generated `docs/TEST_REPORT.md` from the Vitest output and drafted this README.
- **Transparency:** every AI-assisted commit has a `Co-authored-by: Claude Opus 5.5 <noreply@anthropic.com>` trailer.

### Reflection

*(Draft - to be rewritten in my own words.)*
Working with an agentic AI tool changed my role from typing code to specifying behaviour, reviewing and steering.
Writing tests first worked especially well with AI: the failing tests became an exact, checkable specification
of each business rule, so I could verify the generated code by watching red turn green instead of trusting it.
The AI was fastest on boilerplate, configuration and repetitive test cases, and it was useful for spotting edge
cases I might have skipped (race conditions when booking the last seats, LIKE wildcards in search, prices with
floating-point drift). The parts that still needed my judgement were the product decisions the brief left open:
what happens to bookings when an event is deleted, whether admins may change seat counts directly, and which status
codes to use. Those are documented above.

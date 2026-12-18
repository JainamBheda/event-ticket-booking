# TicketNest - Event Ticket Booking System

[![CI](https://github.com/JainamBheda/event-ticket-booking/actions/workflows/ci.yml/badge.svg)](https://github.com/JainamBheda/event-ticket-booking/actions/workflows/ci.yml)

**Live demo: [ticketnest-sljp.onrender.com](https://ticketnest-sljp.onrender.com)**. Admin login: `admin@example.com` / `Admin@12345`;
customers can sign up. It runs on a free plan, so the first visit after a quiet spell takes about a minute while it
wakes up, and the demo data resets then ([why](#deployment-and-cicd)).

TicketNest is a full-stack event ticket booking application built for the **Incubyte TDD Kata**, test-first.

- **Customers** register, browse **real upcoming events** (imported from public listings) and search them by city,
  category, date and price, pick a ticket type (e.g. General / VIP), get their seats **held for 10 minutes** while they
  pay from a demo wallet, get an **e-ticket PDF with a QR code** (emailed when a mail server is configured, and
  always downloadable), and cancel under a refund policy.
- **Admins** create, update and delete events with several ticket types, add seats, and follow the money customers
  pay in a platform wallet.

The backend is a REST API (Node.js, TypeScript, Express) backed by a real **SQLite** database file and secured with
**JWT** authentication. The frontend is a responsive **React + Tailwind CSS** single-page application. Every business
rule in the brief is covered by automated tests: **424 tests in total, all passing**, and run by GitHub Actions on every push.

| | |
|---|---|
| **Backend** | Node.js, TypeScript, Express 5, SQLite (Node's built-in `node:sqlite`), JWT, zod, bcrypt |
| **Frontend** | React 19, TypeScript, Tailwind CSS v4, React Router, Vite |
| **Tests** | Vitest, Supertest, React Testing Library: 300 backend + 124 frontend tests |
| **Live demo** | https://ticketnest-sljp.onrender.com |
| **CI/CD** | GitHub Actions on every push; Render deploys `main` after the checks pass ([details](#deployment-and-cicd)) |
| **Test report** | [docs/TEST_REPORT.md](docs/TEST_REPORT.md) |
| **AI chat history** | [prompts/](prompts/) |
| **Repository** | https://github.com/JainamBheda/event-ticket-booking |

## Contents

1. [Screenshots](#screenshots)
2. [Features](#features)
3. [Requirements checklist](#requirements-checklist)
4. [Run it locally](#run-it-locally)
5. [Running the tests and test report](#running-the-tests-and-test-report)
6. [Deployment and CI/CD](#deployment-and-cicd)
7. [API reference](#api-reference)
8. [Business rules](#business-rules)
9. [Architecture and design decisions](#architecture-and-design-decisions)
10. [Development process (TDD and commits)](#development-process-tdd-and-commits)
11. [My AI Usage](#my-ai-usage)

---

## Screenshots

**Sign up / log in** - split-screen auth pages with client-side validation.

![Create your account page](Screenshots/LoginPage.png)

**Events dashboard (customer)** - every upcoming event, with search, filters and category chips. The wallet balance is
always visible in the header.

![Events dashboard with search, filters and category chips](Screenshots/CustomerPageMain.png)

**My bookings (customer)** - each booking with tickets, unit price, total paid and status. "Cancel booking" appears
only while a booking can still be cancelled.

![My bookings page with confirmed and cancelled bookings](Screenshots/MyBooking.png)

**My wallet (customer)** - add demo money in one click (₹2,000 / ₹5,000 / ₹10,000) or a custom amount, and see every
top-up, payment and refund.

![My wallet page with quick top-ups and transaction history](Screenshots/MyWallet.png)

**Manage events (admin)** - stats and an events table with edit, add-seats and delete actions, plus "New event". Admins
only see the Admin and Wallet sections.

![Admin manage events page](Screenshots/AdminManageEvent.png)

**Platform wallet (admin)** - where customers' payments are credited: money collected, refunds, net balance and
recent payments with the paying customer. **Download as CSV** saves every payment and refund for a spreadsheet.

![Admin platform wallet page](Screenshots/PlatformWallet.png)

## Features

**Customers**
- Register and log in. The JWT session is kept in the browser, and an expired session logs the user out automatically.
- **Real events** *(extra feature)*: alongside the demo events, the server imports real upcoming concerts, comedy
  shows, sports, theatre, conferences and workshops from [District](https://www.district.in) - name, date, venue,
  city, poster, description and ticket prices - so the demo looks like a live ticketing site (see
  [Real events](#real-events-for-the-demo)). Bookings are still demo bookings paid with demo money.
- **Dashboard** of all upcoming events, soonest first: responsive cards with poster, category, date, time, venue,
  price and seats left ("Only 3 seats left", "Sold out").
- **Event pages** with a large poster, full description, schedule, venue with a Google Maps link, every ticket type
  and its price, the cancellation policy, and a credit linking to the original listing for imported events.
- **Search and filter** by name, venue, **city**, category, date range and price range. Filters can be combined, and the
  category chips filter with one click.
- **Ticket types** *(extra feature)*: an event can sell up to six kinds of ticket (e.g. Silver / Gold / Diamond), each
  with its own price and seats. A customer can book at most **10 tickets per booking and per event**, so one buyer
  can't take every seat.
- **Two-step checkout with seat holds** *(extra feature)*: "Book now" opens a dialog to choose the ticket type and
  number of tickets with a live total; **Continue to payment** holds those seats for **10 minutes** at today's price,
  with a countdown, while the customer pays. Changing tickets, closing the dialog or letting the timer run out puts
  the seats back on sale. The button is **disabled when the event is sold out or has already started**.
- **Demo wallet** *(extra feature)*: add play money with one click (**₹2,000 / ₹5,000 / ₹10,000**) or any amount up
  to ₹1,00,000. Bookings are paid from the wallet; the booking dialog shows the balance before and after paying and
  blocks a booking the wallet can't cover, with a link to add money. No real payment is ever taken.
- **E-tickets** *(extra feature)*: every booking gets a one-page **PDF ticket with a QR code**, downloadable from
  *My bookings* and emailed after payment when the server has a mail account ([setup](#ticket-emails)). Scanning the QR code opens a public page that says whether the ticket
  is genuine and still valid, as staff at the door would check it. Tickets are clearly marked *demo - not valid for
  entry*.
- **My bookings**: every booking with ticket type, tickets, unit price, total paid and status, plus **E-ticket (PDF)**
  and **Email it to me** buttons. A **Cancel** button (with a confirmation step showing the exact refund) appears only
  on bookings that can still be cancelled.
- **Refund policy** *(extra feature)*: a full refund up to 48 hours before the event, 50% until 2 hours before, then
  cancelling closes. Each booking shows its refund window.

**Admins** (they see only **Admin** and **Wallet**; the customer pages redirect them to the admin page)
- **Add, update and delete** events through forms with validation, including poster, description, city, end time and
  up to six **ticket types** (rename and re-price them later, or add new ones), and **add seats** to a ticket type.
- Stats: upcoming events, seats available, sold-out events.
- **Platform wallet** *(extra feature)*: money collected from bookings, refunds paid back, net balance (also shown in
  the header) and the latest payments and refunds with the customer's name. Deleting an upcoming event refunds its
  confirmed bookings automatically. **Download as CSV** exports the whole ledger (not just the latest 50 entries)
  for Excel or Google Sheets.

**Design**: responsive from phone to desktop, built on a 90 / 10 colour rule - black and white shades do 90% of the
work and **lime green** is the 10% accent, kept for what people should act on (primary buttons, the current page,
"few seats left"). Headings use Space Grotesk. Toasts confirm actions, and every error from the API is shown in plain
language.

## Requirements checklist

| Requirement from the brief | Where |
|---|---|
| REST API in Node.js / TypeScript with Express | `backend/src` |
| Real database (not in-memory) | SQLite file `backend/data/event-booking.db`, versioned schema in `backend/src/db` |
| Register, log in, JWT-protected endpoints | `POST /api/auth/register`, `POST /api/auth/login`, `authenticate` middleware |
| Events: create / list upcoming / search / update / delete (admin-only writes) | `/api/events`, `/api/events/search`, `/api/events/:id` |
| Bookings: book, add seats (admin), my bookings, cancel (owner only) | `/api/events/:id/book`, `/api/events/:id/add-seats`, `/api/bookings/me`, `/api/bookings/:id/cancel` |
| Event fields: id, unique code, name, venue, category, date and time, price, seats | `backend/src/db/schema.ts`, `backend/src/domain/event.ts` |
| Business rules (unique code, ticket count, no past events, booking record, cancellation) | [Business rules](#business-rules), each with tests |
| React + Tailwind SPA: auth forms, dashboard, search/filter, Book with ticket count, My Bookings with Cancel, admin UI | `frontend/src`, [Screenshots](#screenshots) |
| TDD with a visible Red-Green-Refactor history | `test(...)` → `feat(...)` → `refactor(...)` commits, see [Development process](#development-process-tdd-and-commits) |
| AI co-author trailer on AI-assisted commits | Every commit ends with `Co-authored-by: Claude Opus 5.5 <noreply@anthropic.com>` |
| README with explanation, local setup, screenshots, "My AI Usage" | This file |
| Test report | [docs/TEST_REPORT.md](docs/TEST_REPORT.md) |
| AI chat history | [prompts/](prompts/) |
| *(Optional)* CI/CD pipeline and live deployment | Live at https://ticketnest-sljp.onrender.com, see [Deployment and CI/CD](#deployment-and-cicd) |

## Run it locally

### Prerequisites

- **Node.js 24 or newer** (developed and tested on Node 26). The backend uses Node's built-in `node:sqlite` module, so
  there is no native database driver to compile and no database server to install.
- npm (comes with Node) and Git.

### 1. Clone the repository

```bash
git clone https://github.com/JainamBheda/event-ticket-booking.git
cd event-ticket-booking
```

### 2. Backend - API on http://localhost:4000

```bash
cd backend
npm install
cp .env.example .env        # Windows PowerShell: Copy-Item .env.example .env   |   cmd: copy .env.example .env
npm run seed                # creates the SQLite database file, the admin account and demo events
npm run dev                 # starts the API with auto-reload
```

`npm run seed` is safe to run again at any time (it never creates duplicates). It creates the admin account and nine
fictional upcoming events across every category, including one that is sold out and three with several ticket types.

#### Real events for the demo

```bash
npm run import:events       # imports real upcoming events from District for the cities in IMPORT_CITIES
```

The importer reads District's public event listings and event pages and takes the structured event data they publish
for search engines (schema.org JSON-LD): name, dates, venue, city, poster, description and ticket prices (named price
options such as *Silver / Gold* become ticket types). It is deliberately polite: it checks `robots.txt` first and
imports nothing if the site disallows it, identifies itself with its own user agent, waits a second between requests
and reads only a few events per listing. Running it again updates the same events (matched by their page address)
instead of duplicating them. Seat numbers are made up for the demo, and posters are loaded from District's CDN.

#### Ticket emails

Without mail settings nothing is sent: each ticket email is saved as an `.eml` file in `backend/data/outbox/` (open
it in any mail app) and the server logs where. To send real email, add an SMTP account to `.env`, for example
[Brevo](https://www.brevo.com)'s free plan:

```bash
SMTP_HOST=smtp-relay.brevo.com
SMTP_PORT=587               # 2525 on Render's free plan, which blocks ports 25, 465 and 587
SMTP_USER=...               # the "Login" on Brevo's SMTP & API page (not always your account email)
SMTP_PASS=...               # an SMTP key from that page (not an API key or your password)
MAIL_FROM=TicketNest <you@example.com>   # must be a sender address verified in Brevo
```

A Gmail app password works too (`smtp.gmail.com`, port `465`, `SMTP_SECURE=true`). At startup the server warns about
settings that would make emails fail (a missing login or password, or a port Render blocks), and if sending fails
the customer is told to download the ticket instead while the mail server's reason goes to the server log.

| Account | Email | Password |
|---|---|---|
| Admin | `admin@example.com` | `Admin@12345` |

Change these with `ADMIN_EMAIL` / `ADMIN_PASSWORD` in `.env` before seeding. Customers sign up on the register page.

Environment variables (`backend/.env`):

| Variable | Default | Purpose |
|---|---|---|
| `PORT` | `4000` | API port |
| `DATABASE_PATH` | `./data/event-booking.db` | SQLite database file (created automatically) |
| `JWT_SECRET` | development-only value | Secret used to sign tokens - **required** when `NODE_ENV=production` |
| `JWT_EXPIRES_IN` | `1d` | Token lifetime |
| `CORS_ORIGIN` | `*` | Allowed browser origin(s), comma-separated |
| `STATIC_DIR` | not set | Built frontend to serve from the API server too (e.g. `../frontend/dist`), so one server hosts the app and the API |
| `IMPORT_EVENTS_ON_START` | `false` | Import real events from District in the background when the server starts |
| `IMPORT_CITIES` / `IMPORT_PER_LISTING` | `mumbai,bengaluru,delhi,pune` / `3` | Cities to import, and events taken from each listing page |
| `PUBLIC_APP_URL` | `RENDER_EXTERNAL_URL`, else `http://localhost:5173` | Where ticket links and QR codes point |
| `SMTP_HOST` / `SMTP_PORT` / `SMTP_SECURE` / `SMTP_USER` / `SMTP_PASS` | not set / `587` / `false` | Mail server for ticket emails; without `SMTP_HOST` emails are saved as `.eml` files instead |
| `MAIL_FROM` / `MAIL_OUTBOX_DIR` | see `.env.example` / `./data/outbox` | Sender address; folder for saved emails when there is no SMTP server |
| `ADMIN_NAME` / `ADMIN_EMAIL` / `ADMIN_PASSWORD` | see `.env.example` | Admin account created by `npm run seed` |

The database schema is versioned (`PRAGMA user_version`), so a database file created by an older version of the app
is upgraded automatically on start-up and keeps its data.

### 3. Frontend - app on http://localhost:5173

In a second terminal, from the repository root:

```bash
cd frontend
npm install
npm run dev
```

Open **http://localhost:5173**. In development Vite forwards `/api` requests to `http://localhost:4000`, so no extra
configuration is needed.

### 4. Try it out

1. **As a customer:** click *Create account* and register. Open **Wallet** and click **Add ₹2,000**. On **Events**,
   search or pick a city or category, open an event or click **Book now**, choose the ticket type and number of tickets,
   click **Continue to payment** (the seats are now held, with a countdown) and then **Pay ... & confirm booking**.
   The booking appears in **My bookings**: download its **E-ticket (PDF)** and scan the QR code with a phone to see
   the ticket check page, or **Cancel booking** to get the refund the policy allows.
2. **As the admin:** log out and log in with `admin@example.com` / `Admin@12345`. On **Admin**, create, edit or delete
   events (try adding a VIP ticket type) and add seats. **Wallet** shows the platform wallet with the customer's
   payment.

### Production build (one server for the app and the API)

```bash
cd frontend && npm run build              # static files in frontend/dist/
cd ../backend && npm run build            # compiles the API to backend/dist/
```

Add `STATIC_DIR=../frontend/dist` to `backend/.env`, then run `npm start` in `backend/`: the app and the API are both
served on http://localhost:4000, and refreshing any page works. This is exactly how the live demo runs. To host the
frontend somewhere else instead, build it with `VITE_API_URL=https://your-api.example.com` and leave `STATIC_DIR` unset.

## Running the tests and test report

```bash
cd backend  && npm test          # 300 tests: API endpoints, business rules, payments, holds, tickets, importer, database, config
cd frontend && npm test          # 124 tests: components, pages, API client, formatting helpers

npm run test:coverage            # in either folder: coverage table in the terminal + HTML report in coverage/
npm run typecheck                # strict TypeScript check
```

| Suite | Tests | Statements | Branches | Functions | Lines |
|---|---|---|---|---|---|
| Backend | 300 passing | 96.8% | 89.0% | 98.2% | 98.7% |
| Frontend | 124 passing | 92.4% | 86.3% | 91.4% | 94.4% |

**Full test report: [docs/TEST_REPORT.md](docs/TEST_REPORT.md)** - every test case by file and coverage per file,
generated from the Vitest output.

- **Backend** tests run the real Express app against a fresh SQLite database for each test, through HTTP (Supertest).
  An injected clock makes date rules such as "event already started" deterministic. A few unit tests use test doubles
  to prove race-condition safety nets (e.g. two people booking the last seats at the same moment). The importer is
  tested against saved HTML pages and a fake network, so the tests never call the real website; ticket emails go to
  an in-memory mailer.
- **Frontend** tests render the whole app (routing, auth and wallet context) with a mocked API and drive it the way a
  user would (React Testing Library + user-event).
- The same checks run automatically on every push: see [Deployment and CI/CD](#deployment-and-cicd).

## Deployment and CI/CD

```
git push ──► GitHub Actions CI ──── all checks green ───► Render ──────────────► live
             type-check, 424 tests                        build frontend + API    after /api/health
             with coverage, builds                        start: demo data +      answers 200
             (Node 24 and 26)                             server
```

**Continuous integration** ([`.github/workflows/ci.yml`](.github/workflows/ci.yml)). Every push and pull request
runs the backend and the frontend jobs on Node 24 and Node 26:
- install exactly what the lockfile says (`npm ci`);
- type-check;
- run all tests with coverage (the coverage reports are kept as downloadable artifacts);
- build.

The badge at the top of this page shows the latest result; every run is listed in the repository's **Actions** tab.

**Continuous deployment** ([`render.yaml`](render.yaml), a Render Blueprint). The live demo
(**https://ticketnest-sljp.onrender.com**) is a single free web service on [Render](https://render.com): the Express server serves both the API and the built React app, so there is
one URL, no CORS set-up and one deploy.
- Render redeploys `main` automatically, **only after the CI checks pass** (`autoDeployTrigger: checksPass`), and
  switches traffic to the new version only once `/api/health` answers.
- **Build:** `npm ci` and `npm run build` for the frontend, then for the backend.
- **Start:** `npm run start:demo` loads the demo data (admin account and demo events), then starts the server with
  `NODE_ENV=production`, a `JWT_SECRET` generated by Render and `STATIC_DIR=../frontend/dist`. Once it is up, it
  imports real upcoming events from District in the background (`IMPORT_EVENTS_ON_START=true`).
- **E-tickets** link to the address Render gives the service (`RENDER_EXTERNAL_URL`). To email them for real, add
  `SMTP_HOST`, `SMTP_PORT=2525`, `SMTP_USER`, `SMTP_PASS` and `MAIL_FROM` in the Render Dashboard (secrets stay out
  of the repository; see [Ticket emails](#ticket-emails)). Render's free plan blocks the usual mail ports 25, 465
  and 587, hence port 2525. Without these settings customers download their tickets from *My bookings*.

**About the free plan** (from Render's documentation):
- The service **sleeps after 15 minutes without visitors**; the next visit wakes it up, which takes about a minute.
- Its disk is temporary: the SQLite file is recreated on every restart, redeploy or wake-up. **The demo then resets
  to fresh demo data**, and accounts registered on it are removed. Keeping data needs a paid plan with a persistent
  disk, with `DATABASE_PATH` pointing at it.
- Admin login on the demo: `admin@example.com` / `Admin@12345`. It is published on purpose so reviewers can try the
  admin side; the data resets anyway.

**Deploy your own copy:** sign in to Render with GitHub, choose **New → Blueprint**, select the repository and click
**Apply**. Render reads `render.yaml` and sets everything up.

## API reference

All endpoints are under `/api`. Every route except register, login, health and the ticket check needs an
`Authorization: Bearer <token>` header. Money is sent and returned in rupees as a decimal amount (e.g. `49.99`);
dates are ISO 8601 strings.

| Method | Path | Access | Description |
|---|---|---|---|
| `POST` | `/api/auth/register` | Public | `{ name, email, password }` → `201 { token, user }` |
| `POST` | `/api/auth/login` | Public | `{ email, password }` → `{ token, user }` |
| `GET` | `/api/auth/me` | User | Current user's profile |
| `GET` | `/api/events` | User | All upcoming events, soonest first |
| `GET` | `/api/events/search` | User | Query: `name`, `venue`, `city`, `category`, `from`, `to`, `minPrice`, `maxPrice` (combinable) |
| `GET` | `/api/events/cities` | User | Cities with upcoming events and how many: `{ cities: [{ city, events }] }` |
| `GET` | `/api/events/:id` | User | One event, with its ticket types, description, poster and source |
| `POST` | `/api/events` | **Admin** | `{ code, name, venue, category, startsAt, price, seatsAvailable }` (one "General" type) or `ticketTypes: [{ name, price, seatsAvailable }]` instead of price and seats; optional `city`, `endsAt`, `imageUrl`, `description` → `201 { event }` |
| `PUT` | `/api/events/:id` | **Admin** | Any subset of the details; `price` (single-type events) or `ticketTypes: [{ id?, name, price, seatsAvailable? }]` to rename, re-price or add types → `{ event }` |
| `DELETE` | `/api/events/:id` | **Admin** | `204`; confirmed bookings of an upcoming event are refunded in full, then removed with it |
| `POST` | `/api/events/:id/hold` | User | `{ "tickets": 2, "ticketTypeId": 5 }` → `201 { hold }`: the seats are kept for 10 minutes at today's price |
| `POST` | `/api/holds/:id/confirm` | Owner | Pays for the hold → `201 { booking, ticketEmailedTo }` |
| `DELETE` | `/api/holds/:id` | Owner | `204`; gives the held seats back |
| `POST` | `/api/events/:id/book` | User | `{ "tickets": 2, "ticketTypeId": 5 }` → `201 { booking, ticketEmailedTo }`: holds and pays in one step. `ticketTypeId` can be left out when the event has one type |
| `POST` | `/api/events/:id/add-seats` | **Admin** | `{ "seats": 50, "ticketTypeId": 5 }` → `{ event }` |
| `GET` | `/api/bookings/me` | User | The caller's bookings, newest first, each with its cancellation terms |
| `POST` | `/api/bookings/:id/cancel` | Owner | Cancels the booking, returns its seats and refunds what the policy allows → `{ booking, refund, refundPercent }` |
| `GET` | `/api/bookings/:id/ticket.pdf` | Owner | The booking's e-ticket as a PDF (confirmed bookings only) |
| `POST` | `/api/bookings/:id/send-ticket` | Owner | Emails the e-ticket to the account's address → `{ sentTo, delivered }` |
| `GET` | `/api/tickets/:code` | Public | The ticket check a QR code opens: `{ ticket }` with status, event, tickets and the holder's first name and initial |
| `GET` | `/api/wallet` | User | `{ balance, transactions }` - the caller's wallet and latest 50 entries |
| `POST` | `/api/wallet/top-up` | User | `{ "amount": 2000 }` (> 0, ≤ 1,00,000, max 2 decimals) → `201 { balance, transaction }` |
| `GET` | `/api/admin/revenue` | **Admin** | `{ collected, refunded, balance, transactions }` - the platform wallet |
| `GET` | `/api/admin/revenue.csv` | **Admin** | Every payment and refund as a CSV download (UTF-8, newest first) |
| `GET` | `/api/health` | Public | `{ status: "ok" }` |

Categories: `concert`, `conference`, `sports`, `theatre`, `comedy`, `workshop`.

**Errors** always have the same shape, with a stable `code` for programs and a readable `message` for people:

```json
{ "error": { "code": "INSUFFICIENT_SEATS", "message": "Not enough seats: only 3 seats are available for this event" } }
```

| Status | When | Codes |
|---|---|---|
| 400 | Invalid input | `VALIDATION_ERROR` (with `details: [{ field, message }]`), `INVALID_JSON`, `TICKET_TYPE_REQUIRED` |
| 401 | Missing or invalid credentials or token | `UNAUTHORIZED`, `INVALID_TOKEN`, `INVALID_CREDENTIALS` |
| 402 | The wallet can't cover the booking | `INSUFFICIENT_FUNDS` (the message states the cost and the balance) |
| 403 | Not allowed | `FORBIDDEN` (not an admin), `NOT_BOOKING_OWNER` |
| 404 | Not found | `EVENT_NOT_FOUND`, `BOOKING_NOT_FOUND`, `TICKET_TYPE_NOT_FOUND`, `HOLD_NOT_FOUND`, `TICKET_NOT_FOUND`, `NOT_FOUND` |
| 409 | Breaks a business rule | `EMAIL_TAKEN`, `EVENT_CODE_TAKEN`, `INSUFFICIENT_SEATS`, `SOLD_OUT`, `TICKET_LIMIT_REACHED`, `EVENT_ALREADY_STARTED`, `HOLD_EXPIRED`, `HOLD_RELEASED`, `HOLD_ALREADY_CONFIRMED`, `CANCELLATION_CLOSED`, `BOOKING_ALREADY_CANCELLED`, `BOOKING_CANCELLED` |
| 502 | A service the app relies on failed | `EMAIL_FAILED` (the mail server refused or didn't answer; the ticket can still be downloaded) |

Example booking:

```json
{
  "id": 7, "userId": 3, "eventId": 1, "ticketType": { "id": 1, "name": "General" }, "tickets": 2,
  "unitPrice": 49.99, "totalPrice": 99.98,
  "status": "confirmed", "bookedAt": "2030-01-01T12:00:00.000Z", "cancelledAt": null,
  "canCancel": true,
  "cancellation": { "refundPercent": 100, "refundAmount": 99.98, "fullRefundUntil": "2030-01-30T18:30:00.000Z", "closesAt": "2030-02-01T16:30:00.000Z" },
  "event": { "id": 1, "code": "ROCK-2030", "name": "Rock Night", "venue": "City Arena", "category": "concert", "startsAt": "2030-02-01T18:30:00.000Z" }
}
```

## Business rules

| Rule | How it is enforced | Tests |
|---|---|---|
| **Unique event code** | Checked on create and update (excluding the event itself), case-insensitively; the database's `UNIQUE COLLATE NOCASE` constraint also catches two requests racing. → `409 EVENT_CODE_TAKEN` | `backend/tests/events.test.ts` |
| **Ticket count** - whole number ≥ 1 and ≤ seats available | `0`, negatives, fractions, strings and `null` are rejected (`400`), and so is more than 10 in one booking. Too many tickets → `409 INSUFFICIENT_SEATS`, or `SOLD_OUT` at 0 seats. **Seats available never change** when a request fails. | `backend/tests/bookings.test.ts`, `ticketTypes.test.ts` |
| **Ticket types** *(extra)* | 1 to 6 per event with different names (ignoring case); each has its own price and seats, and the event's price and seats are the cheapest type and the total. Bookings record their type and its name. With several types, booking and adding seats must say which one (`400 TICKET_TYPE_REQUIRED`). Types can be renamed and re-priced but not removed, as bookings refer to them. | `backend/tests/ticketTypes.test.ts` |
| **Ticket limit** *(extra)* | At most 10 tickets per customer per event, counting confirmed bookings and active holds → `409 TICKET_LIMIT_REACHED`, with how many more they can book. Cancelling frees the allowance. | `backend/tests/ticketTypes.test.ts`, `holds.test.ts` |
| **Seat holds** *(extra)* | A hold takes the seats for 10 minutes at the current price, with the same checks as booking. Paying turns it into a booking; a failed payment keeps the hold so the customer can top up and retry. Expired holds return their seats (checked before every hold, booking and payment, and every 30 seconds by the server); a late payment → `409 HOLD_EXPIRED`. Starting checkout again replaces the customer's earlier hold. | `backend/tests/holds.test.ts` |
| **No past events** | An event whose date and time have been reached can't be booked → `409 EVENT_ALREADY_STARTED`. Events also can't be created or moved into the past. | `backend/tests/bookings.test.ts`, `events.test.ts` |
| **Booking record** | Stores the user, event, tickets, **ticket price at booking time**, total (= that price × tickets), booking date and time, and status (`confirmed` / `cancelled`). Later price changes don't alter existing bookings. | `backend/tests/bookings.test.ts` |
| **Cancellation** | Only the booking's owner (`403` for anyone else, even admins), only until 2 hours before the event (`409 CANCELLATION_CLOSED`, or `EVENT_ALREADY_STARTED` once it has begun), never twice (`409 BOOKING_ALREADY_CANCELLED`). Cancelling marks the booking `cancelled`, returns its tickets to the seats available and refunds the payment under the refund policy. | `backend/tests/bookings.test.ts`, `payments.test.ts`, `unit/safetyNets.test.ts` |
| **Paying for a booking** *(extra)* | The total is taken from the wallet in the same database transaction as the seat reservation. A wallet that can't cover it → `402 INSUFFICIENT_FUNDS` and **nothing changes** (seats, bookings, balance). A balance can never go negative. | `backend/tests/payments.test.ts` |
| **Refunds** *(extra)* | **100%** of what was paid up to 48 hours before the event, **50%** from then until 2 hours before (the platform keeps the rest); worked out from what was actually paid (even if the price changed since), never twice. Bookings made before wallets existed were never paid, so nothing is refunded. Deleting an upcoming event refunds its confirmed bookings in full, however late. | `backend/tests/bookings.test.ts`, `payments.test.ts` |
| **E-tickets** *(extra)* | Only for the owner's confirmed bookings (`403` / `409 BOOKING_CANCELLED`). Ticket codes are signed, so a guessed, altered or reused code → `404 TICKET_NOT_FOUND`; the public check never shows the holder's email or surname. Sending the email can't fail or slow down a booking. | `backend/tests/tickets.test.ts`, `tickets/ticketParts.test.ts` |
| **Top-ups** *(extra)* | Demo money only: more than ₹0, at most ₹1,00,000 per top-up, at most two decimals. Checked by the API and mirrored in the form. | `backend/tests/wallet.test.ts`, `frontend/src/pages/WalletPage.test.tsx` |

## Architecture and design decisions

```
backend/src
├── app.ts                  composition root: wires repositories → services → routes
├── server.ts / config.ts   process entry point and environment config
├── domain/                 entities and pure rules (event, booking, user, money, wallet)
├── services/               business rules: AuthService, EventService, BookingService (bookings, holds, refunds),
│                           WalletService (+ Payments interface), TicketService (e-tickets)
├── repositories/           SQL only: user, event (+ ticket types), booking, seat hold and wallet repositories
├── importers/              real events: robots.txt check, schema.org JSON-LD reader, District listings, importer
├── tickets/                signed ticket codes, PDF with QR code (pdfkit, qrcode), ticket email, mailers (nodemailer)
├── db/                     versioned schema migrations, connection, transactions, seed
├── auth/                   password hashing (bcrypt) and JWT token service
└── http/                   routes, zod request schemas, middleware (authenticate, requireAdmin, errors), presenters,
                            serving the built frontend (one-server deployment)

frontend/src
├── api/                    typed fetch client + endpoint modules
├── auth/                   AuthContext (session in localStorage, auto-logout on 401)
├── wallet/                 WalletContext (one shared balance for the header, wallet page and booking dialog)
├── booking/                useCheckout: hold, pay and release seats
├── components/             EventCard, EventPoster, BookingDialog, EventFilters, BookingCard, PlatformWalletPanel, Modal, Toast, ...
├── pages/                  Events, Event details, My bookings, Ticket check (public), Wallet (customer),
│                           Platform wallet (admin), Admin, Login, Register
└── lib/                    formatting, availability rules, category styles
```

Request flow: **route** (validates input with zod) → **service** (business rules) → **repository** (SQL) → SQLite.

- **SOLID / dependency inversion:** services depend on interfaces (repositories, `TokenService`, `PasswordHasher`,
  `TransactionRunner`, `Clock`, `Payments`), never on Express or SQLite directly. `createApp()` wires the real
  implementations; tests swap in doubles where useful.
- **No overselling:** booking runs in a `BEGIN IMMEDIATE` transaction and reserves seats with
  `UPDATE ticket_types SET seats_available = seats_available - ? WHERE id = ? AND seats_available >= ?`, so the check
  and the decrement are one atomic step. The event's own price and seat columns are kept in step with its ticket
  types in the same transaction, so listing and filtering stay simple queries. Cancellation uses `... WHERE status = 'confirmed'`, so a booking can only be
  cancelled once even under concurrent requests.
- **Money in integer paise** in the database (columns named `*_cents`) and in calculations (`3 × 19.99 = 59.97`
  exactly); the API speaks rupees.
- **Injected clock:** every "now"-based rule uses a `Clock`, so tests can move time forward (hold expiry, refund
  windows, cancellation cut-off).
- **Seat holds keep their outcome** (`confirmed`, `released` or `expired`) instead of being deleted, so a late payment
  gets a clear answer. Closing a hold is a conditional update (`... WHERE status = 'active'`), so a hold can't be paid
  for and expire at the same time.
- **Signed ticket codes:** a ticket code is the booking id plus an HMAC signature (with a key derived from
  `JWT_SECRET`) over the id and booking time. Any code can be checked without storing anything, codes can't be
  guessed, and old codes stop matching if the demo database is reset and ids are reused.
- **Email after commit, in the background:** the ticket email is queued only after the booking's transaction has
  committed, and failures are logged rather than returned, so a slow or broken mail server never affects a booking.
  On shutdown the server waits for queued emails. Without SMTP settings a local outbox mailer is used instead.
  The SMTP connection gives up after 10 seconds instead of nodemailer's default of minutes, so an unreachable mail
  server shows up as a clear `502 EMAIL_FAILED` rather than a hanging request.
- **Polite scraping:** the importer reads only the structured data sites publish for search engines (schema.org
  JSON-LD) with plain HTTP requests - no headless browser - honours `robots.txt`, sends its own user agent, waits a
  second between requests and caps how much it reads. AllEvents was considered and rejected because its `robots.txt`
  blocks crawlers.
- **Admins are never self-registered:** registering always creates a customer; the admin comes from the seed script.
- **Seats change only through bookings, cancellations and `add-seats`**, which keeps the count traceable.
  `PUT /events/:id` rejects `seatsAvailable` with a helpful message.
- **Deleting an event deletes its bookings.** The brief doesn't define this; the admin UI warns before deleting, and
  customers with confirmed bookings for an upcoming event are refunded first.
- **Demo wallet as an append-only ledger:** every top-up, payment and refund is a `wallet_transactions` row with the
  balance after it, written in the same transaction as the balance change. Debits are conditional
  (`... WHERE wallet_balance_cents >= ?`), so concurrent bookings can't overdraw a wallet.
- **Open/closed for payments:** `BookingService` depends on a small `Payments` interface implemented by
  `WalletService`, and event deletion runs `EventDeletionHook`s inside the delete transaction, so new behaviour plugs
  in without editing those services. Transactions are re-entrant, so services compose into one atomic unit.
- **Security:** the same error for an unknown email and a wrong password (no account discovery), bcrypt-hashed
  passwords, JWTs verified with the algorithm pinned to HS256, and role checks on the server for every admin route.
- **Real database:** the app always runs on an SQLite file (WAL mode). Only the tests use `:memory:` for speed, and
  one test proves data survives reopening the file.
- **Colour system (90 / 10 rule):** black and white shades for 90% of the interface, lime green as the 10% accent.
  Lime is a background with black text (or text only on black), never thin text on white. Red is used only for
  errors and destructive actions. The palette lives in one place as Tailwind theme tokens (`ink`, `paper`, `lime`) in
  `frontend/src/index.css`.
- **The frontend mirrors server rules for user experience only** (availability, ticket limits, form checks); the API
  stays the authority and its error messages are shown to the user.

## Development process (TDD and commits)

The backend and most of the frontend were built in small **Red → Green → Refactor** slices, visible in the commit
history (`git log --oneline --reverse`):

1. `test(...)` - add failing tests for one behaviour (**RED**; the tests were run and seen failing before committing).
2. `feat(...)` - implement just enough to make them pass (**GREEN**).
3. `refactor(...)` - tidy up with the tests still green, e.g. `refactor(events): list upcoming events through the search query`.

Slices, in order: health check and error format → database → registration → login and token authentication →
create/list events → update/delete → search → booking and add-seats → my bookings and cancellation → config and
seed → frontend helpers and API client → auth pages → events dashboard → my bookings → admin panel →
*(extra)* demo wallet and schema migrations → paying for bookings, refunds and admin revenue → wallet UI and platform
wallet → role-based navigation → serving the frontend from the API server (for deployment). The two visual redesigns
were style-only commits with the full test suite kept green.

The later product features - the CSV export, real events, ticket types and limits, seat holds, the refund policy and
e-tickets - were committed at my request as **one `feat(...)` commit per feature**, each containing the feature and its
tests together, instead of separate `test` / `feat` commits.

Commit messages follow Conventional Commits (`test`, `feat`, `refactor`, `style`, `docs`, `chore`, `ci`) and explain *why*,
not only *what*. Every AI-assisted commit ends with the co-author trailer required by the brief:

```
Co-authored-by: Claude Opus 5.5 <noreply@anthropic.com>
```

## My AI Usage

### Which AI tools I used

- **Claude Code** - Anthropic's agentic coding assistant, used from the terminal on Windows with the
  **Claude Opus 5.5** model. It reads the project, runs commands (tests, builds, git) and edits files under my
  supervision: I could approve, reject or interrupt every step.
- The complete, unedited chat history is in [`prompts/`](prompts/).

### How I used them

- **Reading the brief and planning first.** I gave Claude Code the assessment PDF and asked it to read every
  instruction and produce a plan *before* any code. It proposed the stack (Express + SQLite via `node:sqlite`,
  React + Tailwind, Vitest), a layered architecture, the data model and the order of TDD slices. I reviewed the plan,
  chose TypeScript and a public GitHub repository, and only then let development start.
- **Writing tests first, then code.** For every slice the AI wrote the failing tests, ran them to confirm they failed
  and committed (RED), then implemented the feature, ran the full suite and the type-checker and committed (GREEN),
  refactoring where useful. I followed each step, approved or rejected commands, and redirected it when needed - for
  example, I stopped it mid-way to create and push the GitHub repository before continuing, and I declined commands
  I didn't want run on my machine (starting servers and installing a browser-automation tool for screenshots).
- **Extending the product with my own ideas.** After the required features were done, I asked for three changes. The
  first two were built test-first like the rest; the third was a style-only change with the full test suite kept green:
  1. a **demo wallet**, so booking costs (play) money: customers add ₹2,000 / ₹5,000 and pay from the wallet, and the
     admin sees the money come in. The AI proposed the ledger design, the refund rules and a schema migration for my
     existing database;
  2. **role-based navigation**: I noticed the admin was seeing customer pages, so admins now see only *Admin* and a
     *Wallet* that is the platform wallet where customers' money is credited;
  3. **visual design**: I asked for a colour scheme following a "two colours do 90%, one accent does 10%" rule. The
     first version (navy, cream and coral) felt too basic, so I asked for black and white with lime green, and the AI
     reworked it with a bolder, startup-style look.
- **Making it feel like a real ticketing site.** I asked what an actual ticket booking system looks like, and the AI
  described the real flow (discover → choose → hold → pay → ticket → entry) and the gaps in mine. I then asked it to
  build the most valuable parts: **real events** for the demo, **e-tickets as PDFs with QR codes sent by email**, and
  the gaps it found (ticket types and limits, seat holds, a refund policy, a ticket to show at the door). I suggested a
  browser-automation scraper; it checked the candidate sites' `robots.txt` first, rejected one that blocks crawlers,
  and showed that District's pages already publish structured event data, so plain HTTP requests were enough. It also
  added a clear *demo - not valid for entry* notice to tickets, because the events are real. Earlier I had also asked
  for a **Download as CSV** button on the platform wallet.
- **CI/CD and deployment.** I asked what would make the submission stand out, and the AI suggested GitHub Actions
  CI, then a live demo on Render as one service, with automatic deploys after the checks pass. It checked Render's
  current documentation before writing the configuration, instead of relying on memory: the free-plan limits, the
  Node version setting and the "deploy only when checks pass" option. It explained the trade-offs, such as the demo
  data resetting on the free plan. Serving the frontend from the API server was built test-first like everything else.
  I created the Render account and connected the repository myself.
- **Boilerplate and configuration:** project setup, TypeScript/Vitest/Vite configuration, Tailwind design tokens, an
  inline icon set and fictional demo data for the seed script.
- **Debugging:** it checked the real exports of the React Router version installed before relying on them, fixed a
  Tailwind v4 `@apply` problem, and worked around Windows PowerShell breaking quotes in commit messages by committing
  from a message file.
- **Verification:** besides the automated tests, it built the backend, seeded a real database file and exercised the
  API over HTTP (login, search, booking, wallet payments and refunds), including on a copy of my database to check
  the schema upgrade without touching my data. For the newer features it ran the importer against the real site,
  went through hold → pay → emailed ticket → ticket check on a running server, and opened a generated ticket PDF to
  check how it looks.
- **Documentation:** it generated the test report from the Vitest output and wrote this README. I took the
  screenshots myself in the running app.
- **Transparency:** every AI-assisted commit carries the `Co-authored-by: Claude Opus 5.5 <noreply@anthropic.com>`
  trailer.

### Reflection: how AI changed my workflow

- **My role moved from typing code to deciding and reviewing.** I spent my time on what the product should do and
  whether the result was right, and much less on syntax and configuration. The AI was fastest at boilerplate,
  configuration and the many repetitive test cases a thorough suite needs.
- **TDD and AI work very well together.** The failing tests became a precise, checkable specification of each
  business rule. Instead of trusting generated code, I could watch the tests go from red to green, and the test suite
  made later changes (the wallet, the redesigns) safe: when something broke, a test said so immediately.
- **It caught edge cases I might have missed,** such as two customers booking the last seats at the same moment,
  `%` and `_` characters in search text, rounding errors with prices like ₹19.99, and refunding a booking that was
  never paid for.
- **Judgement stayed with me.** The AI asked or flagged things instead of deciding silently: the product rules the
  brief leaves open (what happens to bookings when an event is deleted, whether admins can set seat counts directly),
  whether to publish files containing personal information, and which commands may run on my machine. Design is also
  personal - the first colour scheme was not what I wanted, and saying so clearly got a better result.
- **What I learned:** AI makes it cheap to try ideas (a wallet, two complete redesigns) in minutes, which makes it
  more important to have clear requirements, good tests and the discipline to review every change before it is
  committed.

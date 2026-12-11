# Test Report

Generated on 2026-12-11 with Vitest (v8 coverage). Every test passes.

| Suite | Tests | Statements | Branches | Functions | Lines |
|---|---|---|---|---|---|
| Backend (API) | 172 passed (172) | 97.3% | 90.24% | 98.89% | 99.04% |
| Frontend (SPA) | 81 passed (81) | 91.02% | 85.48% | 89.73% | 93.7% |

To reproduce:

```bash
cd backend && npm run test:coverage
cd frontend && npm run test:coverage
```

Coverage HTML reports are written to `backend/coverage/` and `frontend/coverage/` (not committed).

## Backend (Express + SQLite)

Command: `cd backend && npx vitest run --coverage --reporter=verbose`

| Result | |
|---|---|
| Test files | 12 passed (12) |
| Tests | 172 passed (172) |
| Statements coverage | 97.3% ( 542/557 ) |
| Branches coverage | 90.24% ( 222/246 ) |
| Functions coverage | 98.89% ( 179/181 ) |
| Lines coverage | 99.04% ( 516/521 ) |

### Test cases

<details>
<summary><code>tests/database.test.ts</code> (7)</summary>

- ✅ database › creates the users, events and bookings tables
- ✅ database › persists data to a file so it survives a restart
- ✅ database › enforces foreign keys
- ✅ database › rolls back every change in a transaction when the work throws
- ✅ database › upgrades a database created before wallets existed, keeping its data
- ✅ database › runs a nested transaction as part of the outer one
- ✅ database › commits the transaction and returns the result of the work

</details>

<details>
<summary><code>tests/config.test.ts</code> (5)</summary>

- ✅ loadConfig › uses sensible development defaults
- ✅ loadConfig › reads values from the environment
- ✅ loadConfig › serves the built frontend only when STATIC_DIR is set
- ✅ loadConfig › refuses to start in production without a JWT secret
- ✅ loadConfig › rejects a port that is not a number

</details>

<details>
<summary><code>tests/app.test.ts</code> (3)</summary>

- ✅ application shell › reports health on GET /api/health
- ✅ application shell › returns a JSON 404 error for unknown routes
- ✅ application shell › returns a JSON 400 error when the request body is malformed JSON

</details>

<details>
<summary><code>tests/frontend.test.ts</code> (15)</summary>

- ✅ serving the built frontend next to the API (single-service deployment) › serves the app shell at the site root
- ✅ serving the built frontend next to the API (single-service deployment) › makes browsers revalidate the app shell, so a new deploy is picked up
- ✅ serving the built frontend next to the API (single-service deployment) › serves built files, caching fingerprinted assets for a year
- ✅ serving the built frontend next to the API (single-service deployment) › serves public files such as the favicon
- ✅ serving the built frontend next to the API (single-service deployment) › answers the client-side route /events with the app shell, so refreshing or sharing a link works
- ✅ serving the built frontend next to the API (single-service deployment) › answers the client-side route /my-bookings with the app shell, so refreshing or sharing a link works
- ✅ serving the built frontend next to the API (single-service deployment) › answers the client-side route /wallet with the app shell, so refreshing or sharing a link works
- ✅ serving the built frontend next to the API (single-service deployment) › answers the client-side route /admin with the app shell, so refreshing or sharing a link works
- ✅ serving the built frontend next to the API (single-service deployment) › answers the client-side route /login?next=%2Fwallet with the app shell, so refreshing or sharing a link works
- ✅ serving the built frontend next to the API (single-service deployment) › still serves the API
- ✅ serving the built frontend next to the API (single-service deployment) › keeps JSON 404 errors for unknown API routes
- ✅ serving the built frontend next to the API (single-service deployment) › answers a missing file with 404 instead of the app shell
- ✅ serving the built frontend next to the API (single-service deployment) › only falls back to the app shell for page requests, not other methods
- ✅ serving the built frontend next to the API (single-service deployment) › refuses to start when the folder has no index.html (frontend not built)
- ✅ without a frontend folder (API only, the default) › answers non-API paths with a JSON 404

</details>

<details>
<summary><code>tests/bookings.test.ts</code> (36)</summary>

- ✅ POST /api/events/:id/book › requires authentication
- ✅ POST /api/events/:id/book › books tickets, stores the booking and reduces the seats available
- ✅ POST /api/events/:id/book › calculates the total price exactly, without floating-point drift
- ✅ POST /api/events/:id/book › rejects zero tickets with 400 and leaves the seats unchanged
- ✅ POST /api/events/:id/book › rejects a negative number with 400 and leaves the seats unchanged
- ✅ POST /api/events/:id/book › rejects a fraction with 400 and leaves the seats unchanged
- ✅ POST /api/events/:id/book › rejects a numeric string with 400 and leaves the seats unchanged
- ✅ POST /api/events/:id/book › rejects null with 400 and leaves the seats unchanged
- ✅ POST /api/events/:id/book › rejects nothing with 400 and leaves the seats unchanged
- ✅ POST /api/events/:id/book › rejects more tickets than the seats available with 409 and changes nothing
- ✅ POST /api/events/:id/book › allows booking every remaining seat, after which the event is sold out
- ✅ POST /api/events/:id/book › rejects booking an event that has already started with 409
- ✅ POST /api/events/:id/book › returns 404 for an event that does not exist
- ✅ POST /api/events/:id/add-seats › lets an admin add seats to an event
- ✅ POST /api/events/:id/add-seats › can re-open a sold-out event
- ✅ POST /api/events/:id/add-seats › rejects regular users with 403
- ✅ POST /api/events/:id/add-seats › rejects zero with 400 and leaves the seats unchanged
- ✅ POST /api/events/:id/add-seats › rejects a negative number with 400 and leaves the seats unchanged
- ✅ POST /api/events/:id/add-seats › rejects a fraction with 400 and leaves the seats unchanged
- ✅ POST /api/events/:id/add-seats › rejects text with 400 and leaves the seats unchanged
- ✅ POST /api/events/:id/add-seats › rejects nothing with 400 and leaves the seats unchanged
- ✅ POST /api/events/:id/add-seats › returns 404 for an event that does not exist
- ✅ GET /api/bookings/me › requires authentication
- ✅ GET /api/bookings/me › returns an empty list for a user without bookings
- ✅ GET /api/bookings/me › returns only the caller's bookings, newest first, with their events
- ✅ GET /api/bookings/me › keeps the price paid even if the event price changes later
- ✅ GET /api/bookings/me › marks bookings for events that have started as no longer cancellable
- ✅ POST /api/bookings/:id/cancel › lets the owner cancel, marking the booking cancelled and returning the seats
- ✅ POST /api/bookings/:id/cancel › keeps the cancelled booking in the history
- ✅ POST /api/bookings/:id/cancel › rejects another user with 403 and changes nothing
- ✅ POST /api/bookings/:id/cancel › does not let even an admin cancel someone else's booking
- ✅ POST /api/bookings/:id/cancel › rejects cancelling the same booking twice with 409 and returns the seats only once
- ✅ POST /api/bookings/:id/cancel › rejects cancelling once the event has started with 409 and keeps the seats taken
- ✅ POST /api/bookings/:id/cancel › returns 404 for a booking that does not exist
- ✅ POST /api/bookings/:id/cancel › returns 400 for an id that is not a positive whole number
- ✅ POST /api/bookings/:id/cancel › requires authentication

</details>

<details>
<summary><code>tests/wallet.test.ts</code> (11)</summary>

- ✅ wallet › requires authentication
- ✅ wallet › starts empty for a new user
- ✅ wallet › adds demo money and records the top-up
- ✅ wallet › accumulates top-ups and lists the history newest first
- ✅ wallet › keeps each user's wallet private
- ✅ wallet › rejects zero with 400 and leaves the balance unchanged
- ✅ wallet › rejects a negative amount with 400 and leaves the balance unchanged
- ✅ wallet › rejects more than two decimals with 400 and leaves the balance unchanged
- ✅ wallet › rejects a string with 400 and leaves the balance unchanged
- ✅ wallet › rejects more than the ₹1,00,000 top-up limit with 400 and leaves the balance unchanged
- ✅ wallet › rejects nothing with 400 and leaves the balance unchanged

</details>

<details>
<summary><code>tests/auth.test.ts</code> (22)</summary>

- ✅ POST /api/auth/register › creates a user and returns a token with the public user profile
- ✅ POST /api/auth/register › never returns or stores the plain-text password
- ✅ POST /api/auth/register › normalises the email address to trimmed lower case
- ✅ POST /api/auth/register › always creates a regular user, even if the client asks to be an admin
- ✅ POST /api/auth/register › rejects an email that is already registered (case-insensitive) with 409
- ✅ POST /api/auth/register › rejects the request with 400 when name is missing
- ✅ POST /api/auth/register › rejects the request with 400 when name is blank
- ✅ POST /api/auth/register › rejects the request with 400 when email is invalid
- ✅ POST /api/auth/register › rejects the request with 400 when email is missing
- ✅ POST /api/auth/register › rejects the request with 400 when password is shorter than 8 characters
- ✅ POST /api/auth/register › rejects the request with 400 when password is missing
- ✅ POST /api/auth/login › returns a token and the user for valid credentials
- ✅ POST /api/auth/login › treats the email as case-insensitive
- ✅ POST /api/auth/login › rejects a wrong password with 401
- ✅ POST /api/auth/login › gives an unknown email the same 401 as a wrong password, so accounts cannot be probed
- ✅ POST /api/auth/login › rejects a request without credentials with 400
- ✅ GET /api/auth/me (token authentication) › returns the current user for a valid bearer token
- ✅ GET /api/auth/me (token authentication) › rejects a request without a token with 401
- ✅ GET /api/auth/me (token authentication) › rejects an Authorization header that is not a bearer token with 401
- ✅ GET /api/auth/me (token authentication) › rejects a token signed with a different secret with 401
- ✅ GET /api/auth/me (token authentication) › rejects an expired token with 401
- ✅ GET /api/auth/me (token authentication) › rejects a valid token whose user no longer exists with 401

</details>

<details>
<summary><code>tests/events.test.ts</code> (35)</summary>

- ✅ POST /api/events (create event) › lets an admin create an event and returns every field
- ✅ POST /api/events (create event) › normalises the start time to UTC
- ✅ POST /api/events (create event) › rejects regular users with 403
- ✅ POST /api/events (create event) › rejects unauthenticated requests with 401
- ✅ POST /api/events (create event) › rejects a duplicate event code (case-insensitive) with 409
- ✅ POST /api/events (create event) › rejects an event that starts in the past with 400
- ✅ POST /api/events (create event) › rejects the event with 400 when code is missing
- ✅ POST /api/events (create event) › rejects the event with 400 when code has spaces or symbols
- ✅ POST /api/events (create event) › rejects the event with 400 when name is blank
- ✅ POST /api/events (create event) › rejects the event with 400 when venue is missing
- ✅ POST /api/events (create event) › rejects the event with 400 when category is unknown
- ✅ POST /api/events (create event) › rejects the event with 400 when start time is not a date
- ✅ POST /api/events (create event) › rejects the event with 400 when start time has no timezone
- ✅ POST /api/events (create event) › rejects the event with 400 when price is negative
- ✅ POST /api/events (create event) › rejects the event with 400 when price has more than two decimals
- ✅ POST /api/events (create event) › rejects the event with 400 when price is a string
- ✅ POST /api/events (create event) › rejects the event with 400 when seats is a fraction
- ✅ POST /api/events (create event) › rejects the event with 400 when seats is negative
- ✅ GET /api/events (list upcoming events) › requires authentication
- ✅ GET /api/events (list upcoming events) › returns upcoming events to any logged-in user, soonest first
- ✅ GET /api/events (list upcoming events) › leaves out events that have already started
- ✅ PUT /api/events/:id (update event) › lets an admin update some of the details and keeps the rest
- ✅ PUT /api/events/:id (update event) › rejects changing the code to one another event already uses with 409
- ✅ PUT /api/events/:id (update event) › allows an event to keep its own code
- ✅ PUT /api/events/:id (update event) › rejects regular users with 403
- ✅ PUT /api/events/:id (update event) › returns 404 for an event that does not exist
- ✅ PUT /api/events/:id (update event) › returns 400 for an id that is not a positive whole number
- ✅ PUT /api/events/:id (update event) › rejects the update with 400 when the body is empty
- ✅ PUT /api/events/:id (update event) › rejects the update with 400 when seats are changed directly (use add-seats instead)
- ✅ PUT /api/events/:id (update event) › rejects the update with 400 when the start time moves into the past
- ✅ PUT /api/events/:id (update event) › rejects the update with 400 when the category is unknown
- ✅ PUT /api/events/:id (update event) › rejects the update with 400 when the price is negative
- ✅ DELETE /api/events/:id › lets an admin delete an event so it no longer appears in the list
- ✅ DELETE /api/events/:id › rejects regular users with 403 and keeps the event
- ✅ DELETE /api/events/:id › returns 404 for an event that does not exist

</details>

<details>
<summary><code>tests/payments.test.ts</code> (11)</summary>

- ✅ paying for bookings with the wallet › charges the total to the wallet and records the payment
- ✅ paying for bookings with the wallet › rejects a booking the wallet cannot cover with 402 and changes nothing
- ✅ paying for bookings with the wallet › tells the user what the booking costs and what their wallet holds
- ✅ paying for bookings with the wallet › rejects a booking with an empty wallet
- ✅ paying for bookings with the wallet › lets the user spend their exact balance
- ✅ paying for bookings with the wallet › refunds what was paid when a booking is cancelled, even if the price changed
- ✅ paying for bookings with the wallet › refunds confirmed bookings when an admin deletes the event, but never twice
- ✅ paying for bookings with the wallet › does not refund a booking that was never paid for (made before wallets existed)
- ✅ GET /api/admin/revenue › is only available to admins
- ✅ GET /api/admin/revenue › starts at zero
- ✅ GET /api/admin/revenue › shows money collected from bookings, refunds paid out and the platform balance

</details>

<details>
<summary><code>tests/unit/safetyNets.test.ts</code> (5)</summary>

- ✅ isUniqueConstraintError › recognises a real SQLite UNIQUE violation
- ✅ isUniqueConstraintError › ignores other errors and non-errors
- ✅ errorHandler › hides unexpected errors behind a generic 500
- ✅ BookingService with test doubles › reports insufficient seats if another booking took them between the check and the update
- ✅ BookingService with test doubles › refuses a second cancellation that lost a race to the first

</details>

<details>
<summary><code>tests/seed.test.ts</code> (4)</summary>

- ✅ seedDatabase › creates an admin account that can log in
- ✅ seedDatabase › adds demo events in the future
- ✅ seedDatabase › is safe to run more than once
- ✅ seedDatabase › promotes an existing account with the admin email to admin

</details>

<details>
<summary><code>tests/search.test.ts</code> (18)</summary>

- ✅ GET /api/events/search › requires authentication
- ✅ GET /api/events/search › returns every upcoming event, soonest first, when no filter is given
- ✅ GET /api/events/search › matches part of the name, ignoring case
- ✅ GET /api/events/search › matches part of the venue, ignoring case
- ✅ GET /api/events/search › filters by category
- ✅ GET /api/events/search › filters by a date range, including the whole of the end date
- ✅ GET /api/events/search › accepts full ISO date-times for the date range
- ✅ GET /api/events/search › filters by a price range (inclusive)
- ✅ GET /api/events/search › combines several filters
- ✅ GET /api/events/search › ignores empty filter values
- ✅ GET /api/events/search › treats % and _ in the text as literal characters, not wildcards
- ✅ GET /api/events/search › never returns events that have already started
- ✅ GET /api/events/search › rejects the search with 400 when the category is unknown
- ✅ GET /api/events/search › rejects the search with 400 when minPrice is not a number
- ✅ GET /api/events/search › rejects the search with 400 when maxPrice is negative
- ✅ GET /api/events/search › rejects the search with 400 when from is not a date
- ✅ GET /api/events/search › rejects the search with 400 when from is after to
- ✅ GET /api/events/search › rejects the search with 400 when minPrice is greater than maxPrice

</details>

### Coverage by file

```text
-------------------|---------|----------|---------|---------|-------------------
File               | % Stmts | % Branch | % Funcs | % Lines | Uncovered Line #s 
-------------------|---------|----------|---------|---------|-------------------
All files          |    97.3 |    90.24 |   98.89 |   99.04 |                   
 src               |   98.18 |    97.82 |   92.85 |   98.14 |                   
  app.ts           |     100 |       90 |     100 |     100 | 59                
  clock.ts         |      50 |      100 |       0 |      50 | 10                
 src/auth          |   88.23 |    66.66 |     100 |     100 |                   
  tokenService.ts  |   85.71 |    66.66 |     100 |     100 | 41-44             
 src/http          |      96 |    92.85 |     100 |     100 |                   
  ...estContext.ts |   66.66 |       50 |     100 |     100 | 17                
 src/http/routes   |     100 |       50 |     100 |     100 |                   
  authRoutes.ts    |     100 |       50 |     100 |     100 | 12-18             
  eventRoutes.ts   |     100 |       50 |     100 |     100 | 36-60             
  walletRoutes.ts  |     100 |       50 |     100 |     100 | 23                
 ...ttp/validation |     100 |    97.36 |     100 |     100 |                   
  eventSchemas.ts  |     100 |       96 |     100 |     100 | 71                
 src/repositories  |     100 |    96.42 |     100 |     100 |                   
  ...Repository.ts |     100 |       75 |     100 |     100 | 71                
 src/services      |   92.71 |    83.33 |   97.77 |   96.96 |                   
  authService.ts   |      85 |       80 |     100 |   89.47 | 42-43             
  ...ingService.ts |   98.03 |    91.66 |     100 |     100 | 109,144           
  eventService.ts  |      88 |    79.16 |   94.11 |      95 | 100-101           
  walletService.ts |   96.66 |       75 |     100 |     100 | 55,109            
-------------------|---------|----------|---------|---------|-------------------
```

## Frontend (React + Tailwind)

Command: `cd frontend && npx vitest run --coverage --reporter=verbose`

| Result | |
|---|---|
| Test files | 12 passed (12) |
| Tests | 81 passed (81) |
| Statements coverage | 91.02% ( 588/646 ) |
| Branches coverage | 85.48% ( 324/379 ) |
| Functions coverage | 89.73% ( 201/224 ) |
| Lines coverage | 93.7% ( 536/572 ) |

### Test cases

<details>
<summary><code>src/api/client.test.ts</code> (6)</summary>

- ✅ apiRequest › sends JSON and the stored bearer token, and returns the parsed body
- ✅ apiRequest › adds non-empty query parameters to the URL
- ✅ apiRequest › throws an ApiError carrying the server message and code
- ✅ apiRequest › returns undefined for 204 No Content
- ✅ apiRequest › reports a friendly error when the server cannot be reached
- ✅ apiRequest › notifies the app when a logged-in request is rejected as unauthorised

</details>

<details>
<summary><code>src/api/endpoints.test.ts</code> (5)</summary>

- ✅ API endpoints › auth endpoints post credentials and unwrap the profile
- ✅ API endpoints › event endpoints use the documented paths and unwrap their payloads
- ✅ API endpoints › booking endpoints list and cancel the current user bookings
- ✅ API endpoints › wallet endpoints read the balance and add demo money
- ✅ API endpoints › the admin revenue endpoint returns the platform totals

</details>

<details>
<summary><code>src/lib/format.test.ts</code> (6)</summary>

- ✅ formatPrice › formats whole rupees without decimals, using Indian digit grouping
- ✅ formatPrice › keeps paise when present
- ✅ formatPrice › shows free events as Free
- ✅ datetime-local conversion › round-trips between an ISO timestamp and a datetime-local input value
- ✅ formatMoney › always shows an amount, including zero
- ✅ formatMoney › can show the sign of a ledger entry

</details>

<details>
<summary><code>src/components/EventCard.test.tsx</code> (4)</summary>

- ✅ EventCard › shows the event name, venue, price and seats left
- ✅ EventCard › has an enabled Book button that hands the event to onBook
- ✅ EventCard › disables the Book button when the event is sold out
- ✅ EventCard › disables the Book button once the event has started

</details>

<details>
<summary><code>src/components/BookingDialog.test.tsx</code> (9)</summary>

- ✅ BookingDialog › starts with one ticket and shows its price as the total
- ✅ BookingDialog › updates the total as tickets are added
- ✅ BookingDialog › never goes above the seats available or below one ticket
- ✅ BookingDialog › flags a typed ticket count that is out of range and blocks confirming
- ✅ BookingDialog › confirms the chosen number of tickets
- ✅ BookingDialog › shows the server error if the booking fails
- ✅ BookingDialog › shows the wallet balance and what is left after paying
- ✅ BookingDialog › blocks paying more than the wallet holds and links to the wallet
- ✅ BookingDialog › lets the server decide while the balance is still unknown

</details>

<details>
<summary><code>src/pages/AuthPages.test.tsx</code> (6)</summary>

- ✅ route protection › sends visitors who are not logged in to the login page
- ✅ login page › logs the user in, stores the token and leaves the login page
- ✅ login page › shows the error from the server when login fails
- ✅ register page › checks the password length before calling the API
- ✅ register page › creates the account and logs the user in
- ✅ logging out › clears the session and returns to the login page

</details>

<details>
<summary><code>src/pages/MyBookingsPage.test.tsx</code> (6)</summary>

- ✅ MyBookingsPage › lists the user's bookings with tickets, total and status
- ✅ MyBookingsPage › offers Cancel only on bookings that can still be cancelled
- ✅ MyBookingsPage › cancels a booking after confirmation and refreshes the list
- ✅ MyBookingsPage › does not promise a refund when nothing was paid
- ✅ MyBookingsPage › keeps the booking when the user backs out of the confirmation
- ✅ MyBookingsPage › invites the user to browse events when they have no bookings

</details>

<details>
<summary><code>src/pages/PlatformWalletPage.test.tsx</code> (5)</summary>

- ✅ Wallet page for admins (platform wallet) › shows the money customers paid, the refunds and the net balance
- ✅ Wallet page for admins (platform wallet) › says when no payments have come in yet
- ✅ Wallet page for admins (platform wallet) › does not offer admins a personal wallet to top up
- ✅ Wallet page for admins (platform wallet) › shows the platform balance in the header and opens it from the Wallet link
- ✅ Wallet page for admins (platform wallet) › reloads the figures every time it is opened

</details>

<details>
<summary><code>src/pages/WalletPage.test.tsx</code> (11)</summary>

- ✅ WalletPage › shows the balance, says the money is for demo only, and lists the history
- ✅ WalletPage › says when there are no transactions yet
- ✅ WalletPage › adds ₹2,000 with one click
- ✅ WalletPage › adds ₹5,000 with one click
- ✅ WalletPage › adds ₹10,000 with one click
- ✅ WalletPage › adds a custom amount
- ✅ WalletPage › rejects a custom amount of 0 without calling the API
- ✅ WalletPage › rejects a custom amount of 200000 without calling the API
- ✅ WalletPage › rejects a custom amount of 10.555 without calling the API
- ✅ WalletPage › shows the server error if adding money fails
- ✅ WalletPage › is reachable from the balance shown in the header

</details>

<details>
<summary><code>src/pages/AdminPage.test.tsx</code> (10)</summary>

- ✅ AdminPage access › keeps regular users out and hides the Admin link
- ✅ AdminPage access › shows admins only the Admin and Wallet sections
- ✅ AdminPage access › sends admins from the customer page / to the admin page
- ✅ AdminPage access › sends admins from the customer page /bookings to the admin page
- ✅ AdminPage › lists events with their code, price and seats
- ✅ AdminPage › creates an event from the form
- ✅ AdminPage › shows the server error when the event code is already taken
- ✅ AdminPage › edits an event without sending the seat count
- ✅ AdminPage › adds seats to an event
- ✅ AdminPage › deletes an event after confirmation

</details>

<details>
<summary><code>src/pages/EventsPage.test.tsx</code> (8)</summary>

- ✅ EventsPage › lists the upcoming events
- ✅ EventsPage › shows customers the Events, My bookings and Wallet sections
- ✅ EventsPage › searches with the filters the user filled in
- ✅ EventsPage › filters by category straight from the category chips
- ✅ EventsPage › says so when nothing matches
- ✅ EventsPage › books tickets and refreshes the list
- ✅ EventsPage › refreshes the wallet balance after paying for a booking
- ✅ EventsPage › asks the user to add money when the wallet cannot cover the tickets

</details>

<details>
<summary><code>src/lib/eventAvailability.test.ts</code> (5)</summary>

- ✅ getAvailability › is bookable when the event is in the future and has plenty of seats
- ✅ getAvailability › warns when only a few seats are left
- ✅ getAvailability › is not bookable when sold out
- ✅ getAvailability › is not bookable once the event has started, even with seats left
- ✅ getAvailability › reports a started event as started rather than sold out

</details>

### Coverage by file

```text
-------------------|---------|----------|---------|---------|-------------------
File               | % Stmts | % Branch | % Funcs | % Lines | Uncovered Line #s 
-------------------|---------|----------|---------|---------|-------------------
All files          |   91.02 |    85.48 |   89.73 |    93.7 |                   
 src/api           |   98.48 |    93.75 |   96.77 |     100 |                   
  client.ts        |   97.29 |    93.75 |    87.5 |     100 | 78-79             
 src/auth          |    92.1 |       70 |    92.3 |   96.96 |                   
  AuthContext.tsx  |    92.1 |       70 |    92.3 |   96.96 | 23                
 src/components    |   88.53 |    87.56 |   87.23 |   92.85 |                   
  ...atsDialog.tsx |   77.77 |    77.77 |     100 |   77.77 | 24-25,32-33       
  BookingCard.tsx  |     100 |    91.66 |     100 |     100 | 61                
  ...ingDialog.tsx |      96 |    93.02 |   85.71 |      96 | 81                
  ...irmDialog.tsx |   77.77 |    83.33 |     100 |   77.77 | 35-36             
  EventFilters.tsx |   85.71 |    83.33 |   76.92 |   88.88 | 76-142            
  ...ormDialog.tsx |   80.39 |    82.69 |    90.9 |      90 | 47,55,60,99       
  FormError.tsx    |     100 |    83.33 |     100 |     100 | 26                
  Layout.tsx       |     100 |    93.75 |     100 |     100 | 46                
  Modal.tsx        |    90.9 |    85.71 |     100 |     100 | 20                
  Toast.tsx        |   73.07 |       50 |   53.84 |   89.47 | 27,70             
  icons.tsx        |   97.29 |      100 |   94.73 |   97.29 | 125               
 src/lib           |    93.1 |       88 |      90 |    92.3 |                   
  format.ts        |      90 |    83.33 |   88.88 |   88.23 | 68-69             
 src/pages         |   90.38 |    81.18 |   88.05 |   91.53 |                   
  AdminPage.tsx    |   88.63 |    94.11 |      84 |   86.84 | ...63,170,179,188 
  EventsPage.tsx   |   85.71 |       75 |      80 |   88.23 | 45,97-98,141      
  LoginPage.tsx    |     100 |    66.66 |     100 |     100 | 23                
  ...kingsPage.tsx |   93.54 |    82.35 |     100 |   96.42 | 26                
  NotFoundPage.tsx |       0 |      100 |       0 |       0 | 4                 
  RegisterPage.tsx |   79.41 |    57.14 |   85.71 |   82.14 | 48-54             
  WalletPage.tsx   |     100 |    95.65 |     100 |     100 | 60                
 src/wallet        |   93.87 |    79.16 |     100 |   97.61 |                   
  ...etContext.tsx |   93.87 |    79.16 |     100 |   97.61 | 53                
-------------------|---------|----------|---------|---------|-------------------
```

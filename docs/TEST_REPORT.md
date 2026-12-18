# Test Report

Generated on 2026-12-18 with Vitest (v8 coverage). Every test passes.

| Suite | Tests | Statements | Branches | Functions | Lines |
|---|---|---|---|---|---|
| Backend (API) | 300 passed (300) | 96.83% | 88.99% | 98.19% | 98.73% |
| Frontend (SPA) | 124 passed (124) | 92.42% | 86.29% | 91.43% | 94.38% |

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
| Test files | 21 passed (21) |
| Tests | 300 passed (300) |
| Statements coverage | 96.83% ( 1283/1325 ) |
| Branches coverage | 88.99% ( 679/763 ) |
| Functions coverage | 98.19% ( 380/387 ) |
| Lines coverage | 98.73% ( 1172/1187 ) |

### Test cases

<details>
<summary><code>tests/app.test.ts</code> (3)</summary>

- ✅ application shell › reports health on GET /api/health
- ✅ application shell › returns a JSON 404 error for unknown routes
- ✅ application shell › returns a JSON 400 error when the request body is malformed JSON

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
<summary><code>tests/bookings.test.ts</code> (41)</summary>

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
- ✅ POST /api/bookings/:id/cancel › refund policy › tells the customer what cancelling gives back, and until when
- ✅ POST /api/bookings/:id/cancel › refund policy › refunds everything up to 48 hours before the event
- ✅ POST /api/bookings/:id/cancel › refund policy › refunds half from 48 hours before, and the platform keeps the rest
- ✅ POST /api/bookings/:id/cancel › refund policy › closes cancellation 2 hours before the event
- ✅ POST /api/bookings/:id/cancel › refund policy › refunds everything when the organiser cancels the event, however late
- ✅ POST /api/bookings/:id/cancel › returns 404 for a booking that does not exist
- ✅ POST /api/bookings/:id/cancel › returns 400 for an id that is not a positive whole number
- ✅ POST /api/bookings/:id/cancel › requires authentication

</details>

<details>
<summary><code>tests/config.test.ts</code> (11)</summary>

- ✅ loadConfig › uses sensible development defaults
- ✅ loadConfig › reads values from the environment
- ✅ loadConfig › serves the built frontend only when STATIC_DIR is set
- ✅ loadConfig › refuses to start in production without a JWT secret
- ✅ loadConfig › rejects a port that is not a number
- ✅ loadConfig › links tickets to the public app address, falling back to the one Render provides
- ✅ loadConfig › keeps emails in a local outbox unless SMTP is configured
- ✅ loadConfig › mailWarnings › has nothing to say when mail stays local or SMTP is fully set up
- ✅ loadConfig › mailWarnings › warns when the SMTP login or password is missing
- ✅ loadConfig › mailWarnings › warns on Render when the port is one that Render's free instances block
- ✅ loadConfig › imports real events only when asked, for the configured cities

</details>

<details>
<summary><code>tests/database.test.ts</code> (8)</summary>

- ✅ database › creates the users, events and bookings tables
- ✅ database › persists data to a file so it survives a restart
- ✅ database › enforces foreign keys
- ✅ database › rolls back every change in a transaction when the work throws
- ✅ database › upgrades a database created before wallets existed, keeping its data
- ✅ database › gives existing events a "General" ticket type and links their bookings to it
- ✅ database › runs a nested transaction as part of the outer one
- ✅ database › commits the transaction and returns the result of the work

</details>

<details>
<summary><code>tests/discover.test.ts</code> (10)</summary>

- ✅ event details for discovery › stores a description, poster, city and end time with the event
- ✅ event details for discovery › rejects an event where the image is not a web address
- ✅ event details for discovery › rejects an event where the description is too long
- ✅ event details for discovery › rejects an event where the end time is not a date
- ✅ event details for discovery › rejects an event where the event ends before it starts
- ✅ event details for discovery › lets an admin change and clear the details
- ✅ event details for discovery › rejects moving the end time before the existing start time
- ✅ event details for discovery › returns one event by id for its page, and 404 for an unknown id
- ✅ event details for discovery › lists the cities with upcoming events, busiest first, ignoring case and past events
- ✅ event details for discovery › finds events by city, whatever the case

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
<summary><code>tests/holds.test.ts</code> (12)</summary>

- ✅ seat holds (two-step checkout) › keeps the seats for 10 minutes without charging, then books them when paid
- ✅ seat holds (two-step checkout) › charges the price at the time of the hold
- ✅ seat holds (two-step checkout) › runs the same checks as booking
- ✅ seat holds (two-step checkout) › stops others taking held seats
- ✅ seat holds (two-step checkout) › puts the seats back on sale once the hold expires, and refuses a late payment
- ✅ seat holds (two-step checkout) › gives the seats back when the customer releases the hold
- ✅ seat holds (two-step checkout) › replaces an earlier hold when the customer starts checkout again
- ✅ seat holds (two-step checkout) › keeps the hold when payment fails, so the customer can top up and retry
- ✅ seat holds (two-step checkout) › counts held tickets towards the customer's limit
- ✅ seat holds (two-step checkout) › hides other customers' holds
- ✅ seat holds (two-step checkout) › releases expired holds in the background sweep, without waiting for a request
- ✅ seat holds (two-step checkout) › drops holds with their event

</details>

<details>
<summary><code>tests/importers/eventImporter.test.ts</code> (12)</summary>

- ✅ importEvents › creates events from the listing, using details from each event page
- ✅ importEvents › turns the listing's named prices into ticket types sharing the demo seats
- ✅ importEvents › waits between requests and reads robots.txt first
- ✅ importEvents › updates events it imported before instead of duplicating them, keeping their seats
- ✅ importEvents › takes at most `perListing` new events per listing, skipping past ones, other pages and duplicates
- ✅ importEvents › skips events without a rupee price
- ✅ importEvents › does not fetch pages that robots.txt disallows
- ✅ importEvents › imports nothing when robots.txt cannot be read, and everything allowed when it is missing
- ✅ importEvents › carries on when a page fails, using the listing when the event page is unavailable
- ✅ importEvents › gives two events with the same name different codes
- ✅ districtSource › reads each category page for each city
- ✅ districtSource › recognises event pages

</details>

<details>
<summary><code>tests/importers/robots.test.ts</code> (4)</summary>

- ✅ robotsAllows › follows the rules for every crawler
- ✅ robotsAllows › uses only the group that names our crawler when there is one
- ✅ robotsAllows › allows everything when there are no rules, or an empty Disallow
- ✅ robotsAllows › lets Allow win a tie with Disallow

</details>

<details>
<summary><code>tests/importers/schemaOrg.test.ts</code> (12)</summary>

- ✅ extractEvents (schema.org JSON-LD) › reads an event with its venue, city, poster, description and ticket options
- ✅ extractEvents (schema.org JSON-LD) › finds events in arrays, @graph and item lists, once each
- ✅ extractEvents (schema.org JSON-LD) › treats a start time without a timezone as Indian time
- ✅ extractEvents (schema.org JSON-LD) › keeps a single offer, and the low price of an aggregate offer with no list
- ✅ extractEvents (schema.org JSON-LD) › ignores prices in other currencies
- ✅ extractEvents (schema.org JSON-LD) › skips an event that is only a date, no time
- ✅ extractEvents (schema.org JSON-LD) › skips an event that is cancelled
- ✅ extractEvents (schema.org JSON-LD) › skips an event that is online only
- ✅ extractEvents (schema.org JSON-LD) › skips an event that is held in a virtual place
- ✅ extractEvents (schema.org JSON-LD) › skips an event that is missing a name
- ✅ extractEvents (schema.org JSON-LD) › skips malformed blocks and drops an end time that is not after the start
- ✅ extractEvents (schema.org JSON-LD) › shortens a very long description

</details>

<details>
<summary><code>tests/payments.test.ts</code> (16)</summary>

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
- ✅ GET /api/admin/revenue.csv › is only available to admins
- ✅ GET /api/admin/revenue.csv › downloads as a CSV file with just the header when nothing has been paid yet
- ✅ GET /api/admin/revenue.csv › lists each payment and refund, newest first, with amounts from the platform side
- ✅ GET /api/admin/revenue.csv › includes the whole ledger, not only the recent entries shown on the page
- ✅ GET /api/admin/revenue.csv › keeps names and event titles intact and never lets them run as spreadsheet formulas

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

<details>
<summary><code>tests/seed.test.ts</code> (4)</summary>

- ✅ seedDatabase › creates an admin account that can log in
- ✅ seedDatabase › adds demo events in the future
- ✅ seedDatabase › is safe to run more than once
- ✅ seedDatabase › promotes an existing account with the admin email to admin

</details>

<details>
<summary><code>tests/ticketTypes.test.ts</code> (26)</summary>

- ✅ ticket types › creating › lists the types cheapest first, with the event showing the lowest price and total seats
- ✅ ticket types › creating › gives an event created with a single price one "General" type
- ✅ ticket types › creating › rejects ticket types when the list is empty
- ✅ ticket types › creating › rejects ticket types when two types share a name
- ✅ ticket types › creating › rejects ticket types when a type has no name
- ✅ ticket types › creating › rejects ticket types when a type has no seats
- ✅ ticket types › creating › rejects ticket types when there are more than 6 types
- ✅ ticket types › creating › needs either a price with seats, or ticket types, but not both
- ✅ ticket types › booking › charges the chosen type and takes seats from it alone
- ✅ ticket types › booking › asks which type when the event has several
- ✅ ticket types › booking › rejects a type that is not the event's
- ✅ ticket types › booking › reports a sold-out type while others still have seats
- ✅ ticket types › booking › says how many seats of the type are left
- ✅ ticket types › booking › returns cancelled tickets to their type
- ✅ ticket types › ticket limits › allows at most 10 tickets in one booking
- ✅ ticket types › ticket limits › allows a customer at most 10 tickets per event across bookings
- ✅ ticket types › ticket limits › frees the allowance when a booking is cancelled, and counts each customer separately
- ✅ ticket types › updating › renames and re-prices types and adds new ones, keeping what was already paid
- ✅ ticket types › updating › changes the price of a single-type event with `price`
- ✅ ticket types › updating › rejects the update when `price` is used on an event with several types, changing nothing
- ✅ ticket types › updating › rejects the update when an existing type is given seats, changing nothing
- ✅ ticket types › updating › rejects the update when a renamed type clashes with another, changing nothing
- ✅ ticket types › updating › rejects the update when a type id belongs to another event, changing nothing
- ✅ ticket types › updating › rejects the update when there would be more than 6 types, changing nothing
- ✅ ticket types › adding seats › adds seats to the chosen type
- ✅ ticket types › adding seats › needs the type when the event has several, and rejects an unknown one

</details>

<details>
<summary><code>tests/tickets.test.ts</code> (15)</summary>

- ✅ e-tickets › emailed after booking › is skipped when switched off
- ✅ e-tickets › emailed after booking › sends the ticket as a PDF to the customer
- ✅ e-tickets › emailed after booking › also sends it when a held booking is paid for
- ✅ e-tickets › emailed after booking › does not claim an email went out when mail is only kept locally
- ✅ e-tickets › emailed after booking › still books when the email fails, and logs the failure
- ✅ e-tickets › GET /api/bookings/:id/ticket.pdf › downloads the ticket for the owner
- ✅ e-tickets › GET /api/bookings/:id/ticket.pdf › refuses other people's bookings, cancelled bookings and missing ones
- ✅ e-tickets › POST /api/bookings/:id/send-ticket › emails the ticket again on request
- ✅ e-tickets › POST /api/bookings/:id/send-ticket › says clearly when the mail server fails, and logs the reason for whoever runs the app
- ✅ e-tickets › POST /api/bookings/:id/send-ticket › refuses other people's bookings
- ✅ e-tickets › GET /api/tickets/:code (public ticket check) › confirms a genuine ticket without logging in, revealing nothing private
- ✅ e-tickets › GET /api/tickets/:code (public ticket check) › accepts the code in lower case and shows cancelled tickets as cancelled
- ✅ e-tickets › GET /api/tickets/:code (public ticket check) › rejects a forged signature
- ✅ e-tickets › GET /api/tickets/:code (public ticket check) › rejects another booking's id
- ✅ e-tickets › GET /api/tickets/:code (public ticket check) › rejects garbage

</details>

<details>
<summary><code>tests/tickets/ticketParts.test.ts</code> (11)</summary>

- ✅ TicketCodes › signs bookings into codes that check out
- ✅ TicketCodes › rejects codes signed with another secret, for another booking, or tampered
- ✅ TicketCodes › only reads ids from well-formed codes
- ✅ ticket text › shows times in India time and money in rupees
- ✅ ticket text › summarises the tickets
- ✅ ticket text › keeps only characters the PDF fonts can print
- ✅ renderTicketPdf › renders a one-page PDF
- ✅ ticketEmail › escapes event details in the HTML and keeps the subject on one line
- ✅ createMailer › sends through SMTP when a host is configured, and keeps mail locally otherwise
- ✅ SmtpMailer › gives up instead of hanging when the mail server never answers (e.g. a blocked port)
- ✅ OutboxMailer › saves each email, attachment included, as an .eml file

</details>

<details>
<summary><code>tests/unit/csv.test.ts</code> (9)</summary>

- ✅ toCsv › writes a byte order mark, a header and one CRLF-terminated line per row
- ✅ toCsv › quotes cells with commas, quotes or line breaks, doubling the quotes
- ✅ toCsv › leaves empty cells for nulls and writes numbers as they are, negatives included
- ✅ toCsv › stops text such as "=1+1" from running as a formula
- ✅ toCsv › stops text such as "+1" from running as a formula
- ✅ toCsv › stops text such as "-1" from running as a formula
- ✅ toCsv › stops text such as "@SUM(A1)" from running as a formula
- ✅ toCsv › stops text such as "\tx" from running as a formula
- ✅ toCsv › stops text such as "\rx" from running as a formula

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

### Coverage by file

```text
-------------------|---------|----------|---------|---------|-------------------
File               | % Stmts | % Branch | % Funcs | % Lines | Uncovered Line #s 
-------------------|---------|----------|---------|---------|-------------------
All files          |   96.83 |    88.99 |   98.19 |   98.73 |                   
 src               |    97.8 |    97.87 |   95.23 |   98.82 |                   
  app.ts           |     100 |    93.75 |     100 |     100 | 83                
  clock.ts         |      50 |      100 |       0 |      50 | 10                
  config.ts        |   97.77 |    98.52 |     100 |     100 | 64                
 src/auth          |   88.23 |    66.66 |     100 |     100 |                   
  tokenService.ts  |   85.71 |    66.66 |     100 |     100 | 41-44             
 src/http          |   97.56 |     92.3 |     100 |     100 |                   
  presenters.ts    |     100 |       75 |     100 |     100 | 82                
  ...estContext.ts |   66.66 |       50 |     100 |     100 | 17                
 src/http/routes   |     100 |       50 |     100 |     100 |                   
  authRoutes.ts    |     100 |       50 |     100 |     100 | 12-18             
  eventRoutes.ts   |     100 |       50 |     100 |     100 | 46-79             
  walletRoutes.ts  |     100 |       50 |     100 |     100 | 23                
 ...ttp/validation |    98.8 |    93.42 |     100 |   98.71 |                   
  eventSchemas.ts  |    98.5 |    92.06 |     100 |   98.43 | 177               
 src/importers     |   94.73 |     85.9 |   92.18 |   96.98 |                   
  eventImporter.ts |   98.13 |       80 |    91.3 |     100 | ...99-202,215-235 
  http.ts          |   63.63 |        0 |      50 |      70 | 22-27             
  ...RealEvents.ts |       0 |        0 |       0 |       0 | 8-21              
  robots.ts        |   97.77 |    97.29 |     100 |   97.29 | 42                
  schemaOrg.ts     |   95.49 |    87.82 |     100 |     100 | ...34,142,168,194 
 src/repositories  |    98.1 |    88.13 |     100 |     100 |                   
  ...Repository.ts |      97 |    86.66 |     100 |     100 | 159,295-353       
  ...Repository.ts |     100 |       75 |     100 |     100 | 73                
 src/services      |   94.65 |    86.77 |   98.87 |   97.93 |                   
  authService.ts   |      85 |       80 |     100 |   89.47 | 42-43             
  ...ingService.ts |   95.27 |    89.33 |     100 |   98.18 | 101,107           
  eventService.ts  |   93.13 |    87.93 |   96.55 |   97.53 | 177-178           
  ticketService.ts |   98.24 |    83.78 |     100 |     100 | ...25,149,155,168 
  walletService.ts |   96.77 |    77.77 |     100 |     100 | 56,125            
 src/tickets       |     100 |    96.55 |     100 |     100 |                   
  mailer.ts        |     100 |    83.33 |     100 |     100 | 40                
-------------------|---------|----------|---------|---------|-------------------
```

## Frontend (React + Tailwind)

Command: `cd frontend && npx vitest run --coverage --reporter=verbose`

| Result | |
|---|---|
| Test files | 16 passed (16) |
| Tests | 124 passed (124) |
| Statements coverage | 92.42% ( 842/911 ) |
| Branches coverage | 86.29% ( 510/591 ) |
| Functions coverage | 91.43% ( 299/327 ) |
| Lines coverage | 94.38% ( 757/802 ) |

### Test cases

<details>
<summary><code>src/api/client.test.ts</code> (8)</summary>

- ✅ apiRequest › sends JSON and the stored bearer token, and returns the parsed body
- ✅ apiRequest › adds non-empty query parameters to the URL
- ✅ apiRequest › throws an ApiError carrying the server message and code
- ✅ apiRequest › returns undefined for 204 No Content
- ✅ apiRequest › reports a friendly error when the server cannot be reached
- ✅ apiRequest › notifies the app when a logged-in request is rejected as unauthorised
- ✅ apiDownload › sends the stored bearer token and returns the file as a blob
- ✅ apiDownload › throws an ApiError carrying the server message, and reports an expired session

</details>

<details>
<summary><code>src/api/endpoints.test.ts</code> (8)</summary>

- ✅ API endpoints › auth endpoints post credentials and unwrap the profile
- ✅ API endpoints › event endpoints use the documented paths and unwrap their payloads
- ✅ API endpoints › booking endpoints list and cancel the current user bookings
- ✅ API endpoints › downloads an e-ticket PDF and checks ticket codes
- ✅ API endpoints › wallet endpoints read the balance and add demo money
- ✅ API endpoints › fetches one event and the cities with events
- ✅ API endpoints › the admin revenue endpoint returns the platform totals
- ✅ API endpoints › the admin CSV export is downloaded as a file

</details>

<details>
<summary><code>src/components/BookingDialog.test.tsx</code> (17)</summary>

- ✅ BookingDialog › step 1: choosing tickets › starts with one ticket and shows its price as the total
- ✅ BookingDialog › step 1: choosing tickets › updates the total as tickets are added
- ✅ BookingDialog › step 1: choosing tickets › never goes above the seats available or below one ticket
- ✅ BookingDialog › step 1: choosing tickets › flags a typed ticket count that is out of range and blocks continuing
- ✅ BookingDialog › step 1: choosing tickets › allows at most 10 tickets in one booking
- ✅ BookingDialog › step 1: choosing tickets › shows the wallet balance and what is left after paying
- ✅ BookingDialog › step 1: choosing tickets › blocks paying more than the wallet holds and links to the wallet
- ✅ BookingDialog › step 1: choosing tickets › lets the server decide while the balance is still unknown
- ✅ BookingDialog › step 1: choosing tickets › shows the server error if the seats cannot be held
- ✅ BookingDialog › step 2: paying for held seats › holds the chosen seats, counts down and pays
- ✅ BookingDialog › step 2: paying for held seats › gives the seats back when the customer changes their tickets
- ✅ BookingDialog › step 2: paying for held seats › gives the seats back when the dialog is closed before paying
- ✅ BookingDialog › step 2: paying for held seats › goes back to choosing when the hold runs out
- ✅ BookingDialog › step 2: paying for held seats › keeps the hold and shows the error when payment fails
- ✅ BookingDialog › step 2: paying for held seats › starts again when the server says the hold has expired
- ✅ BookingDialog › ticket types › starts on the first type with seats, with sold-out types disabled
- ✅ BookingDialog › ticket types › prices the chosen type, keeps the count within its seats and holds it

</details>

<details>
<summary><code>src/components/EventCard.test.tsx</code> (6)</summary>

- ✅ EventCard › shows the event name, venue, price and seats left
- ✅ EventCard › has an enabled Book button that hands the event to onBook
- ✅ EventCard › disables the Book button when the event is sold out
- ✅ EventCard › disables the Book button once the event has started
- ✅ EventCard › shows the poster, the city, and links to the event page
- ✅ EventCard › falls back to the category banner when there is no poster

</details>

<details>
<summary><code>src/lib/download.test.ts</code> (1)</summary>

- ✅ saveFile › clicks a temporary download link for the file, then releases it

</details>

<details>
<summary><code>src/lib/eventAvailability.test.ts</code> (5)</summary>

- ✅ getAvailability › is bookable when the event is in the future and has plenty of seats
- ✅ getAvailability › warns when only a few seats are left
- ✅ getAvailability › is not bookable when sold out
- ✅ getAvailability › is not bookable once the event has started, even with seats left
- ✅ getAvailability › reports a started event as started rather than sold out

</details>

<details>
<summary><code>src/lib/eventDetails.test.ts</code> (4)</summary>

- ✅ venueWithCity › adds the city unless the venue already names it
- ✅ mapsUrl › searches Google Maps for the venue and city
- ✅ formatSchedule › shows only the start when there is no end time
- ✅ formatSchedule › shows just the end time for a same-day event, and the full end date otherwise

</details>

<details>
<summary><code>src/lib/format.test.ts</code> (7)</summary>

- ✅ formatPrice › formats whole rupees without decimals, using Indian digit grouping
- ✅ formatPrice › keeps paise when present
- ✅ formatPrice › shows free events as Free
- ✅ datetime-local conversion › round-trips between an ISO timestamp and a datetime-local input value
- ✅ formatMoney › always shows an amount, including zero
- ✅ formatMoney › can show the sign of a ledger entry
- ✅ localDateStamp › gives the local day as YYYY-MM-DD, zero-padded

</details>

<details>
<summary><code>src/pages/AdminPage.test.tsx</code> (12)</summary>

- ✅ AdminPage access › keeps regular users out and hides the Admin link
- ✅ AdminPage access › shows admins only the Admin and Wallet sections
- ✅ AdminPage access › sends admins from the customer page / to the admin page
- ✅ AdminPage access › sends admins from the customer page /bookings to the admin page
- ✅ AdminPage › lists events with their code, price and seats
- ✅ AdminPage › creates an event from the form
- ✅ AdminPage › shows the server error when the event code is already taken
- ✅ AdminPage › edits an event without sending the seat count
- ✅ AdminPage › creates an event with several ticket types
- ✅ AdminPage › adds seats to the chosen ticket type
- ✅ AdminPage › adds seats to an event
- ✅ AdminPage › deletes an event after confirmation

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
<summary><code>src/pages/EventDetailsPage.test.tsx</code> (5)</summary>

- ✅ EventDetailsPage › shows the poster, schedule, venue with a map link and the description
- ✅ EventDetailsPage › credits the listing an imported event came from and says bookings are a demo
- ✅ EventDetailsPage › books tickets from the event page
- ✅ EventDetailsPage › says when the event does not exist
- ✅ EventDetailsPage › is reachable from the event card

</details>

<details>
<summary><code>src/pages/EventsPage.test.tsx</code> (10)</summary>

- ✅ EventsPage › lists the upcoming events
- ✅ EventsPage › shows customers the Events, My bookings and Wallet sections
- ✅ EventsPage › searches with the filters the user filled in
- ✅ EventsPage › filters by city from the city picker
- ✅ EventsPage › hides the city picker when no events have a city
- ✅ EventsPage › filters by category straight from the category chips
- ✅ EventsPage › says so when nothing matches
- ✅ EventsPage › holds the seats, takes payment and refreshes the list
- ✅ EventsPage › refreshes the wallet balance after paying for a booking
- ✅ EventsPage › asks the user to add money when the wallet cannot cover the tickets

</details>

<details>
<summary><code>src/pages/MyBookingsPage.test.tsx</code> (11)</summary>

- ✅ MyBookingsPage › lists the user's bookings with tickets, total and status
- ✅ MyBookingsPage › offers Cancel only on bookings that can still be cancelled
- ✅ MyBookingsPage › cancels a booking after confirmation and refreshes the list
- ✅ MyBookingsPage › shows the refund up front, and a partial refund within 48 hours of the event
- ✅ MyBookingsPage › says when cancelling has closed shortly before the event
- ✅ MyBookingsPage › downloads the e-ticket of a confirmed booking as a PDF
- ✅ MyBookingsPage › emails the e-ticket and says where it went
- ✅ MyBookingsPage › explains when the server only keeps emails locally
- ✅ MyBookingsPage › does not promise a refund when nothing was paid
- ✅ MyBookingsPage › keeps the booking when the user backs out of the confirmation
- ✅ MyBookingsPage › invites the user to browse events when they have no bookings

</details>

<details>
<summary><code>src/pages/PlatformWalletPage.test.tsx</code> (9)</summary>

- ✅ Wallet page for admins (platform wallet) › shows the money customers paid, the refunds and the net balance
- ✅ Wallet page for admins (platform wallet) › says when no payments have come in yet
- ✅ Wallet page for admins (platform wallet) › does not offer admins a personal wallet to top up
- ✅ Wallet page for admins (platform wallet) › shows the platform balance in the header and opens it from the Wallet link
- ✅ Wallet page for admins (platform wallet) › reloads the figures every time it is opened
- ✅ Wallet page for admins (platform wallet) › Download as CSV › saves every payment and refund as a dated CSV file
- ✅ Wallet page for admins (platform wallet) › Download as CSV › shows that the file is being prepared and ignores repeated clicks
- ✅ Wallet page for admins (platform wallet) › Download as CSV › explains when the download fails
- ✅ Wallet page for admins (platform wallet) › Download as CSV › is unavailable while there is nothing to download

</details>

<details>
<summary><code>src/pages/TicketCheckPage.test.tsx</code> (4)</summary>

- ✅ TicketCheckPage › shows a valid ticket without logging in
- ✅ TicketCheckPage › flags a cancelled ticket
- ✅ TicketCheckPage › rejects an unknown or altered code
- ✅ TicketCheckPage › says when the check itself failed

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

### Coverage by file

```text
-------------------|---------|----------|---------|---------|-------------------
File               | % Stmts | % Branch | % Funcs | % Lines | Uncovered Line #s 
-------------------|---------|----------|---------|---------|-------------------
All files          |   92.42 |    86.29 |   91.43 |   94.38 |                   
 src/api           |   97.67 |    93.93 |   95.74 |     100 |                   
  client.ts        |   95.12 |    93.93 |   81.81 |     100 | 78-79             
 src/auth          |    92.1 |       70 |    92.3 |   96.96 |                   
  AuthContext.tsx  |    92.1 |       70 |    92.3 |   96.96 | 23                
 src/booking       |    87.5 |       75 |   66.66 |   93.33 |                   
  useCheckout.ts   |    87.5 |       75 |   66.66 |   93.33 | 39                
 src/components    |    91.7 |    87.53 |   91.66 |   94.24 |                   
  ...atsDialog.tsx |   80.95 |    81.81 |     100 |   80.95 | 26-27,34-35       
  BookingCard.tsx  |     100 |     93.1 |     100 |     100 | 79-80             
  ...ingDialog.tsx |   96.47 |    88.11 |   91.66 |   98.61 | 269               
  ...irmDialog.tsx |   77.77 |    83.33 |     100 |   77.77 | 35-36             
  EventFilters.tsx |   88.88 |    88.88 |   81.25 |   91.66 | 101-167           
  ...ormDialog.tsx |   83.51 |    81.91 |   86.66 |   89.85 | ...15,118,185,343 
  EventPoster.tsx  |      80 |      100 |      50 |      80 | 27                
  FormError.tsx    |     100 |    83.33 |     100 |     100 | 26                
  Layout.tsx       |     100 |    93.75 |     100 |     100 | 46                
  Modal.tsx        |   92.85 |    85.71 |     100 |     100 | 26                
  Toast.tsx        |    92.3 |    83.33 |    92.3 |   94.73 | 70                
  icons.tsx        |   97.56 |      100 |   95.23 |   97.56 | 138               
 src/lib           |      96 |     90.9 |   93.75 |   95.45 |                   
  format.ts        |   90.47 |    83.33 |      90 |   88.88 | 73-74             
 src/pages         |   91.16 |    83.92 |   89.13 |   92.04 |                   
  AdminPage.tsx    |   88.63 |    94.73 |      84 |   87.17 | ...66,173,185,194 
  ...tailsPage.tsx |   92.85 |    61.11 |      80 |   92.85 | 121,156           
  EventsPage.tsx   |   86.84 |       85 |   85.71 |   86.84 | 44,57,102-103,148 
  LoginPage.tsx    |     100 |    66.66 |     100 |     100 | 23                
  ...kingsPage.tsx |    90.9 |    86.95 |     100 |   92.68 | 28,43,59          
  NotFoundPage.tsx |       0 |      100 |       0 |       0 | 4                 
  RegisterPage.tsx |   79.41 |    57.14 |   85.71 |   82.14 | 48-54             
  ...CheckPage.tsx |   95.23 |    89.18 |     100 |     100 | 31,72-73,95       
  WalletPage.tsx   |     100 |    95.65 |     100 |     100 | 60                
 src/wallet        |   93.87 |    79.16 |     100 |   97.61 |                   
  ...etContext.tsx |   93.87 |    79.16 |     100 |   97.61 | 53                
-------------------|---------|----------|---------|---------|-------------------
```

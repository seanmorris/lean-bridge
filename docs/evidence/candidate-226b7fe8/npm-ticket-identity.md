# Checking Tickets and incoming Lean functions through installed npm packages

The [Ticket client](../../../tests/fixtures/npm-ticket-callbacks/calls.mjs)
obtains a Ticket, passes it back to Lean, and uses a Ticket borrowed by a
callback. A second callback returns a new Ticket. Its serial must differ from
the fallback's serial, so ignoring the callback reply cannot pass. After a
throw, the fallback still works and releasing the Tickets leaves no live owners.

The [incoming-function client](../../../tests/fixtures/npm-incoming-function/calls.mjs)
receives a function from Lean inside a host callback. The borrow expires when
the callback returns or throws; a separately retained owner still works. This
is a function passed **into** a callback, not a function returned by one.

The [producer](../../../scripts/run-candidate-npm-ticket.mjs) builds the
ordinary-source and reviewed-IR routes twice. Both clients install the same
receipt-named component and shared runtime. It executes JavaScript, emitted
strict TypeScript, and a page, mounted React component and dedicated worker
in Chromium, Firefox and WebKit. Four resource positions and one closure
position passed replay: **50 new host/route cases**, not 50 new receipts.
The two clients, repeat builds and three browsers do not multiply the coverage.

The [hosted producer](https://github.com/seanmorris/lean-bridge/actions/runs/48111309744/job/147636778355)
retained both clients in upload `16191639429` (7,923,558 bytes). The [independent
replay receipt](npm-ticket.json) identifies both component archives and their
shared runtime. Reproduce it with a clean candidate checkout, its locked
TypeScript dependency, and a fresh output path:

```sh
node scripts/replay-candidate-npm-ticket.mjs "$CANDIDATE_CHECKOUT" 48111309744 build/npm-ticket-replay.json
```

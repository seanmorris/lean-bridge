# Does the forwarded callback still belong to the application?

The [installed client](../../../tests/fixtures/npm-application-functions/calls.mjs)
registers a host function that remembers each call. Lean passes it to a visitor
and returns it from an export. While the visitor is active, a second callback
returns the function to Lean, which calls it to compute the price. The fallback
returns a different price. The client checks that its own
function saw the inputs 0, 1 and 2 in order, that an expired registration cannot
call back into host code, that an exception keeps its original identity, and
that releasing the handles leaves no live owners.

The [candidate job](https://github.com/seanmorris/lean-bridge/actions/runs/48116335929/job/147654636149)
builds the ordinary-source and reviewed-IR packages twice. It runs JavaScript,
strict TypeScript, a page, React and a dedicated worker; the browser clients
run in Chromium, Firefox and WebKit. This tests three previously uncovered
positions: a host callback as an export result, as a callback argument, and
as a callback result. The [Tariff](npm-tariff-identity.md) and
[Ticket](npm-ticket-identity.md) receipts cover different operations.

The [replayed receipt](npm-application-callbacks.json) covers all 30 cases:
three positions on five hosts and both authoring routes. In the relocated
Node.js install, the callback ran three times, no stale callback ran, and the
exception reached the application unchanged. To repeat the check from the
verifier checkout, use a clean candidate checkout and its locked TypeScript:

```sh
node scripts/replay-candidate-npm-tariff.mjs "$CANDIDATE_CHECKOUT" 48116335929 build/npm-application-callbacks.json
```

# Checking borrowed and leased functions in the installed npm package

For the separate Ticket and incoming Lean function cases, see [Ticket callback boundaries](npm-ticket-identity.md).

The application can put its own JavaScript function in a tariff record. Lean can
also return a tariff whose function the application can retain. They look alike
at the call site but have different lifetimes: returning the application's
callback from Lean does not extend the borrow. The [JavaScript client](../../../tests/fixtures/structured-types/tariff-fields.mjs)
and [compiled TypeScript client](../../../tests/fixtures/structured-types/tariff-fields.mts)
exercise both cases.

| Inventory position | What the installed client does |
| --- | --- |
| Host callback in a field | Passes its own function in `TariffInput.quote`, reenters Lean, rejects an escaped borrow without entering the host, and recovers after an exception. |
| Lean closure in a field | Retains the function from a Lean tariff, disposes the original leases and invokes the retained function through a new record. |
| Lean closure as an export argument | Passes that same retained Lean function directly to `packQuote`. |
| Lean closure as a callback result | Returns the retained function from a callback to `stagedQuote`; Lean calls it. |

The [candidate producer](../../../scripts/run-candidate-npm-tariff.mjs) builds
the ordinary and reviewed interfaces twice each. Every downstream install starts
after its publisher tree is removed, using the receipt's component and runtime
archives offline with lifecycle scripts disabled. It runs Node, emitted strict
TypeScript, and a bundled page, React button and dedicated worker in Chromium,
Firefox and WebKit. The runtime observer must see a live function during the
test and zero remaining at the end.

The [candidate job](https://github.com/seanmorris/lean-bridge/actions/runs/48107510719/job/147623174135)
and its [independently replayed receipt](npm-tariff.json) qualify **40 cases**:
four positions × five hosts × two authoring routes. Browser engines and repeat builds
do not multiply that number. The [older Tariff report](../npm-function-fields-20261126.md) is a
control for the checker, not release evidence for this candidate. A different
fixture is needed for a callback receiving a Lean closure, for example.

To reproduce the result, use a clean candidate checkout with the
locked TypeScript dependency installed and a new output path:

```sh
node scripts/replay-candidate-npm-tariff.mjs "$CANDIDATE_CHECKOUT" 48107510719 build/npm-tariff-replay.json
```

The replay verifies the Actions upload, rebuilds each source configuration,
reads the compiler evidence inside all four handoffs, and checks the original
page, React and worker observations in each browser. It also reinstalls each
route offline and executes the JavaScript and TypeScript clients before and
after moving the installation. It does not rerun browsers locally.

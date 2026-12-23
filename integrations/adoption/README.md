# Try three ways to use a Lean package

Use Node.js 22 and npm. Run the commands from this folder. The two
libraries and their shared runtime are local files. You don't need Lean,
a registry account, or a network connection.

```sh
node verify.mjs
npm install --offline --ignore-scripts --no-audit --no-fund
```

## Read a guarantee

`node verify.mjs` prints the claims for each package and lists the
theorems by name. To see what a claim means, open the indicated
`Proof.lean` file in a text editor. Find the theorem name and read the
statement before `:= by`. The proof follows it.

| Question | File and theorem | What to look for |
| --- | --- | --- |
| Does the entire coupon get used? | `audit/discount/Proof.lean`, `allocation_exact` | If allocation succeeds, the line discounts add up to the coupon. |
| Is a balanced receipt enough? | Same file, `validate_iff` | The validator accepts exactly the allocation the package computes, including which item gets each cent. |
| Can a refund exceed the paid amount? | Same file, `refunds_bounded` | The bound assumes a history of accepted returns that carries each updated count forward. Your application has to save it. |
| Could another assignment use more gates? | `audit/matching/Proof.lean`, `checked_optimal` | If the checker accepts, no valid assignment on the supplied graph is larger. It doesn't check whether you included every available gate. |

For example, look for `(ok : allocateDiscount o = .ok a)` in
`allocation_exact`. That's the assumption that order `o` produced
allocation `a`. The conclusion includes `sum = o.discount`.
Open `Discount.lean` alongside the proof to see how the function
calculates each line's share.

The verifier checks the package archives and build inputs against the
receipts. It also checks that the implementation and proof files match
the recorded Lean check. Changing a file breaks the comparison. This
doesn't rerun Lean or authenticate the sender.

## Replace a calculation

Run `node discount.mjs`. A $10 coupon on three $10 items leaves one
extra cent for the first item. The discounts are 334, 333, and 333
cents. Returning the first item credits 666 cents. Retrying with the
updated return count credits zero. The `n` after a number means it's a
JavaScript `bigint`. Your application stores the return count.

Try changing the coupon to `999n`. How does that affect the first refund?

### Try a partial return

Two lattes cost 450 cents each. Three croissants cost 325 cents each.
A gift card doesn't qualify for the coupon. Replace the order in
`discount.mjs` with this one:

```js
const order = {
  currency: "USD",
  discount: 701n,
  items: [
    { id: 1, price: 450n, quantity: 2n, eligible: true },
    { id: 2, price: 325n, quantity: 3n, eligible: true },
    { id: 3, price: 2500n, quantity: 1n, eligible: false },
  ],
};
```

The discounts are `[337n, 364n, 0n]`. The calculation visits lines in
ascending ID order and rounds the **remaining coupon** down. After the
lattes, 975 of the 1,875 eligible cents remain. The croissants get
`701 × 975 ÷ 1875` rounded down to 364 cents. The lattes get the other
337 cents, even though the croissants have the larger fractional share.

Change the loop's targets to `[1n, 2n, 2n, 1n]`. The lattes cost 563 cents
after the discount. You should see credits of 281, 282, 0, and 0 cents.

- `previous` is the number of units already returned for this line.
- `target` is the total number you want to have returned, not the number
  to add. Repeating an old target never undoes a return.
- Save `returned` as the next `previous`. Credit only `amount`.
  The `cumulative` field includes earlier credits for this line.

Keep the count with your payment record. The package doesn't save it.
If you use JSON, convert bigints to decimal strings before saving and
use `BigInt` to read them back.

### Use the package in another project

Run the verification step above first. From your own Node project, set
`trial` to the absolute path of the unpacked trial folder. Install both
files together so npm can find the runtime without a registry:

```sh
trial=/absolute/path/to/pilot
npm install --prefix . --offline --ignore-scripts --no-audit --no-fund \
  "$trial"/packages/lean-bridge-runtime-*.tgz \
  "$trial"/packages/@lean-gallery-discount-1.0.0.tgz
cp -n "$trial/discount.mjs" ./discount.mjs
node discount.mjs
```

`--prefix .` keeps the install in the current folder, even inside another
Node project. The runtime loads automatically when you import the library.

Use exactly the fields shown above. Keep names and other store data in
your application. The adapter throws a `TypeError` for a missing or extra
field, the wrong numeric type, or a negative price or discount. IDs are
unsigned 32-bit numbers. Use bigints for quantities and money.

| Error result | What to check |
| --- | --- |
| `order.invalid` | Use three uppercase currency letters and 1–1,024 lines in strictly increasing ID order. Quantities must be 1–10¹² and prices at most 10³⁰. |
| `discount.exceeds_eligible_total` | The coupon exceeds the eligible subtotal. The package rejects it instead of reducing it. |
| `allocation.mismatch` | Check the allocation against the original order, including the currency and every line. |
| `return.unknown_item` | Use an ID from the allocation. |
| `return.exceeds_quantity` | Neither return count can exceed the quantity purchased. |

`validateAllocation` returns a boolean instead of an error code. Treat
results as read-only. TypeScript's `Readonly` doesn't freeze JavaScript
objects at runtime.

### Check a split from your own checkout

Keep your existing calculation. Give `validateAllocation` the original
order and the split your checkout produced. For example, save this as
`validate.mjs` and run `node validate.mjs`:

```js
import { validateAllocation } from "@lean-gallery/discount";

const order = {
  currency: "USD",
  discount: 1n,
  items: [1, 2].map(id => ({ id, price: 1n, quantity: 1n, eligible: true })),
};
const receipt = {
  currency: "USD",
  lines: [
    { id: 1, quantity: 1n, discount: 0n, paid: 1n },
    { id: 2, quantity: 1n, discount: 1n, paid: 0n },
  ],
};
console.log(validateAllocation(order, receipt)); // false
```

Both items cost one cent. The total is right, but this receipt gives the
coupon to item 2. Swap the two lines’ `discount` and `paid` amounts,
keeping the IDs in place, and run it again. The result is `true`.
The validator recomputes the package’s split and compares every field.
A disagreement may mean your checkout uses a different rounding rule.

## Keep your calculation and compare results in tests

Run `node run.mjs check` to compare the JavaScript in `host.mjs` with
the Lean package on 512 orders. Agreement on those orders does not prove
the functions agree on every input.

Now run `node run.mjs replay penny.json`. The example changes how the
JavaScript code rounds a discount. Two items cost a penny each. Both
calculations spend the entire one-cent coupon, but they give it to
different items. Open `penny.json` and compare the two receipts.

### Measure the cost of the comparison

Run `node run.mjs bench` in a fresh Node process. The script uses one
generated order for both implementations and checks that their complete
results agree. It reports:

- `importMs`: milliseconds to load the installed reference package.
- `firstCallMs`: milliseconds for its first allocation after import.
- `hostUs` and `referenceUs`: microseconds per call for JavaScript and
  the installed reference, respectively. Each is the median of 31 batches
  of 100 calls after one warm-up batch.

The order is already in memory. The reference time includes copying data
through the adapter. Neither time includes reading an order from storage
or comparing the returned results.

## Check an answer from another solver

Run `node matching.mjs`. Two flights compete for one gate. The checker
accepts a single assignment and rejects a double booking. One gate covers
every possible flight and gate pair, so one assignment is optimal.

In `matching.mjs`, remove the gate from the proposal's `right` array.
The assignment still fits, but the checker can no longer certify it as
optimal. The script stops at the rejected proposal.

## Do the two packages share memory?

Run `node shared-memory.mjs`. The script starts a fresh Node process for
each import order. It checks the discount and the gate assignment, then
closes the first library and checks that the other still works.

Each snapshot shows the size of the same WebAssembly memory in bytes.
The script checks that both libraries use the same memory object. Two
separate memories of the same size would fail that check.

On Node 22.24.0 we saw 17,760,256 bytes (16.94 MiB) after the first
import, after both imports, and after 1,000 pairs of calls. That’s the
size of the Wasm buffer, not the total memory Node uses. It can grow
with a different workload. The script observes the loaders in these
two packages; you don’t need to add it to your application.

## What happened in your project?

Which operation did you try? What did you keep in your own code? Share
your Node and npm versions, the first command or call that surprised you,
what you expected, and what happened. Use made-up data. Leave out
credentials and private URLs.

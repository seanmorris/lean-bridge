# Try three ways to use a Lean package

Use Node.js 22 and npm. Run the commands from this folder. The two
libraries and their shared runtime are local files. You don't need Lean,
a registry account, or a network connection.

```sh
node verify.mjs
npm install --offline --ignore-scripts --no-audit --no-fund
```

The check compares the archives with the receipts in this project.
It detects changed files. It doesn't authenticate the sender.

## Replace a calculation

Run `node discount.mjs`. A $10 coupon on three $10 items leaves one
extra cent for the first item. The discounts are 334, 333, and 333
cents. Returning the first item credits 666 cents. Retrying with the
updated return count credits zero. The `n` after a number means it's a
JavaScript `bigint`. Your application stores the return count.

Try changing the coupon to `999n`. How does that affect the first refund?

## Keep your calculation and compare results in tests

Run `node run.mjs check` to compare the JavaScript in `host.mjs` with
the Lean package on 512 orders. Agreement on those orders does not prove
the functions agree on every input.

Now run `node run.mjs replay penny.json`. The example changes how the
JavaScript code rounds a discount. Two items cost a penny each. Both
calculations spend the entire one-cent coupon, but they give it to
different items. Open `penny.json` and compare the two receipts.

## Check an answer from another solver

Run `node matching.mjs`. Two flights compete for one gate. The checker
accepts a single assignment and rejects a double booking. One gate covers
every possible flight and gate pair, so one assignment is optimal.

In `matching.mjs`, remove the gate from the proposal's `right` array.
The assignment still fits, but the checker can no longer certify it as
optimal. The script stops at the rejected proposal.

## What happened in your project?

Which operation did you try? What did you keep in your own code? Share
your Node and npm versions, the first command or call that surprised you,
what you expected, and what happened. Use made-up data. Leave out
credentials and private URLs.

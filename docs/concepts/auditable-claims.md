# Audit a correctness claim

Start with the behavior being claimed, then trace it to the implementation that runs. The demo's proof panel exposes the statement and source; its receipt and the site build identity identify the files delivered to the browser.

## Inspect an installed function

Suppose you’re calling `width` from the [worked interval package](../../integrations/guarantees/README.md). What happens if the two endpoints are equal? In the ordinary npm package, the TypeScript editor shows:

```text
(alias) width(value: Interval): bigint
import width
Return the distance between the endpoints. Equal endpoints give zero.
```

That last sentence comes from the author. To check which theorem supports it, run this from the application directory:

```sh
lean-bridge inspect --package node_modules/intervals --symbol width
```

The first lines show the TypeScript signature and the author’s description. Then look for two different subjects:

- **Input constructor**: `Intervals.make` builds an interval. The theorem `Intervals.accepts` says it accepts the endpoints exactly when the lower one is at most the upper one. That includes equal endpoints. Another theorem, `Intervals.keeps`, says it keeps the numbers you supplied.
- **Function**: `Intervals.width` measures that interval. Read `∀` as “for every.” For every interval `i`, adding the width to `i.lo` gives `i.hi`. For endpoints 3 and 3, that means `3 + width = 3`, so the width must be zero.

The command reads files without running the package or Lean. A **related theorem** mentions the function but may prove something else. An **axiom** is a starting assumption used by a proof. Look for conditions in the statement too: `A → B` means that the proof gives you B only when A holds.

Without a receipt, the command describes the installed files only. To compare them with the original archives offline, [add the receipt](../reference/cli.md#inspect-an-npm-function). Here’s how the output ends for the ordinary example:

```text
Files match the unsigned receipt: 22986e920a6035aaa0a25a65a44a088c7d4e74505f985d12b58ca763546a80b0
The publisher has not been authenticated. Lean was not run.
```

The digest identifies this receipt. A different build can have a different digest. To check who signed a release, [verify the signed archives](../consume/receive-package.md#check-the-release-files).

### Try both calls

Save this as `measure.mjs` next to the installed `node_modules` directory and run `node measure.mjs`. Both imports check the endpoints. The stricter one takes a checked input instead of the form itself.

```js
import { width } from "intervals";
import { width as checkedWidth } from "intervals/checked";

console.log(width({ lo: 3n, hi: 3n })); // 0n
const form = { lo: 3n, hi: 10n };
const saved = checkedWidth.create(form);
form.lo = 12n;
const result = checkedWidth.tryCreate(form);
if (!result.ok) console.log(result.error.code, result.error.path[0]); // interval.reversed hi
console.log(checkedWidth(saved)); // 7n
```

The last call measures the saved endpoints, 3 and 10. Saving a copy protects it from later edits. The separate proof `Intervals.keeps` says the Lean constructor preserves those endpoints. If a constructor normalizes its input, for example by sorting a list, look for a proof of that transformation instead.

The [journal and budget examples](../verified-data.md#checks-in-each-example) show the same distinction. A balanced entry can still contain the wrong amounts. A split that adds up to the budget need not be the split your policy would choose.

## Read the checkout example

The [TypeScript checkout prototype](../../integrations/guarantees/README.md) connects three installed functions to Lean statements. For example, hover over `allocateDiscount`. The theorem assumes the call returned `ok`. It proves that the discounts sum to the coupon and that the paid amounts plus the coupon equal the gross total. The checks for ordered IDs and valid quantities answer a different question: which orders does the library accept?

The offline reader compares both installed packages with a recorded build before generating the hover text. To see the full statement, axioms, and receipt digest, run the reader with the function name. Regenerate the snapshot after changing dependencies. Matching files establish consistency with the recorded example. They do not authenticate the publisher.

## Follow one claim

In [Dijkstra](dijkstra.md), the claim is that a returned route is a valid shortest path in the submitted weighted graph. The CSR theorem connects that statement to the implementation used by the adapter. It does not turn an empty result into a proved unreachability result.

| Review question | Inspect |
| --- | --- |
| What does the guarantee say? | The theorem statement and its assumptions in the proof panel. |
| Does it describe the exported implementation? | The implementation named by the theorem and the adapter's compiled call path. |
| Which source was checked? | The source files and hashes in `runtime/proof-audit.json`. |
| Which loader and binary reached the site? | File hashes and revision in the assembled `build-identity.json`. |
| Can I reproduce the check? | The demo's pinned build command and proof audit. |
| Does the application use the API correctly? | Adapter tests, boundary cases, and the real compiled-call tests. |

The [generated algorithm reference](../reference/algorithms.md) links these sources for every demo. Its build rejects selected theorem names missing from a receipt and rejects changed Lean files whose hashes no longer match.

## Read the proof in either checker

The local proof viewer shows highlighted source and verifies it against the receipt. Its Lean WASM button opens a compiler-based checker; its playground button prepares the source for the separate Lean Web workflow. Both remain available.

Comparator compares a submitted solution with a supplied challenge. Read that challenge. A proof of a weakened statement can pass while failing to establish the claim you wanted to review. “No theorems to check” means the challenge supplies no useful comparison target.

The browser checker is an independent way to inspect the source. Normal algorithm calls run the compiled implementation; they do not re-run the proof on every input.

## Separate three records

A demo proof receipt records source hashes and required declarations after its proof build. The site identity records delivered file hashes and a repository revision. A signed package-release receipt additionally binds a publication decision to archive identities and a signer policy.

Matching a hash answers “are these the same bytes?” A trusted signature answers a separate question about who authorized those bytes. The [release workflow](../contributing/production-release.md#review-a-production-release) describes the latter check.

Ordinary-project analysis and npm builds record compiler-extracted theorem references and leave assurance claims empty. A separate theorem audit supplies artifact-bound claims. See [the author assurance record](../lean/proofs-and-assurance.md).

## Record a review

Save the theorem and assumptions you reviewed, the source revision, the artifact hashes, the commands you ran, and the result. Link the adapter tests that establish your application's input model. Avoid recording only a screenshot of a successful checker.

Next, [check the integration](trust-boundaries.md) or [reproduce a demo build](../../demos/README.md#reproduce-a-demo).

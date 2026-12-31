# Plan an adoption

Start with one decision your application makes. Which item gets the last penny of a coupon? Can every build step run? Did a scheduler assign as many flights as possible? The answer you need determines where to call Lean.

## Choose where to call Lean

| What you want to keep | What to install | Where it runs |
| --- | --- | --- |
| Your storefront and order storage | [Discount and refund calculations](../../demos/lean-discount/README.md) | In your application |
| Your sign-in and enforcement code | [A role policy evaluator](../../demos/lean-policy/README.md) | Before performing a protected action |
| Your current discount algorithm | [A reference calculation](../../demos/lean-discount/differential/README.md) | In tests only |
| Your scheduling solver | [A matching certificate checker](../../demos/lean-matching/README.md) | Before accepting a proposed assignment |

If your team has the [offline trial](../../integrations/adoption/README.md), run `node verify.mjs` in the trial folder, then `npm install --offline --ignore-scripts --no-audit --no-fund`. The folder includes both npm packages and their shared runtime. You can try all three approaches without installing Lean.

The trial also includes the Lean source and proofs. To [read a guarantee](../../integrations/adoption/README.md#read-a-guarantee), start with the question you need answered. For example, `validate_iff` explains why a receipt can balance to the penny and still fail validation.

### Replace one calculation

Try the [checkout](../../demos/lean-discount/). The [installed example](../../demos/lean-discount/example.mjs) splits a $10 coupon between three $10 items. The split is $3.34, $3.33, and $3.33. Returning the first item credits $6.66. Retrying with the updated count credits nothing.

What if the prices differ? The package processes lines in ascending item ID order. After each line, it rounds the remaining coupon down. The [café example](../../integrations/adoption/README.md#try-a-partial-return) shows why that gives a different answer from assigning the extra cent to the largest fractional share.

For an accepted allocation, the discounts sum to the coupon and each line stays within its eligible price. Store the number of units already returned for each line. A request for two units means two in total, even if one came back yesterday. Retrying an earlier count gives no new credit. Keep payment authorization and storage on the server.

For build systems, the [dependency package](../../demos/lean-topological-sort/dependencies/README.md) takes resolved IDs and prerequisite edges. It returns a complete install order or one cycle. Its groups identify mutually reachable tasks, including any other cycles. Try adding and removing an edge in the [build editor](../../demos/lean-topological-sort/). The package does not choose versions.

For permissions, try the [role editor](../../demos/lean-policy/). Remove the inherited freeze and watch the denial disappear. The [installed example](../../demos/lean-policy/example.mjs) checks an action against a snapshot. Only an explicit allow permits the operation. Discard the snapshot when assignments or rules change.

### Compare two implementations in CI

The [checkout test](../../demos/lean-discount/differential/README.md) keeps the existing JavaScript function in production. It compares complete allocations, including rejected orders. Run `node run.mjs inject` in the prepared example to introduce a rounding mistake. Both totals still balance, but the implementations disagree about which item gets a penny. Replay the smaller order to decide which behavior you want. Passing the sampled cases does not prove the implementations equivalent.

### Check a proposed answer

In the [airport example](../../demos/lean-matching/), your application supplies the allowed flight and gate pairs. The solver supplies its assignment and a list of flights and gates that touch every allowed pair. This list is a vertex cover. The [installed checker](../../demos/lean-matching/example.mjs) verifies both the assignment and the cover. When their sizes agree, no valid assignment can use more pairs. A rejected proposal says nothing about whether a better assignment exists. Discard it and recompute from the original graph.

## Choose a bounded pilot

A dependency scheduler can require either a complete legal ordering or an explicit cycle. A route service can require a valid least-cost route. A cache can require a capacity bound and a particular eviction rule.

Write down the requirement before selecting a theorem. Then read the selected theorem's inputs, assumptions, and result. The [algorithm reference](../reference/algorithms.md) lists the available examples; [Audit a claim](auditable-claims.md) describes the review.

## Check the distribution path

If you are consuming a library, obtain its prepared release and follow the [language guide](../consume.md). Confirm that its generated API exposes the operation you need. The [runtime support contract](../consumer-support.v1.json) records tested environments, not universal compatibility for every Lean signature.

If you own the Lean source, follow the [author tutorial](../lean/first-component.md). Ordinary-project npm components compile the forms listed in the [type reference](../reference/types.md#full-type-surface), including copied collections, records and synchronous callbacks. The gallery’s graph adapters wrap locally built packages. Each demo shows the Lean exports and an example that calls the installed package directly.

## Measure the whole feature

| Cost | Measure |
| --- | --- |
| First use | Downloaded bytes, initialization, and first useful result. |
| Repeated call | Input preparation, compiled operation, and result copying. |
| User interaction | Input-to-display latency during realistic editing or requests. |
| Long-lived session | Resource counts and memory after repeated creation and cleanup. |
| Author or release workflow | Clean build, proof checks, package creation, and verification time. |

Use your input distribution, including empty, dense, disconnected, repeated, and maximum-size cases where applicable. Compare [startup and repeated calls](benchmarks.md) separately, then measure the complete feature.

For checkout, include conversion to integer minor units, the call, and copying the returned lines. Compare every line, not just the total. For matching, measure graph upload separately from checking a certificate against an existing graph. Two optimal assignments may differ. Check both witnesses and compare the number of valid pairs.

Measure memory once with a single package and again with the set your app loads. The [shared runtime experiment](../evidence/library-scaling.md) measured 16.25 MiB of allocated Wasm linear memory for 50 small libraries sharing a runtime, compared with 812.5 MiB for isolated instances. Neither figure measures total process memory.

## Try L4YAML

What happens if you leave a bracket off a task list? Run the parser, then select **Missing bracket**. Choose **Inline** to fix the list, or **Indented** to write it without brackets.

The browser runs [L4YAML’s parser](https://github.com/nasa-jpl/L4YAML/blob/d5cf364dd623863b4c4ccae06bb6753e2c12df72/L4YAML/Parser/IndexedComposition.lean#L128) compiled to WebAssembly. On success, L4YAML writes the parsed value back out as YAML. Choose **Aliases** to see how one list can appear twice in the output.

The [Lean wrapper](../../integrations/l4yaml/Pilot.lean) exposes one function. Here’s how the page calls it after loading the local npm package:

```js
import { normalize } from "@lean-bridge/l4yaml";

const result = normalize("tasks: [lint, test]\n");
if ("ok" in result) console.log(result.ok);
else console.error(result.error);
```

**What does Lean prove here?** Choose **Comments**, then switch between **Outside quotes** and **Inside quotes**. In the first example, the value ends at `ship`. In the second, the value includes `# today`.

The [scanner proof](https://github.com/nasa-jpl/L4YAML/blob/d5cf364dd623863b4c4ccae06bb6753e2c12df72/L4YAML/Proofs/Scanner/IndexedScalar.lean#L2493) covers the first case. When the scanner starts at a valid unquoted value and returns nonempty text, that text cannot contain [a space immediately followed by `#`](https://github.com/nasa-jpl/L4YAML/blob/d5cf364dd623863b4c4ccae06bb6753e2c12df72/L4YAML/Spec/CharPredicates.lean#L1350). Quoted values follow a different rule.

In YAML, even a list can serve as a key. The [L4YAML pilot](../../integrations/l4yaml/README.md) includes two fixes for writing keys. For example, it writes a list key on one line as `[a, b]: pair` so the reader can tell where the key ends.

Before returning the output, the wrapper parses it again. It reports an error if the output fails to parse or if a value’s text, the order of entries, or the structure changes. The check ignores tags, anchors, and formatting, so it can’t tell whether another YAML reader will assign the same types. The demo uses fixed examples because this parser lacks the resource limits of the upstream safe API.

To try your own input, open the separate [YAML demo](../../demos/lean-yaml/).
Its L4YAML 0.7.0 wrapper limits input size and token count. Use **Live View** to
edit a value and compare it with the original. The [ownership guide](ownership.md#borrow-a-child-view)
explains when to keep a child alive and when to copy it.

## Define acceptance before replacing the call

Record the target runtime and package version, input limits, expected error behavior, performance requirements, and memory observations. Compare results with the current implementation or an independent reference. Test the adapter's units and ID mapping separately.

Decide how the feature behaves when an artifact cannot load. A fallback must be visible in diagnostics so an unverified fallback is not reported as the compiled verified result. Keep the old release artifact available for rollback.

## Record the decision

A short adoption record should name the operation, theorem, prepared artifact, tested revision, workload, cold and warm measurements, cleanup result, and unresolved integration work. Link the commands and reports. State the observed benefit; do not infer a financial return from a solver timing ratio.

The source owners are the algorithm's API and theorem files, the package's release metadata, and the application's adapter. The publisher owns the [release handoff](../publishing.md); the application team owns deployment and its integration tests.

Share the smallest example that exposed a problem. Include the package version, host language, installation command, expected result, and observed behavior. Remove customer data, credentials, and private package URLs before posting an [integration report](https://github.com/seanmorris/lean-bridge/issues/new).

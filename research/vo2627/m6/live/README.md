# Linux companions for seven live Lean values

**VO #2634 · #2630, #2633, #2635, #2636, #2637, #2639 and #2680 · 30 December 2026**

The [ordinary](evidence/ordinary/results.json) and [reviewed](evidence/reviewed/results.json) installations ran the same independent callers on Linux x86-64. Two clean builds of each route produced byte-identical archives within the route. Both producer trees were removed before installation. This is a local experiment. The [separate browser clients](../browser/README.md) for Ticket and YAML passed both routes under #2679.

| Installed caller | Results per installation |
| --- | --- |
| [C11](consumer.c) | 2,896 assertions, including 332 counted refusals. Both owner and slot counters reached zero. |
| [Node ESM](consumer.mjs) | 58 equality checks and 46 expected rejections in the main thread. All seven pass-backs ran. A worker rejected cloning its live value and sent a detached leaf after cleanup. |
| [Strict TypeScript](consumer.mts) | Eight compile-time refusals and 11 successful runtime checks in the emitted JS. |
| [External installer](install.mjs) | Rejected 16 changed files, three substitutions of the copy archive, and a foreign release. The original JS client ran both before and after companion installation. |

## Example

After the [installer](install.mjs) admits the local packages, a caller can explicitly request the companion. The existing `@vo/probe` copy API is unchanged.

```js
import { createViews } from "@vo/live-probe";

const session = await createViews();
try {
  const root = await session.tree({ kind: "children", xs: [{ kind: "leaf", n: 9n }] });
  const borrowed = await root.child(0);
  const kept = await borrowed.retain();
  await root.close();
  // The borrow expired with the root. The retained owner still works.
  const result = await kept.passBack();
  console.log(await result.snapshot());
  await result.close();
  await kept.close();
} finally {
  await session.close();
}
```

## Boundaries and operation contracts

- [Lowering](lower.mjs) starts with the same freshly compiled and verified M5 release, checks the graph, adapters, headers, dispatch and pinned route selection, then generates a closed Lean entry point and C dispatch entry for each [selected site](../README.md#selection). The code generator is specific to these seven bindings. A new selection needs its own review. Unsupported nested checked inputs remain refused.
- [Packaging](package.mjs) emits `@vo/live-runtime`, `@vo/live-probe` and a C11 header and relocatable object. [Admission](admit.mjs) checks external digests before extraction, verifies installed inventories and matches the request and offered dispatch against the independent v5 and M5 evidence. The Node receipt measures the runtime module and session executable. The C receipt measures the public header and object. A direct import outside this trusted installer bypasses those installation checks. This assumes a private installation directory that stays unchanged during use.
- Each session owns a persistent native process with one outstanding request at a time. [The runner](runner.c) accepts typed input, stores a Lean value before exposing a handle and uses the M5 converters for detached snapshots. Existing live arguments travel as opaque tokens. A successful pass-back calls the selected Lean function and yields an independent owner. No graph conversion or snapshot occurs on that path.
- The [owner table](owners.c) binds a token to the context, slot, generation and random seal. The slot records the site and anchor generation. Borrows, including descendants, expire with the original anchor. Closing an intermediate borrow leaves its siblings and descendants valid until anchor expiry. A ticket transfers an owner within one session, expires its borrows and can be taken once or closed unused. There is no shared process or cache across workers.
- Use `close()` in a `finally` block. C callers zero every output, clear each detached snapshot with its typed helper and close handles by address. Closing the same cleared variable succeeds. A stale copy fails. A callback holds a pin through return. Reentrant context destruction fails while a callback is active. C opens on any thread other than the original opening thread return `VO_STALE` with no context. A Node worker starts its own process.
- [Edits](Values.lean.in) publish a new owner after checks. The checked constructor rejects zero counts. A sequence edit on a pair preserves its key. Variant replacement takes a compatible live value. Raw entries allow duplicates. Selected dictionary insert requires an absent key and removal requires a present key. Lookup of an absent key yields `undefined` in JS. Keys use exact Unicode scalar sequences. A hash root retains both its Lean map and its deterministic iteration order.
- Navigation performs one bounded step per call. Iterative clients can traverse up to the approved graph depth of 128. The fixture caps resident slots at 4,096 per context and conversion at 262,144 visits and 16 MiB. Rejections leave the input owner usable. The fault hooks cover owner and snapshot allocations. They do not simulate every Lean heap allocation. A broken pipe, malformed frame or 15-second request timeout retires the process. The test explicitly retires a session with an outstanding call and checks subsequent rejection. Counters measure the owner table and output arenas only.

## Measurement

[All 80 matched comparisons](times.md) cover two batches per authoring route, ten repetitions per access pattern per batch, plus a warm-up. Each comparison uses one 128-leaf tree and checks the same selected results by value. [The caller](bench.mjs) varies mode order, includes root creation, navigation, snapshot conversion and disposal, and checks zero live slots and output allocations outside the timer. The per-leaf path closes each borrow. The process startup cost for a View session was 17.17–20.63 ms. Each M5 copy call includes its own process launch. The timing difference therefore includes different process lifetimes.

For one leaf, individual reads had the lowest median in each batch. For all leaves, a single whole-root snapshot was fastest in each batch. There is no timing threshold. The RSS readings cover the parent Node process only. These observations do not establish native memory use, cross-host performance or browser behavior.

Raw observations are available for the ordinary route in [batch one](evidence/ordinary/batch1.json) and [batch two](evidence/ordinary/batch2.json) and for the reviewed route in [batch one](evidence/reviewed/batch1.json) and [batch two](evidence/reviewed/batch2.json).

## Replay

Use Linux x86-64 and the pinned Node 22.24.0. The recorded installation uses npm 10.9.9, TypeScript 5.9.3, GCC 12.2, GNU tar and the [M5 prerequisites](../../m5/README.md). Set `TSC_JS` to the absolute path to `typescript/lib/tsc.js` if needed. Each mode checks the saved evidence first.

```bash
bash run.sh check
bash run.sh install
bash run.sh measure
bash run.sh build
```

The combined ZIP includes the ordinary and reviewed archives for `install` and `measure`. Override `DICTIONARIES` and `VIEWS` with directories containing `ordinary1` and `reviewed1` to use an alternate copy of these same archives. Installation uses isolated npm caches, offline mode and disabled lifecycle scripts. Measurement prints new medians without replacing the saved observations. Rebuilding needs the full checkout and the M5 Lean 4.37.1 toolchain. It regenerates both routes twice, compares the artifacts and runs all four installations. No package is published.

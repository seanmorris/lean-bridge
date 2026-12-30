# Live Lean Views and portable dictionaries

**VO #2627 · 30 December 2026 · Revised implementation plan**

**Architecture and implementation plan approved.** Sean approved #2663 on 30 December 2026. M1 through M7 passed for their stated scopes. Both authoring routes passed installed copy, dictionary and live View checks in Node JavaScript, strict TypeScript and C11 on Linux x86-64. Both Ticket and YAML routes passed generated page, React and worker tests in Chromium, Firefox and WebKit. M8 has installed evidence for all 102 entries across 17 profiles. Qualification remains open for application budgets, memory attribution and host-specific recovery checks.

## What changed

Recursive applications need a stable identity before the compiler can authorize a nested dictionary. The research in #2662 found that 9 of 23 signatures passed ordinary extraction and 6 passed review. Even Phantom Tree failed on the recursive argument, despite storing only a count. This changes the order proposed in note #210. Its acceptance criteria still apply.

The package preview at `81450fe` demonstrates the earlier Ticket and YAML prototypes. The earlier roadmap at `407abaf` put dictionaries first. The revised local roadmap starts with compatibility checks and type identity. The generated Linux companion covers seven selected sites. The browser companions use the existing owned Wasm interfaces. The current installed results and remaining checks are under M8.

## Approved architecture

| Concern | Rule |
|---|---|
| Type identity | Use compiler-verified closed applications and finite graph references. Keep proof, provenance and storage edges distinct. |
| Public naming | Preserve every explicit alias and existing public ID. Generate stable defaults for unnamed uses and allow an explicit verified override. |
| Semantic projection | Require fresh compiler evidence for the precise site and direction. Preserve ordinary pairs and complete tagged YAML. |
| Transport | Preserve copied records and existing entry points first. Evaluate transparent encoding independently. Leave the 128-level limit unchanged under this plan. |
| Ownership | A copy stays detached. A View borrows from an active owner. Explicit retention creates an independent owner. Edits return checked new roots. |

## Milestones and dependencies

| Stage | Deliverable | Requires |
|---|---|---|
| [M1 · #2628](#m1) | Freeze the compatibility baseline | Approved in #2663 |
| [M2 · #2631](#m2) | Validate a finite graph of closed Lean applications | M1 |
| [M3 · #2664](#m3) | Stabilize public names and reviewed Binding IR | M2 |
| [M4 · #2665](#m4) | Qualify installed copies with intact wrappers | M3 |
| [M5 · #2666](#m5) | Authenticate dictionary projections at each selected site | M4 |
| [M6 · #2634](#m6) | Qualify live Views, borrowing and immutable edits | M4, plus M5 for dictionary edits |
| [M7 · #2667](#m7) | Evaluate transparent transport separately from depth | M4 only |
| [M8 · #2649](#m8) | Qualify all 17 installed consumer profiles | M5 and M6 |

M5 passed for selected copies. M6 passed Linux checks for live edits at three selected dictionary sites. M7 retained the preserved transport for M8. The depth proposal stays with #2600.

The VO parent shows cumulative progress from earlier work. Decision #2663 controls whether engineering starts. Each milestone below names the evidence required for acceptance. Prior prototypes count only for the operations and versions they tested.

<a id="m1"></a>

## M1 · Freeze the compatibility baseline

**VO #2628** · Completed under #2668 and #2669. See the replay guide at `research/vo2627/m1/README.md`.

Record the public and installed behavior of the current ordinary and reviewed routes before changing extraction. Start from 407abaf and Lean 4.37.1. Record any newer candidate revision separately. Use #1216, #1433, #1439 and #2662 as the historical controls.

### #2668 · Capture the legacy signatures and receipts

Freeze the alias IDs, exported spellings, resolved parents, constructor choices, canonical v3 and v4 bytes, ABI layouts, manifests, package and runtime receipts, loader versions and exact rejection paths. Include alias A and B, checked and phantom records, ordinary pairs, owned aggregates and old copy-only callers. Pin the two source routes and toolchains.

### #2669 · Reproduce the baseline and the 23-site corpus

Repeat builds in two clean roots per route. Compare unchanged outputs byte for byte within a route, and compare equivalent public signatures across routes. Reverse export order, add an unrelated import and relocate packages. Run source-free Node, strict TypeScript and C controls. Replay the 23 declarations on native and component extraction and retain the expected refusals. Keep all original receipts immutable.

**Acceptance**

A versioned baseline and replay commands establish old-reader and copy compatibility. Reproduce nine ordinary projections and six reviewed replays per profile at 407abaf, including all three argument-cycle refusals. Account for every difference before advancing. Future newly supported sites must have an explicit expected change.

<a id="m2"></a>

## M2 · Validate a finite graph of closed Lean applications

**VO #2631** · Completed under #2670 and #2671. The experimental validator accepted 18 of 23 original declarations as diagnostic graphs. Five remained refused. Production acceptance is unchanged. See the replay guide at `research/vo2627/m2/README.md`.

Build a bounded experimental validator at the elaboration and compiler metadata boundary. Intern each verified application before visiting its members. Keep public spellings, instantiation provenance, stored fields, parent subobjects and per-use obligations distinct. Produce a diagnostic graph only.

### #2670 · Derive closed keys from elaborated Lean types

Verify package and module origin, declaration, universes, arity and ordered type, supported value and authorized instance arguments. Expand only admitted aliases and compare full tuples. Check constructor results, projection signatures, parent identity and proof erasure. Reject open terms, unsupported indices and arbitrary instance substitutions. Never use the public name or wire shape as the key.

### #2671 · Close recursive edges and propagate obligations

Close identical applications by reference and analyze strongly connected components. Propagate forbidden refinements, callbacks, resources and constructor requirements across storage and provenance edges until stable. Bound work, edges and nodes. Reject unproved parameter growth, alias-only loops, unguarded parents, conflicts, dangling or unreachable evidence, hidden Fin and a bad sibling after a backedge. Reject cyclic input values separately.

**Acceptance**

Graph fixtures distinguish Chain Nat from Chain String, reuse repeated A and B internally, close Children Outline, nested Entries Tree, mutual applications and inherited parents. Box Tree stores its Tree. Phantom Tree authenticates Tree while storing only count. Every negative terminates with a qualified path. No package is emitted.

<a id="m3"></a>

## M3 · Stabilize public names and reviewed Binding IR

**VO #2664** · Completed under #2672 and #2673. Both routes agree on 26 declarations and 43 closed keys. All 17 source contexts passed using the verified echoBox spelling for Rust and defaults elsewhere. Perl keeps the original Lean function name. All 24 legacy documents retained their canonical bytes. See `research/vo2627/m3/README.md` for the replay and limits.

Map each public site to its verified closed key. Keep old explicit aliases, public IDs, constructor selections and parent choices. Pin a deterministic naming algorithm for unnamed applications, allow verified author overrides, and compare independently authored reviews with fresh Lean facts.

### #2672 · Version the public binding map and check all host names

Generate a readable deterministic default from the versioned key. Exclude paths, import order and traversal indices. Retain both A and B. Reordering, adding equivalent aliases or changing a public override must leave the key stable. Reject ambiguous inherited parents and all case, escaping, length, keyword, suffix or helper collisions with both source sites. Exercise the Rust box refusal, an echoBox override and a C normalization collision.

### #2673 · Verify both authoring routes against the closed graph

Preserve existing copied v3 and owned v4 validators and bytes. For signatures existing IR cannot express, introduce an explicit schema discriminator, typed references, canonicalization and matching schema, parity and package checks. Bind the key and parent tables, all reachable definitions, erased proofs and checked constructors per input. Reject fabricated metadata, altered arguments or sites, missing obligations and unsupported nested checked inputs before emission.

**Acceptance**

A versioned mapping and replayable test set show equivalent signatures across both routes. All 17 generator contexts give deterministic output or an expected refusal. Renames change public bindings only. Legacy canonical bytes still match M1. No semantic or ownership capability is implied by naming.

<a id="m4"></a>

## M4 · Qualify installed copies with intact wrappers

**VO #2665** · Completed under #2674 and #2675. Four clean builds each passed 2,002 installed checks including 213 expected rejections. Independent ordinary and reviewed signatures agree. The original M1 archives also passed through both loader paths. This is an isolated Linux x86-64 copy experiment. See `research/vo2627/m4/README.md` for the replay, 57 separate negative controls and scope.

Prove the first end-to-end path in Node JavaScript, strict TypeScript and C. Preserve record fields, copy semantics and all old entry points. Use acyclic or graph codecs only where validation, word width, layout, limits and cleanup agree.

### #2674 · Bind verified types and layouts to the installed artifact

Use typed Lean constructors, finite table references and indirection for recursive C edges. Bind source and toolchain evidence, review and IR digests, names, physical layout, ABI version, runtime, host and generated artifacts through bundle and package receipts. Reject altered layouts, mixed releases, stale runtimes, wrong profiles and missing evidence before dispatch. Require explicit version negotiation for any incompatible ABI.

### #2675 · Execute the copy compatibility matrix in JS, strict TS and C

Build twice per authoring route in clean roots, then install offline after removing the producer. Compile and execute strict callers with library checking, plain JS and C11. Round-trip chains, wrapped collections, ordinary Entries pairs, phantom, mutual, inherited and checked records. Reject malformed values, cycles, failed constructors and over-budget growth. Check C output sentinels, cleanup and the next valid call. Exercise legacy and current loader/package pairs.

**Acceptance**

Publish a local evidence set with matching builds within each route, equivalent signatures across routes and verified rejection and recovery in each consumer. Old packages still copy using old and new loaders. An old loader may access only an unchanged legacy surface. Unsupported capabilities fail closed. No dictionary or live handle is needed.

<a id="m5"></a>

## M5 · Authenticate dictionary projections at each selected site

**VO #2666** · Completed under #2629, #2632 and #2676. Ten directions matched independent review. Four clean installations each passed 467 checks, including 65 expected failures. Another 89 controls stopped before dispatch. Unselected pairs and tagged YAML retained their original semantics. See `research/vo2627/m5/README.md` for the replay and limits.

Make dictionary semantics opt-in for an exact binding, field or export path and direction. Leave ordinary pair arrays and unselected records unchanged. Extend the existing dictionary prototype to real recursive applications and independently reviewed packages.

### #2629 · Specify dictionary semantics

Accept exact Unicode scalar keys, including empty and prototype-like keys. Distinguish missing from present optional or null values. Reject invalid text, accessors and duplicates before insertion and on output. Define canonical scalar order for portable dictionary iteration. Retain original pair order and duplicates on ordinary paths. Preserve YAML tags, complex keys and document boundaries. Optional plain objects have a null prototype and exact bigint integers.

### #2632 · Authenticate dictionary declarations

Authenticate Std.HashMap String α and the exact trusted BEq and Hashable instances through Lean. For authorized Entries, verify origin, declaration, constructor and sole Array (String × α) field. Recompute the nested site, argument identities, direction, adapter and policy on both routes. Reject lookalikes, raw pairs as dictionaries, wrong keys, changed instances, stale descriptors and a v3 selection claiming v4 authority.

### #2676 · Install and exercise recursive dictionaries independently

Bind the projection and capabilities to the measured component and package receipt. Exercise Std.HashMap and Entries Tree nested under Tree from ordinary and reviewed installs in JS, strict TS and C. Check duplicate keys in both directions, key ordering, distinct normalized spellings, very large integers, hostile host objects, failed conversion and recovery. Verify unselected pair arrays and the original YAML remain accessible.

**Acceptance**

An installed dictionary has the reviewed operations and exact semantics only at its selected site. Every unauthorized substitution fails before use. Legacy copies remain available without the companion. Checked edits through a live owner require M6 as well.

<a id="m6"></a>

## M6 · Qualify live Views, borrowing and immutable edits

**VO #2634** · The Linux controls passed under #2630, #2633, #2635, #2636, #2637, #2639 and #2680. Four clean installations exercised all seven selected sites. Each passed 2,896 C assertions, 58 JS checks plus 46 expected rejections, eight TypeScript compile-time refusals and 11 checks on the emitted JS. All 20 package substitutions were refused per installation. The 80 paired comparisons favored a child read for one leaf and a snapshot for all 128. See `research/vo2627/m6/live/README.md`. The separate browser work under #2638 and #2679 passed both authoring routes in all three engines. Each of the six runs passed 63 checks and 79 expected rejections, including stale replies, cancellation and worker replacement. The browser selections use the owned v4 Wasm inputs. See `research/vo2627/m6/browser/README.md`. M5 also applies to dictionary operations.

Add an explicit companion capability. Keep copies as the default. Reuse only semantics demonstrated by both Ticket and YAML. Root results before exposure, preserve stable live identities on pass-back, and authenticate every read, edit and release. Existing prototypes are controls for the generated implementations.

### #2630 · Specify companion APIs and capability negotiation

Specify root, borrowed child, independent retain, snapshot, pass-back, edit and disposal for each selected result. Bind canonical IR, exact site and direction, allowed operations, projection, layout and lifetime to the descriptor and measured receipt. Reject unknown versions, missing operations and stale or substituted evidence. A legacy copy client needs no companion.

### #2633 · Generate typed View operations

Generate bounded traversal, checked construction, snapshots, pass-back and persistent updates over the verified table. Check helper names and ABI dispatch. Re-elaborate reviews, verify installed receipts and refuse unsupported nested selections. Keep dictionary operations contingent on their M5 evidence.

### #2635 · Retain roots and borrow children

Root before serialization. Check runtime, compatible component, execution context, worker, owner, slot, generation, projection and type on every access. Children borrow until the anchor expires. Explicit retention creates a separate owner. Make close idempotent, pin through reentrant callbacks, consume transfers once, and release or retire owners on faults and traps.

### #2636 · Navigate, snapshot and pass back

Use bounded iterative traversal. Navigate and pass compatible live values back without reconstruction. Verify liveness even on cached reads. Cache only explicitly verified immutable data within owner bounds. Exercise detached snapshots, expired anchors, wrong types, cross-worker and cross-runtime misuse, and retained siblings.

### #2637 · Edit through new immutable roots

Check record, sequence, variant and authorized dictionary edits with the selected Lean constructors. Include a rejected checked edit, conversion and allocation faults. Roll back provisional outputs. Both success and failure preserve the original owner. Require a valid subsequent operation or explicit runtime retirement.

### #2638 · Generate and install JavaScript and TypeScript companions

Complete the public interfaces in #2639 and repeat the #2640 and #2661 controls against generated packages. Preserve #2646 as prior YAML evidence. Run plain JS, strict TypeScript, browser pages, React and owning workers. Include the separate C control for the same lifetime contract. Never infer generated support from the two hand-built examples.

- **#2639 · Install Node and TypeScript companions**

  Install separate runtime and component packages on both authoring routes. Generate strict declarations and test positive and expected-error callers. Execute the emitted JS and an independent JS client. Demonstrate authenticated dictionaries, typed snapshots and edits, stale and foreign token rejection, detached copies, deterministic disposal and the old client without the companion.

- **#2679 · Recheck the generated browser, React and worker clients**

  Rerun the YAML and Ticket scenarios on ordinary and reviewed installed artifacts in Chromium, Firefox and WebKit. Check effect remount and cleanup, worker-local handles, cancellation before a cache hit, timeouts, stale replies, worker replacement and shutdown. Require operation-specific results and explicit rejection after retirement. Keep #2640 and #2661 as historical evidence.

### #2680 · Exercise the C owner lifecycle from an installed client

Match the JS ownership expectations through C11. Compile against relocated headers and run without producer inputs. Exercise independent retention, stale and foreign handles, constructor rejection, successful pass-back, repeated close, reentrant release, allocation faults and balanced cleanup. Reuse this receipt in #2645 only for the operations it actually covers.

**Acceptance**

Installed ordinary and reviewed JS, strict TS and C controls prove lifetime, constructor and cleanup behavior. The generated browser clients pass in Chromium, Firefox and WebKit. Record balanced owners or explicit retirement, successful post-failure calls where valid, and paired sparse and full-scan results using #2652.

<a id="m7"></a>

## M7 · Evaluate transparent transport separately from depth

**VO #2667** · Completed under #2677 and #2678. Keep the existing wrappers at 128 levels. The 320 paired measurements showed no frame savings or consistent speedup. Node and C accepted 63, 42 and 31 steps with the installed natural-number leaves. Separate Lean growth controls rejected the first excess and recovered. See `research/vo2627/m7/README.md`. This evaluation is independent of M5 and M6.

Use the preserved copy path as the reference for an isolated physical projection experiment. Retaining all wrappers is a valid result. Keep the production value-depth limit at 128. The separate #2600 investigation owns any proposal to change it.

### #2677 · Compare a checked inverse with preserved wrappers

Compare arrays and Children, pairs and Entries, repeated and mutual applications. Require a checked inverse preserving constructors, errors, public signatures, validation, depth accounting, ownership and cleanup. Measure both directions, allocations, bytes, visits, wall time, code size and compiler overhead in matched installed controls. Reject mismatched physical digests and require explicit ABI negotiation for changed frames.

### #2678 · Report the boundary evidence to #2600

Recheck the existing 128-level boundary, first excess, output growth, width, stack pressure, cleanup and recovery. Keep the 262,144-visit and 16 MiB component limits. At 128, direct arrays, wrapped arrays and wrapped pairs fit 64, 42 and 32 branch steps in the reference shapes. The 1,024 observation was JS-only. Any larger limit requires an independent #2600 decision and per-host validation of conversion, equality, destruction and recovery.

**Acceptance**

Record a keep-or-propose decision with raw paired evidence. Reject a projection on semantic drift, unsafe cleanup or no material installed benefit. M8 can qualify preserved copies at 128 without adopting an optimization or waiting for a depth increase.

<a id="m8"></a>

## M8 · Qualify all 17 installed consumer profiles

**VO #2649** · In progress. M5 and M6 have passed their scoped checks. Use the preserved M4 path unless a separate transport decision is approved.

Require each host and authoring route to establish its own evidence for copied generics, dictionary operations and live Views. Carry forward the installation, fault and performance requirements in project notes #208 and #210. Preserve the exact historical scope of #2640, #2646, #2652, #2661 and #2662.

The local matrix in `research/vo2627/m8/matrix.html` tracks 34 profile and route combinations. All 102 entries have installed evidence for copies, dictionaries and live Views. These include 60 native entries, 18 browser entries, 12 for Node.js and TypeScript, 6 for Wasmtime and 6 for PHP-Wasm. No profile has completed the full M8 review.

### #2641 · Implement and verify the remaining host bindings

**Installed clients, 30 December 2026.** C11, C++20 and Rust 1.90 passed both library orders on Linux x86-64 with one shared Lean runtime. Each route reproduced its archives in two builds. Node.js and strict TypeScript ran separate callers from a relocated installation in both import orders. The compiler rejected 35 invalid uses.

**PHP.** The FFI client retains a temporary owner before calling user code in PHP. Both routes passed 1,829 checks per typing mode and library order on PHP 8.5.10 and 8.2.36. An uncaught exception, exit and a memory limit each left the session free to close. Direct native callbacks still pinned a View in the three negative controls. PHP-Wasm passed 2,402 checks per route, including 369 expected refusals, under PHP 8.4.1 on Node.js. Headless Chromium 151 matched the 2,402 checks on each route in a secure context. After unbounded recursion, the harness marked the instance lost in one replay and a refresh failed in the original run. Load the extensions before a visit. Replace the instance after a fatal error.

**Measurements.** The review in `research/vo2627/m8/review.md` separates installation, access costs, memory and recovery. It compares one leaf with all 128 leaves, records the live counts after release and distinguishes process RSS from allocator totals and WebAssembly memory capacity. For a React list rendered from the installed tree, 18 browser sessions checked 16,200 DOM updates. Borrowing minimized median time for one item. Taking one snapshot minimized it for 16 and 128 items in all six engine and route combinations. The extended Ruby and Perl study and its independent replay each passed 108 timing and 36 lifecycle processes. Borrowing won every one-leaf trial. A snapshot won all 36 Ruby scans and 65 of 72 Perl scans in the recorded series.

**PHP memory and recovery.** Both routes refused inherited Views after a fork on PHP 8.2 and recovered in the parent. Repeating 128-leaf trees exposed 65,280 excess PHP heap bytes between sessions 32 and 512 in 24 paired measurements. A staged caller using named struct arrays showed zero excess. See `research/vo2627/m8/php-recovery`. The installed matrix retains its original caller.

**L4YAML upgrade on hold.** On 9415063, all 14 complex-key cases passed without the two local backports. Of 132 block scalars, 24 improved on the pin and 32 lost line feeds on output. Both guards refused those writes. The ordinary and reviewed Wasm Views matched native results across 185 inputs. In a separate native trial, a proposed writer patch reduced changes from 495 to zero on 1,566 block scalar cases. All 306 focused tests passed. The patched indexed npm package and CPython wheel agreed on 1,727 inputs. The bridge had to reuse a kept final break when joining documents. This separate change reduced refusals from 36 to zero on 48 streams. Both installed Wasm View routes matched all 1,799 results in Node and three browser engines. Three existing type changes remain in the demo cases. The proposal is local. The focused upstream guard build and census comparison passed. The vocabulary check failed on 112 unresolved names on that partial build. Discuss the issue, complete the full suite build and rerun the checks before submitting a PR. Keep 0.7.0 and the current backports. See `research/vo2627/m8/yaml-next`.

**Release review.** Use `research/vo2627/m8/release.csv` for the 34 profile and route decisions. Application budgets, retained memory and host-specific recovery remain open under #2651.

**Installed browser package.** The page, React component and dedicated worker each ran 26 copy operations, 5 dictionary operations and 7 live View sites on both routes in Chromium, Firefox and WebKit. Two clean builds of each route produced identical Wasm modules and npm archives for that route. Each run checked closure after callback errors, transfer, stale children and injected allocation failures. All ended with zero live handles, owners and outstanding copy allocations. Browser reflection can run Proxy traps. The dictionary tests recorded six such calls and zero ordinary getter calls. See `research/vo2627/m8/browser/README.md`.

**Browser reads and worker messages.** On both routes in all three engines, borrowing one child gave the lowest median for one leaf on the page. A single snapshot gave the lowest median for a scan of all 128 leaves. Moving the same 128 child reads from 128 serial worker requests to one worker request reduced the median in every comparison. A single snapshot reduced it further. The report in `research/vo2627/m8/browser/report.html` separates the two workloads, the page and the worker. These observations are specific to the fixture and this machine.

**Installed Python wheels.** CPython 3.11.16 and 3.12.14 passed 895 checks per route and library order on Linux x86-64 with glibc 2.39. Two clean builds matched for each route. Each relocated installation exercised 26 copy operations, 5 dictionary operations and 7 View sites. The client requires the main thread of the main interpreter. A separate glibc 2.36 replay serves as a diagnostic. Across 36 timing processes, reading a child on an existing root won every single-leaf comparison. One snapshot won every full scan of 128 leaves. See `research/vo2627/m8/python/README.md`.

**Installed Ruby gem.** Ruby 3.3.12 and 3.1.2 passed 2,323 checks per route and library order using Fiddle. Passing a View token depends on the Linux x86-64 calling convention. Use one route per process. Keep the libraries loaded until shutdown. All 600 runs of the gem exited normally. In the control that unloaded the libraries, 112 of 600 runs ended with a signal. See `research/vo2627/m8/ruby/README.md`.

**Installed Perl distributions.** Threaded and unthreaded builds of Perl 5.36.3 and 5.38.2 passed 493 checks per route and library order with glibc 2.39. These versions serve as compatibility targets. Two clean builds of each CPAN source archive matched. Each of the 16 installations compiled its XS adapter, removed the build tree and moved the installation before the calls. A separate shutdown test closed the session after an exit inside a callback. See `research/vo2627/m8/perl/README.md`.

**Installed .NET package.** A C# caller restored the local NuGet package with the .NET 8.0.424 SDK. It passed 2,247 checks per route and library order on runtime 8.0.30. A continuation after an await could run on another thread. The dedicated thread test kept the package usable, including disposal. Both feed archives contained the same assembly. See `research/vo2627/m8/dotnet/README.md`.

**Installed Java and Kotlin packages.** Two clean builds per route produced identical JARs and POMs. Separate callers with separate Maven repositories exercised all 26 copies, 5 dictionary operations and 7 live View sites. On JDK 22.0.2 with glibc 2.39, Java passed 116 checks and Kotlin 2.2.0 passed 124 per route and load order before warmup. Each refused the other SDK before loading. Both kept the View usable after a callback threw. The warmup samples cover a single tree on each managed host. See `research/vo2627/m8/jvm/README.md`.

**PHP extension diagnostic.** On PHP 8.5.10, a Zend extension covered 6 operations and 2 View sites. Both routes passed 262 checks per typing mode. The extension let the library unpin a View before propagating a memory error in a callback. In an archive replay, 81 of 400 processes ended with a signal when PHP unloaded the extension. Keeping the extension loaded with `-z nodelete` let all 400 finish normally. See `research/vo2627/m8/php-replay/README.md` for the controls and counts. The matrix still tracks FFI.

**WIT/WASI.** Both routes passed through the installed Wasmtime 42.0.1 component with native Lean imports. Each route reproduced its packages in two builds and passed 3,905 checks per library order across four callers. The session retained the compiled component and created a fresh store for each call. The host verified canonical post-return, rejected cycles and invalid indices and recovered after traps. See the native, WIT and PHP guides under `research/vo2627/m8`.

Use #2642–2645 to test each profile with its own installed public caller. Match the verified key, public name, constructor, semantic and lifetime contracts. Include both source routes, cross-component use, checked edits, cleanup and host-specific refusal paths. Keep unavailable cases explicit.

- **#2642 · Qualify native PHP and PHP-Wasm independently**

  Record the installed PHP native path and distinguish FFI from Zend diagnostics. Test 32-bit PHP-Wasm separately under startup and lazy loading. Exercise exact integer conversion, numeric-string keys, weak and strict callers, bailout, stack limits and runtime cleanup.

- **#2643 · Qualify .NET, Java and Kotlin independently**

  Build separate C#, Java and Kotlin public callers. Include NuGet and Maven installation, nullable inputs, recursion and equality, lifetime across FFM and native calls, managed exception recovery, deterministic disposal, thread affinity and warmup. Never inherit Java results for Kotlin.

- **#2644 · Qualify Python, Ruby and Perl independently**

  Install a wheel, gem and CPAN archive. Check exact integers and keys, expiry through garbage collection, interpreter isolation, exception cleanup, deep conversion and release. Exercise supported Python floors and threaded and unthreaded Perl. Label test-only floors and diagnostic runs.

- **#2645 · Qualify C, C++, Rust and WIT/WASI independently**

  Extend the M4 and M6 C controls to full qualification. Check C layout, sentinels, initialization and cleanup. Test C++ copy, move and RAII, Rust borrow, drop and unwinding, and WIT arena indices, cycles, resource release and post-return. Separate warm Wasmtime sessions from cold startup, retaining disposable per-call stores and reentry isolation.

### #2650 · Verify all 17 profiles

Record one row per profile, source route and capability, with revision, toolchain closure, compiler, runtime, receipt, artifact digests, consumer commands and results. Build in two clean roots, install offline, remove producer inputs, test both component load orders and one compatible runtime. Verify legacy copies, rejection, recovery, shutdown and cleanup. Require direct evidence for each row before counting it.

### #2651 · Measure, document and gate

Use #794, #1225 and #2652. Compare matched workloads within each host. Separate initialization, first call, warm access, message costs, edits, failures, release and shutdown. Capture distributions, owner counts, native bytes and retained memory. Exclude semantic failures. Reconcile claims and guides to exact measured rows. Preserve unqualified gaps and existing CI budgets.

**Acceptance**

Deliver the 17-by-2 route matrix with per-capability outcomes, reproducible receipts, host controls and a list of gaps. Full qualification requires passing evidence for every required cell. Missing or failed cells stay unqualified. No publication, PR change, support promotion or CI budget change is authorized.

## How to judge coverage

Track 34 combinations of profile and authoring route. For each, report copied generics, authorized dictionaries and live Views separately. A pass requires actual installed evidence. Record a reason for every missing, unsupported or failed case. Do not combine unrelated successes into a new support claim.

| Responsibility | Individual profiles | Count |
|---|---|---:|
| #2639 and #2679 | Node JavaScript, Node TypeScript, browser JavaScript, React, browser worker | 5 |
| #2642 | PHP native, PHP-Wasm | 2 |
| #2643 | .NET, Java, Kotlin | 3 |
| #2644 | Python, Ruby, Perl | 3 |
| #2645 | C, C++, Rust, WIT/WASI | 4 |

Pair equivalent public operations within a host. Use the same input, validated output, compiler and runtime closure. Compare a one-item read with a broad scan, including owner creation and disposal. In the 128-item YAML control, one selected leaf took 1.05 ms with a View and 1.57 ms with a copy. Reading all leaves individually took 14.97 ms versus 1.54 ms for a copy. A whole-array snapshot took 1.69 ms. These are observations from one setup. No timing threshold follows from them.

## Decision and scope

Approval of #2663 authorizes the sequence above. Keep the earlier scoped JS and TypeScript examples, the completed L4YAML work (#2646), cost study (#2652) and architecture study (#2662) as historical evidence. Preserve established public entry points. This plan excludes publication, production depth changes, CI budget changes, PR #35 and changes to the public site.

The local research index is `research/vo2662/README.md`. The decision record, measurements, negative controls and original artifacts remain unchanged. This plan supersedes the proposed scheduling in that research. VO #2627 is the working plan.

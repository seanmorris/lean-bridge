# Observations and limits

The compiler and installed consumers ran at the #2627 checkpoint. The codec study used constructed ABI 8 graphs. The View study used existing unsigned development archives. Only the two maximum-step columns in the depth table compare different caps. All timings are descriptive medians on one constrained host. [Reproduction details](reproduce.md) include the exact inputs and commands.

## Installed controls

| Control | Ordinary source and reviewed IR, per route | What the control establishes |
|---|---|---|
| Generic records, [ordinary npm](evidence/generic-records-npm.json) and [reviewed npm](evidence/reviewed-instantiations-npm.json) | 1,010 Node checks including 1,005 rejections. Strict TypeScript, library checking enabled. Two independent builds per route. | Existing alias-named records work after offline installation without the source. Archive reproducibility is assessed within each route. The reviews are authored independently. |
| Generic records, [ordinary C](evidence/generic-records-c.json) and [reviewed C](evidence/reviewed-instantiations-c.json) | 1,013 C checks with reproducible archives from independent builds. | The relocated consumer constructs and projects records, including a phantom and nested arguments, without Lean on its execution path. |
| Recursive copies, [npm](evidence/recursive-npm.json) | 199,675 checks, 46 rejections and 19 primitives. Strict TypeScript compiled and executed. | A spine with 127 next links and a UInt32 leaf payload fits. 128 and 20,000 links fail. Growing a boundary input fails repeatedly. A smaller grow succeeds. A forest of 65,535 empty values succeeds and 65,536 fails. |
| Recursive copies, [C and C++](evidence/recursive-c-family.json) | 1,425 C checks and 270 C++ checks per route, repeated after removing headers and handoff. One layout digest across all four reports. | C accepts the 127-link spine, rejects the next depth and a cycle, preserves initialized output on refused growth and recovers. The harness also checks package layout tampering, invalid caller diagnostics, CMake and pkg-config. |

The [11 generic and checked-record tests](evidence/installed.tap), [four recursive tests](evidence/recursive.tap) and [eight dictionary and companion tests](evidence/dictionaries.tap) passed with zero skips. The Lean guards in `integrations/dictionaries/Check.lean` ran before the last group. They verify scalar ordering, duplicate rejection in both directions, correct nested entries, wrong key type, altered equality and hash instances, raw pairs and a lookalike record. The Node controls check unselected pairs, v3/v4 authority, stale receipts, malformed host values and exact Unicode keys.

**Scope.** The installed projects exercise existing supported features independently. For the new [23-site corpus](Corpus.lean), ordinary extraction and fresh review replay are compiler experiments. The [native](evidence/native-library-v1-results.json) and [component](evidence/component-scalars-v1-results.json) dispositions agree, with more specific native diagnostics. Fourteen signatures lack an ordinary projection, three more fail review, and the six remaining signatures pass a fresh compiler comparison. No installed result here certifies a new recursive generic API.

## Depth and copied transport

[transport.mjs](transport.mjs) uses the real component codec with a scratch heap and a counting allocator. Every graph ends in a nullary `empty`. The root starts at depth zero. One logical step means one `next` branch. A direct branch follows an array to its child, consuming two levels. A preserved collection adds a record level. A pair adds a tuple level. Mutual switches between two named variants, each with an array. Transparent uses an alias to the array as a model of the physical target. A spine points directly to its child.

| Shape | Max steps at 128 | Max at 1,024 | Nodes | Bytes | Allocations | Round trip µs | Adapter C bytes, 1 / 8 exports |
|---|---:|---:|---:|---:|---:|---:|---:|
| Spine | 128 | 1,024 | 25 | 400 | 25 | 62.0 | 5,150 / 11,961 |
| Direct array | 64 | 512 | 49 | 784 | 49 | 91.9 | 7,901 / 14,712 |
| Preserved Children | 42 | 341 | 73 | 1,168 | 73 | 142.3 | 10,358 / 17,169 |
| Transparent array | 64 | 512 | 49 | 784 | 49 | 113.1 | 7,901 / 14,712 |
| Array of pairs | 42 | 341 | 97 | 1,576 | 97 | 192.4 | 12,231 / 19,042 |
| Preserved Entries | 32 | 256 | 121 | 1,960 | 121 | 255.2 | 14,688 / 21,499 |
| Mutual | 64 | 512 | 49 | 784 | 49 | 94.1 | 14,296 / 21,107 |

The work columns use 24 single-child branches at cap 128. Nodes and bytes are the actual write budget, including the 16-byte root slot and payloads, excluding alignment padding. A read charges those counts again. Allocations count that root and requests to the frame allocator. JS objects, Lean heap allocations and process memory are outside that count. Timing includes the write and read, with six warm-up batches followed by 15 alternating-order batches of eight round trips. Generated size is UTF-8 C source before compilation. Eight exports reuse the same argument and result graph. [Raw measurements](evidence/transport.json) include 28 rows, all timings, generation samples and hashes, and 24 refusal observations.

At fan-out two and seven branches along a path, repeated child references are copied per occurrence. Direct visited 382 nodes, charged 6,112 bytes and made 255 allocation requests in 712.8 µs. Preserved visited 509, charged 8,144 bytes and made 382 requests in 985.3 µs. Transparent matched the direct counts in 719.4 µs. The direct and transparent C source hashes match for both export counts. The extra wrapper costs one slot per internal branch. Actual inverse validation, constructor checks and rewrapping could absorb some or all of that gain. These measurements do not implement such an adapter.

### Implications for #2600

Each maximum was found by binary search and verified with success at the boundary, rejection one step above and a successful small round trip afterwards. Unlike the synthetic spine, the installed spine ends in a leaf with a scalar field, consuming one more level. The 1,024 run changes only the JS limit in a **temporary copy**. Both runs reject cyclic host values, alias cycles, dangling references, an over-budget node reservation and a byte overrun. The unchanged budgets are 262,144 visits and 16 MiB. Width and output can exhaust them early.

The larger cap still allows only 341 preserved Children steps or 256 wrapped pair steps. Explicit JS traversal does not establish stack safety of recursive generated C, Lean helpers, Wasm, native conversion, host equality, destruction or failure cleanup. Repeated ancestor checks and copying paths can add quadratic work on long spines. Keep #2600 separate. Require tests with constrained stacks, wide and deep inputs, output growth, exceptional cleanup, failure recovery and unchanged node and byte limits for every affected profile. A transport change also needs an explicit decision about the logical depth promised to old callers.

## Cost of compiling the fixtures

[compile.json](evidence/compile.json) includes source, five independent clean-directory samples and a stable generated C digest per case. Each case had one warm-up. The order alternated. The clock covers Lean startup, elaboration, `.olean` and C emission. It excludes adapter compilation, linking and package installation.

| Fixture | Median ms | Range ms | Lean C bytes |
|---|---:|---:|---:|
| Single Nat identity | 146.0 | 141.6–150.1 | 1,502 |
| Direct array branch | 148.1 | 146.1–160.4 | 4,572 |
| Children branch | 173.8 | 169.3–180.3 | 4,572 |
| One Chain Nat function | 150.4 | 148.3–233.3 | 1,510 |
| Eight functions on Chain Nat | 149.7 | 143.4–165.4 | 4,201 |
| Eight distinct Chain applications | 151.3 | 143.4–162.2 | 4,201 |
| Eight alternating mutual functions | 168.3 | 153.8–195.2 | 4,201 |

Direct and wrapped Lean C were byte-identical here. The three eight-function cases also emitted identical C because these functions pass values through. A generator still needs distinct verified conversion plans. The ABI table illustrates the cost of traversing two different nominal nodes. The samples cannot establish a general specialization penalty. [Compiler invocation times](evidence/compiler-ms.json) separately record one metadata run per route and profile. The ordinary run selected 23 declarations and the review replay selected six, so their times cannot isolate review overhead.

## Installed copies and Views

The [installed YAML tests](evidence/views.json) used a 128-item sequence in a mapping, one shared runtime and two existing packages. The existing benchmark performed eight warm-ups and 31 alternating rounds. Fresh parse and last-element access took 5.407 ms for the copy and 1.609 ms for a View including disposal. On an already held root, a cached leaf snapshot took 0.009 ms, an array snapshot 2.081 ms and a persistent edit with pass-back and read 0.394 ms. Those held operations do different amounts of work. Loading the copy and runtime took 343.8 ms, then adding Views took 51.9 ms. The net JS heap change after forced collections was +275,736 bytes over all workloads. It cannot measure individual allocations or prove leak freedom.

[select.mjs](select.mjs) ran a second, independent process. Each timed call parses the same input, sums the same evenly spaced values from the end, and disposes any owner. The process rotates and reverses execution order across six warm-ups and 21 measured rounds. Columns compare medians in milliseconds within this process. It checks every sum. Differences in absolute timings between processes are a reason to avoid a fixed crossover rule.

| Items read of 128 | Copy entire result | View, snapshot each leaf | View, snapshot array once |
|---:|---:|---:|---:|
| 1 | 1.568 | 1.049 | 1.811 |
| 8 | 1.573 | 1.775 | 1.721 |
| 32 | 1.589 | 4.295 | 1.662 |
| 128 | 1.540 | 14.968 | 1.686 |

The public copied data contained 136 distinct objects and arrays. The array snapshot contained 130 and a single leaf snapshot one. This count excludes View handles, caches, internal runtime objects and Wasm allocations. These packages expose no per-call wire-byte or allocator counter for a View. Individual reads won for one selected item in this series. For a full scan, copying or taking one bounded snapshot avoided most of the repeated boundary calls. Test other shapes, browsers and reuse patterns before recommending a threshold.

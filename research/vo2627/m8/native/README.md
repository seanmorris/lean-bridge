# C, C++ and Rust callers for recursive generic values

**M8 · VO #2645 and #2650 · 30 December 2026 · Linux x86-64**

The installed C11, C++20 and Rust 1.90 callers passed both ordinary Lean exports and independently reviewed interfaces. We built each route twice, removed the build directories and installed all four packages offline. Within each route the archives and results matched byte for byte. This is the first native installation experiment in the [profile matrix](../matrix.html). Full qualification remains open.

## What passed

| Caller | Checks per load order | Expected rejections included | Coverage |
|---|---:|---:|---|
| [Existing C copies](../../m4/consumer.c) | 696 | 80 | All 26 operations, aliases, constructors, depth and output sentinels |
| [Existing C dictionaries](../../m5/consumer.c) | 197 | 13 | Three selected projections, invalid result controls and rollback |
| [Existing C Views](../../m6/live/consumer.c) | 2,896 | 332 | Seven sites, lifetime, transfer, edits, allocation faults and cleanup |
| [Combined C](consumer.c) | 22 or 21 | Counted in checks | One runtime, copy to View to copy, fork refusal and recovery |
| [C++](consumer.cpp) | 79 | 23 | All 26 copies, dictionaries and seven live sites, deep copy, moves, exception cleanup and expiry |
| [Rust](consumer.rs) | 76 | 16 | All 26 copies, dictionaries and seven live sites, borrows, transfer, drop and panic cleanup |

The C caller makes one extra argument check in the copies-first branch. The combined test loads both libraries, checks their runtime addresses, counts the loaded modules and tests that the parent can still read after a child process was refused. The loader checks each caller’s actual dependency order and resolves each library inside its installation.

Each installation also rejected 29 changes to the package, inventory or requested route. Three invalid C++ callers and seven invalid Rust callers failed at compile time for the expected reasons. Rust rejected a second use of a transfer ticket, a session or root dropped before its borrow, and a handle crossing threads. The [ordinary](evidence/ordinary/results.json) and [reviewed](evidence/reviewed/results.json) results include the compiler versions, diagnostics and both load orders.

## Using an installed client

In Rust, a retained child has an owner independent of its parent within the session.

```rust
use vo_graph::{Error, Session, Tree};

fn example() -> Result<Tree, Error> {
    let session = Session::open()?;
    let leaf = Tree::Leaf { n: 7u32.into() };
    let root = session.view_tree(&Tree::Children { xs: vec![leaf] })?;
    let kept = root.child(0)?.retain()?;
    drop(root);
    kept.snapshot_tree()
}
```

C++ uses scoped destruction. The move-only live handle releases its slot when it leaves scope. A borrowed child expires when its root closes.

```cpp
#include <probe.hpp>
using namespace lean_bridge::probe;

Tree example() {
  Session session;
  auto root = session.view_tree(TreeChildren{{TreeLeaf{7}}});
  auto kept = root.child(0).retain();
  root.close();
  return kept.snapshot_tree();
}
```

## How the packages fit together

1. [Compilation](compile.sh) elaborates the Lean sources and reproduces the M5 and M6 releases before generating the native packages. [Generation](generate.mjs) verifies the independent M3 source plans and calls the repository’s C++ and Rust graph conversion generators. Rust reserves `box`. Its approved `echoBox` override generates `echo_box` for the same `Probe.box` declaration.
2. [Binding generation](bind.py) checks the parameter and result indices for all 26 copy functions, the extra dictionary calls, the selected live sites and all 53 native sizes and alignments. The [C++](api.hpp.in) and [Rust](api.rs.in) wrappers use the generated boundary conversions. Ordinary entries preserve order and duplicates. Only selected dictionaries receive key operations. Unsupported calls return an error.
3. [Linking](link.sh) puts the original Lean module, initialization and allocation counters in `libvo_graph.so`. The separate `libvo_copies.so` and `libvo_views.so` use one pinned `libleanshared.so`. The previous relocatable objects included static runtime code that could not be linked into shared libraries. This package recompiles the same generated Lean C with exported symbols for dynamic linking. Thread and process checks run before using inherited state.
4. [Admission](control.py) authenticates the archives against the separate [ordinary](evidence/ordinary/release.json) or [reviewed](evidence/reviewed/release.json) record, checks all 343 SDK files and verifies the runtime digest. [The consumer harness](exercise.py) uses an empty Cargo home, vendored dependencies and installed headers. It executes each public caller with both library orders. The local unsigned approvals assume a trusted checkout and a private installation directory that stays unchanged.

## Reading one leaf or the whole tree

Across 54 fresh processes, reading one borrowed child was fastest in 52. For a scan of all 128 leaves, copying the tree was fastest in 45 and one whole-root View snapshot was fastest in nine. These observations apply to this fixture and machine. Other low-priority checks shared the two CPUs.

[Measurements](times.md) are microseconds per operation. Each cell is the median of nine process medians. The final column counts the processes won by copy, individual child reads and whole-root snapshot, in that order. The three callers use the same tree and rotate six cases. Each process runs three warm-up rounds and 13 scored rounds, with eight operations per case. All modes include input conversion and result cleanup. The View modes include creation and release of a fresh root. Session startup is measured separately. Each block checks the sum and verifies zero tracked owners, slots and output allocations.

The [ordinary](evidence/ordinary/times.json) and [reviewed](evidence/reviewed/times.json) files preserve the nanoseconds, observation order and sums. [The summarizer](cost.py) rejects inconsistent workloads. These are descriptive results. Measurements of retained heap, every allocation failure, application-level cost and other platforms remain open. The [WIT/WASI guide](../wit/README.md) records the separate Wasmtime component tests and timing results.

## Replay

Run from `research/vo2627/m8/native`. Use Linux x86-64, Python 3.11, Bash, GNU coreutils and tar, util-linux, Node 22.24.0, GCC and G++ 12.2, GNU ld 2.40 and Rust and Cargo 1.90.0. Set `RUST_BIN` to the Rust binary directory if it differs from `/app/.toolchains/rust-1.90.0/bin`. The exact result comparison includes tool digests.

```bash
bash run.sh check
bash run.sh install
bash run.sh measure
bash run.sh build
```

- `check` validates the saved evidence, the measurement table and the earlier Linux fixtures.
- `install` uses the ZIP’s `packages` directory or `NATIVE_PACKAGES` with `runtime.tgz`, `ordinary1` and `reviewed1`. It replays the two distinct package sets and both library orders offline. Only one copy of each byte-identical pair is distributed.
- `measure` repeats installation and prints new observations without overwriting the saved measurements.
- `build` needs the full checkout, the M5 Lean 4.37.1 toolchain and the offline Cargo cache specified by `CARGO_HOME`. It rebuilds both routes twice and compares every archive before installing all four. The runtime package contains the Lean license and notices. The SDK includes the pinned Boost headers and vendored Rust dependency sources.

Nothing is published. Existing public entry points, depth limits and CI budgets remain unchanged.

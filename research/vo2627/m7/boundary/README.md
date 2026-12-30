# M7 · Where the installed M4 packages draw their limits

**VO #2667 · #2678 · 30 December 2026**

These checks find, by search, the largest deep, wide, and long values that the installed M4 packages copy, and what happens one step further. Both authoring routes and both hosts gave the same lines. The limits are unchanged at 128 levels, 262,144 visits, and 16 MiB. No package file, M4 file, or limit was edited. These runs found no failure at the unchanged limits and tested nothing above them. The keep-or-propose decision for #2600 is not made here.

Two results are new:

- **Depth.** The installed shapes fit 63, 42, and 31 branch steps where the reference shapes of the [implementation plan](../../implementation-plan.md#m7) fit 64, 42, and 32. The installed leaf holds a number, which sits one level below the empty leaf of the reference shapes.
- **Width and size.** An operation that returns its argument copies at most 131,072 visits and one text of 8,388,536 bytes. That is half of the visit budget and 72 bytes less than half of the byte budget.

## Depth at 128 levels

The root of a value is level 0. Every record, variant, option, array, pair, and scalar is one level below its holder. On both hosts a value is copied when no part of it lies below level 128.

| Shape | Levels per step | Reference steps | Operation | Installed steps | Deepest level | Level one step further |
| --- | ---: | ---: | --- | ---: | ---: | ---: |
| Direct array | 2 | 64 | `tree` | 63 | 127 | 129 |
| Wrapped array | 3 | 42 | `outline` | 42 | 127 | 130 |
| Wrapped pairs | 4 | 32 | `nested` | 31 | 125 | 129 |

The reference column comes from the [codec measurements](../../../vo2662/measurements.md), whose shapes end in an empty leaf. [verify.mjs](verify.mjs) reads those three counts from the [raw rows](../../../vo2662/evidence/transport.json) and checks that the installed counts follow from one more level per leaf.

The other nine recursive operations follow the same rule. `box` fits 63 steps and `entries` fits 62, both reaching level 128. The seven option chains (`natChain`, `directChain`, `textChain`, `inherited`, `both`, `left`, and `right`) fit 63 links.

## One step further

Each row below was checked for all 12 recursive operations, followed by a valid call and a second copy of the deepest value.

| Value | Node | C |
| --- | --- | --- |
| One more step | Refused before the runner starts | Status 2 |
| 100,000 steps | Refused before the runner starts | Status 2 |
| A value that contains itself | Refused before the runner starts | Status 1 |

On Node the package refuses these values in JavaScript. The caller counts starts of the package's private runner by wrapping `spawnSync` before the package loads, and saw none. In C every refusal left the output bytes unchanged and no tracked allocation live.

## Width and size

| Operation | Largest copied | Visits | Visits one item further | JavaScript alone refuses from |
| --- | ---: | ---: | ---: | ---: |
| `tree` | 65,535 leaves | 131,072 | 131,074 | 131,072 leaves |
| `outline` | 65,534 tips | 131,071 | 131,073 | 131,071 tips |
| `entries` | 32,767 pairs | 131,070 | 131,074 | 65,536 pairs |
| `nested` | 32,767 pairs | 131,071 | 131,075 | 65,536 pairs |

The C package draws the same four lines with status 2. On Node the JavaScript side passes one item further and the runner refuses it with exit status 2 and no signal. JavaScript alone refuses only past 262,144 visits, from the size in the last column.

One text through `standard` is copied up to 8,388,536 UTF-8 bytes on both hosts, which is half of 16 MiB less 72 bytes. The count is in bytes: 4,194,268 two-byte letters reach the same line. Node refuses before the runner starts only from 16,777,141 one-byte letters, where the request frame passes 16 MiB.

All four width lines fit one rule: twice the visits of the value must fit in 262,144. That matches the codec note that a read charges the budget again. It is inferred from where the lines fall, not read from the package source.

## Cleanup in C

At its deepest value each conversion makes a fixed number of tracked allocations, from 43 for `outline` to 191 for the four chains of a single type. The caller failed each of those allocations in turn. Every failure returned status 3, left the output unchanged, left nothing live, and was followed by a valid call. The count of live allocations after a copy equals the number of requests, and clearing a result twice returns it to zero.

On Node each call is a new runner process. After all calls the installed package bytes still passed M4 admission and the consumer directory held the same entries as before the first call.

## Stack use

The C caller ran one call on a block it owns, filled with a pattern, and counted the bytes that changed.

| Call | Stack bytes |
| --- | ---: |
| `tree`, 0 steps | 2,544 |
| `tree`, 63 steps | 8,592 |
| `tree`, refused at 64 steps | 6,424 |
| `tree`, refused at 100,000 steps | 6,424 |
| Releasing a 63-step result | 184 |

Growth is 96 bytes per step, exact at 16, 32, and 63 steps. The largest figure for any operation at its limit is 8,728 bytes, for `inherited`. Releasing a result took at most 232 bytes at any depth. These figures are for the packaged object, called from a caller built with GCC 12.2.0 at `-O1`.

The Node runner cannot be measured this way. Run under a stack limit instead, it copied every deepest value at 32 KiB and above. At 8 KiB it failed at 0 steps as well, so that floor is process startup, not depth. A runner that died this way did not affect the next call.

## Large numbers

Copying a natural number costs time that grows faster than its length, so there is no search for its byte line. Both callers copy one 4,096-limb number and get a refusal for 4,194,305 limbs, which alone exceeds 16 MiB.

| 32-bit limbs | C, processor ms | Node, wall ms |
| ---: | ---: | ---: |
| 16,384 | 191 | 180 |
| 32,768 | 1,032 | 1,010 |
| 65,536 | 5,484 | 5,625 |
| 131,072 | not run | refused at 15,073 |

The Node package stops its runner after 15 seconds, so it refused a 131,072-limb number of 512 KiB that is far inside the byte budget. These times are the ordinary route's, from one run on one machine. They are not compared on replay, and a loaded machine moves the refusal down: an earlier run under load took 11,941 ms for 65,536 limbs.

## Limitations

- **No recursive growth.** No M4 operation returns a recursive value larger than its argument. `resultOnly` returns a number twice, and both callers check that on 4,096 limbs. Refused growth at the depth limit needs a fixture with a growing operation and is not part of this evidence.
- **Nothing above 128.** No limit was raised. Stack use is measured up to 128 levels only. A figure for a deeper limit would be extrapolation.
- **Two hosts.** These are the Linux x86-64 C and Node packages of M4. Node reaches Lean through a native runner. No browser, Wasm, or other profile was run.
- **Echo operations only.** Every recursive operation returns its argument. The half-budget rule is shown for those, with one array or one text per value. Mixed wide and deep values were not searched.
- **No host equality.** M4 packages export no comparison or equality helper, so none was tested.
- **Stack method.** The C figure uses `swapcontext` on the calling thread and counts changed bytes on that block only. The Node figure is a limit ladder, not a byte count.
- **One machine.** Timings and stack figures come from one run per route on one machine.

## Replay

Check the recorded evidence with Bash, Python 3, GNU coreutils, util-linux, and Node. No package is needed.

```bash
bash run.sh check
```

To measure again, point `PACKAGES` at a directory that holds the `ordinary1` and `reviewed1` packages of M4. The run uses M4's own admission, so it needs the Node 22.24.0 executable that the release record pins, npm, GCC, GNU tar, and `prlimit`. Set `NODE` when the `node` on `PATH` is a different build. Each route took two to four minutes here on two low-priority CPUs.

```bash
PACKAGES=/path/to/packages NODE=/path/to/node bash run.sh measure
```

The replay compares each route's [boundary.json](evidence/ordinary/boundary.json) byte for byte and checks the fresh [pressure.json](evidence/ordinary/pressure.json) against the same claims as the recorded one. Three runs here produced the same boundary.json for each route. Each route records 14,756 checks and 1,593 refusals.

# Installed Node.js and strict TypeScript callers

**M8 · VO #2650 and #2651 · 30 December 2026**

Both clients called the installed `@vo/probe` and `@vo/live-probe` packages on the ordinary and reviewed routes. Each client ran in a new process in both import orders. The JS suite also used an independent worker. A detached snapshot crossed the worker boundary. Cloning a live View failed.

| Installed suite | JavaScript checks | JavaScript refusals | TypeScript checks | TypeScript runtime refusals | TypeScript compile-time refusals |
| --- | ---: | ---: | ---: | ---: | ---: |
| Copies | 821 | 89 | 485 | 44 | 22 |
| Dictionaries | 181 | 44 | 89 | 8 | 5 |
| Views | 58 | 46 | 11 | 0 | 8 |

The table preserves each caller's original counters. Compile-time refusals are separate. The counters have different definitions across suites. The [ordinary](evidence/ordinary/results.json) and [reviewed](evidence/reviewed/results.json) files retain the full records.

## Installation

[The installer](install.mjs) checks the pinned M5 and M6 archives. An empty npm cache and offline install isolate each route. The original copy API works before the companion is installed and after relocation. Each installation rejects four changed files and a foreign route. Source and dependency archives are removed from the client before it runs. Both import orders use one installed live runtime. Each open session has its own private native process. The copy path starts a native process per operation. These clients do not share one address space between copies and live sessions.

The installer compiles all three strict TypeScript callers together against installed declarations, then checks their emitted JavaScript separately from the original ESM callers. All 26 copy operations, five dictionary operations and seven View sites are represented. The tests reproduce each client's earlier results on this combined installation. Node 22.24.0, npm 10.9.9 and TypeScript 5.9.3 ran on Linux x86-64.

## Access cost and failures

The [same measurement](measure.mts) runs in all eight processes before their independent suites. Each timed session recovers from a failed native allocation and a rejected asynchronous visit. It refuses reads after release and after shutdown. All sessions end with zero live slots, owners and outstanding copy allocations. The private process exits before the last RSS sample. See the [comparison](../access.md) and the [ordinary](evidence/ordinary/times.json) and [reviewed](evidence/reviewed/times.json) measurements.

## Replay

Run `bash run.sh check` to verify the saved suite results with Python 3. Run `bash run.sh install` in the combined archive to install and exercise both routes with the pinned toolchain. Set `TSC_JS` to the absolute path of `typescript/lib/tsc.js`. Use `DICTIONARIES` and `VIEWS` to override the M5 and M6 archive directories. Set `WORK` to a new absolute path to preserve the relocated clients and raw readings. The [M5](../../m5/README.md) and [M6](../../m6/live/README.md) build scripts reproduce the packages in two clean build roots per route.

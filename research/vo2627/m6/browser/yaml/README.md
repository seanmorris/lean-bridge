# M6 · A reviewed YAML views package for the browser recheck

**VO #2634 · #2679 · 30 December 2026**

The YAML views fixture existed on one authoring route. This directory adds the other. A contract for the nine `YamlViews` operations was written by hand, the compiler checked it against a fresh elaboration of the same Lean sources, and the build produced `@lean-bridge/yaml-views` 0.1.0 on the runtime that the Ticket and ordinary YAML packages already share.

| Built file | SHA-256 | Bytes |
| --- | --- | ---: |
| `@lean-bridge-yaml-views-0.1.0.tgz` | `151458bfc85707f214523baabf37815c0c64026a6f93bb8f5b98f88600e159ec` | 337,220 |
| `lean-bridge-runtime-0.0.0-abi2.882c7e12….tgz` | `1de905902315de318a43d1fc5fb452510ce260a806a38cdfb2eda090002d8bd7` | 1,762,594 |
| `package-set-receipt.json` | `4adafc444169a4f17988681a970ff1d9999a5b549cc17b48f8b40b6e8199bfc8` | 2,051 |

No binary is committed. The local build staged these files in `/app/build/vo2679-yaml/handoff/`. The [build record](evidence/build.json) and the [receipt](evidence/package-set-receipt.json) are here.

## The review

[review.mjs](review.mjs) states the contract. It was written from the declarations in `YamlViews.lean` and the two schema types in `L4YAML/Schema/Schema.lean`, each quoted beside its row. It imports nothing from the compiler. Its output is [reviewed.binding-ir.json](reviewed.binding-ir.json).

- **Three types.** `FloatValue` and `YamlType` are copied variants. `YamlViews.Root` is a live resource that the caller must release.
- **Nine operations.** A `Root` argument is borrowed for the call. A result that holds a `Root` is a new lease. Text, numbers, and a whole `YamlType` are copied.
- **Failure.** `Except String α` crosses as a result value, so no operation throws.
- **Selection.** A reviewed project keeps its export decisions in the contract. Its [configuration](lean-bridge.exports.json) names only the module and the npm target.

The review chose its own parameter names (`root`, `index`, `key`, `replacement`, `input`) and descriptions. The package's declarations carry them.

## Checks on the reviewed package

- **Same sources.** The 26 Lean project files match the [digests](sources.sha256) that `demos/lean-yaml/views/package-info.json` records for the ordinary fixture.
- **Same selection.** The contract exports the nine declarations, the one resource, and the aggregate policy of the ordinary export configuration.
- **Fresh elaboration.** The canonical build elaborated the sources and accepted the contract. The engine was a private copy of the repository at `2f6be7f`.
- **This environment.** The ordinary route, built here from the same sources, [reproduced](evidence/control.json) both earlier archives byte for byte. A difference in the reviewed package therefore comes from the route.
- **Wrong contracts.** [59 changed contracts](evidence/negative.json) were each refused: 17 by the schema, 9 by the rules for reviewed contracts, and 33 by the comparison with the compiled projection. [Five changes](mutations.mjs) a review is free to make passed.
- **A real refusal.** Given a contract in which `lookup` cannot fail, the build [stopped](evidence/refused.json) with `reviewed-ir-source-mismatch` at the result type and left no release.
- **Installed.** After an offline install with the shared runtime, the repository's `installed.mjs` and `async-installed.mjs` [passed](evidence/installed.json) in Node.

## Differences between the two routes

The two packages hold the same compiled code under different identities.

| | Ordinary | Reviewed |
| --- | --- | --- |
| Package SHA-256 | `b8859872…` | `151458bf…` |
| Contract digest in the receipt | `4d49db07…` | `8ee07c42…` |
| Component identity | `607b518c…` | `519703c7…` |
| Source tree digest | `269cebd8…` | `6073e277…` |
| Component Wasm bytes | 564,912 | 564,912 |

Generated names carry a digest of the contract, and the contracts differ in their annotations. With digests masked, seven of the eight generated C and Lean files are equal, and one line of `component.c` differs: the 32-byte identity constant. The two Wasm files differ in 206 bytes, 174 of them hexadecimal digits in names and the other 32 that constant.

## Limitations

- **Node only.** No browser, React page, or browser worker ran here. That is the rest of #2679.
- **Unsigned and local.** The receipt is a development record from one machine. Nothing was published.
- **One fixture.** The review covers these nine operations. It says nothing about a generated companion or the M5 dictionary selection.
- **Pinned Node.** The runtime identity records the Node and zlib versions that packed it. Under Node 22.23.5 the same build gave runtime `85c83559…`. The replay requires Node 22.24.0.
- **Local inputs.** The Lean SDK, the prepared runtime, and the staged sources are local directories named in `run.sh`. The sources are authenticated by digest. The SDK and runtime are trusted as found.

## Replay

Check the review and the record with Bash, Python 3, GNU coreutils, util-linux, and Node. No toolchain is needed.

```bash
bash run.sh check
```

To build again, set `WORK` to a directory to create and `NODE_BIN` to the directory of Node 22.24.0. The run builds the ordinary control and the reviewed package, runs the wrong-contract checks and the refused build, installs the result, and compares every record with `evidence/`. It took about four minutes here on two low-priority CPUs.

```bash
WORK=/path/to/new/directory NODE_BIN=/path/to/node-22.24.0/bin bash run.sh build
```

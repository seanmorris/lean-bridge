# CLI reference

Use this page when scripting an installed `lean-bridge` CLI. The [author tutorial](../lean/first-component.md) covers a first build; the [publishing guide](../publishing.md) covers release preparation. Application users calling an already prepared package do not need the CLI. Recipients can use `verify` to check downloaded archives before installation.

This page is generated from the command contract and result schema. Site builds reject a stale generated page.

## Commands and options

The following is the CLI's actual help output. Run `lean-bridge --help` to compare it with your installed version.

```text
Usage: lean-bridge <command> [options]

Commands:
  analyze              Inspect a Lean project without changing it
  build                Build the canonical artifact set
  publish              Verify and publish configured package projections
  verify               Check a local package handoff or authenticate a signed archive
  inspect              Read the rules and theorem statements for a package function offline

Inspection:
  --package <path>      Installed npm package directory or npm release directory
  --symbol <name>       Exported function, for example width
  --receipt <path>      Compare installed files with the original npm archives
  --evidence <path>     Optional editor evidence map; requires --evidence-sha256
  --evidence-sha256 <id> Independently recorded SHA-256 of that map

Common options:
  --format human|json  Final result format, defaults to human
  --json                Alias for --format json
  --progress <mode>     Progress mode: auto, none, plain, or json
  --help                Show command help

Author options (analyze, build, publish):
  --project <path>      Lean project root, defaults to configuration, environment, then cwd
  --config <path>       CLI configuration, defaults to LEAN_BRIDGE_CONFIG or lean-bridge.cli.json
  --target <name>       Select a target; repeat for more than one, defaults to all applicable targets
  --interactive         Report unresolved adapter hints without prompting

Analyze options:
  --output <directory>  Atomically write the analysis, Binding IR, and policy report
  --check               Enforce the built-in analysis policy
  --policy <path>       Enforce a closed policy file; implies --check

Build and publish options:
  --cache use|refresh|off  Select cache policy
  --no-cache            Alias for --cache off
  --cache-directory <path> Select an explicit cache directory
  --output <path>       Local build, gate, or publication output
  --target cpan         Build native Perl packages using lean-bridge.exports.json
  --target c|cpp        Build native C/C++ packages for copied-value exports
  --target nuget        Build ordinary C#/.NET copied-value NuGet packages
  --target maven        Build Java/Kotlin Maven packages, including native IO and tasks
  --target rubygems     Build ordinary Ruby copied-value gems
  --target wit-wasi     Build WIT APIs with a native Wasmtime host for values, synchronous IO, tasks or pull cursors
  --target pypi         Build ordinary Python APIs as prepared native wheels
  --target cargo        Build ordinary Rust copied-value crates
  --target php-native   Build ordinary PHP CLI copied-value Composer packages
  --target php-wasm     Build ordinary PHP-Wasm npm and Composer packages

Publish options:
  --manifest <path>     Consume the exact manifest produced by publish --dry-run
  --dry-run             Build twice, compare, authorize, and plan without registry writes

Verify options (no project or build tools required):
  --receipt <path>      Required package-set, local npm, or signed release receipt
  --artifacts <dir>     Local archive root; defaults to the receipt's directory
  Package-set receipts require their adjacent .json.sha256 sidecar.

Signed verification requires all five options below and the receipt's .sha256 sidecar:
  --archive <path>      Downloaded archive with its original filename
  --policy <path>       Public signer policy
  --policy-sha256 <hash> Policy SHA-256 from a separate trusted source
  --subject <path>      Expected signed release-relative archive path
  --coordinate <name>   Expected ecosystem package coordinate
  Do not combine signed verification with --artifacts.

Exit codes:
  0                     Command succeeded
  1                     Command executed and failed
  2                     Command is blocked or requires input
  64                    Command syntax or configuration is invalid
  130                   Command was cancelled
```

`analyze` compiles fresh Lean interfaces in the pinned Nix or Docker engine without changing the source checkout. A dependency-free Lake project needs no lockfile; dependencies and generators require a reviewed lock. Missing backends or extraction faults never select a source-scanning fallback. Schema-3 reviewed Binding IR can be validated without a compiler. Schema-4 ownership reviews and ordinary `ownedAggregates` configuration require fresh compiler metadata; the report checks their resource identities, value shapes, callback signatures, and lifetimes without building adapters.

An explicit `--output` writes the version-2 analysis report, available Binding IR, and optional policy report. `requireCompiledExports` requires fresh compiler evidence. `build` creates local artifacts. `publish --dry-run` performs release preparation and verification without registry uploads; it can still build artifacts and invoke configured authorization providers.

`verify --receipt <path>` checks an ordinary-source package set or an existing local npm handoff. Package sets require their adjacent `package-set-receipt.json.sha256` sidecar and every named archive. Add `--artifacts <directory>` when those archives are stored outside the receipt's directory, preserving their relative paths. Signed verification requires `--archive`, `--policy`, `--policy-sha256`, `--subject`, and `--coordinate` together, plus the signed receipt's matching `.sha256` sidecar. Do not combine signed options with `--artifacts`. Unknown receipt types and failed authentication are errors; they never select a weaker check. See [Use a prepared release](../consume/receive-package.md) for the commands and Node-only CLI installation.

The parser also accepts `--bundle` and `--authorization`, but both `publish` modes return `blocked` when either is supplied: `publish` consumes one manifest, and `publish --dry-run` builds its own candidate. [Release Lean Bridge](../contributing/production-release.md) describes the universal release procedure.

## Inspect an npm function

With an [installed CLI](../consume/receive-package.md), you can [read a function’s guarantees](../concepts/auditable-claims.md#inspect-an-installed-function) without importing the package. Use the exported TypeScript name. For example, set `release` to the directory containing the original npm archives and receipt:

```sh
release=/absolute/path/to/release/packages/npm
lean-bridge inspect --package "$release" --symbol width
lean-bridge inspect --package node_modules/intervals --symbol width \
  --receipt "$release/package-set-receipt.json" --json
```

The first command reads the archives directly. Keep the receipt’s `.sha256` file next to it. For older releases containing only `component-package-receipt.json`, use that receipt instead. The second command also compares the files in both installed packages with their archives. It expects a flat npm installation with the shared runtime in the same `node_modules` tree. Symlinks, extra files, and missing files fail comparison.

With a package-set receipt, `inspect` checks the binding metadata against the npm component’s compiled profile. It also checks the shared runtime’s identity file and package metadata against that profile. A matching receipt checksum alone can’t catch a profile copied from a different build.

An installed directory without `--receipt` reports metadata only. The CLI checks the binding manifest against the recorded declarations, but has no original archive to compare. The inspector reads generated npm packages with version 3 or 4 binding metadata. It expects regular files and limits each package to 64 MiB and 4,096 entries.

In JSON, `result.claims` keeps the theorem statements, source locations, and axioms. `result.related` lists references separately. The optional [editor evidence map](../../integrations/guarantees/README.md) requires both `--evidence` and `--evidence-sha256`. `result.integrity.receiptSha256` is null without a receipt. Inspection never authenticates a publisher. Use signed archive verification for that.

## Defaults and configuration

For `lean-bridge build` with no CLI configuration or environment overrides and no interactive terminal, the parser returns:

```json
{
  "format": "human",
  "interactive": false,
  "selection": {
    "allTargets": true,
    "targets": []
  },
  "cache": {
    "policy": "use",
    "directory": null
  },
  "progress": "none"
}
```

For author commands, values resolve in this order: command-line option, environment, CLI configuration, default. The project defaults to the working directory. `--config` selects a configuration file; otherwise the CLI checks `LEAN_BRIDGE_CONFIG` and `lean-bridge.cli.json`. Relative paths in configuration resolve beside that file.

Environment overrides include `LEAN_BRIDGE_PROJECT`, `LEAN_BRIDGE_TARGETS` (comma-separated), `LEAN_BRIDGE_FORMAT`, `LEAN_BRIDGE_CACHE`, `LEAN_BRIDGE_CACHE_DIRECTORY`, and `LEAN_BRIDGE_PROGRESS`. Repeated `--target` options form a sorted, deduplicated selection. Without a selection, the CLI considers all applicable targets; it does not make unsupported targets executable.

Configuration is closed: unknown fields fail. Version 1 covers project, targets, cache, format, and progress. Version 2 adds publication settings. See the [configuration schema](../../schema/cli-config.schema.json) for the exact shape.

`verify` ignores project configuration and all build/publication environment settings. Only `LEAN_BRIDGE_FORMAT` and `LEAN_BRIDGE_PROGRESS` apply, with explicit flags taking precedence. Relative filesystem arguments resolve from the working directory. Verification rejects author-only flags such as `--project`, `--config`, `--target`, and `--output`; it creates no files, installs no packages, and needs no Lean compiler, runtime, Git, Nix, or Docker.

## JSON results and progress

Use `--json --progress none` when a script needs one final JSON result on standard output. `--progress json` emits progress records on standard error. Parse the final record's `status`, `diagnostics`, and `nextActions`; do not infer success from the last progress message.

The [result schema](../../schema/cli-result.schema.json) requires these fields:

| Required JSON field | Schema |
| --- | --- |
| `schemaVersion` | `2` |
| `command` | `[{"enum":["analyze","build","publish","verify","inspect"]},{"type":"null"}]` |
| `mode` | `[{"enum":["execute","dry-run"]},{"type":"null"}]` |
| `status` | `["ok","blocked","needs-input","failed","cancelled"]` |
| `exitCode` | `[0,1,2,64,130]` |
| `project` | `["string","null"]` |
| `interactive` | `"boolean"` |
| `configuration` | `"object"` |
| `selection` | `"object"` |
| `cache` | `"object"` |
| `progress` | `"object"` |
| `result` | `[{"type":"object"},{"type":"null"}]` |
| `diagnostics` | `"array"` |
| `prompts` | `"array"` |
| `nextActions` | `"array"` |

The command-specific `result` contains analysis, build, publication, or verification data. A blocked command can return useful diagnostics without producing a usable package. The CLI never reads standard input. It reports required decisions in `prompts` and exits with code 2; `--interactive` is recorded in the result and does not change that. Attaching a terminal does not authorize a release.

Verification results keep the version-two envelope with `project: null`, an empty target selection, and caching disabled. Successful package-set checks return `result.verificationType: "local-package-set"` and `result.authenticated: false`, plus the component, profiles, package coordinates, archive count, and receipt hash. Existing npm receipts return `verificationType: "local-npm"`, `authenticated: false`, and their component/runtime identities. Signed checks use `verificationType: "signed-archive"` and `authenticated: true`, alongside the archive identity, trusted policy hash, and signature counts. `verified: true` on an unsigned receipt establishes consistency with the declared metadata and file hashes, not signer authentication or archive-internal metadata inspection.

## Exit codes

| Outcome | Exit code |
| --- | --- |
| ok | 0 |
| failed | 1 |
| blocked | 2 |
| needsInput | 2 |
| usage | 64 |
| cancelled | 130 |

`needsInput` is the exit-code constant for a `needs-input` result. Both `blocked` and `needs-input` exit with 2. Invalid arguments or configuration exit with 64.

Verification failures, including missing files, malformed receipts, and signature or hash mismatches, exit with 1. Incomplete or mixed verification options exit with 64. Cancellation exits with 130 and produces no successful verification result.

## Verify and continue

The source owner is [the CLI contract](../../src/cli/contract.mjs). Its [contract tests](../../tests/cli-contract.test.mjs) exercise parsing, precedence, closed records, cancellation, and process output. The documentation checks compare this page with that contract and execute the CLI entry point's help and rejection paths. Contributors follow [reference generation](../../site/README.md#content-and-ownership) to update the page.

Next, [resolve a diagnostic](../lean/diagnostics.md), [build a component](../lean/first-component.md), or [prepare a local handoff](../publish/local-handoff.md).

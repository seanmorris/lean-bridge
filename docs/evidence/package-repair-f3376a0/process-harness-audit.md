# Installed-process completion audit

The installed inventory verifies all 6,698 cases and all 34 compiler controls. This audit checks whether the application runners can incorrectly accept diagnostics produced during successful execution or shutdown. Inventory totals alone do not close this audit or #1224.

## Checking policy

Application processes must finish before their outputs are accepted. Spawn errors, timeouts, signals, nonzero exits and unexpected stderr reject the observation even when stdout matches. A source-defined diagnostic, such as Journal's classified CPython 3.12 fork warning, needs its own explicit policy. Package-manager progress, compiler diagnostics and intentional compile-time refusals are separate tool contracts; they are not silently forced through the application policy.

`scripts/lib/stock-clean-exec.mjs` captures complete terminal process output while preserving each caller's stdin, environment, deadline and output budget. It also handles isolated runtime workers whose applications execute inside a network-disabled container. WIT payloads copy the actual guard into the consumer; they do not reach back into a verifier checkout. The earlier `stock-checked-child.mjs` and its accepted Rust/Python audit identities remain unchanged.

Real-child controls exercise a zero-exit shutdown error after correct-looking stdout, nonzero exit, signal, missing executable, timeout, request input and a streamed file descriptor. Source controls bind the guard to the affected launch sites and their consumer payloads. These tests do not substitute for fresh installed replays.

## Boundary discovery

`node scripts/inventory-stock-harness.mjs /absolute/new/output.json` starts from every current `stock-*`, `reinstall-*` and `run-stock-*` entrypoint. It follows static imports and literal helper references without executing uploaded code. Named/namespace/default child-process imports, aliases and promisified executors are included. Computed module loaders remain visible for review; discovery is explicitly not acceptance evidence.

The first pass found 100 entrypoints and 236 subprocess launch expressions across their broader helper graph. Many are Git reads, archive tools, compilers, installers or metadata readers, rather than application calls. Those counts describe a discovery pass, not a fixed success threshold. Review must distinguish actual call sites and runtime branches, inspect dynamically selected immutable SDK helpers, and account separately for PHP/shell workers and browser diagnostics. An unreviewed or ambiguous boundary remains unfinished.

## Hardening and replay checklist

| Boundary | Hardening | Required verification |
| --- | --- | --- |
| Python collections and Shop/Telemetry | Strict interpreter calls added | Both products/authors; both Python floors and supported typing backports; both placements |
| Perl worker pair | Strict public/probe interpreter calls added | Both products/authors; all four ABIs and both XS delivery modes; both load orders and placements |
| JS and emitted TypeScript | Strict application calls added; npm and TypeScript compiler commands keep their tool policy | Requalify every affected named-install family and both placements |
| WIT SDKs | Strict public programs and runtime rejection probe added; actual guard included in isolated payloads | Both products/authors; every affected SDK suite, recursive/fault workload and three deployment states |
| Isolated .NET runtime | Strict terminal container observation added | Every affected public/boundary runtime deployment, both products/authors and placements |
| Isolated JVM runtime | Strict terminal container observation added | Every affected Java/Kotlin runtime deployment, both products/authors and placements |
| Native PHP/Composer | Strict outer worker observation added; inner PHP already checks stderr after process exit | Every affected named-install family and both placements |
| Existing Python/Rust/Perl/Ruby guards | Previously accepted guards retained | Inspect all call-site policies; preserve prior independently replayed lifecycle and provider checks |
| Browser diagnostics | Review in progress | Account for page/worker failures and console diagnostics, including explicitly injected asset-failure recovery; fresh replays after any change |
| Other process/probe/orchestrator boundaries | Review in progress | Classify every discovered launch and opaque helper; fix any remaining unchecked application channels and replay affected contracts |

The new hardening addresses verifier gaps. It does not claim that an algorithm produced a shutdown error, that every discovered launch is unsafe, or that all new guarded replays have completed. Replays must retain full original/repaired receipts, unchanged public callers, actual package/provider identities, source/worker identities and relocation checks. Differences in downstream build-path-dependent binaries must be checked explicitly, not removed through broad normalization. Failed runs do not earn acceptance and previous receipts are not rewritten to manufacture new process facts.

## Completed WIT replay tranche

The [full WIT process audit](wit-process-audit.json), SHA-256 `7ff77a889f014ee9e9c4752ac2bb3f75fbcc90509484b938d3d135ecc68a7326`, retains ten fresh replay records: original and repaired releases for callables, structured callables, compounds, collections and the recursive SDK. Every replay installs both original author routes and executes the unchanged public applications after installation, relocation and replacement of the old prefix with the other SDK. Recursive deployments also execute the original fault probes. Only downstream C/C++ applications were compiled; no Lean or shared runtime compilation occurred.

Every complete fresh result agrees exactly with its accepted baseline, without normalization. Qualification reauthenticates the hosted uploads, reopens the actual SDK archives, regenerates and checks their public declarations, and validates the selected runtime libraries and observations. The collection pins the actual terminal guard, inner application workers, outer payload workers and qualification entrypoints. It adds no matrix credit and does not finish the other rows above.

To reproduce, use a new directory and the exact compatible consumer image and toolchain described in the WIT SDK sections of the [evidence index](README.md). Run `node scripts/check-successor-wit-upload.mjs <suite> <directory>/<suite>-control.json --unified --rehearse` and the repaired counterpart ending in `--repair` for each of the four basic suites. Run `node scripts/check-repaired-recursive-wit-upload.mjs --control <directory>/wit-recursive-control.json` and its repaired counterpart without `--control`. Then collect with `node scripts/collect-stock-wit-process-audit.mjs <directory> <new-audit.json>`. Successful source pins and record comparisons are required; editing an old receipt cannot establish a new process observation.

After this checklist is complete, finish the requirements/documentation audit, reconcile inventory snapshots sequentially, and run aggregate hosted CI for the final revision. The two known workflow-count snapshots remain deferred: they are not reported as passing.

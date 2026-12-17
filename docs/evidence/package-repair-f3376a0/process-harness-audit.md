# Installed-process completion audit

The repaired release has 6,698 installed cases across 17 profiles.
Eighty process audits account for 6,388 cases. The original installers
already checked terminal diagnostics for the other 310. Every case has
exactly one source of process evidence. The 34 compiler refusals are
separate controls and do not count as installed calls.

This audit checks whether an application can produce the expected output
and still report an error during execution or shutdown. The commands below
verify retained evidence. They do not rerun each consumer in hosted CI.

## Checking policy

Application processes must finish before their outputs are accepted. Spawn errors, timeouts, signals, nonzero exits and unexpected stderr reject the observation even when stdout matches. A source-defined diagnostic, such as Journal's classified CPython 3.12 fork warning, needs its own explicit policy. Package-manager progress, compiler diagnostics and intentional compile-time refusals are separate tool contracts; they are not silently forced through the application policy.

`scripts/lib/stock-clean-exec.mjs` captures complete terminal process output while preserving each caller's stdin, environment, deadline and output budget. It also handles isolated runtime workers whose applications execute inside a network-disabled container. WIT payloads copy the actual guard into the consumer; they do not reach back into a verifier checkout. The earlier `stock-checked-child.mjs` and its accepted Rust/Python audit identities remain unchanged.

Real-child controls exercise a zero-exit shutdown error after correct-looking stdout, nonzero exit, signal, missing executable, timeout, request input and a streamed file descriptor. Source controls bind the guard to the affected launch sites and their consumer payloads. These tests do not substitute for fresh installed replays.

## Match process audits to installed cases

Run the retained audit tests first, then cross-reference their case lists
with the installed matrix. Use the repository root:

```sh
node --test --test-concurrency=1 tests/stock-*-audit.test.mjs
node scripts/compare-package-repair-coverage.mjs --check --process-audits
```

Append `--ids` to the second command to list the cases in each report.
Use `processAuditIndex.remaining` for cases that lack evidence. The index counts each
installed ID once, lists overlapping reports and rejects compiler controls
or unknown IDs. Each report must have a registered verifier. The index
checks the application evidence even when a separate release file supplies
the case IDs. It rejects unknown reports and missing registered reports.
Adding a file with a list of positions cannot fill an evidence gap.

Core and the downstream documentation job both require the final check:
`node scripts/compare-package-repair-coverage.mjs --check --process-audits --require-complete`.
This exits unsuccessfully if any installed case has no process evidence
or appears in more than one audit. It also checks the total against
the installed matrix. Use `--ids` instead of `--require-complete` to
investigate a failure. The downstream summary checks the projected counts
for every profile against the type inventory. It rejects missing process
data even if all workflow jobs report success.

`notIndexed` means no separate process audit lists that case. It splits
into `original` (the original installer already checked diagnostics) and
`unclassified` (still to inspect). With `--ids`, `other` includes **both**
groups. Use `originalCases` to see which installers already checked each
case. A complete audit can have a nonempty `other` list. The original
cases come from the same paired receipt validators as the installed
matrix. The index rejects duplicate attribution between the two kinds
of evidence. It neither grants installed credit nor removes it.

### Rechecking byte-identical installs

The [exact-install audit](exact-install-process-audit.json) groups 63
guarded reports described below. Recreate the reports under the names
in its `reports` map, including `php-direct-fin-control.json` for the
earlier native PHP Fin control. For [Dials](#managed-iterator-shutdown),
compare the original report and the complete repaired `result`. For
[Unit](#unit-callback-arguments), use both restore reports, including
the NuGet builds with the original Git revision. Use a new output file:

```sh
node scripts/collect-stock-exact-install-audit.mjs "$scratch" "$scratch/exact-audit.json"
cmp "$scratch/exact-audit.json" docs/evidence/package-repair-f3376a0/exact-install-process-audit.json
```

The collector compares whole files, then derives case IDs from the
release validators. The 212 positions comprise 60 native PHP, 26 Python,
24 Ruby, 18 .NET, 42 Java and 42 Kotlin cases. The nested Maven reports
also exercise four Fin fields already attributed to the refinement audit.
The index counts those fields only there.

### Python Journal, Counting, Rack and Nominal

For each suite (`journal`, `counting`, `rack`, `nominal`), use the staged
original and repaired wheels (`age=control` and `age=repair`). Set
`stage` to that suite's corresponding input directory. Run both
`route=ordinary` and `route=reviewed` with the pinned interpreters:

```sh
export LEAN_BRIDGE_COLLECTION_PYTHONS='["/path/to/python3.11","/path/to/python3.12"]'
node "scripts/reinstall-python-$suite.mjs" "$stage" "$route" "$scratch/python-$suite-$route-$age.json"
```

All 16 complete reports matched the recorded installs byte for byte,
including both callers before and after relocation. Only the original
Journal caller permits the [specific CPython 3.12 warning](#native-effects-rust-tasks-and-zend-prices).
The four suites account for eight existing positions.

## Boundary discovery

`node scripts/inventory-stock-harness.mjs /absolute/new/output.json` starts from every current `stock-*`, `reinstall-*` and `run-stock-*` entrypoint. It follows static imports and literal helper references without executing uploaded code. Named/namespace/default child-process imports, aliases and promisified executors are included. Computed module loaders remain visible for review; discovery is explicitly not acceptance evidence.

The first pass found 100 entrypoints and 236 subprocess launch expressions across their broader helper graph. Many are Git reads, archive tools, compilers, installers or metadata readers, rather than application calls. Those counts describe a discovery pass, not a fixed success threshold. Review must distinguish actual call sites and runtime branches, inspect dynamically selected immutable SDK helpers, and account separately for PHP/shell workers and browser diagnostics. An unreviewed or ambiguous boundary remains unfinished.

For the release review, run `node scripts/inventory-stock-harness.mjs "$scratch/inventory.json" --package-repair`. This mode adds the literal script names in the [evidence guide](README.md) and this audit, plus the stock check, collection and replay scripts. It reads source without executing the commands. Missing entrypoints fail discovery. The first expanded run included all 148 previously selected roots and found 381 roots in total, including publisher and historical tools. A reference to a module does not show which of its exports a live installer invokes.

### Following the actual commands

The audit command uses `tests/stock-*-audit.test.mjs`. Scanning only literal
test names missed 14 of the 16 matching files. Discovery now lists the test
directory and includes each matching filename as an entrypoint. It does
not run shell commands from the documentation. The 14 added test files
introduced no new process launches. Their 24 computed references read
reports and source files, clone test data or exercise the PHP-Wasm loader.
The loader compares each of four browser helpers with its original Git
blob before it imports the verifier copy.

When reviewing a change, compare the launch expressions and their callers,
not just the totals. For example, the .NET worker's generic command runs
SDK version, restore and build commands. The deployed program runs through
`runCleanStockApplication`. In the JVM field replay, the Java invocation
that runs `K2JVMCompiler` builds the consumer. The recursive field client
checks both runtime exit codes and stderr, then checks stderr again after
relocation. The standalone .NET application and the Fin SDK probes also
check stderr before accepting the result.

The scanner also follows script arguments passed to Node, including literal checker variables and sibling scripts dispatched through `run`. For example, the structural Subtype installer invokes `check-structural-subtype-ci.mjs` as a command, not an import. A filename in a historical citation alone does not make that file a command. The expanded pass at the same 381 entrypoints went from 550 to 574 launch sites. The 24 additional calls include Git and archive reads, coverage and report checkers, compiler and Wasm tooling, the portable ownership producer, and the Workshop guest runner.

For Workshop, follow `workshopClient` through the returned `launch` function. The delivery, scalar, counter and effect callers await the guest, require empty stderr on success, and check the expected unsuccessful exits separately. The Wasm declaration probes parse and validate binaries; they do not supply guest execution results. For PHP workers, the earlier producer's build script and the independent installer are different paths. The latter uses `runStockComposer` with the original client. Likewise the Rust Dials installer uses the earlier crate reader, but runs the installed binary via `runCheckedStockChild`. Ruby Dials and Station direct stderr to a separate file and check that it is empty after the interpreter exits.

The dynamic list includes evidence URLs and data reads as well as module imports. Inspect the actual host branch: the CPAN dispatcher selects the corpus or Tariff interpreter worker, while the PHP-Wasm iterator uses the shared Chromium session and separately checks Node stderr. The Perl recursive, ownership and portable Fin coordinators inherit progress output and read receipt files. The inner consumer, not those progress messages, supplies the application observation.

### Computed WIT and PHP-Wasm commands

The previous scan missed the WIT object probes because the checker builds
their names from the suite. It also missed PHP-Wasm commands passed through a
local launcher and two inline `promisify(execFile)` calls. Following the finite
alternatives adds eight modules and 24 launches without losing any of the
previous 574. These are process sites, not additional installed cases.

| Added sites | What the installer checks |
| --- | --- |
| 4 WIT application and failure-probe calls | Exchange and Meters require empty stderr for successful guests. Workshop checks the original guest's output and empty stderr, then requires exit 1, no signal, empty stdout and the expected diagnostic for each deliberate rejection or provider trap. |
| 18 Git, tar, readelf and Wasm tool calls | Source and archive inspection, extraction, parsing, validation, component construction and interface checks. These commands do not supply application results. |
| 2 inline npm and Cargo calls | Offline author CLI installation and locked dependency fetching. |

The newly reached dynamic references select WIT templates, binding data and
the closed tar reader, or load the PHP compound, structured callable, alias
and variant fixtures and the Zend adapter generator from the product checkout.
The PHP-Wasm launcher selects separate packet, field and corpus replays; its
installed execution goes through `check-successor-php-wasm-install.mjs`.
The verifier never executes branch selectors during discovery.

### Which calls enforce the application policy?

Use `captureCalls` to review `runCopied` and `processBuildRunner.capture`
separately from raw subprocesses and guarded applications. Both helpers
return stderr even on success. Follow each result to the caller that accepts
it: a full comparison with an already checked result can enforce the policy,
but reading stdout alone cannot. Keep compiler, installer and version probes
separate from application runs.

The scanner includes destructured worker arguments and historical imports
by name. Those are review leads, not proof of the binding or its behavior.
The summary's `callerMustCheckStderr` includes these captures and guards
that delegate diagnostics to the caller. A wrapper can appear once here and
serve many callers. Do not count these sites as failures or installed cases.

At `fca887d` the inventory covers 382 entrypoints, 2,745 files, 599 subprocess
launches and 568 dynamic references. It lists 68 application guard calls in
54 files separately: a shared launcher can serve many callers. The 61
`runCleanStockApplication` calls and six `runCheckedStockChild` calls require
empty stderr. Journal alone uses `runCheckedStockProcess` and applies
`checkJournalPublicStderr` to the specific CPython 3.12 fork diagnostic.
The native effects runner also checks Journal's complete stderr after its
asynchronous process exits. Computed commands still need review; an unknown
executable is not an exemption.

Of six direct Docker launch sites, two inspect compiler identity. The JVM
and .NET replay scripts separate container administration from guarded
application execution and inspect the exit code. The Rust proof installer
checks the runtime helper's application and probe stderr. The managed Ticket
fields runner checked each application's stderr, but the Docker transport
could still accept a diagnostic from the worker itself. Both local and
container launches now require a clean worker exit before reading its report.
These counts describe the reviewed sources, not a pass condition for future revisions.

### When a worker writes a receipt before exiting

A receipt on disk does not mean its worker finished cleanly. The portable Fin,
WIT object, managed Ticket, cursor pressure, npm sync gap and PHP-Wasm iterator
replays check the worker's exit and stderr before reading its result. Both
Perl record matrices apply the same check before advancing to the next ABI
or starting the collector. The inner application checks still apply.

Run `node --test tests/stock-process-harness-audit.test.mjs`. The two real
Perl matrix launchers run against a substitute worker that writes a receipt,
prints the success message, then writes to stderr at exit. Each matrix must
stop after the first file and leave the aggregate absent. With clean exits
the owned-record and recursive matrices run 16 and 8 workers respectively
before collection. This tests the launchers, not the installed packages.

### Installed type corpus

The Node, Python, Ruby, Perl, C/C++, Rust, .NET, JVM and WIT runners check
each installed application for a successful exit and empty stderr before
reading its output. This includes the Perl module probes, both sides of C/C++
relocation and JVM runs without detailed receipt capture. Compilers, installers
and version probes retain their own diagnostic policies.

The regression test sends valid JSON followed by a shutdown diagnostic.
Rejecting that process checks the launcher; it does not retroactively certify
an earlier package run. Installed acceptance requires fresh executions.

### Native task and copied-value applications

The installed C and C++ programs must exit with empty stderr, including
the allocation-failure and integer-boundary probes. The check preserves
the consumer environment and stdout. Compiler, linker, CMake, pkg-config
and loader inspection commands use their own diagnostic policy.

Use the checkout's pinned Lean toolchain and run these commands separately:

```sh
LEAN_BRIDGE_C_TASK_TEST=1 node --test tests/helpers/c-task-installed.mjs
LEAN_BRIDGE_CPP_TASK_TEST=1 node --test tests/helpers/cpp-task-installed.mjs
LEAN_BRIDGE_TASK_INTEGER_TEST=1 node --test tests/helpers/task-integer-installed.mjs
LEAN_BRIDGE_TASK_RESOURCE_TEST=1 node --test tests/helpers/resource-task-installed.mjs
LEAN_BRIDGE_NATIVE_C_TEST=1 node --test tests/native-c-family.test.mjs
LEAN_BRIDGE_NATIVE_C_TEST=1 node --test tests/native-c-copied.test.mjs
```

### C and C++ loader traces

The Workshop and Gauge observers run the installed client again to identify
the shared libraries that actually initialize. The observer directs glibc's
loader trace to a private file named for the child PID. The client must exit
successfully, repeat its original stdout and leave stderr empty. A shutdown
message cannot hide among the loader's diagnostics. The observer checks the
initializer paths against the selected libraries and removes the trace even
when the client fails.

Run `node --test tests/successor-workshop-sdk.test.mjs` on Linux x86-64 with
GCC and glibc. A compiled control exercises both link orders, then prints a
diagnostic from an exit handler only when tracing is enabled. The observer
must reject both noisy runs. This control tests the observer; it does not
replace a fresh installation of either package.

### Build tools and installed clients

The relocated package-set and installed PHP-Wasm CLI tests check the verifier's
final stderr before parsing its JSON. Both require a successful `verify` response,
no diagnostics, and a verified local receipt without signed provenance. The
regression test wraps the real CLI and writes a late error after the same valid
receipt is printed. This rule applies to receipt verification, not to compiler
or package manager progress.

The discovery report lists calls to `runNativeTool` in `toolCalls`, separate
from the underlying child processes and the checked application calls. Review
the command and arguments: installers, compilers and tool probes may report
progress, but an installed client must finish with empty stderr. A single
launcher can serve both roles.

The current C/C++ host, .NET host, cursor, Node, emitted TypeScript, PHP,
PHP-Wasm, Python and Rust clients in this audit use `runNativeApplication`
where they previously used the tool runner. Run
`node --test tests/stock-process-harness-audit.test.mjs` to check the call
sites and the separate handling of tool progress, shutdown errors and timeouts.
Discovery follows the verifier's source. An older checkout loaded for replay
still needs its own application evidence.

### Installed JavaScript and emitted TypeScript

The record, iterator, callback, object, receiver and Ticket clients check
stderr before accepting a result, including the iterator shutdown process
and the independent Node worker. A successful compiler or installer can
still print progress. A successful client cannot.

Use the Lean, Emscripten, browser and runtime settings from the downstream
workflow's owned JavaScript job. The Ticket replay also reads its original
archives from Git history. Run each command separately:

```sh
node --test tests/helpers/javascript-host-record-installed.mjs
node --test tests/helpers/javascript-immediate-installed.mjs
node --test tests/helpers/typescript-receiver-lifetime-installed.mjs
node --test tests/helpers/typescript-ticket-positions-installed.mjs
LEAN_BRIDGE_JS_CALLBACK_IO_TEST=1 node --test tests/helpers/javascript-wasm-callback-io-installed.mjs
```

The threaded clients need separate inputs. Set `LEAN_BRIDGE_JS_OBJECT_HANDOFFS`
to the directory containing the two Workshop releases. Use the pinned
threaded kit in `LEAN_BRIDGE_TEST_TASK_INPUTS` for the callback client.

```sh
node --test tests/helpers/javascript-host-object-positions.mjs
node --test tests/helpers/javascript-once-callback-installed.mjs
```

For the scalar, record and Fin clients, point `LEAN_BRIDGE_LAKE_RUNTIME_ROOT`
at the reviewed browser runtime and set
`LEAN_BRIDGE_TYPE_CORPUS_BROWSERS=chromium,firefox,webkit`. Use a fresh
`LEAN_BRIDGE_REVIEWED_FIN_WASM_REPORT_DIR` for each run. The last command
checks installed Node and emitted TypeScript; add
`LEAN_BRIDGE_REVIEWED_FIN_WASM_BROWSER_TEST=1` for its browser profiles.

```sh
node --test tests/component-char.test.mjs
node --test tests/host-null-npm-installed.test.mjs
LEAN_BRIDGE_GENERIC_RECORD_BROWSER_TEST=1 node --test tests/generic-records-browser.test.mjs
LEAN_BRIDGE_DEPENDENT_FIN_JAVASCRIPT_ROUTES=ordinary-source,reviewed-ir node --test tests/dependent-fin-javascript.test.mjs
LEAN_BRIDGE_REVIEWED_FIN_WASM_TEST=1 node --test tests/helpers/reviewed-fin-wasm-installed-tests.mjs
```

Run the host and task clients with the pinned threaded kit:

```sh
node --test tests/helpers/javascript-host-package-flow.mjs
node --test tests/helpers/javascript-threaded-host-identity.mjs
LEAN_BRIDGE_JS_RESOURCE_CLI_TEST=1 node --test tests/helpers/javascript-wasm-task-resource-cli.mjs
LEAN_BRIDGE_JS_CALLBACK_CLI_TEST=1 node --test tests/helpers/javascript-wasm-task-callback-cli.mjs
LEAN_BRIDGE_JS_IO_PACKAGE_TEST=1 node --test tests/helpers/javascript-wasm-io-package-flow.mjs
```

The threaded identity probe copies the task module's import dependencies.
Its deliberate poison case checks the exact trap in each browser context
against the pinned module and instruction offset. An extra diagnostic or
a missing trap fails the probe. Ordinary clients still require clean shutdown.
Consumer-local TypeScript type roots keep unrelated workspace declarations
out of the check without skipping declaration checking.

These checks exercise the current runners. They do not add positions to
the retained matrix or replace the exact-archive replays below.

### Java and Kotlin application diagnostics

The installed host and worker clients, lease witness, tamper probes and moved
field clients use the same terminal check. Maven and compiler commands keep
their build-tool policy. After a successful exit, the verifier checks the
complete stderr stream before comparing stdout. A blank diagnostic line also
fails. The relocated field replay in `scripts/run-candidate-jvm-host-fields.mjs`
keeps its 1 MiB stream limit. The other clients keep their 4 MiB limit.

The field replay creates a wrapper beside the test in a private directory.
Its dynamic import loads that wrapper, which delegates build observations to
the verifier. The remaining launches read Git inputs, create a JRE, query tool
versions and modules, or run the candidate test. The relocated Java and Kotlin
programs run under the verifier's application check. The original candidate
test still runs its own historical source.

### Native effects, Rust tasks and Zend Prices

The native effects runner checks deployed C, C++, Cargo, Ruby, PHP and
Python clients separately from build and installation commands. The Rust
task runner checks both primary crates and both parked-client load orders.
The original Zend Prices replay (`scripts/run-candidate-zend-prices.mjs`)
uses the verifier's Node guard and browser observer, like the stock reinstall.
The historical checkout still supplies the packages and application code.

Only the exact Journal caller
`24e2400c59d7f1f9f0b1f22f74a087a75369796f6aab57c8f7f005a4b81a9d0b`
may print the known CPython 3.12 fork warning. The verifier checks the
interpreter, actual child PID, deployed path, line and complete diagnostic.
An extra byte on stderr, a changed source or the same warning on 3.11 fails.
Four offline Journal installations passed with the repaired ordinary and
reviewed wheels on CPython 3.11 and 3.12. These repeat existing cases.

### Candidate iterator and worker checks

The Rust Dials replay checks both relocated executables. PHP Dials checks the
iteration, shutdown and boundary calls. The PHP worker runner checks the public
caller both before and after relocation. Each waits for exit and rejects stderr
before reading the result or accepting the cleanup marker. The iterator limit
is 60 seconds, the worker limit is 120 seconds, and each stream has a 1 MiB
limit. Cargo, compiler and PHP capability probes keep their tool policies.

Two direct launches moved behind the shared guard. PHP Dials previously used
one wrapper for capability probes and application calls. Only the probes still
use it. This accounts for three more guarded calls but only two fewer direct
launch sites. The independent stock installations below remain separate checks.

## Hardening and replay checklist

| Boundary | What must be checked | Evidence and reproduction steps |
| --- | --- | --- |
| Python collections | Check the interpreter and the worker that launches it. | [12 named installations](#collection-clients-in-python-ruby-and-net) across both products and authors |
| Shop and Telemetry | Check the installer worker and the deployed application. | [24 Python and Ruby installs and 16 C and C++ deployments](#shop-and-telemetry) |
| Perl worker pair | Check both load orders and placements on four Perl builds in both XS modes. | [Original and repaired applications](#completed-perl-worker-pair-tranche) |
| Perl signatures | Check defaults, dependent bounds and specializations before and after relocation. | [96 installs on four Perl builds](#perl-defaults-dependent-bounds-and-specializations) |
| PHP-Wasm ownership | Check the primary package alone and beside a peer in Node and Chromium. | [Eight reports with Composer metadata](#php-wasm-ownership-across-two-packages) |
| JavaScript and emitted TypeScript | Check application diagnostics separately from npm and compiler output. | [Five-host corpus](#five-host-corpus), [direct callbacks and closures](#direct-callbacks-closures-and-pulls-errors), [record clients](#five-host-record-clients) and [fields](#five-host-fields-and-callbacks) |
| WIT SDKs | Include the guard in the isolated payload. Check successful programs and expected rejections. | [Ten original and repaired records](#completed-wit-replay-tranche) covering three deployment states |
| Portable nested records, specializations, Ticket and HostNull | Check worker exit and preserve Ticket’s stdin request. | [Portable applications](#portable-python-ruby-and-rust-applications) and [nullable values](#nullable-values-in-python-ruby-and-perl) |
| Offline containers | Require clean terminal stderr and verify both expected installer progress events separately. | [Perl packet installs](#installed-perl-packets) and [worker controls](#when-a-worker-writes-a-receipt-before-exiting) |
| Isolated .NET runtime | Run deployed applications without the SDK. Check both placements and release versions. | [Managed corpus](#managed-corpus-replay) and [worker shutdown](#net-worker-shutdown) |
| Isolated JVM runtime | Run Java and Kotlin independently and check diagnostics after relocation. | [Field clients](#java-and-kotlin-field-clients), [recursive fields](#jvm-recursive-fields) and [worker packages](#nested-maven-records-and-jvm-workers) |
| Native PHP and Composer | Check the worker and PHP process separately, including weak and strict callers after relocation. | [Composer corpus](#native-composer-corpus), [signatures](#native-php-iterators-station-and-signatures) and [workers](#native-php-values-and-workers) |
| Python, Rust, Perl and Ruby | Preserve lifecycle and provider checks. Check expected diagnostics against the exact caller. | [Python Journal](#python-journal-counting-rack-and-nominal), [Rust workers](#rust-workers), [Perl fields](#perl-host-object-fields) and [Ruby workers](#ruby-worker-clients) |
| Browser diagnostics | Check window and worker messages through shutdown. Scope expected failure diagnostics to the injected request. | [Failure controls and signatures](#browser-failure-controls-and-signature-replays), [Chromium, Firefox and WebKit](#five-host-corpus) and [PHP-Wasm sessions](#php-wasm-application-sessions) |
| Other workers and probes | Check terminal diagnostics before reading a worker receipt. Review computed command paths. | [Boundary discovery](#boundary-discovery) and [late diagnostics](#when-a-worker-writes-a-receipt-before-exiting) |

Each replay must use the original public caller and verify the package, runtime provider, worker and relocated application. Compare build-path differences explicitly. Keep failed runs separate from accepted evidence and preserve the original receipts.

## Browser failure controls and signature replays

The legacy shared runtimes contain the WebAssembly exception-handling instruction `try`. Firefox warns that this instruction is deprecated. The observer recognizes the exact compiler warning from the nominal Subtype entry tests, with Firefox's empty source URL, line 0 and column 1. It requires an HTTP 200 response with SHA-256 `a55c9bce8ff5d0bccbb5eddf3a14142fb01661d05d2a46ba7279bc3772539a95` (ordinary) or `85e4a698a88a64f0f6cc7b336aa6e421cbef7235cdd568146468c8b6dcbc96b3` (threaded).

For the threaded runtime, Firefox also reports the warning at the pthread's `new WebAssembly.Instance` call. The isolated runner checks the actual task script response: status 200, the same URL as the warning, the exact generated instantiation statement on line 286, and the engine's matching location at column 54. The bundle filename varies with the build. A different line, message, runtime or engine still rejects the observation. The pinned product bytes are unchanged.

The installed loader reports a streaming failure, retries via ArrayBuffer, reports the failed preparation and aborts. A page makes two requests for the missing runtime. A dedicated worker also tries synchronous XHR and attempts to compile the injected 404 body. The control checks the exact request count and URL, the four ordered engine-specific errors at their source lines in the hashed JavaScript bundle, and the resulting application error. Browsers vary in whether they also report the network 404. Only the exact response diagnostic for the injected runtime URL is allowed, at most once per request. No exception applies to recovery or shutdown.

Run `node scripts/replay-stock-npm-signature-clients.mjs <fixture-checkout> <control|repair> <suite> <new-output.json>` with the locked Playwright engines. Both products use the downstream tools from the clean `f3376a0` checkout. The command authenticates the product-specific upload and both author handoffs, then runs Node, emitted TypeScript, a page, a worker and React. It compares the fresh observations against the authenticated browser phases and named installations, recording host versions separately. Use `--inspect` in place of the output path for an input-only check; this does not qualify an installation.

The `ci/vo1224-stock-npm-signatures/<verifier-sha>` tag runs these replays with two concurrent suites at most. The five suites are HostNull, optional parameters, direct dependent arguments, Fin callbacks and specializations. A failed original run does not suppress the repaired run or the other suites. A separate job runs `reinstall-repaired-structural-npm.mjs` for both structural Subtype authors. Each completed receipt must still be independently checked before accepting the audit.

[All six jobs](https://github.com/seanmorris/lean-bridge/actions/runs/49459390062) passed. The [guarded signature reports](npm-signature-process-audit.json.gz) bind the successful steps, logs and ZIP digests to each first-attempt job. Both author routes reproduced the exact five-host clients for each of the five original and five repaired releases. Structural Subtype reproduced both authors on the repaired product. No version substitution was needed. Where the original receipt recorded browser profiles by digest, the archive also includes the full profiles recovered from the producer comparison. The offline check authenticates them against both products and rejects incomplete phases.

To reproduce, use the clean repaired fixture checkout and an empty scratch directory. The first command checks the hosted jobs against the original releases; the collector reopens the three producer comparisons whose browser profiles were stored by digest.

```sh
for suite in host-null optional-parameter direct-dependent fin-callbacks specializations structural-subtype; do
  node scripts/check-stock-npm-signature-audit.mjs "$PRODUCT" "$suite" "$scratch/sig-$suite.json" || exit 1
done
node scripts/collect-stock-npm-signature-audit.mjs "$scratch" "$scratch/npm-signature-process-audit.json.gz"
```

## Five-host corpus

[Both jobs](https://github.com/seanmorris/lean-bridge/actions/runs/49460272085) independently installed the callables, structured-callables and records packages for both authors. The [guarded replay receipt](npm-corpus-process-audit.json) keeps each job, upload, log and producer separate. The original and repaired jobs reproduced the same six complete [client rows](npm-named-corpus.json), including package resolution, Node and emitted TypeScript calls, and Chromium, Firefox and WebKit page, worker and React observations before and after relocation. The compact receipt omits those duplicate rows. Reconstructing them must reproduce both full report digests. These checks repeat 1,330 existing positions; they add no inventory credit.

Run the following from a checkout containing both product revisions. The first two commands reopen both original builds and match every component and runtime to the client reports. The final command requires both verified reports in the same scratch directory.

```sh
node scripts/check-stock-npm-corpus-audit.mjs historical "$scratch/corpus-historical.json"
node scripts/check-stock-npm-corpus-audit.mjs repaired "$scratch/corpus-repaired.json"
node scripts/collect-stock-npm-corpus-audit.mjs "$scratch" "$scratch/npm-corpus-process-audit.json"
```

## Direct callbacks, closures and Pulls errors

The [direct process audit](direct-callable-process-audit.json) matches
the borrowed callback parameter and returned closure to the actual
callers in the npm, managed and native corpus audits. The TypeScript
lifetime client is a separate program. It must reproduce both builds on
both author routes, including expiry, disposal and recovery. The combined
audit covers 40 direct positions. The four Rust positions use the
original strict Cargo launcher and are tracked separately.

Pulls contributes 20 more positions. The JavaScript, emitted TypeScript,
page, worker and React programs check the two declared error paths and
distinguish them from a terminal fault. Both builds of each route must
match the [installed failure report](pulls-failures.json) in full.

Use a clean repaired product checkout with its locked dependencies and
three Playwright browsers. From the verifier checkout, run:

```sh
node scripts/replay-successor-direct-call-sites.mjs --repair npm-corpus "$PRODUCT" "$scratch/npm-corpus.json"
node scripts/replay-repaired-pulls-failures.mjs --repair "$PRODUCT" "$scratch/pulls-failures.json"
node scripts/collect-stock-direct-process-audit.mjs "$scratch" "$scratch/direct-audit.json"
```

## Five-host record clients

The [direct-proof job](https://github.com/seanmorris/lean-bridge/actions/runs/49461871806/job/152260662277) installed and relocated both authors from each original producer. The [guarded direct-proof receipt](npm-direct-proof-process-audit.json) binds the first-attempt upload to the two application reports. They reproduce the earlier [historical control](npm-direct-proof-install-control.json) and [repaired release](npm-direct-proof.json) byte-for-byte. The checked runtime and proof-erasure behavior are those of these named programs.

The [nested-record job](https://github.com/seanmorris/lean-bridge/actions/runs/49461871806/job/152260662056) also reproduced the [control](npm-nested-records-install-control.json) and [repaired report](npm-nested-records.json) byte-for-byte. The [nested-record receipt](npm-nested-records-process-audit.json) includes the digest of the recomputed positions, including the result-only routes.

Run `node scripts/check-stock-npm-record-audit.mjs direct-proof "$scratch/direct-proof.json"` to verify the Actions log and both uploaded reports. Repeat with `nested-records` and a fresh output path. The offline test rederives the public positions from the pinned releases and checks the resulting digest.

## Five-host fields and callbacks

All seven [field and callback jobs](https://github.com/seanmorris/lean-bridge/actions/runs/49463717670) passed on the first attempt. The [audit receipt](npm-field-process-audit.json) binds each authenticated log and upload to both releases. The installed Node, TypeScript, page, React and worker reports matched the originals for aliases, compounds, lists, recursive records, variants, checked-record callbacks and Subtype callbacks. These checks cover 70 existing field positions and 80 existing callback positions.

Run `node scripts/check-stock-npm-field-audit.mjs "$suite" "$scratch/fields-$suite.json"` for each suite in the receipt. Run `node scripts/collect-stock-npm-field-audit.mjs "$scratch" "$scratch/audit.json"` to verify distinct job and upload identities and reconstruct the client and position digests. The offline test repeats the reconstruction and rejects missing suites, duplicate jobs or uploads, and mismatched results.

## Exchanges, iterators and Workshop IO

The [original run](https://github.com/seanmorris/lean-bridge/actions/runs/49465691700) supplied the five successful Ticket, Tariff, application callback, Gauge and Pulls jobs. Ticket includes separate checks for its record field. The two threaded jobs failed on the Firefox runtime warning described above. Only the successful [threaded replacement jobs](https://github.com/seanmorris/lean-bridge/actions/runs/49467357819) supply the cursor and Workshop IO observations. Both local cursor replays also matched the [historical](async-cursor-install-controls.json) and [repaired](async-cursor.json) receipts byte-for-byte.

The [seven-job audit](npm-exchange-process-audit.json) preserves each job, log and upload identity. Run `node scripts/check-stock-npm-exchange-audit.mjs "$suite" "$scratch/exchanges-$suite.json"` for each suite key in the audit. Then run `node scripts/collect-stock-npm-exchange-audit.mjs "$scratch" "$scratch/audit.json"`. The checker compares each entire file with its original pinned report, including the separate Node and browser controls for Gauge and Pulls. Neither failed attempt supplies evidence.

### Workshop objects and task settlement

To run all five clients again, use the clean `f3376a0` checkout with its
locked npm dependencies and Playwright engines. Run these commands from
the verifier checkout. The replay requires read access to the original
GitHub Actions artifacts.

```sh
node scripts/replay-stock-workshop-clients.mjs "$PRODUCT" objects
node scripts/replay-stock-workshop-clients.mjs "$PRODUCT" settlements
```

Each command downloads the authenticated package archive and installs the
component by name for both builds of each authoring route. It reruns Node
and emitted TypeScript, then the plain page, worker and React clients in
Chromium, Firefox and WebKit before and after relocation. The settlement
run exercises cancellation, late replies, recovery and React unmount.

The commands compare the complete fresh rows to the pinned
[object](npm-workshop-objects-hosted.json) and
[settlement](workshop-settlements-hosted.json) records. No recorded browser
result substitutes for a live run. These checks requalify existing cases;
they neither regenerate the receipts nor count new positions.

The [Workshop audit](npm-workshop-process-audit.json) records the two
complete row digests printed by the successful replay at `08e570f`
(VO #1224, comment 6885). It checks 40 object and 20 task and cancellation
positions across the five clients. This index entry uses the earlier
guarded runs, not another application execution.

## Managed installations

### Managed corpus replay

The Maven and NuGet package comparisons check dependency resolution and the
original hosted callers. The [managed corpus audit](managed-corpus-process-audit.json)
also runs those callers again. It authenticates the earlier and repaired
uploads separately. Both build reports must agree on the archives and
public observations. Each distinct handoff is then installed offline for
both author routes. Java and Kotlin run on a Java-base-only runtime and
C# runs without the SDK. The applications must finish with clean stderr.

Use the [pinned Maven tools and third-party feed](README.md#replaying-the-jvm-and-npm-corpus)
and [NuGet SDK](README.md#replaying-the-c-corpus). From the repository root,
set `scratch` to a fresh directory. Each replay accepts an optional final
argument naming an already downloaded original Actions ZIP. Its size and
digest must match the selected product.

```sh
for mode in historical repaired; do
  node scripts/replay-stock-jvm-corpus.mjs "$mode" "$scratch/jvm-$mode.json" || exit 1
  node scripts/replay-stock-nuget-corpus.mjs "$mode" "$scratch/nuget-$mode.json" || exit 1
done
node scripts/collect-stock-managed-corpus-audit.mjs \
  "$scratch/jvm-historical.json" "$scratch/jvm-repaired.json" \
  "$scratch/nuget-historical.json" "$scratch/nuget-repaired.json" \
  "$scratch/audit.json"
cmp "$scratch/audit.json" docs/evidence/package-repair-f3376a0/managed-corpus-process-audit.json
```

The collector compares all 36 client reports with the corresponding
release, including archive identities, caller sources, compiler refusals
and public outcomes. Only the 432 repaired JVM and 218 repaired C# positions
enter the process index. The controls do not add positions.

### Java and Kotlin field clients

The [field audit](managed-jvm-fields-process-audit.json) covers 96 installed
positions. Each release ran 12 clients twice and checked 120 expected
compiler rejections across the three suites.

Resolving a Maven coordinate does not run the application. The field replay
installs the original collections, aliases and variants JARs and POMs for
both author routes. It verifies the compilation failures, removes the
handoff, then runs each client twice on a Java-base-only runtime. Both
executions must finish with empty stderr and leave the native scratch
directory empty. The replay compares the actual results and caller hashes
to the authenticated producer reports. It does not rerun the producer's
fault injection tests.

Use the same Maven tools and locked feed as the corpus replay above.
The historical control takes the first upload for each suite. The repaired
replay checks both build reports and executes the first copy of each
reproduced archive. The two releases are installed separately even when
their JARs match.

```sh
for mode in historical repaired; do
  node scripts/replay-stock-jvm-fields.mjs "$mode" "$scratch/jvm-fields-$mode.json" || exit 1
done
node scripts/collect-stock-managed-process-audit.mjs jvm-fields "$scratch" "$scratch/audit-jvm-fields.json"
cmp "$scratch/audit-jvm-fields.json" docs/evidence/package-repair-f3376a0/managed-jvm-fields-process-audit.json
```

### Ticket exchange clients

The launcher in `scripts/run-candidate-managed-exchange.mjs` selects the
JVM, .NET or PHP test entrypoint from a table. Discovery follows all three
literal filenames, regardless of the stage selected for any particular run.
Finding an entrypoint does not count as executing it.

Node forwards a test worker's stderr as comments in the TAP stream. The
launcher requires an empty outer stderr and checks those comments before
accepting the reports. JVM emits the two expected receipt hashes and the
handoff directory; PHP and .NET emit no diagnostics. A warning from a
zero-exit worker fails even when Node reports one passing test.

The original Java, Kotlin and PHP exchange callers used a build-tool helper
that accepted stderr on success. The [Ticket audit](managed-ticket-process-audit.json)
checks their public results through shutdown on both releases. The Java
and Kotlin reports must match the full producer digests, including the
application classes, installed JARs, values and ownership counts. The PHP
application and separate field caller run before and after relocation. The
collector compares their sources, installed versions, PHP and Composer
digests, callback results, and lease counts, including zero after shutdown.

That audit covers 52 positions: 14 JVM exchange positions per author and
12 PHP positions per author. The separate [field and C# audit](managed-ticket-fields-process-audit.json)
covers the other 44: ten Java, ten Kotlin and 24 C# positions. Although
the field clients checked stderr themselves, the outer launcher formerly
accepted diagnostics on a successful exit.

Use JDK 22.0.2 (`JAVA_HOME`), Kotlin 2.2.0 (`LEAN_BRIDGE_KOTLIN_HOME`),
the offline Maven setup (`LEAN_BRIDGE_MAVEN`, `LEAN_BRIDGE_JVM_TASK_M2_SEED`)
and the .NET 8.0.424 SDK host (`LEAN_BRIDGE_DOTNET`). With the pinned runtime
images available locally, run each pair of arguments in a new report directory:

```sh
for release in historical repaired; do
  for route in ordinary reviewed; do
    node scripts/replay-stock-ticket-fields.mjs "$release" "$route" "$scratch"
  done
done
node scripts/collect-stock-managed-process-audit.mjs ticket-fields "$scratch" "$scratch/ticket-fields.json"
cmp "$scratch/ticket-fields.json" docs/evidence/package-repair-f3376a0/managed-ticket-fields-process-audit.json
```

An optional fourth argument supplies an original ZIP instead of fetching it.
Each run verifies the release and both resolver inventories, then runs the
clients before and after relocation without network access or the SDK.
Both JVM class hashes must reproduce exactly. The collector records the
locally compiled C# assembly hashes; if those differ, compare the new
receipt with the retained one and investigate any other difference.
The exchange caller checks nine ownership counts, ending at zero after
thread exit.

Use JDK 22.0.2, Kotlin 2.2.0, Maven 3.8.7, the offline Maven repository
and the pinned local PHP 8.3.6 image. On hosts below glibc 2.38, select
the offline Ubuntu runtime for the installed JVM client as shown here.
The container receives only the linked runtime, classes and resolved JARs.

```sh
export JAVA_HOME=/path/to/jdk22
export LEAN_BRIDGE_KOTLIN_HOME=/path/to/kotlinc
export LEAN_BRIDGE_MAVEN=/path/to/apache-maven-3.8.7/bin/mvn
export LEAN_BRIDGE_JVM_IO_M2_SEED=/path/to/third-party-maven-repository
export LEAN_BRIDGE_TICKET_JVM_CONTAINER=1
export LEAN_BRIDGE_COMPOSER_REPLAY_IMAGE=sha256:1cff38a0bd745acc90176ba40549ef3523855a60a374a9bbabd6af8ed7fd7df3
for mode in historical repaired; do
  node scripts/replay-stock-managed-ticket.mjs "$mode" "$scratch/ticket-$mode.json" || exit 1
done
node scripts/collect-stock-managed-process-audit.mjs ticket "$scratch" "$scratch/audit-ticket.json"
cmp "$scratch/audit-ticket.json" docs/evidence/package-repair-f3376a0/managed-ticket-process-audit.json
```

### Host fields and recursive packages

The guarded NuGet host-object field replay reproduced the [complete repaired receipt](nuget-host-field-installs.json) byte-for-byte. For each author it checked both build archives, installed the first archive in a clean project, required the wrong-type caller to fail with CS1503 and ran the public caller before and after relocation. Run `node scripts/replay-candidate-clr-host-fields.mjs "$scratch/nuget-host-field-installs.json" --repair` with the pinned .NET tools and compare the complete output to the linked file.

The corresponding Java and Kotlin installations reproduced the [complete Maven receipt](maven-host-field-installs.json) byte-for-byte. Both author routes passed the compiler rejection controls and the installed and relocated calls. Reproduce with `node scripts/replay-candidate-jvm-host-fields.mjs "$scratch/maven-host-field-installs.json" --repair` and the pinned offline Maven seed.

The guarded recursive installer reproduced the [historical](nuget-recursive-install-control.json) and [repaired](nuget-recursive-installs.json) receipts byte-for-byte. On each product both author routes passed the cold-start refusal, public recursive calls and acyclic checks in the isolated runtime before and after relocation. Reproduce with the recursive NuGet commands in the [package audit](README.md#recursive-c-values-and-nested-aliases) and compare both outputs to their respective receipts. This checks the recursive installer only; it does not qualify other NuGet callers.

The guarded recursive Maven replay also matched the [control](jvm-recursive-install-control.json) and [repaired release](jvm-recursive-installs.json) byte-for-byte. Use the Java/Kotlin recursive install commands in the package audit and compare the entire receipts, including both placements.

The [JVM HostNull replay](jvm-host-null.json) matched byte-for-byte. The .NET observations matched, but the original [NuGet HostNull receipt](dotnet-host-null.json) retained only a combined deployment digest. On both routes, changing the temporary project path changed that digest. The [path control](nuget-path-process-audit.json) retains three fresh deployment manifests per author. Two clean restores at the same path produced identical deployments. Moving the build to another directory changed only the downstream `Consumer.dll` and `Consumer.pdb`. The package API, native libraries, dependencies, runtime configuration, original calls and relocated calls matched. This explains the sensitivity without claiming to recover a historical manifest from its digest.

The same audit includes the original and repaired NuGet aliases and variants. Their earlier reports retained full file identities, so the verifier compares each supplied file directly. Only the locally built caller and its debugging symbols varied. A changed library, dependency, result or deployment hash fails verification.

To reproduce, use the HostNull and packet environments from the package audit. Run `node scripts/replay-candidate-managed-host-null.mjs --audit-paths --repair dotnet "$repaired" --execute "$scratch/nuget-null-paths.json" 49046610218 150865429842`. Run `scripts/reinstall-clr-packets.mjs` for aliases and variants with both products, writing `nuget-packets-<suite>-control.json` and `nuget-packets-<suite>-installs.json` under the same scratch directory. Then run `node scripts/collect-stock-nuget-path-audit.mjs "$scratch" "$scratch/paths.json"`. The offline test reconstructs the reports and rechecks the entire comparisons.

The historical [Java and Kotlin HostNull receipt](../successor-c601940/jvm-host-null-hosted.json) also reproduced byte-for-byte with the guarded local JVM launcher. The original caller and bounds probe ran on both routes before and after relocation. Use Maven 3.8.7 with the locked dependency seed and run `node scripts/replay-candidate-managed-host-null.mjs --successor jvm "$successor" --execute "$scratch/successor-hostnull-jvm.json" 48956531018 150575738463` against the clean `c601940` checkout. The resulting SHA-256 is `8f1d58810700d0b8a6314e2c8d5a09ad7323825871e0c4edb584e15ced551765`.

## C, C++ and Wasmtime signatures

All 36 fresh SDK deployments reproduced the original application records byte for byte. The six combinations of author route and target ran on both products for each of three contracts: [proof argument removal](native-proof-signature.json), [optional arguments](native-optional-signature.json) and [dependent bounds](native-dependent-signature.json). The verifier checked the [proof](native-proof-signature-control.json), [optional](native-optional-signature-control.json) and [dependent](native-dependent-signature-control.json) controls against the original compiler records. This rechecks 24 positions, including calls after moving the installation and after reusing its original path.

Stage each product separately following the [signature](README.md#native-signature-sdks-optional-arguments-and-erased-proofs) and [dependent bound](README.md#native-signatures-bounds-supplied-by-the-caller) instructions. For each family (`direct-proof-erasure`, `optional-parameter`, `dependent-fin`) use a fresh reports directory and the pinned consumer image:

```sh
for route in ordinary reviewed; do
  for target in c cpp wit-wasi; do
    LEAN_BRIDGE_NATIVE_REPLAY_CPU="$CPU" node scripts/reinstall-native-signature.mjs \
      "$family" "$stage" "$route" "$target" "$reports/$family-$route-$target.json"
  done
done
node scripts/collect-signature-applications.mjs "$family" "$stage" "$reports" "$output"
```

Compare the earlier output with its complete control file and the repaired output with the canonical `applications` object in its receipt.

## C, C++ and Wasmtime iterators

The guarded offline launcher reproduced all six deployed iterator clients on each product. Both outputs matched the [iterator receipt](iterator-sdks.json) byte for byte, including the bundled observer, package identities and failure controls. The SHA-256 digests are `b715d5d1930cb531ed3390bd2242eb3fbffb4729c6365fd9cb7d4cab67964815` for the canonical `previousStock` object and `8905dde86cea72b3f87549cc40bf08de9e37465c31dca7d941b07dd0b6a3cf69` for `apps`. This rechecks six positions.

Run `node scripts/check-successor-iterator-upload.mjs --stage --control "$stage"` and then `LEAN_BRIDGE_NATIVE_REPLAY_CPU="$CPU" node scripts/reinstall-iterator-applications.mjs "$stage" "$output"`. Repeat with `--repair` and new paths. Each application consumes only its own SDK in a network-disabled container.

### Reconcile native signatures and iterators

The [process audit](native-signature-process-audit.json) checks the eight
complete installer outputs described above: 48 installations across two
products, two author routes and three targets. They cover 30 existing cases.
The collector compares each output with its authenticated application record,
including the original control. A producer receipt alone is insufficient.

Use `native-proof-signature`, `native-optional-signature` and
`native-dependent-signature` as output stems, with `-control.json` for the
earlier release and `.json` for the repair. Name the iterator outputs
`iterator-control.json` and `iterator-repaired.json`. Collect all eight in
one directory:

```sh
node scripts/collect-stock-native-corpus-audit.mjs --signatures "$reports" "$reports/signatures.json"
cmp "$reports/signatures.json" docs/evidence/package-repair-f3376a0/native-signature-process-audit.json
```

## Ownership in NuGet, Maven and Composer

The [ownership process audit](managed-ownership-process-audit.json) rechecks 60 positions. The full and result-only applications ran on both author routes for both releases: eight C# applications, sixteen Java and Kotlin applications and eight PHP applications. Each ran before and after relocation. Both Maven and both Composer reports matched exactly. For NuGet, the verifier retains each local deployment digest and checks every other field, including the selected assembly, native libraries, caller, package resolution and both outputs.

Use the managed ownership instructions in the [evidence guide](README.md) with the original and repaired producer records. Run the `reinstall-managed-owned-nuget.mjs`, `reinstall-managed-owned-maven.mjs` and `reinstall-managed-owned-php.mjs` scripts in `scripts/` with `--controls` and then `--repair`. Save the six reports as `owned-$manager-install-controls.json` and `owned-$manager-installs.json`, using `nuget`, `maven` and `composer`. Run `node scripts/collect-stock-managed-process-audit.mjs ownership "$scratch" "$scratch/audit.json"`.

## JVM recursive fields

Run the following from the verifier checkout with the pinned JDK, Kotlin
compiler and offline Maven repository used by the [package audit](README.md):

```sh
node scripts/replay-candidate-jvm-recursive-field.mjs "$original" "$scratch/jvm-recursive-field-control.json"
node scripts/replay-candidate-jvm-recursive-field.mjs "$repaired" "$scratch/jvm-recursive-field-repair.json" --repair
```

Both Java and Kotlin must finish cleanly before and after relocation on
each author route. Compare the original report with the [control](../candidate-226b7fe8/jvm-recursive-field.json)
and the repaired report with the complete [repaired result](maven-recursive-field-installs.json).
Together they cover four fields.

## Managed iterator shutdown

For Ruby Dials, use the four staged directories from the [package audit](README.md).
Run `node scripts/reinstall-ruby-dials.mjs "$stage" "$scratch/ruby-dials-$route-$age.json"`
for each route (`ordinary-source`, `reviewed-ir`) and age (`control`, `repair`).
Each report must match its own `records[route].stock` entry, even where
the two releases produce identical bytes. These cover two iterator signatures.

The guarded Dials applications use the original 90-second deadline and output budget. Java and Kotlin run both iteration and shutdown in a fresh working directory. The repaired client runs each again after relocation, with only the Java base module available. The [earlier Maven receipt](../candidate-226b7fe8/jvm-immediate.json) reproduced byte for byte. The repaired report matched the full `result` in the [Maven iterator receipt](maven-iterator-installs.json), SHA-256 `882321f280948341b63d9bae6de659f7e14ed083040eeb8cd4b46069f3549998` for that result. These are four existing positions.

Use the Java, Kotlin and offline Maven setup in the [JVM replay workflow](../../../.github/workflows/candidate-jvm-immediate-replay.yml). Run `node "$verifier/scripts/replay-candidate-jvm-immediate.mjs" "$PWD" "$output"` from the earlier checkout and repeat with a new output and `--repair` from the repaired checkout. The repaired run uses `LEAN_BRIDGE_DIALS_JRE` for the runtime-only Java installation.

The guarded C# replay verified two positions. The [original NuGet report](../candidate-226b7fe8/clr-immediate.json) matched byte for byte, as did the complete `result` in the [repaired report](nuget-iterator-installs.json), SHA-256 `9defa116a0d8278ef9d61e6c3a9633e8fece435956e96fd34f30d49398678b12`. Both callers ran on an SDK-free runtime. The repaired replay repeated the iteration, shutdown and boundary checks after relocation.

Follow the [C# replay workflow](../../../.github/workflows/candidate-clr-immediate-replay.yml) with SDK 8.0.424, .NET 8.0.30 and the `dotnet` launcher from the Linux x64 10.0.16 runtime (SHA-256 `288647045e707e5f1bdb1123049f41bbbe676431ecfbcd42fe9ae7a6ec4e9faf` for the launcher). Use a private `TMPDIR` **outside any Git checkout**. MSBuild adds the enclosing checkout's revision to the caller's informational version, even with path mapping and debug output disabled. An identical probe returned `1.0.0+<commit>` inside a checkout and `1.0.0` outside it. Moving the scratch directory restored the original caller hashes without changing any comparison.

## Recursive envelopes and direct Subtype calls

The [Envelope audit](managed-envelope-process-audit.json) rechecks four positions in C# and native PHP. Both author routes ran the original and boundary callers before and after relocation on both releases. The comparison checks the whole report, recording local C# deployment hashes separately. For the repaired release it also compares the deployment file manifests, including the packaged assembly, native libraries and runtime configuration.

For each `ordinary-source` and `reviewed-ir` route, run the two commands below using the corresponding earlier upload. Collect all four reports together.

```sh
node scripts/reinstall-recursive-envelope.mjs --control "$earlier" "$route" "$scratch/envelope-control-$route.json" "$routeZip"
node scripts/reinstall-recursive-envelope.mjs --repair "$repaired" "$route" "$scratch/envelope-repaired-$route.json" 49092805573 151012941334
node scripts/collect-stock-managed-process-audit.mjs envelope "$scratch" "$scratch/envelope-audit.json"
```

The [direct Subtype audit](managed-subtype-process-audit.json) rechecks six positions across C#, native PHP and Ruby. Each release ran both public programs for both author routes. This batch covers the three changed launchers; the Rust launcher was already guarded.

Stage each release with `scripts/stage-direct-subtype-releases.mjs` as in the [package audit](README.md). Run `node scripts/reinstall-direct-subtype.mjs "$stage" "$profile" "$scratch/direct-subtype-$age-$profile.json"` with each age (`control`, `repaired`) and profile (`dotnet`, `php-native`, `ruby`). Run `node scripts/collect-stock-managed-process-audit.mjs subtype "$scratch" "$scratch/subtype-audit.json"` once all six reports exist.

The separate [Maven Subtype report](maven-direct-subtype-installs.json) matched byte for byte. Both author routes ran the Java and Kotlin public and boundary callers before and after relocation. Those four direct parameter positions do not include Subtype fields. Follow the [scalar Maven recipe](README.md#maven-direct-subtype-parameters) from the repaired checkout, using the verifier's installer.

## Optional bounded callback results

The [optional Fin audit](managed-option-fin-process-audit.json) rechecks eight callback results across C#, Java, Kotlin and native PHP. The original packages and the repaired packages passed valid calls, refusals and recovery on both author routes, including after relocation. The comparison records local .NET deployment digests separately and checks every other field against the original. These observations concern the value a host callback returns to Lean.

Stage both releases as described in the [package audit](README.md). Run `node scripts/reinstall-managed-option-fin.mjs "$stage" "$group" "$scratch/managed-option-fin-$group-$suffix.json"` for each group (`dotnet`, `jvm`, `php-native`), using `install-control` for the earlier release and `installs` for the repaired release. Compare the six fresh reports with `node scripts/collect-stock-managed-process-audit.mjs option-fin "$scratch" "$scratch/replies.json"`.

## Unit callback arguments

The .NET and JVM launchers check the attached Docker process for diagnostics, timeouts and abnormal exits, then check the guest exit code separately. The application runs before and after relocation. The checks include the five callback arguments, exception identity and a successful call after the exception.

Both the [earlier NuGet control](../successor-c601940/nuget-unit-restore.json) and the [repaired NuGet report](nuget-unit-restore.json) matched byte for byte. For these two C# positions we reproduced the original caller from a temporary project under a parent Git checkout at `3acd57b990b9f883ead5c26d23a64c7ec89796e7`. A control run outside Git changed only the downstream `UnitCaller.dll` digest on both routes. Repeating under that parent revision restored the exact hash without changing the released package or the verifier.

For exact reproduction, set `TMPDIR` to a fresh scratch directory inside a separate checkout at that parent revision. Run the [earlier](../successor-c601940/README.md) and [repaired](README.md#unit-callback-arguments-in-c-java-and-kotlin) NuGet commands from the verifier checkout, using the original ZIP for each release. Never substitute a new caller digest in either receipt.

The [earlier JVM control](../successor-c601940/jvm-unit-restore.json) and [repaired JVM report](jvm-unit-restore.json) also matched byte for byte. The four Java and Kotlin positions cover both author routes. Use the Maven commands alongside the NuGet recipes above, with Maven 3.8.7, JDK 22.0.2, Kotlin 2.2.0 and the locked third-party dependency seed. All six Unit positions concern arguments passed to callbacks, not callback results.

## Managed proof erasure

The [guarded proof audit](managed-proof-process-audit.json) rechecks 12 existing positions across C#, Java and Kotlin. The four replays include the public application and the compiler's rejection of the extra proof argument for each author. Both JVM reports matched byte-for-byte. For .NET, each new downstream deployment digest is recorded separately. The verifier reconstructs the full report using that digest and requires every other field, including the selected assembly, native runtime, caller, diagnostics and relocated output, to match the pinned application. The proof reports retain combined deployment hashes rather than the file indexes used by the separate HostNull path experiment.

Use the managed proof handoffs from the package audit. Run `node scripts/reinstall-managed-proof.mjs "$handoffs" "$scratch/proof-$release-$group.json"` for both releases (`earlier`, `repaired`) and groups (`dotnet`, `jvm`). Collect the four fresh applications with `node scripts/collect-stock-managed-process-audit.mjs proof "$scratch" "$scratch/audit.json"`.

## Managed signatures

The [guarded signature audit](managed-signatures-process-audit.json) rechecks 24 existing positions across C#, Java and Kotlin. Both releases ran fixed bounds, dependent bounds and default arguments on both author routes. Each client ran the public call and boundary probe after relocation. For defaults, the verifier also checks the compiler refusals. The six JVM reports must match exactly. For C#, the verifier records the downstream deployment digests separately, as in the proof audit. A new digest cannot substitute for a missing call, a changed output or a missing refusal.

Stage the [managed signature handoffs](README.md#fixed-bounds-dependent-bounds-and-defaults-in-managed-languages) separately for each suite and group. Use the corrected NuGet producer for C#. For each `direct-fin`, `dependent` and `defaults` suite, run the following for both `dotnet` and `jvm`:

```sh
node scripts/reinstall-managed-signatures.mjs "$suite" control "$group" "$earlier" "$scratch/sig-control-$suite-$group.json"
node scripts/reinstall-managed-signatures.mjs "$suite" repaired "$group" "$repaired" "$scratch/sig-repaired-$suite-$group.json"
```

Collect all twelve fresh applications with `node scripts/collect-stock-managed-process-audit.mjs signatures "$scratch" "$scratch/audit.json"`.

## Checked callbacks on managed hosts and native PHP

The [callback audit](managed-callbacks-process-audit.json) rechecks 40 existing Fin and Subtype positions. All eight historical Maven and Composer reports match exactly. The unchanged historical NuGet launcher already checked terminal stderr and was not rerun in this batch. The repaired runs exercised all four languages. The comparison retains each new .NET deployment hash separately and checks every other field against the authenticated report, including all compiler handoffs, callers and relocated results.

Use the [four-host callback instructions](README.md#checked-callbacks-in-c-java-kotlin-and-native-php) with Maven 3.9.11, JDK 22.0.2, Kotlin 2.2.0 and the locked Maven seed. Maven 3.8.7 also ran the applications successfully but has a different launcher digest and does not qualify here. For each `fin` and `subtype` suite, run this command for both `ordinary` and `reviewed` and both `maven` and `php-native`:

```sh
node scripts/rehearse-managed-refinement-installs.mjs "$earlier" "$kind" "$route" "$target" "$scratch/$kind-$route-$target.json"
```

Save the two repaired replays as `managed-callback-fin.json` and `managed-callback-subtype.json` under the same scratch directory. Run `node scripts/collect-stock-managed-process-audit.mjs callbacks "$scratch" "$scratch/audit.json"` to compare all ten records.

## Native Composer corpus

The [Composer process audit](composer-process-audit.json) checks 24 fresh installations: callables, structured callables, compounds, aliases, collections and variants for both authors on both releases. Each installed weak and strict PHP client ran again after relocation. All twelve reports matched, including the selected package graph, PHP identities and observations. The assembled [repaired corpus](native-php-corpus-hosted.json) reproduced all 270 positions byte-for-byte. This does not cover other Composer families or PHP-Wasm.

For each suite, run `node scripts/rehearse-composer-install.mjs "$repaired" "$suite" "$scratch/$suite-control.json"` and `node scripts/replay-successor-php-native.mjs 48976964458 150640560559 "$repaired" "php-$suite" "$scratch/php-$suite.json" --repair` in the pinned consumer environment. Finish with `node scripts/collect-stock-composer-process-audit.mjs "$scratch" "$scratch/audit.json"`.

## Native PHP iterators, Station and signatures

The guarded [Dials control](php-dials-control.json) and [repaired installs](php-dials-installs.json) reproduced both iterator positions. The [Station control](station-control.json) and [repaired installs](station-installs.json) reproduced four positions across PHP and Ruby. The three Composer signature pairs reproduced ten more: [defaults](composer-defaults-install-control.json) and [their repair](composer-defaults-installs.json), [dependent bounds](composer-dependent-install-control.json) and [their repair](composer-dependent-installs.json), and [specializations](composer-specializations-install-control.json) and [their repair](composer-specializations-installs.json). All ten reports matched byte for byte.

Use the pinned Composer and Ruby environments from the package audit. From the earlier checkout, run the following with the verifier scripts:

```sh
node "$verifier/scripts/reinstall-php-dials.mjs" --control "$PWD" "$scratch/php-dials-control.json"
node "$verifier/scripts/reinstall-station-fields.mjs" --control "$PWD" "$scratch/station-control.json"
for suite in defaults dependent specializations; do
  node "$verifier/scripts/reinstall-composer-signature-control.mjs" "$suite" "$scratch/composer-$suite-install-control.json"
done
```

From the repaired checkout, repeat the Dials and Station commands with `--repair` and fresh output names. For each signature suite run `node "$verifier/scripts/reinstall-repaired-composer-signatures.mjs" "$PWD" "$suite" 49070690801 150943307393 "$scratch/composer-$suite-installs.json"`.

## Native PHP values and workers

The guarded Composer replays rechecked 46 positions on the original and repaired archives. Every report matched byte for byte. Run the verifier scripts below with the package audit's pinned PHP consumer image, a new output file per invocation and a clean product checkout for each release.

| Contract | Earlier release | Repaired release | Positions |
| --- | --- | --- | ---: |
| Recursive values and alias callbacks | [Control](php-recursive-install-control.json) | [Installs](php-recursive-installs.json) | 12 |
| Direct Fin arguments and results | [Original handoffs](../candidate-226b7fe8/php-direct-fin.json) | [Installs](php-direct-fin-installs.json) | 4 |
| Nullable values | [Control](php-native-null-control.json) | [Installs](php-native-null.json) | 10 |
| Native PHP workers | [Control](php-worker-install-control.json) | [Installs](php-workers.json) | 20 |

For recursive values, run `node scripts/reinstall-recursive-composer.mjs control "$output"` and repeat with `repaired`. For direct Fin, run `node "$verifier/scripts/reinstall-native-php-direct-fin.mjs" --control "$output"` from the earlier checkout and use `--repair` from the repaired checkout. The earlier independent report has SHA-256 `c4e61028ca8509f73fd9f7206fc03dfc55c130948be2b474b0e1ee98648f617f`. Each route reproduced the original handoff and the same public and boundary observations as its repaired counterpart, including both PHP strictness modes after relocation.

For nullable values run `node "$verifier/scripts/replay-candidate-php-host-null.mjs" "$PWD" php-native "$output" --control` from the earlier checkout and repeat with `--repair` from the repaired checkout. For workers, set `LEAN_BRIDGE_PHP_SCHEDULER_CACHE` to the two [verified scheduler distributions](../../../.github/workflows/candidate-php-workers.yml). Run `node "$verifier/scripts/replay-candidate-php-workers.mjs" --install-control "$PWD" "$output"` from the earlier checkout. From the repaired checkout, replace `--install-control` with `--repair 49034084315 150824668849`.

## Python, Ruby and native callback SDKs

Use the [pip](README.md#replaying-the-python-wheel-install) and
[RubyGems](README.md#replaying-the-rubygems-install) toolchains. The wheels
require glibc 2.38 or newer. On an older system, use the compatible guest
runner described in the package guide. Use an empty scratch directory and
clean checkouts of `c601940` and `f3376a0`. Use the
[C/C++ toolchain](README.md#replaying-the-c-and-c-callback-sdks) for the
callback suites. All replays authenticate the original uploads; no Lean build
is involved.

```sh
node scripts/rehearse-scripted-corpus.mjs --python "$historical" "$scratch/pypi-control.json"
node scripts/rehearse-scripted-corpus.mjs --ruby "$historical" "$scratch/rubygems-control.json"
node scripts/check-successor-scripted-corpus.mjs python 48971693713 150623752374 "$scratch/pypi.json" --repair "$repaired"
node scripts/check-successor-scripted-corpus.mjs ruby 48970260033 150619229213 "$scratch/rubygems.json" --repair "$repaired"
for suite in c-callables cpp-callables c-structured-callables cpp-structured-callables; do
  node scripts/check-successor-callback-upload.mjs "$suite" "$scratch/$suite-control.json" --unified --rehearse
  node scripts/check-successor-callback-upload.mjs "$suite" "$scratch/$suite-repair.json" --repair
done
node scripts/collect-stock-native-corpus-audit.mjs "$scratch" "$scratch/audit.json"
```

The [paired audit](native-corpus-process-audit.json) records all twelve
replays with the guarded installers from `4da583f`. The collector checks
the complete files. The historical controls have their
own product identity and parent digest. To reconstruct their installation
records from the repaired reports, it first requires identical package bytes,
inputs and observations for every suite and author. If any change, retain the
new transcripts separately. Python and Ruby cover 220 positions each; 74 in
each language already have Shop and Telemetry coverage. The SDKs cover 428
positions, including 144 shared with those oracles. This leaves 292 scripting
and 284 SDK positions for the separate index.

### C and C++ collections and compound values

The [value audit](native-values-process-audit.json) compares both releases
at a repeatable build path in separate, empty container filesystems.
Temporary build paths can change the CMake and C++ pkg-config executable
hashes. At the fixed path both releases must produce identical executables
for every caller and link interface. The C pkg-config executable must also
match the random-path original. The collector checks the full reports
against the pinned originals with only those client hashes and the explicit
build directory supplied by the new runs. SDK contents, loaded libraries,
public outputs and relocation checks must match exactly.

Use the offline native toolchain above and a fresh scratch directory:

```sh
export LEAN_BRIDGE_NATIVE_REPLAY_IMAGE=sha256:a6f988fdb1c1e546579f3a8166b7cb5c664c7c1e67f43b82fe888d427ad3d3c6
mkdir "$scratch/control" "$scratch/repair"
for suite in collections compounds; do
  node scripts/check-successor-native-values-upload.mjs "$suite" "$scratch/control/$suite.json" --rehearse-repair --private-client-path || exit 1
  node scripts/check-successor-native-values-upload.mjs "$suite" "$scratch/repair/$suite.json" --repair --private-client-path || exit 1
done
node scripts/assemble-repaired-native-values.mjs --controls "$scratch/control" "$scratch/native-value-install-controls.json"
node scripts/assemble-repaired-native-values.mjs --repair "$scratch/repair" "$scratch/native-values.json"
node scripts/collect-stock-native-corpus-audit.mjs --values "$scratch" "$scratch/audit-values.json"
cmp "$scratch/audit-values.json" docs/evidence/package-repair-f3376a0/native-values-process-audit.json
```

Of 120 distinct installed positions, the callback audit already covers 24
and the oracle audit covers another 20. The value audit indexes the other 76.

### C and C++ fields and signatures

The [site audit](native-sites-process-audit.json) checks eleven pairs of
uploads. Each build has an ordinary and a reviewed author, with public
C and C++ clients linked independently through pkg-config and CMake.
The two products must agree on the SDK rows before the collector compares
the installed clients. Their producer reports, job logs and upload IDs
remain separate. Ten suites cover 72 existing cases, including nested records,
specializations, subtype and bounded integer arguments, callback inputs and
results, and collection and recursive fields. A separate recursive SDK
provides 24 argument, result and callback cases.

Use the native image above and a new scratch directory. For each entry
in [the pinned jobs](../../../scripts/lib/repaired-native-site-inventory.mjs),
set `suite` to the key and `run` and `job` to its hosted IDs:

```sh
mkdir -p "$scratch/control" "$scratch/repair"
node scripts/check-repaired-native-site-upload.mjs --control --private-client-path \
  "$suite" "$scratch/control/$suite.json"
node scripts/check-repaired-native-site-upload.mjs --private-client-path \
  "$suite" "$run" "$job" "$scratch/repair/$suite.json"
```

Then reinstall the recursive SDK on both releases. The private-path
option runs the original historical clients as well as checking the
producer's reports. Collect all 22 files together:

```sh
node scripts/check-successor-recursive-sdk-upload.mjs --private-client-path "$scratch/control/recursive-native-sdk.json"
node scripts/check-successor-recursive-sdk-upload.mjs --repair --private-client-path "$scratch/repair/recursive-native-sdk.json"
node scripts/collect-stock-native-corpus-audit.mjs --sites "$scratch" "$scratch/sites.json"
cmp "$scratch/sites.json" docs/evidence/package-repair-f3376a0/native-sites-process-audit.json
```

### Application callbacks, Tariff fields and ownership

The [contract audit](native-contracts-process-audit.json) compares the original
and repaired packages on C, C++ and WIT/WASI. The 30 application positions
use the multi-file Ticket clients. Another 30 use separate callers for
functions stored in Tariff fields. Both Tariff passes must reproduce the same
downstream executables. Full and result-only ownership add 28 C/C++ and 24
WIT/WASI positions. These are existing installed cases.

The audit compares all eight reports against their own pinned originals,
including the producer, caller, archive, loader, observed output and each
relocation. The installer restores the original SDK bytes at the old prefix
and checks that the moved program still uses the moved libraries. In the
private build directory, both products must produce identical downstream
binaries. All pkg-config hashes except those of C++ ownership clients must
also match the original random-directory builds.

The C++ ownership sanitizer compares the exercised run with a cold start.
Both must report exactly the [known allocation trace](../../../scripts/lib/repaired-owner-installs.mjs)
from GMP in `libleanshared.so`: 128 bytes in 12 allocations. This detects
additional leaks; it does not show that the runtime starts without allocations
reported by LeakSanitizer. Any other diagnostic fails, even if present in both
runs. The sanitizer executable must stay unchanged through relocation and reoccupation.

Use the native image above and a fresh directory. The Tariff verifier takes
the original authenticated application receipt as its parent, not the new
downstream build report.

```sh
node scripts/rehearse-native-function-installs.mjs --private-client-path "$scratch/control-functions.json"
node scripts/check-successor-native-functions-upload.mjs --repair 49011708355 150752315640 \
  --private-client-path "$scratch/repair-functions.json"
node scripts/reinstall-native-tariff-fields.mjs --private-client-path --controls \
  docs/evidence/successor-c601940/native-functions-hosted.json "$scratch/control-fields.json"
node scripts/reinstall-native-tariff-fields.mjs --private-client-path --repair \
  docs/evidence/package-repair-f3376a0/native-functions.json "$scratch/repair-fields.json"
node scripts/check-successor-ownership-upload.mjs --controls --private-client-path "$scratch/control-owner.json"
node scripts/check-successor-ownership-upload.mjs --repair --private-client-path "$scratch/repair-owner.json"
node scripts/reinstall-owned-wit.mjs --private-client-path --controls "$scratch/control-wit.json"
node scripts/reinstall-owned-wit.mjs --private-client-path --repair "$scratch/repair-wit.json"
node scripts/collect-stock-native-corpus-audit.mjs --contracts "$scratch" "$scratch/contracts.json"
cmp "$scratch/contracts.json" docs/evidence/package-repair-f3376a0/native-contracts-process-audit.json
```

### Gauge, Journal, Pulse and Unit

The [native effects audit](native-effects-process-audit.json) links 32 existing
cases to ten fresh installation reports. Gauge checks the order and origin
of the libraries initialized by each client. Journal must change the caller's
file from `open` to `closed`, including after moving the SDK and restoring the
old path. Pulse exercises tasks and demand-driven streams. Unit uses its own caller on both
build passes; general callback tests cannot stand in for its five calls.

Each release supplies its own archive and source identity. The historical
Journal, Pulse and Unit reports predate the independent installer format.
The collector checks the old and new SDK rows for equality before comparing
the new historical trials to the repaired trials. It checks the full reports
against their respective producers. All fixed-path binaries must match across
releases and repeat passes. Only CMake builds and Gauge's C++ pkg-config
clients differ from the original random-path builds.

Use the same native image and a fresh scratch directory:

```sh
node scripts/reinstall-gauge-fields.mjs --private-client-path "$scratch/control-gauge.json" --control
node scripts/reinstall-gauge-fields.mjs --private-client-path "$scratch/repair-gauge.json" \
  --repair 49077324828 150964215955 "$scratch/gauge-producer.json"
for suite in journal pulse; do
  node scripts/check-repaired-native-effects.mjs --control --private-client-path "$suite" "$scratch/control-$suite.json"
  node scripts/check-repaired-native-effects.mjs --private-client-path "$suite" "$scratch/repair-$suite.json"
done
for host in c cpp; do
  node scripts/reinstall-native-unit.mjs --control --private-client-path "$host" "$scratch/control-$host.json"
  node scripts/reinstall-native-unit.mjs --private-client-path "$host" "$scratch/repair-$host.json"
done
node scripts/collect-stock-native-corpus-audit.mjs --effects "$scratch" "$scratch/effects.json"
cmp "$scratch/effects.json" docs/evidence/package-repair-f3376a0/native-effects-process-audit.json
```

### Workshop, peer workers, callback subtypes and variant fields

The [native deployment audit](native-deployment-process-audit.json)
compares ten independent installation reports across the two products.
The 28 cases comprise eight Workshop arguments and returns, eight worker
callback positions, eight callback subtype positions and four variant
fields. Both compiler interfaces and both link orders exercise the same
positions. Plain C and GMP C also exercise the same variant field.

The Workshop programs check initializer order with the loader trace
separate from stderr. Workers, variant clients and callback clients must
also finish without diagnostics from the outer container. The fixed-path
callback reports must reproduce every byte. For random-path builds the
audit records each downstream binary hash and reconstructs the complete
report. C pkg-config binaries must match even across different paths.
No package, provider, output or relocation observation is omitted.

Follow the [installation instructions](README.md) for both releases.
Keep the Workshop, native host worker and variant client files under
their original names ending in `-install-control.json` and `-installs.json`.
For callback subtypes append `--fixed-client-path` to both installer
commands and use `native-callback-subtype-fixed-control.json` and
`native-callback-subtype-fixed-installs.json`. Supply the pinned compiler
image and use a new output path:

```sh
node scripts/collect-stock-native-corpus-audit.mjs --deployments "$scratch" "$scratch/deployment-audit.json"
```

## Python worker clients

Both the [earlier control](python-worker-install-control.json) and [repaired installs](python-workers.json) reproduced byte for byte with the guarded launcher. The public probe, ownership program and peer program ran before and after relocation on CPython 3.11.16 and 3.12.14, with both ordinary and reviewed packages. The 18 positions include callback errors, iterator cleanup and worker shutdown. The guard rejects diagnostics even when a program exits successfully after printing the expected output. Pip keeps its own installer diagnostics.

Use the [wheel replay instructions](README.md#replaying-the-python-wheel-install) with both pinned interpreters. Run `node scripts/replay-candidate-python-workers.mjs --rehearse-repair 48221544832 148022705019 "$scratch/control.json"` and `node scripts/replay-candidate-python-workers.mjs --repair 49028006056 150805033951 "$scratch/repaired.json"`. Compare the outputs to the two linked reports.

## Ruby worker clients

The guarded public Ruby application reproduced the [original](ruby-worker-install-control.json) and [repaired](ruby-workers.json) worker-pair receipts byte-for-byte on both author routes. Run `node scripts/replay-candidate-ruby-workers.mjs --rehearse-repair "$historicalUploads" "$scratch/control.json"` and `node scripts/replay-candidate-ruby-workers.mjs --repair 49029738608 150810617460 "$repairedUploads" "$scratch/repair.json"` with the pinned MRI and compare the outputs to those receipts.

## Shop and Telemetry

The [guarded oracle receipt](oracle-process-audit.json) covers both applications, both authors and both releases. Python 3.11.18, Python 3.12.16 and Ruby 3.3.12 reproduced all original results before and after relocation. The C and C++ programs used both pkg-config and CMake. Each program ran with the SDK installed, moved, and moved with the old prefix occupied again. The checks compare the actual selected libraries, loader paths, errors and results.

Random downstream build directories gave different hashes for the CMake C executable and both C++ executables. We repeated the builds at the same path in independent, offline container filesystems. Both link interfaces produced byte-identical executables across the original and repaired releases for every pair. The receipt retains the random and fixed hashes separately. Its verifier reconstructs the complete new records from the pinned originals, checks all three record digests per pair and adds no inventory credit.

For each library (`shop`, `telemetry`) and route (`ordinary-source`, `reviewed-ir`), use the pinned interpreter and native consumer environments. Run `node scripts/check-successor-native-oracle-upload.mjs <library> <route> <dir>/oracle-<library>-<route>-control.json --rehearse-scripting`, then repeat with `-repair.json` and `--repair`. Run `node scripts/replay-stock-oracle-native-clients.mjs <library> <route> <dir>/fixed-<library>-<route>.json`. Collect all twelve records with `node scripts/collect-stock-oracle-process-audit.mjs <dir> <new-output.json>`.

## Portable Python, Ruby and Rust applications

The [nested-record audit](portable-nested-process-audit.json) rechecks 30 existing positions across the full and result-only APIs. The [direct Fin audit](portable-direct-fin-process-audit.json) rechecks 12, including out-of-range calls. Both cover the original controls and repaired applications on both author routes. Python 3.11 and 3.12, Ruby and Rust ran the installed clients before and after relocation.

The verifier records the two locally built Rust executables (consumer and bounds probe) separately for each installation. It reconstructs the complete guarded reports from their baselines and those executable hashes, then compares the reports in full. This preserves the original build records and requires the archives, dependency locks, client sources, observations and refusal checks to match. The historical nested controls use the original upload identities and the common by-name application records.

Use the [portable replay commands](README.md) with the pinned consumer tools. In separate scratch directories, keep the nested controls as `nested-$route-$mode-control.json` alongside `nested-repaired.json`, and the Fin controls as `controls.json` alongside `portable-direct-fin.json`. If using a guest filesystem, make the temporary install path visible at the same absolute location inside the guest. Run `node scripts/collect-stock-portable-process-audit.mjs "$suite" "$scratch" "$scratch/audit.json"` for each suite (`nested` and `direct-fin`).

The same check covers [checked-record callbacks](portable-callback-checked-record-process-audit.json) (24 positions), [Subtype callbacks](portable-callback-subtype-process-audit.json) (12), [recursive values](portable-recursive-process-audit.json) (24) and [alias callbacks](portable-alias-callbacks-process-audit.json) (12). Name the fresh repaired reports `portable-$suite.json`, using `callback-checked-record`, `callback-subtype`, `recursive` or `alias-callbacks` as the suite.

The [Claim field audit](portable-owner-fields-process-audit.json) checks six
positions across Python, Ruby and Rust. Run the [Claim installers](README.md#portable-claim-resource-fields)
for both releases and both author routes, with the full and result-only
interfaces. Save each report as `$route-$stage-$host.json`, for example
`ordinary-full-control-python.json`. Pass `owner-fields` to the collector.

The [bounded callback audit](portable-bounded-callbacks-process-audit.json)
checks twelve positions. Run the [Fin callback installers](README.md#direct-fin-parameters-and-results-in-python-ruby-and-rust)
for `language-fin` and `option-fin` on each route. Save the reports as
`$suite-$route-$stage.json`, for example `option-fin-reviewed-repair.json`.
Pass `bounded-callbacks` to the collector.

For these two audits use `control` for the original release and `repair`
for the repaired one.

The [signature audit](portable-signatures-process-audit.json) checks twelve
positions for optional arguments and dependent bounds. Follow the
[portable signature recipe](README.md#portable-signatures-in-python-ruby-and-rust)
and keep all 24 individual reports named `$stage-$suite-$route-$host.json`,
using `control` or `repaired`, e.g. `repaired-defaults-reviewed-ir-rust.json`.
Pass `signatures` to the collector. The fresh defaults controls used the
original origins and vendor inputs with retained copies of the handoffs
from the repair. Each handoff matched the original route's entire receipt
and all three archive hashes before installation.

The [packet field audit](portable-packet-fields-process-audit.json) covers
24 alias, variant, list and recursive fields in Python, Ruby and Rust.
For each staged `aliases`, `variants` and `recursive` package, run
`node scripts/reinstall-portable-packet.mjs "$stageDir" "$host" "$scratch/$stage-$suite-$route-$host.json"`.
Use both author routes (`ordinary-source` and `reviewed-ir`) and both releases
(`control` and `repaired`). Pass `packet-fields` to the collector with all
36 reports. The variant application covers both the variant and list fields.

These audits compare every report with its own release, including both
Python versions and all observations before and after relocation. The only
values allowed to vary are the hashes of the two locally compiled Rust
programs. The audit retains those hashes and the digest of the full report.

The index also checks the [outer return](portable-subtype-export-result.json)
and [weighted field](portable-weighted-subtype-field.json) against the
matching guarded package. These add six positions each across Python,
Ruby and Rust. The return check uses the boundary program; the field
check uses the main caller. Both require the archive, probe and
observations for each route, including both Python versions. See the
[reproduction commands](README.md#subtype-results-and-fields).

The [Ticket audit](portable-ticket-process-audit.json) rechecks 72 positions. It records a third Rust executable for the ownership observer. Use the two named-install commands from the Ticket section, keeping `old-portable-installs.json` and `portable-installs.json`. The [specialization audit](portable-specializations-process-audit.json) rechecks 18 positions, including Cargo's rejection of all four uninstantiated names and recovery with the valid program. Keep both `control-$route.json` files and `repaired-portable.json`. Use the same collector with suite `ticket` or `specializations`.

## Rust corpus: original application checks

The [Cargo corpus](cargo-corpus-hosted.json) already checked both programs'
stderr when the six installations were first recorded at `5cf359e`. These
220 positions do not need a second process receipt. They are distinct from
the Rust worker, Dials, Journal and Gauge/Inspector audits.

Follow `reinstallCargoRelease` in
[the installer](../../../scripts/lib/repaired-cargo-corpus.mjs) into
[`namedCheckedCargo`](../../../scripts/lib/successor-portable-checked-cargo.mjs).
Cargo's metadata and build commands may report progress. After removing the
build tree, the installer runs both the caller and its boundary program before
and after relocation. The process runner waits for stream closure. The
installer checks the caller's marker, empty boundary output and **both**
empty diagnostic streams. The deliberately invalid programs have a separate
contract: Cargo must exit 101 and report the expected code at the original
source file.

Run `node --test tests/repaired-cargo-corpus.test.mjs` to check the pinned
receipts, caller sources and rejection list. To execute the binaries again,
use the [offline Cargo replay](README.md#replaying-the-rust-corpus).

The [direct Subtype control](direct-subtype-install-control.json) at
`e9dd0ff` and [repair](direct-subtype-installs.json) at `7565d27` used
the same Cargo installer for both author routes. In the Rust branch of
[`reinstall-direct-subtype.mjs`](../../../scripts/reinstall-direct-subtype.mjs),
`runLanguageProofRust` rejects spawn errors, signals and nonzero exits.
The caller checks both programs' stderr before accepting their output
at either location. Only the two Rust parameter cases use this evidence.

## Rust workers

The [worker audit](portable-rust-workers-process-audit.json) rechecks 18 positions on the earlier and repaired releases. On both author routes Cargo resolved the primary and peer components against one provider. The provider crate includes the prebuilt `liblean_bridge_native.so` and `libleanshared.so` libraries. Cargo compiled the Rust bindings and downstream program. The application ran without the build tree and ran again after moving the executable.

The comparison retains each local executable digest separately. It checks the full remaining reports, including the runtime and component archives, resolved provider, lockfile, registry checksums, source hashes and both outputs. To reproduce, follow the [Rust worker instructions](README.md) with Cargo and rustc 1.90.0. Keep the two fresh reports as `rust-worker-install-control.json` and `rust-workers.json`. Run `node scripts/collect-stock-portable-process-audit.mjs rust-workers "$scratch" "$scratch/rust-audit.json"`.

## Nullable values in C, C++, Rust and Wasmtime

The [earlier deployment](../successor-c601940/systems-host-null.json) and
[repaired deployment](systems-host-null.json) cover the same 40 positions.
The verifier rechecks both author routes on both releases, including the
direct caller's exit, stdout and empty stderr with and without loader
assistance. It reconstructs the earlier release's 16 source identities from
the pinned baseline and the one changed installer. The repaired release
also changed the relocation helper. Neither change replaced a public caller.

At the recorded verifiers `1cc436d` and `7e9280d`,
`qualify-successor-host-null.mjs` required stock mode. The original
`installCopiedConsumer` waited for process and stream closure and required
empty stderr. The direct runner checked the same condition after moving
the program. The CMake and pkg-config trials checked it before recording
each successful build-tree, installed and relocated observation. Those
summaries retain loader selections and check counts, not raw stderr.
The [named Cargo control](systems-null-cargo-controls.json) and repaired
install used `namedSystemsNullRust`, which checked both programs' output
and diagnostic streams before and after relocation.

Run `node --test tests/successor-host-null.test.mjs` to exercise both
reports, including rejection of zero-exit shutdown diagnostics and an old
library search path. This is a review of already strict launches, not a
new application run or a second process receipt.

## Nullable values in Python, Ruby and Perl

The [HostNull process audit](portable-scripting-null-process-audit.json) rechecks 30 positions. Each product and author route used two Python versions, one Ruby and four Perl configurations in both prebuilt-only and XS-only modes. All 44 installations ran the 36 assertions before and after relocation.

The audit retains the actual Python baseline and installed environment digests and each Perl installation-directory digest. The Python worker verifies each file against its expected inventory, including additions from the selected wheel. The Perl worker compares the installed prefix before and after the move. The offline verifier reconstructs the complete new reports, including every package resolution, interpreter, ABI, XS receipt, runtime trace and application result. The earlier receipts contain directory digests, not full file lists, so they do not establish identical temporary directory contents across independent runs.

Use the [scripting HostNull environment](README.md#nullable-values-in-python-ruby-and-perl) with the four Perl toolchains under `LEAN_BRIDGE_CPAN_TOOLCHAINS`. From the verifier, run the commands below. Both historical controls use the repaired checkout for the client after checking its source hashes against the earlier producer.

```sh
for route in ordinary reviewed; do
  node scripts/rehearse-scripting-null-installs.mjs "$repaired" "$route" \
    "$scratch/scripting-null-$route-control.json"
done
node scripts/replay-candidate-scripting-host-null.mjs --repair 49012648639 150755356199 \
  "$repaired" "$scratch/scripting-host-null.json"
node scripts/collect-stock-portable-process-audit.mjs scripting-null "$scratch" "$scratch/audit.json"
```

## Proof arguments in Python and Ruby

The [interpreter proof audit](portable-language-proof-process-audit.json) rechecks eight positions on two releases and both author routes. Python 3.11 and 3.12 and Ruby 3.3 ran each application before and after relocation, including the refusal of extra proof arguments. Both Ruby reports matched exactly. Only the Python virtual environment file digests changed. The verifier records each new digest separately and checks the interpreter, package resolution, programs and results against the authenticated original.

Follow the [language proof instructions](README.md#proof-arguments-in-wheels-gems-and-crates) for Python and Ruby. Name the outputs `proof-$release-$profile.json` for `earlier` and `repaired` with each profile, `python` and `ruby`. Run `node scripts/collect-stock-portable-process-audit.mjs language-proof "$scratch" "$scratch/audit.json"`.

## Collection clients in Python, Ruby and .NET

The [paired audit](managed-collections-process-audit.json) indexes 32 Python,
32 Ruby and 40 .NET field positions after removing cases already covered
by the base applications. It verifies six complete reports. It does not
count the Cargo client, which already required empty stderr from both the
installed example and the documentation example before and after relocation.

### Python

The fresh [original](python-collections-control.json) and [repaired](python-collections.json) receipts match the linked files byte for byte. Their SHA-256 values are `ecf5a0cff939235652d44822335b023c2b6b0e29e5fc1c51e3ba81dd0aa21dd0` and `fc42e8cdaf72b16fb6a41c65f90dbb6fe8b68b028d2e734a62b1ee12e104f8f1`, respectively. No fields were dropped or rewritten. For each product and both authors, pip installed by name on Python 3.11.18 with each supported backport (4.6.0 and 4.16.0) and on Python 3.12.16 without a backport. The application and import probe ran before and after moving each of the 12 installations.

The guard, interpreter worker, outer worker and both replay entrypoints were the versions at `958d71d395aa3db525821b8a05e1faa2162c1691`. The guard checks stderr at process exit; the unchanged receipt format records the successful outputs, not a separate diagnostic stream. To reproduce with the configured interpreters, typing wheels and clean repaired SDK checkout, write to new paths and compare the complete files:

```sh
node scripts/rehearse-collection-install.mjs python "$scratch/python-collections-control.json"
node scripts/replay-successor-collection-fields.mjs --repair python 49003981595 150727085929 "$repaired" "$scratch/python-collections.json"
cmp "$scratch/python-collections-control.json" docs/evidence/package-repair-f3376a0/python-collections-control.json
cmp "$scratch/python-collections.json" docs/evidence/package-repair-f3376a0/python-collections.json
```

### Ruby and .NET

Keep the two Python files above. Use MRI 3.3.12, the matching RubyGems
executable, .NET SDK 8.0.424 and the runtime image recorded in the
[NuGet control](dotnet-collections-control.json). Set `LEAN_BRIDGE_RUBY`,
`LEAN_BRIDGE_GEM` and `LEAN_BRIDGE_DOTNET` to absolute executable paths
and `LEAN_BRIDGE_NATIVE_REPLAY_IMAGE` to the image ID.

```sh
node scripts/rehearse-collection-install.mjs ruby "$scratch/ruby-collections-control.json"
node scripts/replay-successor-collection-fields.mjs --repair ruby 49003388604 150725174503 "$repaired" "$scratch/ruby-collections.json"
node scripts/rehearse-collection-install.mjs --keep-deployment dotnet "$scratch/dotnet-collections-historical.json"
node scripts/replay-successor-collection-fields.mjs --repair --keep-deployment dotnet 49001773476 150719971800 "$repaired" "$scratch/dotnet-collections-repaired.json"
node scripts/collect-stock-managed-process-audit.mjs collections "$scratch" "$scratch/collection-audit.json"
```

Both Ruby installs matched the original receipts byte for byte. The .NET
replay saves all nine deployed files' sizes and hashes per route. Only
`Consumer.dll` and `Consumer.pdb` may differ between the two directories.
The collector recomputes the deployment digest, checks the package assembly
and four native libraries against the originals, and compares all remaining
files across releases. A new audit can have different client hashes.

## Replaying a report versus collecting a new one

The retained WIT and Zend reports identify the observers that ran at the
time. Replay authenticates those exact sources through the
[source history](../installed-release-source-history-20261215.json).
The WIT workers at `1a3e755` predate four formatting and documentation edits.
The Zend reports predate the updated browser diagnostics for the missing
Wasm test. The reports retain their original hashes and observations.

Fresh collection records the current workers. The collector selects that
mode explicitly; a report cannot choose its own source version. Run
`node --test tests/stock-wit-process-audit.test.mjs tests/stock-zend-process-audit.test.mjs`
to check both directions, including rejection of mixed WIT revisions and
substituted browser observers. These replays do not add installed cases.

## Completed WIT replay tranche

The [full WIT process audit](wit-process-audit.json), SHA-256 `7ff77a889f014ee9e9c4752ac2bb3f75fbcc90509484b938d3d135ecc68a7326`, retains ten fresh replay records: original and repaired releases for callables, structured callables, compounds, collections and the recursive SDK. Every replay installs both original author routes and executes the unchanged public applications after installation, relocation and replacement of the old prefix with the other SDK. Recursive deployments also execute the original fault probes. Only downstream C/C++ applications were compiled; no Lean or shared runtime compilation occurred.

Every complete fresh result agrees exactly with its accepted baseline, without normalization. Qualification reauthenticates the hosted uploads, reopens the actual SDK archives, regenerates and checks their public declarations, and validates the selected runtime libraries and observations. The collection pins the actual terminal guard, inner application workers, outer payload workers and qualification entrypoints. It adds no matrix credit and does not finish the other rows above.

To reproduce, use a new directory and the exact compatible consumer image and toolchain described in the WIT SDK sections of the [evidence index](README.md). Run `node scripts/check-successor-wit-upload.mjs <suite> <directory>/<suite>-control.json --unified --rehearse` and the repaired counterpart ending in `--repair` for each of the four basic suites. Run `node scripts/check-repaired-recursive-wit-upload.mjs --control <directory>/wit-recursive-control.json` and its repaired counterpart without `--control`. Then collect with `node scripts/collect-stock-wit-process-audit.mjs <directory> <new-audit.json>`. Successful source pins and record comparisons are required; editing an old receipt cannot establish a new process observation.

### Wasmtime signatures, fields and application objects

The [site audit](wit-sites-process-audit.json) covers 32 existing positions.
Eleven pairs of original and repaired uploads supply 48 installed clients:
two author routes per product and a separate boundary program for fixed Fin.
Each client runs in place, after moving the SDK and with the other author's SDK
at the old path. Both the client and its isolated worker must exit cleanly.
Every full report must reproduce the pinned bytes, including the executable
and the libraries selected at all three locations.

Use a fresh directory and the native consumer image above. For each entry in
[the site inventory](../../../scripts/lib/repaired-wit-sites.mjs), use its key,
file stem and repaired workflow and job IDs:

```sh
node scripts/check-repaired-wit-site-upload.mjs --control "$key" "$scratch/control-$stem.json"
node scripts/check-repaired-wit-site-upload.mjs "$key" "$run" "$job" "$scratch/repair-$stem.json"
```

After all eleven pairs finish, collect the reports together:

```sh
node scripts/collect-stock-wit-process-audit.mjs --sites "$scratch" "$scratch/audit-sites.json"
cmp "$scratch/audit-sites.json" docs/evidence/package-repair-f3376a0/wit-sites-process-audit.json
```

The [object audit](wit-objects-process-audit.json) checks another 22 positions.
Each release reconstructs five archives, relocates the installed clients and
runs the Workshop and Meters guests. The two producers must retain their own
build identities. The guest programs check callback recovery, cancellation,
expected traps and the Gauge peer in both package orders. A successful
application or outer worker must have empty stderr. Deliberate guest
failures have their own exit and diagnostic contracts.

Use clean product checkouts at `c601940` and `f3376a0`, and the
`wasm-tools` version in the [producer report](wit-objects.json). The original
SDK and object audits use different programs and cover distinct cases.

```sh
node scripts/check-successor-wit-object-upload.mjs "$historical" "$scratch/control-objects.json"
node scripts/check-successor-wit-object-upload.mjs --repair "$repaired" "$scratch/repair-objects.json"
node scripts/collect-stock-wit-process-audit.mjs --objects "$scratch" "$scratch/audit-objects.json"
cmp "$scratch/audit-objects.json" docs/evidence/package-repair-f3376a0/wit-objects-process-audit.json
```

## Browser and worker policy controls

`tests/helpers/installed-browser-diagnostics.mjs` observes a complete browser context, including dedicated-worker console messages, and rejects warnings, errors and unhandled execution errors even if the page produces correct-looking output. Application observations are not accepted until the context has closed. The existing generic installed-Chromium driver, current browser/React/worker corpus driver and independent PHP-Wasm signature observer use this guard. PHP signature replay deliberately imports the current observer instead of the unchecked helper in an immutable old SDK; original application and driver bytes still come from that SDK.

The injected asset-recovery test registers only the particular WASM URL deliberately answered with 404. It permits Chromium's exact network diagnostic for that URL, not arbitrary text containing “404” and not an application error or warning at that URL. The exemption is validated and cleared before the normal reload. Other browser engines receive no blanket diagnostic exemption.

The Fin entry observer checks the component's SHA-256 before importing the
runtime. Its missing-asset control therefore expects one fetch of the
authenticated component, the exact integrity error and no application result.
It accepts at most one browser resource error for that URL. The other consumers
still have to reproduce the runtime loader's retries, diagnostic sites and
abort. The driver chooses the contract from the installed bytes before it
launches a browser. Both paths must recover on reload.

The Chromium launcher observes the default context from connection through shutdown. This covers clients that open several pages directly, including PHP-Wasm Ticket, Gauge and Envelope. A clean final page cannot clear a worker warning from a previous page. The launcher checks diagnostics after closing Chromium and removing the disposable profile.

Run `CHROMIUM_PATH=/absolute/browser node scripts/check-stock-browser-diagnostics.mjs /absolute/new/control-report.json` to exercise nine controls in a real browser. Seven use independent contexts: clean output, window warning, window error, uncaught exception, dedicated-worker warning, unregistered missing asset and explicitly injected missing asset. Two check the default context: a warning followed by a clean page must fail at shutdown, and a new clean session must pass. These controls validate the observation policy; they do not qualify an installed package, replace full browser replays or add cases to the 6,698-case inventory.

## PHP-Wasm application sessions

### Replaying embedded callable clients

Use the original `php-wasm@0.1.0` tarball and the Chromium executable recorded by the callable archives.
Set `CHROMIUM_PATH` if Playwright's default executable differs. Choose two new output paths:

```sh
node scripts/replay-stock-php-wasm-callers.mjs historical "$PHP_WASM_0_1_0_TARBALL" "$scratch/php-historical.json"
node scripts/replay-stock-php-wasm-callers.mjs repaired "$PHP_WASM_0_1_0_TARBALL" "$scratch/php-repaired.json"
```

Each command checks both builds of the callable and structured callable suites, for ordinary source and reviewed IR.
It reinstalls the recorded npm graph offline, moves the installation and runs the archived callers in Node and Chromium.
Each host exercises weak and strict PHP at startup and on lazy initialization. A browser warning, error or uncaught
exception through context shutdown fails the run. The report retains one set of results only after the second build
matches it. These commands do not exercise Composer or add installed cases.

To compare the results with the [retained transcripts](php-wasm-callable-process-audit.json):

```sh
node scripts/collect-stock-php-wasm-callable-audit.mjs "$scratch/php-historical.json" "$scratch/php-repaired.json" "$scratch/audit.json"
cmp "$scratch/audit.json" docs/evidence/package-repair-f3376a0/php-wasm-callable-process-audit.json
```

The collector checks the release, Chromium executable, author route, host and mode against the
original records. It compares the complete result from each host with the independently installed
Node result for the same mode, including library names and bailout recovery. The two builds agreed
on 32 observations per release. Only the repaired release's 156 callable and 64 structured callable
cases appear in the audit index.

### Replaying PHP-Wasm fields

Use the same interpreter and Chromium executable as for the callable clients.
Run from the verifier checkout with three new output paths:

```sh
node scripts/replay-stock-php-wasm-fields.mjs historical "$PHP_WASM_0_1_0_TARBALL" "$scratch/fields-historical.json"
node scripts/replay-stock-php-wasm-fields.mjs repaired "$PHP_WASM_0_1_0_TARBALL" "$scratch/fields-repaired.json"
node scripts/collect-stock-php-wasm-callable-audit.mjs --fields \
  "$scratch/fields-historical.json" "$scratch/fields-repaired.json" "$scratch/fields-audit.json.gz"
```

Each release has four suites: aliases, collections, compounds and variants.
Both builds of each author route must reproduce the original relocated npm
installation and the four embedded Node calls. In the same installation,
Chromium runs each bundled caller twice. The replay checks the original
browser executable, the complete request list and diagnostics through
context shutdown. The collector compares each browser result and its
library-loading sequence with the corresponding Node result. Composer
calls are outside this replay.

The [field audit](php-wasm-fields-process-audit.json.gz) covers 72 distinct
positions, including 22 already counted by the callable audit. Together
they cover all 270 positions in the paired PHP-Wasm corpus. The collector
retains one transcript per route only after the two builds agree.

### Replaying PHP-Wasm HostNull

The [HostNull audit](php-wasm-null-process-audit.json.gz) covers ten
PHP-Wasm positions from separate uploads. Both build reports refer to the same
retained package set for each author route. The replay authenticates both
reports and installs the recorded set independently for each pass. It
checks that the browser and Node agree on the difference between an absent
optional value and a present null. The native PHP controls are separate.

```sh
node scripts/replay-stock-php-wasm-fields.mjs --host-null historical "$PHP_WASM_0_1_0_TARBALL" "$scratch/null-historical.json"
node scripts/replay-stock-php-wasm-fields.mjs --host-null repaired "$PHP_WASM_0_1_0_TARBALL" "$scratch/null-repaired.json"
node scripts/collect-stock-php-wasm-callable-audit.mjs --host-null \
  "$scratch/null-historical.json" "$scratch/null-repaired.json" "$scratch/null-audit.json.gz"
```

### Gauge, Ticket and Envelope

The [Gauge session audit](zend-gauge-process-audit.json.gz) retains four independent installs of Gauge and Sidekick. Each exercised embedded and Composer loading in Node and Chromium before and after relocation. All 32 observations passed. The audit rechecks the two existing field positions and the twelve original compiler handoffs, including the peer.

The [Ticket session audit](zend-ticket-process-audit.json.gz) rechecks four existing resource callback positions. All four fresh installations passed 16 combinations of Node/Chromium, strict/weak PHP, embedded/Composer loading and startup/lazy initialization at both locations. The audit preserves all 128 raw observations, including terminal Node stderr and the actual browser requests.

The [Envelope session audit](zend-envelope-process-audit.json.gz) rechecks two existing positions. The same 16 contexts passed at both locations for all four installations, giving 128 observations. The original reports retained deployment digests and browser requests but no full file index or separate raw event files. The audit checks the new file indexes against the fresh deployments and compares the common observations to the originals.

Each run captures both npm lockfiles, the Composer project, lock and installed package list, and three generated PHP autoloaders. Temporary loopback ports, offline ZIP paths, Composer content hashes and generated loader class IDs can vary. The audit checks package versions, dependency graphs, archive digests and URLs, recomputes the content hash, and compares the loader bodies across installs after replacing just their common generated ID. It verifies each served file against the captured index and recomputes both deployment digests. Gauge and Ticket also retain the original file indexes and raw observations for comparison.

Use the original stock installer commands from the [package audit](README.md) and the pinned Chromium executable (SHA-256 `696170a79640ec5b50c7518140ace06c69a49cfb295bf527d4a85e26a12b89a7`). Write each output as `$scratch/guarded-zend-$suite-$author-$mode.json`, with author `ordinary` or `reviewed` and mode `control` or `repair`. Set `LEAN_BRIDGE_ZEND_INSTALL_METADATA` to that absolute output path followed by `.metadata`. Retain the adjacent `.parts` directory when emitted. Run `node scripts/collect-stock-zend-process-audit.mjs "$suite" "$scratch" "$scratch/audit.json.gz"` to validate and compress the four fresh reports.

### Direct scalar Subtype

The [scalar Subtype audit](zend-subtype-process-audit.json) compares all
four fresh reports byte for byte with the corresponding `execution` in the
[original and repaired receipt](zend-subtype-installs.json). Both programs
ran in twelve Node and Chromium modes before and after relocation. They
cover the parameter and result on each author route.

Follow the [package audit](README.md) instructions for
`scripts/run-stock-zend-subtype.mjs` from each immutable checkout.
Use `CHROMIUM_PATH=/usr/bin/chromium` with the recorded launcher digest.
Name the reports `subtype-$route-$stage.json`, using `ordinary-source` or
`reviewed-ir` and `control` or `repair`. Run
`node scripts/collect-stock-zend-process-audit.mjs subtype "$scratch" "$scratch/subtype-audit.json"`.

### Fin and Subtype callbacks

The [callback audit](zend-callbacks-process-audit.json) compares eight
complete reports byte for byte. It covers six Fin and Tile positions
and four Subtype callback positions. Each report includes both callers
in all twelve modes, before and after relocation.

Follow the [callback staging instructions](README.md#php-wasm-fin-and-subtype-callback-build-inputs).
From each immutable checkout, run the verifier for both suites (`fin`,
`subtype`) and both routes (`ordinary-source`, `reviewed-ir`). Use
`stage=control` or `stage=repair` and the browser recorded for that
execution: the system launcher for both Fin controls and the ordinary
Subtype control, and the pinned Playwright Chrome for the other five.

```sh
CHROMIUM_PATH="$browser" node "$verifier/scripts/run-stock-zend-callbacks.mjs" \
  "--$stage" "$PWD" "$scratch/$stage" "$suite" "$route" "$engine" \
  "$scratch/callback-$suite-$route-$stage.json"
```

After all eight runs, collect the reports from the verifier checkout:
`node scripts/collect-stock-zend-process-audit.mjs callbacks "$scratch" "$scratch/callbacks-audit.json"`.

### Worker applications

The [worker audit](zend-workers-process-audit.json) compares both
complete installer reports byte for byte and rechecks 20 positions.
The applications ran in Node and Chromium before and after relocation.
The verifier uses its own browser diagnostics only after comparing the
worker client with the exact Git blob in the corresponding product.

Follow the [worker installation instructions](README.md#php-wasm-in-node-and-chromium)
for the control and repaired packages. Name the control output
`zend-worker-install-control.json` instead of `zend-control.json`.
Keep it beside `zend-workers.json` in the same scratch directory. Run
`node scripts/collect-stock-zend-process-audit.mjs workers "$scratch" "$scratch/workers-audit.json"`.

### Recursive PHP-Wasm callbacks

The [recursive audit](zend-recursive-process-audit.json) compares the
entire original and repaired installer reports with their own retained
copies. The 12 positions include direct recursive arguments and results
and both recursive and alias callback directions on both author routes.
The browser digest for the independent installation comes from
`installs[route].stages.installed.browser.executable`. The hosted build
used a different browser, recorded under `tools.chromium`.

Use the [recursive package inputs](README.md#php-wasm-in-node-and-chromium)
and point `CHROMIUM_PATH` at the matching Chromium binary:

```sh
export CHROMIUM_PATH=/usr/lib/chromium/chromium
node scripts/replay-candidate-zend-recursive.mjs --install-control \
  "$PHP_WASM_0_1_0_TARBALL" "$EARLIER_PRODUCT" "$scratch/zend-recursive-install-control.json"
node scripts/replay-candidate-zend-recursive.mjs --install-repaired \
  "$PHP_WASM_0_1_0_TARBALL" 0895ddc73ec5db78d5a833495f285bd265fe25eb \
  49039832605 150843319986 "$PRODUCT" "$scratch/zend-recursive-installs.json"
node scripts/collect-stock-zend-process-audit.mjs recursive "$scratch" "$scratch/recursive-audit.json"
```

### PHP-Wasm ownership across two packages

The [ownership audit](zend-owners-process-audit.json.gz) covers 24
positions. Both the installed matrix and the process audit authenticate
the [release index](zend-owner-stock-index.json) and use its SHA-256
values to check each compressed delivery before decoding it. They derive
the positions from the reports and compare them with the index.

The audit checks the full and result-only APIs on both author routes
and both releases. Each install exercises the primary package alone and
beside a peer. Each route must reproduce the same 80 calls before and
after relocation. The original directory must be absent after the move.

Composer creates a private feed URL and a loader class ID at install
time. The installer saves both applications’ generated files alongside
each report. The collector keeps the four served Composer files from
each capture. It checks package names, versions, ZIP identities and
the local feed paths. The Composer entry point, npm component and
shared runtime must match their release. The audit reconstructs each API’s
`composer.json` from its installed entry and compares the length and SHA-256
with every retained browser request for that manifest. This binds both
component IDs to the shipped files. Adding a peer must leave
the primary package and its math dependency unchanged apart from
the feed location. The audit compares loader bodies across releases and
author routes after replacing only the generated class ID. It uses the
captured bytes to reconstruct every matching browser request and the
relocation digest. The entire reconstructed report must then match
the fresh report byte for byte, including all Node and browser results.

Use the [original and repaired package inputs](README.md#php-wasm-ownership-across-two-installed-packages)
and the pinned Chromium executable. Keep the `.primary.metadata` and
`.pair.metadata` files beside their JSON reports.

```sh
mkdir "$scratch/control" "$scratch/repair"
export LEAN_BRIDGE_ZEND_OWNER_ZIP="$REPAIRED_ZIP"
node scripts/reinstall-zend-owners.mjs --control "$ORIGINAL_PRODUCT" "$ENGINE_TARBALL" "$PHP_HEADERS" \
  "$EMSDK" "$scratch/control" "$ORIGINAL_RECEIPTS/artifact.zip"
node scripts/reinstall-zend-owners.mjs --repair "$REPAIRED_PRODUCT" "$ENGINE_TARBALL" "$PHP_HEADERS" \
  "$EMSDK" "$scratch/repair" 49092726266 151012691831
node scripts/collect-stock-zend-process-audit.mjs owners "$scratch" "$scratch/owners-audit.json.gz"
```

## PHP-Wasm bounds, defaults and specializations

Six application receipts matched byte for byte under the guarded Node and Chromium launchers. Both callers ran in all twelve execution modes before and after relocation on both author routes. The [direct Fin control](zend-direct-fin-control.json) and [repaired installs](zend-direct-fin-installs.json) recheck four parameter and result positions. The [defaults control](zend-signature-defaults-control.json), [repaired defaults](zend-signature-defaults-installs.json), [dependent bounds](zend-signature-dependent-installs.json) and [specializations](zend-signature-specializations-installs.json) recheck ten signature positions. The latter two suites have no separate control in this batch.

Run these commands from the earlier checkout with `mode=--control`, then from the repaired checkout with `mode=--repair`. Use the pinned browser and PHP-Wasm runtime from the [package audit](README.md). Run only `defaults` in the earlier checkout; repeat the second command with `dependent` and `specializations` in the repaired checkout. Use a new output file each time.

```sh
node "$verifier/scripts/reinstall-zend-direct-fin.mjs" "$mode" "$PWD" "$PHP_WASM_0_1_0_TARBALL" "$finOutput"
node "$verifier/scripts/reinstall-zend-signatures.mjs" "$mode" "$PWD" "$suite" "$PHP_WASM_0_1_0_TARBALL" "$signatureOutput"
```

## PHP proof arguments

The [earlier control](php-proof-control.json) and [repaired installs](php-proof-installs.json) matched byte for byte. This rechecks eight positions across native PHP and PHP-Wasm. Each author route ran the public program and its boundary checks before and after relocation. Native PHP exercised weak and strict callers. PHP-Wasm ran both callers in all twelve execution modes at both locations.

Use the pinned Composer image, browser and PHP-Wasm runtime from the package audit. From the earlier checkout, run `node "$verifier/scripts/reinstall-php-proofs.mjs" --control "$PWD" "$PHP_WASM_0_1_0_TARBALL" "$output" "$historicalUploads"`. From the repaired checkout, run `node "$verifier/scripts/reinstall-php-proofs.mjs" --repair "$PWD" "$PHP_WASM_0_1_0_TARBALL" "$output" 49210264902 151388100131` with a new output file.

## PHP-Wasm Prices

With the price checker from `1e5d2dc`, the [original installs](zend-prices-install-control.json), [repaired producer](zend-prices-producer.json) and [repaired installs](zend-prices-installs.json) reproduced byte for byte. The stock checker reverified all 16 existing positions. Both the application and its field client passed in Node and Chromium with embedded and Composer loading, at startup and on demand. Across both products, both authors and both locations this gives 128 observations.

Use the [Prices replay commands](README.md) with Chromium SHA-256 `beb61b1a9964548e47c20b0aeb63020209dfcbbb5d038a082d7109a882266fcd` and Emscripten 3.1.68. Only the separate test observer is compiled. The verifier checks Node's terminal stderr and Chromium diagnostics through session shutdown. The observer, release archives and public clients still come from the authenticated inputs.

## PHP-Wasm iterator

All 64 relocated calls reproduced the [independent iterator receipt](php-wasm-iterator-installs.json) byte for byte. Both builds of both author routes ran the strict and weak PHP programs in Node and Chromium with both loaders and both startup modes. The original Node observer already checked stderr; the shared Chromium launcher now checks the entire session through shutdown. The 64 calls recheck two existing signature positions.

Repeat the [iterator replay](README.md#php-wasm-iterator-lifecycle) with the original `php-wasm@0.1.0` tarball and Chrome for Testing 151.0.7922.34. The complete receipt SHA-256 is `023523eaa4be7508ff501b7a87dd0f8cdb9d401d43ce02b321ead285910fdbf8`.

The installed program includes its five helper hashes in the report.
For the guarded replay, use an isolated export of verifier `0a41703`
with `scripts/lib/candidate-zend-worker-deploy.mjs` and
`tests/helpers/php-wasm-io-installed-browser.mjs` from the hosted
verifier `de5eaa295`. Those two files were reformatted after the upload.
The outer process guard stays at `0a41703`. The collector compares
the entire receipt, including the original helper hashes.

The [exact PHP audit](php-exact-process-audit.json) groups this replay
with the eleven bounds, signature, proof and Prices reports described
above. Place the twelve guarded outputs in a new directory using the
filenames in the audit's `reports` map. Run
`node scripts/collect-stock-zend-process-audit.mjs exact "$directory" "$scratch/php-exact.json"`.
Controls and build reports do not add positions. The comparison covers
36 PHP-Wasm and four native PHP positions.

## Managed specializations

The [guarded comparison](managed-specializations-process-audit.json) rechecks 18 existing Java, Kotlin and C# positions. The [ordinary control](managed-specializations-ordinary-source-control.json), [reviewed control](managed-specializations-reviewed-ir-control.json) and [repaired applications](managed-specializations.json) agree with the original reports except for the eight locally built C# deployment hashes. The audit retains each new hash. Archive identities, installed library hashes, original and boundary callers, outputs and relocation results matched.

Use the managed toolchains in the [package guide](README.md) and an empty scratch directory. Run from the verifier checkout:

```sh
for route in ordinary-source reviewed-ir; do
  node scripts/rehearse-portable-specializations.mjs "$historical" "$route" "$scratch/managed-specializations-$route-control.json" managed
done
node scripts/replay-candidate-native-specializations.mjs --repair "$repaired" 49044579584 150858754178 "$scratch/managed-specializations.json" managed
node scripts/collect-stock-managed-process-audit.mjs specializations "$scratch" "$scratch/audit.json"
```

## Nested Maven records and JVM workers

The [nested controls](nested-maven-stock-controls.json), [repaired nested installs](nested-maven-stock-installs.json) and [word-field probes](maven-subtype-fields.json) reproduced byte for byte under the guarded launcher. The nested suite accounts for 16 positions after excluding the four Fin fields already counted by the refinement suite. The separate `Packet.word` probes cover four more. Repeat the [nested Maven installations](README.md#nested-checked-records-in-java-and-kotlin) and the `--word-field` pass in the package audit.

The [JVM worker replay](managed-jvm-workers-process-audit.json) rechecks 40 existing Java and Kotlin positions. The [control](jvm-worker-install-controls.json) and [repair](jvm-worker-installs.json) match their original reports except for the verifier revisions. Both builds of each author route passed before and after relocation. The collector checks that each verifier revision contains the guarded launcher and the same worker delivery script.

Use JDK 22.0.2, Kotlin 2.2 and Maven 3.8.7 with the [worker dependencies](README.md#java-and-kotlin-host-workers) in `LEAN_BRIDGE_JVM_IO_M2_SEED`. From the verifier checkout:

```sh
node scripts/run-candidate-jvm-worker-delivery.mjs --controls "$repaired" "$scratch/jvm-worker-install-controls.json"
node scripts/run-candidate-jvm-worker-delivery.mjs --repair "$repaired" "$scratch/jvm-worker-installs.json" docs/evidence/package-repair-f3376a0/jvm-worker-builds.json
node scripts/collect-stock-managed-process-audit.mjs jvm-workers "$scratch" "$scratch/audit.json"
```

## .NET worker shutdown

The [guarded CLR deliveries](managed-clr-workers-process-audit.json)
recheck 20 positions against the [original](../candidate-226b7fe8/clr-worker-delivery.json)
and [repaired](clr-worker-delivery.json) releases. Both passes on both
author routes ran each load order, shutdown and delivery before and after
relocation. All 32 load-order calls finished with zero live native identities.
The [caller](../../../tests/fixtures/dotnet-host-workers/Installed.cs)
allows ten seconds for pending notifications to release their leases. The
audit preserves each starting count: nine original and three repaired calls
began with one live identity. The others began with zero. Apart from those
lines and the verifier revision, every application report field must match.

Use the [pinned .NET host](#managed-iterator-shutdown) and set `TMPDIR`
outside a checkout. From the clean verifier checkout run:

```sh
export GITHUB_SHA="$(git rev-parse HEAD)"
node scripts/run-candidate-clr-worker-delivery.mjs "$earlier" "$scratch/clr-workers-control.json"
node scripts/run-candidate-clr-worker-delivery.mjs --repair "$repaired" "$scratch/clr-workers-repair.json"
node scripts/collect-stock-managed-process-audit.mjs clr-workers "$scratch" "$scratch/clr-audit.json"
```

## Perl checked callbacks

The [Fin and Subtype audit](portable-perl-checked-process-audit.json)
checks ten positions against the [original](perl-checked-control.json)
and [repaired](perl-checked-installs.json) reports. Each of the eight
suite, route and release combinations ran on four Perl builds with
both prebuilt and locally compiled XS. All 64 installations reproduced
the cold and relocated outcomes, loaded providers, resolver traces and
package files without terminal diagnostics.

The comparison retains five local installer digests per installation:
two `.packlist` files, two CPAN `.meta` installation records and
`perllocal.pod`. Their paths and byte counts must match. In sorted path
order the verifier applies these hashes to the authenticated inventory,
recomputes its digest, and validates the entire report again.

Follow the [checked callback instructions](README.md#perl-checked-callbacks-bounded-fields-and-positive-results).
Keep the files named `$suite-$route-$stage-stock.json`, for example
`fin-ordinary-control-stock.json` and `subtype-reviewed-repair-stock.json`.
Run `node scripts/collect-stock-portable-process-audit.mjs perl-checked "$scratch" "$scratch/checked-audit.json"`.

## Perl owned records

The [ownership audit](portable-perl-owned-process-audit.json) checks
32 original and 32 repaired installs. Each application ran before and
after relocation. These cover 20 positions. The four resource parameters
and results already covered by the corpus are counted only there.

Follow the [owned-record installation steps](README.md#installing-the-cpan-packages).
For each release, use a separate directory for the staged input and ABI
runs. Save the two matrix outputs as `owned-control.json` and
`owned-repair.json` in the same scratch directory. The collector retains
the digest of each private CPAN install directory and checks every other
field against the original report, including XS traces and caller results.

```sh
node scripts/collect-stock-portable-process-audit.mjs perl-owned "$scratch" "$scratch/owned-audit.json"
```

## Recursive Perl callbacks

The [recursive callback audit](portable-perl-recursive-process-audit.json)
checks 16 installs per release. Both author routes ran on four Perl builds
in both XS modes. Every caller ran again after relocation. The 12 positions
cover recursive parameters and results, both recursive callback directions
and both alias callback directions for each route.

Follow the [recursive CPAN instructions](README.md#recursive-callbacks-in-perl)
with separate handoffs and result directories. Save the two installer
reports as `recursive-control.json` and `recursive-repair.json`. As with
owned records, only the digest of each private installation directory
is stored separately. The collector checks both complete reports:

```sh
node scripts/collect-stock-portable-process-audit.mjs perl-recursive "$scratch" "$scratch/recursive-perl-audit.json"
```

## Perl host-object fields

The [Gauge and Inspector audit](portable-perl-pair-process-audit.json)
covers both author routes on the original and repaired releases. Each
report has eight installs: four interpreters times two XS modes. The
seven recorded metadata digests per install belong to three distributions
and a shared `perllocal.pod`. The comparison still checks the path,
size and loaded providers, including the single shared runtime and both
import orders after relocation.

Use the [host-record instructions](README.md#perl-application-owned-host-record-fields)
for each release. Save the four installer outputs under
`pair-<route>-<stage>-stock.json`, with routes `ordinary-source` and
`reviewed-ir` and stages `control` and `repair`. Then run:

```sh
node scripts/collect-stock-portable-process-audit.mjs perl-pair "$scratch" "$scratch/pair-audit.json"
```

## Perl synchronous iterators

The [Dials audit](portable-perl-cursor-process-audit.json) checks
both releases across 32 fresh installations. It reconstructs the five
CPAN metadata digests for each install and verifies the remaining
inventory, XS mode, loaded providers and relocated application results.

Follow the [iterator instructions](README.md#perl-synchronous-iterator-signatures).
Use `cursor-<route>-<stage>-stock.json` for the four installer outputs
(`ordinary-source` and `reviewed-ir`, each with `control` and `repair`).

```sh
node scripts/collect-stock-portable-process-audit.mjs perl-cursor "$scratch" "$scratch/cursor-audit.json"
```

## Perl proof erasure

The [proof audit](portable-perl-proof-process-audit.json) compares the
original and repaired CPAN installation reports on both author routes.
Each release exercises four interpreter builds in both XS modes. The
four installed positions concern parameters and signatures. Compiler
refusals do not count as successful calls.

Use the four Perl prefixes and pinned native replay image from the
[direct Fin setup](README.md#perl-direct-fin-arguments-and-results).
In `$AUTH`, save the
[original acceptance](../candidate-226b7fe8/perl-proof-four-abi.json)
as `acceptance.json`, plus GitHub artifact 16147964953 and its API
metadata as `artifact.zip` and `artifact.json`. Use fresh result paths.

```sh
node scripts/reinstall-perl-proofs.mjs --control "$EARLIER_PRODUCT" "$PERL_PREFIXES" \
  "$scratch/perl-proof-control.json" "$AUTH"
node scripts/reinstall-perl-proofs.mjs --repair "$PRODUCT" "$PERL_PREFIXES" \
  "$scratch/perl-proof-installs.json" 49214080398 151400316632
node scripts/collect-stock-portable-process-audit.mjs perl-proof "$scratch" "$scratch/proof-audit.json"
```

## Perl bounded arguments and results

The [direct Fin audit](portable-perl-direct-fin-process-audit.json)
checks the scalar and wide-boundary callers on both author routes.
For each release, the four Perl builds run in both XS modes before
and after relocation. The 32 independent installations cover four
positions. The audit recomputes the stock client digest from the fresh
prefix hashes and compares the complete report to the retained release.

Use the [direct Fin setup](README.md#perl-direct-fin-arguments-and-results)
with these output names:

```sh
node scripts/reinstall-perl-direct-fin.mjs --control "$EARLIER_PRODUCT" "$PERL_PREFIXES" "$scratch/perl-direct-fin-control.json"
node scripts/reinstall-perl-direct-fin.mjs --repair "$PRODUCT" "$PERL_PREFIXES" "$scratch/perl-direct-fin-installs.json"
node scripts/collect-stock-portable-process-audit.mjs perl-direct-fin "$scratch" "$scratch/direct-fin-audit.json"
```

## Perl bounded callback replies

The [callback Fin audit](portable-perl-fin-process-audit.json) checks
two positions across the [original and repaired releases](README.md#optional-bounded-callback-replies-in-perl).
The same checkout supplies the installer for both runs. Each run takes
its packages from its own verified upload. Each of the 16 independent
installs per release checks valid replies, rejection and recovery before
and after relocation.

```sh
node scripts/check-successor-perl-fin-upload.mjs "$scratch/producer-control.json" \
  --install "$PRODUCT" "$PERL_PREFIXES" "$scratch/perl-fin-stock-install-control.json"
node scripts/check-successor-perl-fin-upload.mjs "$scratch/producer-repair.json" --repair 49081983578 150978851552 \
  --install "$PRODUCT" "$PERL_PREFIXES" "$scratch/perl-fin-stock-installs.json"
node scripts/collect-stock-portable-process-audit.mjs perl-fin "$scratch" "$scratch/fin-audit.json"
```

## Perl defaults, dependent bounds and specializations

The [signature audit](portable-perl-signatures-process-audit.json)
compares 12 reports: three suites, two author routes and two releases.
Each report covers four Perl builds and both XS modes. The 96 installs
check [ten signature positions](README.md#optional-dependent-and-specialized-perl-signatures).
The audit accepts fresh private prefix hashes but requires the same
interpreter, runtime, package resolution and public observations.

```sh
for suite in defaults dependent specializations; do
  for route in ordinary-source reviewed-ir; do
    name="$scratch/perl-signatures-stock-$suite-${route%%-*}"
    node scripts/reinstall-stock-perl-signatures.mjs "$EARLIER_PRODUCT" "$PERL_PREFIXES" "$suite" "$route" "$name-control.json"
    node scripts/reinstall-stock-perl-signatures.mjs --repair "$PRODUCT" "$PERL_PREFIXES" "$suite" "$route" "$name-repair.json"
  done
done
node scripts/collect-stock-portable-process-audit.mjs perl-signatures "$scratch" "$scratch/signatures-audit.json"
```

## Perl direct Subtype

The [direct Subtype audit](portable-perl-direct-subtype-process-audit.json)
checks two parameter positions with 32 installations. Both original and
repaired packages ran on all four Perl builds in both XS modes. The same
five installer digests vary independently for each installation.

Follow the [direct Subtype recipe](README.md#perl-direct-subtype-parameters).
Save each report as `direct-subtype-$route-$stage-stock.json` using
`ordinary-source` or `reviewed-ir` and `control` or `repair`. Run
`node scripts/collect-stock-portable-process-audit.mjs perl-direct-subtype "$scratch" "$scratch/subtype-audit.json"`.

## Perl recursive Envelope fields

The [Envelope audit](portable-perl-envelope-process-audit.json) checks
both field positions across 32 installs. Both routes ran on the original
and repaired packages, on four Perl builds in both XS modes. Only the
five installation-specific metadata digests may vary. The loaded libraries,
providers, callers and relocation results must still match.

Follow the [Envelope recipe](README.md#perl-recursive-envelope-fields).
Save each report as `envelope-$route-$stage-stock.json` using
`ordinary-source` or `reviewed-ir` and `control` or `repair`. Run
`node scripts/collect-stock-portable-process-audit.mjs perl-envelope "$scratch" "$scratch/envelope-audit.json"`.

## Perl Tariff callbacks and resources

The [guarded Tariff replay](portable-perl-tariff-process-audit.json) rechecks 24 positions using 16 independent installs: both authors, four Perl ABIs and two XS modes. All application observations, relocations, runtime and component install receipts and XS traces agree with the [original comparison](perl-tariff.json). Only the installation directory hashes differ. The verifier checks both hosted builds against each independent install.

The compiler environment matters. A separate compatibility-host run matched the prebuilt mode but produced different local XS build traces. It was not used. Reproduce the accepted run with the [Tariff commands](README.md#installing-the-cpan-packages) and `LEAN_BRIDGE_TARIFF_REPLAY_IMAGE=sha256:a6f988fdb1c1e546579f3a8166b7cb5c664c7c1e67f43b82fe888d427ad3d3c6`. Collect the full report with `node scripts/collect-stock-portable-process-audit.mjs perl-tariff "$scratch" "$scratch/audit.json"`.

## Perl callables, collections and structured callables

The [CPAN replay](portable-cpan-corpus-process-audit.json) checks 48 independent installs across three suites, both author routes, four Perl configurations and both XS modes. It confirms the same 260 positions as the [hosted comparison](cpan-corpus-hosted.json). The [four earlier installs](cpan-install-controls.json) serve as controls and add no positions. The audit records local installation directory hashes separately and compares the package identities, host configurations, delivery modes and public results.

Follow the [CPAN installation instructions](README.md#installing-the-cpan-packages). Keep the replayed `cpan-install-controls.json` and assembled `cpan-corpus-hosted.json` together in the scratch directory. Run `node scripts/collect-stock-portable-process-audit.mjs cpan-corpus "$scratch" "$scratch/audit.json"` to compare both reports.

## Installed Perl packets

The [guarded packet audit](perl-packet-process-audit.json) covers 96 installations: compounds, aliases and variants on both releases, both author routes, four Perl ABIs and two XS delivery modes. Each application ran before and after relocation. The collector reconstructed all twelve full reports from the original releases and the new installation-directory digests, including the trial hashes. The public calls, boundaries, XS identities and relocation results matched. This rechecks existing cases, without adding inventory credit.

Use the packet replay and guard at `2016c298bf638ca1a980235b2396ebbc79e9421c`. Run `node scripts/replay-stock-perl-packets.mjs "$historical" "$perl" "$scratch/packets-control" --control` and `node scripts/replay-stock-perl-packets.mjs "$repaired" "$perl" "$scratch/packets-repair" --repair`. Run `node scripts/collect-stock-perl-packet-process-audit.mjs "$scratch" "$scratch/audit.json"` to check the unabridged fresh files. The offline test reconstructs every recorded trial from the compact receipt.

## Completed Perl worker-pair tranche

The [Perl worker process audit](perl-worker-process-audit.json), SHA-256 `ab053bf97f0edd3a86d8615796099ea2cdbb0c53edc606105706591fa46a1976`, retains all 32 fresh application installations: both products, both author routes, four Perl ABIs and prebuilt-only/generated-XS delivery. The unchanged public, pair and error-policy programs pass both module load orders before and after relocation. Every actual public/probe interpreter invocation uses the terminal stderr guard. The record preserves the exact guard, worker and transport source bytes at `1a3e755`; it does not claim that the shared transport's separate verifier-progress channel has already completed the wider audit.

All public results, modules, archive resolution, XS traces, interpreter identities and other recorded contract fields agree with the accepted originals. Each installation independently snapshots its complete directory and requires that snapshot to remain unchanged after application execution and relocation. A fresh directory snapshot is not a release-archive identity: the historical receipt retained only its digest, not its file index, so byte-for-byte equivalence to that old temporary directory is not claimed.

Two additional independent installations of the same original archive set retain all 123 installed file records and the verbatim installer metadata. Their payload files agree exactly. Fifteen metadata files differ: seven `.packlist` files contain their checked installation prefix, six `install.json` files differ only in JSON key order, Future's `install.json` records a different actually installed module from the same unchanged `provides` map, and `perllocal.pod` records installation paths/times. The pinned cpanm `save_meta` implementation records the requested dependency module as `target`; it does not change the installed distribution. The comparator checks those exact fields and validates selected module/native-XS hashes against the actual stock observations. It rejects changed JSON values, unknown targets, missing packlist entries, changed module/version/POD content, modified payloads and unclassified metadata differences. These two captures explain real installer nondeterminism; they are not substituted file indexes for the other 32 runs.

Reproduce each run with the existing `reinstall-cpan-worker-application.mjs` command, keeping original and repaired outputs separate as `perl-worker-<control-or-repair>-<configuration>-<mode>-<route>.json`. Repeat the original `5.36.3-threaded prebuilt-only ordinary` application twice with `--inventory`, naming those outputs `perl-inventory-repeat-1.json` and `perl-inventory-repeat-2.json`. Capture occurs before the physical move; the worker still requires the final relocated directory to match it. Collect with `node scripts/collect-stock-cpan-worker-process-audit.mjs <directory> <new-audit.json>`. No Lean/shared-runtime compilation and no additional installed-case credit are involved.

## Release checks

Run `node --test tests/workflow-trigger-policy.test.mjs` to check the
workflow inventory. The policy distinguishes 187 tag-only producers
from 130 dispatchable workflows. Of the latter, 112 have distinct
weekly sweep slots. A producer gated by an exact tag and commit does
not add a scheduled run.

For release sign-off, check the Core quality contract and the Downstream
consumer contract on the same commit. Check the downstream summary for
both live consumer results and the retained package counts.

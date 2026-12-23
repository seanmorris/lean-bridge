# Check installed packages

The December 22 review checks the exact TypeScript clients and worker template.
Their [style pins](../../../config/installed-release-style.v1.json) apply only to
those bytes. `npm run lint` requires the four `if (false)` branches that keep
invalid calls out of the running programs. TypeScript still checks those calls.
When changing an example, rerun its installed checks before replacing its evidence.

Start with [intervals.mjs](intervals.mjs): the user edits the form, but the calculation still uses the endpoints they checked. Each example imports the public package and its `/checked` entry. Run the JavaScript clients first to see what happens without a type checker. Then compare [intervals.mts](intervals.mts) to see which mistakes TypeScript can catch before the program runs.

| Client | What to look for |
| --- | --- |
| [Intervals](intervals.mjs) | A bad endpoint reports its row and column. A copied token or one from a second module instance cannot authorize a call. |
| [Borrow](borrow.mjs) | A retained ticket survives a transfer. A borrowed view expires with its owner. |
| [Transfer](transfer.mjs) | A rejected input leaves the ticket usable. A successful transfer consumes it once. |
| [Callback](callbacksubtypes.mjs) | Checking a callback does not run it. A bad reply fails at call time, and the next valid call succeeds. |

## Check the recorded results offline

To compare the saved results across all 17 profiles, run these tests
from the repository root:

```sh
node --test --test-concurrency=1 \
  integrations/guarantees/consumers/installed-inventory.test.mjs \
  integrations/guarantees/consumers/rejection-inventory.test.mjs \
  integrations/guarantees/consumers/installed-rejections.test.mjs
```

The [cross-profile check](installed-rejections.test.mjs) pairs the ordinary
and reviewed examples and checks their recorded calls against the installed
clients. It uses receipt hashes where available. The original WIT interval
client recorded archive and consumer hashes instead. The tests also change
copies of results in memory to make sure missing checks, renamed arguments,
and incorrect ticket identities are caught.

The Consumer Matrix documentation job runs these tests along with the
collector and source checks, even if the documentation check fails.
This checks the records, not a new build. To reproduce a result, use its
language section below. The examples differ by language. For instance,
the C++ compiler can reject an attempt to copy a token, while PHP checks
arguments when the program runs.

### Inventory the installed examples

The [December 22 local review](reviews/2026-12-22/README.md) includes the
11 family reports, nine profile reports, and a command to replay the
recorded observations. It explains why the earlier Maven packages passed
the client tests but failed the source check.

Run `node integrations/guarantees/consumers/inventory.mjs` to see the results
for intervals, callback checks, borrowing, and transfers. Each example has
an ordinary and a reviewed package. The eleven generator families cover 17
profiles. The report lists the five npm profiles, both PHP transports, and
both JVM languages separately so that a missing result stays visible.

The npm checks compare the saved results with the JavaScript, TypeScript,
and browser examples in your checkout. For each browser, the inventory
checks how many effects React canceled and cleaned up. It also checks
the generated worker source, the two Wasm modules it loaded, and whether
the worker refused a checked input or ticket from the page. These checks
read the results of the browser runs. They don't start a browser.

By default, the command reads the saved client reports next to the script.
Use `--reports directory` to read fresh reports with the same filenames.
To check the actual files offline, add `--handoffs handoffs.json`. Map
each `target/route/example` to the directory containing its package-set
receipt, sidecar, and archives. Paths are relative to the map file:

```json
{
  "npm/ordinary/intervals": "npm/ordinary/intervals/handoff",
  "maven/reviewed/borrow": "maven/reviewed/borrow/release"
}
```

This excerpt covers two of the 96 handoffs. The command reports every
missing handoff or disagreement in `issues` and exits unsuccessfully if
there are any. Without the map, `checked` is null. Older Perl and WIT
results under `archiveOnly` identify the archives but omit the original
receipt digest. Only the built-in historical replay accepts those results.
When you supply `--reports`, the Perl and WIT clients must include both
`receiptSha256` and `bindingIrSha256`. A match does not show that all
packages came from one revision or that a second build reproduced them.

If you have the Lean projects, compare them with the receipts, too:

```sh
node integrations/guarantees/consumers/inventory.mjs --handoffs handoffs.json --projects projects.json
```

Use the same keys in both maps. In `projects.json`, point each key at the
Lean project directory, relative to the map. For example, the value for
`maven/reviewed/borrow` could be `maven/reviewed/borrow/project`. Use the
inputs from the build, including export settings, license files, and the
reviewed interface, if any. The command reads the files without compiling
them and checks that the project names the requested export target.
It reports a missing or changed project for every affected client
and still checks the archives. A full run matches 96 projects. The review
index records the count in `sourceProjectsMatched`, or `null` if you
omitted `--projects`.

To check that the inventory catches damaged or outdated inputs, run:

```sh
node integrations/guarantees/consumers/inventory.mjs --handoffs handoffs.json --controls
```

For each matched package set, the command verifies a private copy, removes
its receipt, tests a stale binding identity, and changes one byte in each
archive in turn. For the older reports without binding identities, it tests
a stale archive hash instead. The originals stay untouched. Allow room for
one package set in the system temporary directory. Look under
`checked.controls` for the completed checks and `issues` for failures.

### Collect the results of an installed run

Run one target at a time. Use the language sections below to set up each
compiler and its offline dependencies. Each target needs both routes for
`intervals`, `callbacksubtypes`, `borrow`, and `transfer`. For example, to
check Java and Kotlin against the same eight Maven packages:

```sh
clients=integrations/guarantees/consumers
mkdir -p build/observed
node "$clients/collect.mjs" maven build/maven-packages build/observed/maven
```

Here `build/maven-packages/ordinary/borrow/release` contains the borrowing
example's package receipt and archives. The other seven releases follow the
same layout. The last directory must be new. The command runs one client
per case, saves the successful observations, and lists failures in
`checks.json`. A failed call doesn't prevent the remaining clients from
running. Any failure gives a nonzero exit code.

Repeat with `c`, `cpp`, `cargo`, `cpan`, `nuget`, `php-native`, `php-wasm`,
`pypi`, `rubygems`, and `wit-wasi`. Put each target's reports in a directory
named for that target. For npm, use `build/observed/npm` as the client
directory for the [Node, TypeScript, and browser runs](#reproduce-the-checks).
The inventory reads those five reports separately.

After collecting the results, check them against the same archives you
installed. Use the [handoff map](#inventory-the-installed-examples) above:

```sh
node "$clients/inventory.mjs" --collected build/observed \
  --handoffs handoffs.json --controls --output build/installed-review
```

Keep each target's `checks.json` alongside its results. With both
`--collected` and `--handoffs`, the inventory checks those summaries
against the individual observations and the archives. A missing summary,
a reported failure, or a mismatch stops the review files from being written.
The npm clients use their five individual reports instead of a summary.

If all cases and controls pass, the new output directory contains one
report per family and one per profile for the five npm clients, both PHP
transports, and both JVM languages. `index.json` lists all 20 files and
their SHA-256 hashes. It is written last. A missing index means the set is
incomplete. You can also omit `--collected` to replay the repository's
historical reports. The index distinguishes these two sources. Neither
mode establishes that the packages came from two independent builds.

The local review found a difference between testing an installed package
and reproducing it. Java and Kotlin ran the `borrow` and `transfer` examples
from both authoring routes. In each of the four JARs, the export settings
in `META-INF/lean-bridge/licenses/source-notices.json` name `php-native`.
The source hashes in their receipts match the PHP projects. Comparing
hashes alone would miss the wrong target.

We kept the original results and [built all four packages again](#check-ticket-ownership)
with the Maven settings. Each new receipt matches its Maven project,
and both clients passed on each new JAR. These local builds check the
examples. They do not replace the two independent builds for release.

## Reproduce the checks

From the repository root, use Node 22, npm, a configured component build backend, and the prepared JavaScript runtime containing `main.mjs` and `main.wasm`. Choose a new output directory. The build creates four ordinary packages from export settings and four from reviewed interfaces.

```sh
export LEAN_BRIDGE_RUNTIME_ROOT="$PWD/build/gallery/runtime"
clients=integrations/guarantees/consumers
out=build/npm-consumers
node "$clients/build.mjs" "$out"
node "$clients/install.mjs" "$out" "$LEAN_BRIDGE_RUNTIME_ROOT"
node "$clients/node.mjs" "$out"
```

The installer verifies the receipts, installs offline with lifecycle scripts disabled, moves each client, and compares installed files with the handoff. The last command checks all eight clients and writes `node-javascript.json` only if they all pass.

### Install the archives from a release check

If you already have the eight release directories, use `--prepared` to
test those exact archives without rebuilding them. For example, the first
pair of archives and its receipts belong in
`$gates/ordinary/intervals/release/packages/npm/`. Use the same layout for
`callbacksubtypes`, `borrow`, and `transfer`, then repeat under `reviewed/`.

```sh
clients=integrations/guarantees/consumers
gates=/path/to/release-checks
out=build/prepared-npm-consumers
node "$clients/install.mjs" "$out" --prepared "$gates"
node "$clients/node.mjs" "$out"
```

Choose an output directory that doesn't exist yet. The installer copies
only the archives and receipts, checks both installed packages against
them, and reports all failed installations together. It writes `install.json`
only when all eight pass. These checks establish what was installed.
You still need the two independent build reports to show reproducibility.

### Check two clean builds before installing

Run this from a clean bridge checkout with Git, the prepared shared
runtime, and an explicit `nix` or `docker` backend. Choose two new output
directories. Keep the system temporary directory outside the checkout:
the ownership compiler won't stage inputs under the engine or project.
This can take much longer than checking saved archives.

```sh
export LEAN_BRIDGE_RUNTIME_ROOT="$PWD/build/gallery/runtime"
export LEAN_BRIDGE_BUILD_BACKEND=nix
clients=integrations/guarantees/consumers
gates=build/npm-release-checks
out=build/npm-verified-clients
node "$clients/build.mjs" "$gates" npm --reproduce
node "$clients/check-npm-gates.mjs" "$gates"
node "$clients/install.mjs" "$out" --from-gates "$gates"
node "$clients/node.mjs" "$out"
node "$clients/check-offline.mjs" "$out"
node "$clients/check-walkthrough.mjs" "$out"
```

Each example’s generated source stays in `$gates/inputs/`. The temporary
Git commit identifies its files, the bridge commit, the target, the
authoring route, and the example. The release gate builds from two
separate checkouts of that commit. It compares the outputs and records
the result under each example’s `evidence/reproducibility.json`. The
release candidates include the source license. No registry receives a
package.

Use `--from-gates` on the same bridge revision. It checks the release
manifest, both builds, and the saved inputs before installing the exact
archives. The installer checks each copy against the authorized file list
and records the bridge revision, candidate ID, and report digest in
`install.json`. Use `--prepared` only when you have archives and receipts without
the build evidence. Neither option establishes who made the files.

The [gate checks](check-npm-gates.mjs) compare each candidate’s receipt
with the Lean project files and both builds with the local engine identity.
They change the expected revision, a source file, the authorization, and
an archive one at a time. They also check what happens if the build report
names another engine or the project changes after compilation. Rewriting
the dry-run records must not make the old package pass. These checks use
private copies of the interval and borrowing examples.

After the [TypeScript checks](#check-typescript-and-editor-help) and
[browser checks](#run-the-npm-packages-in-a-browser), compare the five
client reports with the eight candidates:

```sh
node "$clients/inventory-npm.mjs" "$out" "$gates"
```

The command checks 40 combinations: four examples, two ways to pick the
exports, and five clients. It reports missing results and disagreements
together and exits unsuccessfully if any check fails. It only covers npm.
Use the [full inventory](#inventory-the-installed-examples) for all 17
profiles.

### Match all 17 clients to two builds of each package

Use this check when you want to know whether the packages you tested
are the ones you built twice. Start from one clean Git commit. Keep the
build reports, input projects, and release directories together. Each
target gets its own directory under `build/gates`. Use a new directory
for each run, and keep the system temporary directory outside the checkout.

For example, to check Java and Kotlin against the same Maven packages,
set up the [JVM tools](#check-intervals-in-java-and-kotlin) and run:

```sh
export LEAN_BRIDGE_BUILD_BACKEND=docker
clients=integrations/guarantees/consumers
mkdir -p build/gates build/observed
node "$clients/build.mjs" build/gates/maven maven --reproduce
node "$clients/collect.mjs" maven build/gates/maven build/observed/maven --from-gates
```

With Docker, the script stages the packaged CLI in the target’s
`engine/package` directory. It compares the engine identity with that
of the checkout before building. Docker doesn’t need the checkout’s
Git history. You can also use `nix` for the build backend.

The `build.mjs` script
builds each example twice from separate checkouts. It does this
for both ordinary exports and reviewed interfaces. The collector checks
the build records before running the client. If one pair fails, the
collector skips that package, records the failure, and tries the rest.
For Maven, eight build pairs serve sixteen client checks.

Repeat with `c`, `cpp`, `cargo`, `cpan`, `nuget`, `php-native`, `php-wasm`,
`pypi`, `rubygems`, and `wit-wasi`, using each target's tools and directory
name in place of `maven`. For npm, follow the [npm build and installation
steps](#check-two-clean-builds-before-installing) with `gates=build/gates/npm`
and `out=build/observed/npm`. Include the TypeScript and browser runs.

Then run the following command from the same commit. It finds the packages
and their source projects under `build/gates` without a separate path map.

```sh
node "$clients/inventory.mjs" --collected build/observed \
  --from-gates build/gates --controls --output build/two-build-review
```

The inventory checks the build records again and compares them with
the installed results. A complete review has 96 distinct build reports,
136 client results, and 20 files listed in `index.json`. Look for
`scope: "two-build-replay"`, the bridge revision, and
`twoBuildReportsMatched: 96`. Each observation names its release candidate
and the hash of its build report. The inventory checks consistency with
those records. It does not run the builds again or authenticate the publisher.

### Build the example packages on GitHub Actions

The manual [reproducibility workflow](../../../.github/workflows/reproducible-release.yml)
can build the packages for the review above. Use a workflow branch that
contains the manual inputs. Pick one candidate commit for the whole review.
Start with one target to check the environment:

```sh
workflow_branch=$(git branch --show-current)
revision=$(git rev-parse HEAD)
gh workflow run reproducible-release.yml --ref "$workflow_branch" \
  -f example_targets=cpp -f example_revision="$revision"
```

You can also request a comma-separated list, such as `cpp,cargo`, or
`all` for all 12 targets. The workflow runs up to three targets at once.
If you leave both inputs blank, it runs the usual release authorization
check instead. Pull requests never start the example builds.

The npm job prepares the shared JavaScript runtime. The PHP-Wasm job
prepares a different runtime and the configured PHP headers. It gives
both builds the same compiler inputs and records their identity in each
build report. Neither step runs for native packages.

For each successful target, download the archive within seven days.
From the candidate checkout, compare its SHA-256 with the build log
and extract it into a new directory on Linux:

```sh
archive="examples-cpp-$revision.tar.gz"
sha256sum "$archive"
mkdir -p build/gates build/observed
mkdir build/gates/cpp
tar -xpf "$archive" -C build/gates/cpp --strip-components=1
node integrations/guarantees/consumers/collect.mjs cpp \
  build/gates/cpp build/observed/cpp --from-gates
```

The archive stores identical copies of `libleanshared.so` as hard links
after comparison. Keep the extracted files read-only. The inventory runs
its rejection checks on private copies. If a build fails, inspect the
uploaded failure reports and the job log. Keep results for the other
targets only if the revision stays the same.

This workflow builds packages. It does not run the installed clients,
authorize publication, or publish anything. Finish the client checks
and the full inventory above before drawing conclusions about the release.

## Measure checks and cleanup

The [installed-package benchmark](benchmark/README.md) compares an ordinary
call, a separate input check followed by a call, and reuse of a saved
interval. It measures setup, successful calls, and rejections separately.
The ticket and callback examples also check for duplicate calls and leaks.

## Check TypeScript and editor help

Use the installation directory printed by `demos/package-bundle.mjs --specialize` as “Bundling in …”. Its `node_modules` directory must contain the gallery packages that match the checked-in demos.

```sh
gallery=/path/to/installed/gallery
node "$clients/typescript.mjs" "$out" "$gallery"
```

This checks and runs each client with both NodeNext and Bundler resolution. The compiler checks library declarations without ambient Node types. An unused `@ts-expect-error` fails the run. The language service checks the interval’s argument name and theorem links, then checks hover text and parameter names for every gallery function. The gallery check reads declarations only. It doesn’t execute the demos or require the older packages to have the new tooltips.

The output is `node-typescript.json`. It includes the JavaScript results, the TypeScript client hashes, and the gallery declaration hashes.

To replay the [interval walkthrough](../../../docs/concepts/auditable-claims.md#try-both-calls) on both installations, run:

```sh
node "$clients/check-walkthrough.mjs" "$out"
```

This runs the JavaScript from the guide, reads the tooltip from TypeScript,
and checks the CLI output with and without the package receipt. The printed
digest in the guide comes from the ordinary benchmark package. The replay
uses each installation’s own receipt.

To check all eight installations without running their code:

```sh
node "$clients/check-offline.mjs" "$out"
```

The [offline check](check-offline.mjs) compares an installed function with
the same function read from its archives. A missing receipt, a change to
either installed package, or a stale binding or runtime identity must fail.
It changes only temporary copies and recalculates the receipt checksum for
the stale profiles so a checksum failure can’t mask a missing profile check.

## Audit rejected npm calls

Run the Node and TypeScript examples above, followed by all three
[browser clients](#run-the-npm-packages-in-a-browser), in the same output
directory. Then run:

```sh
node "$clients/typescript-rejections.mjs" "$out"
node "$clients/npm-rejections.mjs" "$out"
```

The [TypeScript audit](typescript-rejections.mjs) removes the example
clients’ `@ts-expect-error` comments in memory. It checks the location and
reason for each error. For example, when both endpoints use `number`
instead of `bigint`, the compiler must flag both fields. A missing import
doesn’t count. The [diagnostics](typescript-rejections-evidence.json)
cover both resolution modes in Node and the Bundler mode in a worker.

Well-typed values can still break a rule. The compiler accepts
`{ lo: 10n, hi: 3n }`, but the installed package rejects the reversed
interval at runtime. The [runtime audit](npm-rejections.mjs) reruns the
Node clients and compares the three browser reports with the expected
errors, cleanup counts, and worker behavior. The [observations](npm-rejections-evidence.json)
show the result for each package, route, and environment.

## Check native PHP named arguments

From the repository root, build a fresh native package and run the client:

```sh
lean-bridge build --project tests/fixtures/onboarding/small --target php-native --output build/php-names
node integrations/guarantees/consumers/php-names.mjs build/php-names
```

The runner verifies the receipt, installs the archive and Brick Math offline
with Composer, and checks that the installed API matches the archive. Set
`LEAN_BRIDGE_PHP` to select a PHP CLI with FFI. The [client](php-names.php)
checks the PHPDoc and signature, calls by name, and retries after each invalid
input. The [results](php-names-evidence.json) cover the ordinary native package
in both typing modes, not the reviewed extension or PHP-Wasm.

## Check intervals with native PHP

Build the native Composer packages in a new directory, then run the two
interval clients separately:

```sh
node integrations/guarantees/consumers/build.mjs build/php-inputs php-native
node integrations/guarantees/consumers/php-names.mjs build/php-inputs/ordinary/intervals/release ordinary
node integrations/guarantees/consumers/php-names.mjs build/php-inputs/reviewed/intervals/release reviewed
```

Both use PHP FFI. The [client](php-intervals.php) checks that PHPDoc separates
the three constructor guarantees from the width calculation. It also checks
ordinary calls, checked inputs, changes to the original array, rejected values,
and recovery. The [results](php-intervals-evidence.json) identify both archives,
their receipts, and the weak and strict callers.

The reviewed input selects the same four theorems as npm. The native build
records `Intervals.lean` where npm records `root/Intervals.lean`. The path is
part of the evidence hash, so the build script keeps distinct native pins.
If a pin changes, compare the statement, assumptions, toolchain, and source
locations before accepting the change.

## Check callbacks with native PHP

The same `build.mjs build/php-inputs php-native` run builds two more archives:

```sh
node integrations/guarantees/consumers/php-names.mjs build/php-inputs/ordinary/callbacksubtypes/release ordinary callbacksubtypes
node integrations/guarantees/consumers/php-names.mjs build/php-inputs/reviewed/callbacksubtypes/release reviewed callbacksubtypes
```

The [client](php-callbacksubtypes.php) passes the callback by name: `callback`
in the ordinary API and `handler` in the reviewed one. It counts calls, checks
PHPDoc, rejects a missing or invalid fallback, distinguishes a rejected reply
from a thrown exception, and uses a returned function again after rejecting
a nested argument. The [recorded runs](php-callbacksubtypes-evidence.json)
identify the installed Composer archives and the weak and strict clients.
Each installation also runs the [original callback client](../../../tests/fixtures/callback-subtype-consumers/php-native.php)
to check that existing calls, exceptions, and cleanup still work.

## Check native PHP ownership

The native build also produces `borrow` and `transfer` packages. Install them
separately: they export the same PHP namespace with different lifetime rules.

```sh
for route in ordinary reviewed; do
  for example in borrow transfer; do
    node integrations/guarantees/consumers/php-names.mjs \
      "build/php-inputs/$route/$example/release" "$route" "$example"
  done
done
```

The [client](php-ownership.php) checks the parameter name and PHPDoc, then
tries an invalid transfer. It uses the original ticket again, transfers it,
and reads ticket 42 through a separately retained handle. Each installation
also runs the existing [borrow](../../../tests/fixtures/structured-types/owned-installed-php-borrows.php)
or [transfer](../../../tests/fixtures/structured-types/owned-installed-php-transfers.php)
client in weak and strict mode. The [borrow results](php-borrow-evidence.json)
and [transfer results](php-transfer-evidence.json) record the archive, public API,
and exact caller for each run.

## Check the native Alpha extension

Use the PHP CLI, development headers, and Composer from the same build
environment. Start with an empty output directory.

```sh
node scripts/build-php-native-package.mjs \
  --manifest poc/lean-link-spike/bindings/php-native.package.json \
  --output "$out/alpha-native"
node integrations/guarantees/consumers/php-extension.mjs "$out/alpha-native"
```

The [runner](php-extension.mjs) compares the generated PHP, extension, and
runtime sources to the installed package and checks the release hashes.
The [caller](../../../tests/fixtures/php-strict-arguments.php) passes the
wrong types to constructors, a function with a callback, and a returned
function. It then calls the same returned function with an integer.
The [results](php-extension-evidence.json) identify the extension, runtime,
and callers. These tests use the Alpha extension, not the FFI packages above.

## Check PHP-Wasm in Node and Chromium

Use the PHP-Wasm build environment with the configured PHP headers, shared
runtime, and Emscripten 3.1.68. Set `LEAN_BRIDGE_PHP_WASM_HOST` to the installed
`php-wasm` 0.1.0 directory. The consumer needs Node 22, Composer, PHP CLI,
and Chromium. It doesn’t compile Lean.

```sh
clients=integrations/guarantees/consumers
out=build/php-wasm-example
node "$clients/build.mjs" "$out" php-wasm intervals borrow transfer callbacksubtypes
for route in ordinary reviewed; do
  for example in intervals borrow transfer callbacksubtypes; do
    node "$clients/php-wasm.mjs" "$out/$route/$example/release" "$route" "$example"
  done
done
```

The [runner](php-wasm.mjs) installs local npm and Composer archives offline.
It moves the application before executing it, so the program cannot rely on
paths from the build. Node and Chromium each run the embedded PHP files and
the Composer installation. Each combination runs twice, with both startup
and lazy loading and with weak and strict callers.

The [interval client](php-intervals.php) changes a row by reference after
validation. The saved input must still give the original widths. The 32-bit
caller also calculates a width of 4,294,967,296 using `BigInteger`.
The [interval results](php-wasm-intervals-evidence.json) identify the package,
caller, and nested rejection path for each author route. This example uses
copied values. Don’t assume recursive graphs or packages that also export
callbacks include the same checked factories.

The [ownership client](php-ownership.php) checks which ticket is still usable
after a failed transfer, a successful transfer, and cleanup. Compare the
[borrowing results](php-wasm-borrow-evidence.json) with the
[transfer results](php-wasm-transfer-evidence.json). The parameter names
come from the public API of each package, not the internal argument slots.

The [callback client](php-callbacksubtypes.php) checks the fallback without
calling the PHP function. It then tries a bad reply and a valid reply.
The [callback results](php-wasm-callbacksubtypes-evidence.json) also show
which argument Lean rejected inside a list passed to a returned function.
The client corrects the input, calls the same function again, and closes it.

## Audit rejected PHP calls

Use the releases built above. Each command takes the ordinary and reviewed
versions of each example in that order. The braces below use Bash expansion.

```bash
clients=integrations/guarantees/consumers
for profile in php-native php-wasm; do
  out=build/php-inputs
  if [[ $profile == php-wasm ]]; then out=build/php-wasm-example; fi
  node "$clients/php-rejections.mjs" "$profile" \
    "$out"/{ordinary,reviewed}/intervals/release \
    "$out"/{ordinary,reviewed}/borrow/release \
    "$out"/{ordinary,reviewed}/transfer/release \
    "$out"/{ordinary,reviewed}/callbacksubtypes/release
done
```

The [client](rejections.php) distinguishes three kinds of mistakes. PHP
rejects an unknown argument name or the wrong type. Lean rejects an interval
whose upper bound is too small. The package rejects a ticket after its
owner releases it. The client then checks that a valid call still works,
that a retained ticket still refers to the right value, and that a bad
callback fallback never invokes the callback.

The [audit](php-rejections.mjs) compares weak and strict callers and reruns
the original examples against their recorded results. The [native results](php-native-rejections-evidence.json)
list both callers. The [PHP-Wasm results](php-wasm-rejections-evidence.json)
record the shared observations only after Node and Chromium agree across
the loading modes and installations described above.

## Check fixed-width integers in C

```sh
clients=integrations/guarantees/consumers
node "$clients/build.mjs" "$work/fixed" c capacity
node "$clients/c-fixed.mjs" "$work/fixed"
```

Compare the [recorded results](c-fixed-evidence.json) with your run.
Both clients compile the example from the C guide and call the installed
library again after a null output. The header must name the capacity
theorem, use the argument names from the selected authoring route, and
reject the wrong output type. Neither package should ship GMP.

## Check fixed-width C inputs before a call

```sh
clients=integrations/guarantees/consumers
node "$clients/build.mjs" "$work/parties" c parties
node "$clients/c-parties.mjs" "$work/parties"
```

Both packages use [Parties.check](Parties.lean) for single groups and tables.
The [client](parties.c) checks the rejection path, changes the original
table, calls the function twice, and tries forged, expired, forked, and
wrong-operation handles. Compare the [recorded results](c-parties-evidence.json)
with the archive, header, and example hashes from your run.

## Check intervals in C

Use a C11 compiler, pkg-config, and the native build tools on Linux x86-64.
Run these commands in the repository root. Choose an unused directory
for the two releases.

```sh
node integrations/guarantees/consumers/build.mjs build/c-inputs c --handoff-only intervals
node integrations/guarantees/consumers/c.mjs build/c-inputs
```

The first command keeps the archives and their receipts. The second
verifies each receipt, moves the extracted SDK, and checks the installed
header against the package’s own Lean metadata. It builds the
[guide program](../../../docs/consume/c.md#check-an-interval-before-calculating-its-width)
twice, once with the endpoints reversed. It checks that the executable
loads the supplied libraries, including GMP, from the relocated SDK.

The [C client](intervals.c) edits and frees the original values, checks
that the saved inputs still work, and tries stale and altered handles.
It also checks that a rejected table identifies the correct row, column,
and field. Three additional callers must fail to compile because a table
handle isn’t a single interval. Compare the output with the
[recorded results](c-intervals-evidence.json).

## Check C ownership before a call

Use the same C11 tools as above. Choose another unused directory:

```sh
node integrations/guarantees/consumers/build.mjs build/c-owners c --handoff-only transfer borrow
node integrations/guarantees/consumers/c-owned.mjs build/c-owners
```

The [ticket client](tickets.c) runs against four relocated SDKs. In one
example, a call takes the ticket from its owner. In the other, the call
borrows it. Each example has an ordinary package and a reviewed package.
The client checks the same ticket 100 times before using it, tries the
wrong owner, and verifies what happens when a callback fails. A check
must never run the callback. A real call runs it once.

The runner compiles the [guide examples](../../../docs/consume/c.md#transferred-inputs)
and rejects three incorrect pointer types in each package. Compare the
header names, check counts, and archive hashes with the
[recorded results](c-owned-evidence.json).

## Check C callbacks and returned functions

Use the C11 tools from the interval example and choose a new directory:

```sh
node integrations/guarantees/consumers/build.mjs build/c-calls c --handoff-only callbacksubtypes
node integrations/guarantees/consumers/c-callbacks.mjs build/c-calls
```

The [C program](callbacks.c) checks that a rejected fallback prevents a
call, a bad reply runs the callback once, and a nested rejection doesn't
overwrite the outer result. It passes zero to a function that expects
positive numbers, checks the path `[1,"value"]`, and retries with three.
It also tries expired and invalid handles.

Both SDKs must compile the [guide example](../../../docs/consume/c.md#find-out-why-a-callback-failed)
and reject two calls with the wrong pointer types. The
[recorded results](c-callbacks-evidence.json) include the public parameter
names, archive hashes, and expected compilation failures.

## Check recursive C values

Use the C11 tools above and an unused directory:

```sh
node integrations/guarantees/consumers/build.mjs build/c-graph c --handoff-only recursive
node integrations/guarantees/consumers/c-graph.mjs build/c-graph
```

The runner checks the public headers and compiles the
[tree example](../../../docs/consume/c.md#recursive-copied-values).
The [larger client](../../../tests/fixtures/structured-types/recursive-installed.c)
checks copies, nested records, invalid constructors, cycles, and depth
limits. Passing a spine to a function that expects a tree must fail to
compile. Compare both routes with the [recorded results](c-graph-evidence.json).

To check callbacks that receive and return recursive values, run:

```sh
LEAN_BRIDGE_C_RECURSIVE_CALLABLE_TEST=1 node --test tests/c-recursive-callable-package.test.mjs
```

The [recursive callback results](c-recursive-callbacks-evidence.json)
include the ordinary and reviewed packages. The client runs after the
producer is removed, checks depth limits, rejects calls from another
thread or process, and runs again without the archives.

## Check C tasks, streams, and synchronous cursors

Use a C11 compiler, pkg-config, CMake, and the native build tools above.
Choose new directories for both builds.

```sh
clients=integrations/guarantees/consumers
node "$clients/build.mjs" build/c-delivery c dials pulse
node "$clients/c-delivery.mjs" build/c-delivery
node "$clients/c-retained.mjs" build/c-retained --build
```

The [Dials and Pulse clients](c-delivery-evidence.json) check both
routes for each package. The installed headers preserve the reviewed
descriptions and tell you when to call `_next`, `_pull`, or `_take`.
Each client also tries to pass the wrong kind of handle. The compiler
must reject the call.

The [callback client](c-retained-evidence.json) links both packages
in one application with pkg-config and CMake. It runs the
[guide example](../../../docs/consume/c.md#pass-a-callback-to-a-lean-task)
and checks how the task releases callbacks after errors and cancellation.
Omit `--build` to repeat that check with the same archives.

## Check C application objects

Use the same C11 toolchain, with the CLI dependencies available offline.
Run these from the repository root, one at a time. Each test installs
the CLI from a local archive, builds the packages, and runs a separate
application against the installed headers.

```sh
out="$PWD/build/c-host-checks"
helpers=tests/helpers
LEAN_BRIDGE_C_HOST_DOCS_OUTPUT="$out/sync" \
  node --test "$helpers/c-host-packages.mjs"
LEAN_BRIDGE_C_HOST_DOCS_OUTPUT="$out/workers" \
  LEAN_BRIDGE_C_HOST_WORKERS=1 node --test "$helpers/c-host-packages.mjs"
LEAN_BRIDGE_C_HOST_DOCS_OUTPUT="$out/records" \
  LEAN_BRIDGE_C_HOST_RECORD_OUTPUT="$out/record-execution" \
  node --test --test-name-pattern="installed C11" "$helpers/c-host-record-installed.mjs"
LEAN_BRIDGE_C_HOST_DOCS_OUTPUT="$out/closures" \
  node --test "$helpers/c-host-closures-installed.mjs"
```

Compare the declaration counts, receipt hashes, and installed header
hashes with the [recorded results](c-host-evidence.json). The tests
check each exported signature against the installed metadata and run
the [meter, reader, and record examples](../../../docs/consume/c.md#supply-c-objects-to-lean).
The worker client also checks callback cleanup and borrowed references
between two packages, linked in both orders. The returned-function
test includes a third package that combines the reader with a task.

## Check intervals in C++

```sh
clients=integrations/guarantees/consumers
node "$clients/build.mjs" "$work/cpp" cpp intervals
node "$clients/cpp-intervals.mjs" "$work/cpp"
```

Both authoring routes supply a C++20 SDK with Boost.Multiprecision.
The [client](intervals.cpp) checks moves, cleanup on exceptions, negative
inputs, nested rejections, and a 131-bit endpoint. The installer also
compiles the example from the C++ guide and rejects an attempted copy.
Compare the [recorded results](cpp-intervals-evidence.json) with your run.

## Check fixed-width integers in C++

```sh
clients=integrations/guarantees/consumers
node "$clients/build.mjs" "$work/cpp-fixed" cpp capacity parties
node "$clients/cpp-fixed.mjs" "$work/cpp-fixed"
```

Both routes compile the [seat reservation examples](../../../docs/consume/cpp.md#use-fixed-width-integers)
from the guide. Check the [recorded results](cpp-fixed-evidence.json)
for the installed signatures and outputs. The client also distinguishes
a zero group size from an oversized table, checks the saved copy after
editing the original, and tries to pass a table where one group is required.

## Check borrowed and transferred C++ values

```sh
clients=integrations/guarantees/consumers
node "$clients/build.mjs" "$work/cpp-owned" cpp borrow transfer
node "$clients/cpp-owned.mjs" "$work/cpp-owned"
```

The client compiles the [guide exercises](../../../docs/consume/cpp.md#transferred-inputs)
and [ownership tests](tickets.cpp) with both sets of installed headers.
It checks repeated references, expired tickets, nested resources, callback
exceptions, and recovery. Compare the four [recorded results](cpp-owned-evidence.json).

## Check C++ callbacks and returned functions

```sh
clients=integrations/guarantees/consumers
node "$clients/build.mjs" "$work/cpp-callbacks" cpp callbacksubtypes
node "$clients/cpp-callbacks.mjs" "$work/cpp-callbacks"
```

Both installations run the [guide example](../../../docs/consume/cpp.md#find-out-why-a-callback-failed)
with a valid reply, an invalid reply, and an invalid fallback.
The [client](callbacks.cpp) counts calls, keeps a nested rejection
separate from its caller, and retries after a thrown exception.
It also checks moved, closed, and wrong-thread functions.
Compare the [recorded results](cpp-callbacks-evidence.json).

## Check recursive C++ values

```sh
clients=integrations/guarantees/consumers
node "$clients/build.mjs" "$work/cpp-graph" cpp recursive
node "$clients/cpp-graph.mjs" "$work/cpp-graph"
```

Both routes compile the [chain example](../../../docs/consume/cpp.md#recursive-copied-values)
and an [independent C++ client](../../../tests/fixtures/structured-types/recursive-installed.cpp).
The client exercises deep copies, invalid inputs, and repeated calls.
Compare the header and client hashes with the [recorded results](cpp-graph-evidence.json).

To check C and C++ callbacks that share the same runtime, run:

```sh
LEAN_BRIDGE_CPP_RECURSIVE_CALLABLE_TEST=1 node --test tests/cpp-recursive-callable-package.test.mjs
```

The [combined results](cpp-recursive-callbacks-evidence.json) cover
both authoring routes. The test removes the author project, relocates
the installation, and runs the clients again without the archives.
The allocation failure counts are faults injected to check cleanup.

## Check C++ tasks, streams, and synchronous cursors

Use a C++20 compiler, pkg-config, CMake, and the native build tools above.
Choose a new directory under `$work` for each build.

```sh
clients=integrations/guarantees/consumers
node "$clients/build.mjs" "$work/cpp-delivery" cpp dials pulse
node "$clients/cpp-delivery.mjs" "$work/cpp-delivery"
```

The [four installed clients](cpp-delivery-evidence.json) compile the
[loop](../../../docs/consume/cpp.md#iterate-without-a-dispatcher) and
[coroutine](../../../docs/consume/cpp.md#await-a-task-or-pull-a-stream)
examples. They check the parameter names, where errors are reported, and
that the compiler rejects a copy of a cursor or future.

## Check callbacks held by a C++ task

```sh
clients=integrations/guarantees/consumers
LEAN_BRIDGE_CPP_CALLBACK_TEST=1 LEAN_BRIDGE_CPP_CALLBACK_EVIDENCE="$work/retained" \
  node --test tests/helpers/cpp-retained-task-installed.mjs
mkdir "$work/budgets"
LEAN_BRIDGE_NATIVE_BUDGET_KEEP="$work/budgets" LEAN_BRIDGE_NATIVE_BUDGET_OUTPUT="$work/results" \
  node --test --test-name-pattern='^cpp ' tests/helpers/native-budget-installed.mjs
node "$clients/cpp-retained.mjs" "$work/retained" "$work"/budgets/handoffs-* "$work/results"
```

The first test compiles the [lambda example](../../../docs/consume/cpp.md#pass-a-callback-to-a-lean-task)
and checks exception identity, cancellation, and shutdown. The second
races two workers for a single allowed call. It checks the call count
and waits for the notification worker to release its last reference.
The last command matches the [recorded results](cpp-retained-evidence.json)
to the package receipts and checks the limits in the headers.

## Check C++ application objects

With C++20 and the offline CLI dependencies available, run these
checks one at a time from the repository root.

```sh
out="$PWD/build/cpp-host-checks"
helpers=tests/helpers
LEAN_BRIDGE_CPP_HOST_DOCS_OUTPUT="$out/sync" LEAN_BRIDGE_CPP_HOST_TEST=1 \
  node --test "$helpers/c-host-packages.mjs"
LEAN_BRIDGE_CPP_HOST_DOCS_OUTPUT="$out/workers" LEAN_BRIDGE_CPP_HOST_TEST=1 \
  LEAN_BRIDGE_C_HOST_WORKERS=1 node --test "$helpers/c-host-packages.mjs"
LEAN_BRIDGE_CPP_HOST_DOCS_OUTPUT="$out/records" LEAN_BRIDGE_CPP_HOST_RECORD_OUTPUT="$out/record-execution" \
  node --test --test-name-pattern='installed C\+\+' "$helpers/c-host-record-installed.mjs"
LEAN_BRIDGE_CPP_HOST_DOCS_OUTPUT="$out/closures" LEAN_BRIDGE_CPP_HOST_CLOSURE_TEST=1 \
  node --test "$helpers/c-host-closures-installed.mjs"
```

Compare the [recorded results](cpp-host-evidence.json) with the JSON
reports under `$out`. Each client compiles a [guide example](../../../docs/consume/cpp.md#pass-application-objects-to-lean)
against the installed header. The examples use a shared meter, call
a function returned by Lean, read a record after closing the binding,
and wait for a task after releasing the original pointer.

## Audit the native headers

The [GCC audit](c-rejections.mjs) takes a language followed by the
Interval, Borrow, and Transfer package directories, in that order.
Use the exact archives from the corresponding client runs. If the
ticket packages share an output directory, pass it twice. For example:

```sh
audit=integrations/guarantees/consumers/c-rejections.mjs
node "$audit" c build/c-inputs build/c-owners build/c-owners
node "$audit" cpp "$work/cpp" "$work/cpp-owned" "$work/cpp-owned"
node "$audit" wit-wasi build/wit-intervals build/wit-borrow build/wit-transfer
```

The [C](c-rejections-evidence.json) and [WIT](wit-rejections-evidence.json)
checks pass the wrong token type or the wrong kind of pointer. The
[C++](cpp-rejections-evidence.json) checks try to copy a move-only
input or pass an owner where a different reference is required.
The compiler must flag the intended line. The client also runs against
each installed library, where a token of the right type can still have
an expired owner.

## Check intervals in C#

Use .NET 8 on Linux x86-64 and an empty output path. Set
`LEAN_BRIDGE_DOTNET` if the SDK isn't on your path.

```sh
clients=integrations/guarantees/consumers
out=build/dotnet-consumers
node "$clients/build.mjs" "$out" nuget intervals
node "$clients/dotnet-intervals.mjs" "$out"
```

The [runner](dotnet-intervals.mjs) verifies each receipt and restores
the archive from a local feed in a new workspace. It reads the installed
XML documentation and compiles the [guide](../../../docs/consume/dotnet.md#check-an-interval-before-using-it)
with nullable warnings treated as errors. The [client](Intervals.cs)
checks nested error paths, copy limits, and recovery. It also tries to
bypass the constructor. The [results](dotnet-intervals-evidence.json)
record the argument names, archive hashes, and output for both authoring routes.
The [offline reader](../../../docs/consume/dotnet.md#read-the-proof-statements-offline)
prints the four theorem statements and their axioms without loading the
library. The runner compares that output with the claims in each package.

## Audit rejected calls in C#

Use the same released archives that you tested with the interval and
ticket clients. For the recorded [Interval](dotnet-intervals-evidence.json)
and [ticket](dotnet-owned-evidence.json) runs, pass the two directories
that contain `ordinary/` and `reviewed/`:

```sh
clients=integrations/guarantees/consumers
node --test "$clients/rejection-inventory.test.mjs"
node "$clients/dotnet-rejections.mjs" build/dotnet-consumers build/dotnet-tickets
```

The [audit](dotnet-rejections.mjs) compares the receipt, archive, and
client hashes with those runs. It compiles and runs each valid client
before it tries invalid calls. For example, `WidthInput.Create(7)` has
the wrong type. Passing an interval with endpoints 10 and 3 has the
right type, but Lean rejects the order at runtime.

Each [recorded diagnostic](dotnet-rejections-evidence.json) identifies
the invalid call and its source line. A missing tool, an unresolved
import, or a diagnostic on another line fails the audit. The runner
reports all six clients together.

## Check fixed-width integers in C#

With the same prerequisites as the interval client, run:

```sh
clients=integrations/guarantees/consumers
out=build/dotnet-fixed
node "$clients/build.mjs" "$out" nuget capacity parties
node "$clients/dotnet-fixed.mjs" "$out"
```

The [client](dotnet-fixed.mjs) runs both [seat examples](../../../docs/consume/dotnet.md#reserve-seats)
and checks the argument names in the installed XML. A negative seat count
fails to compile. Zero fits in a `uint`, but Lean rejects it as a group size.
The [results](dotnet-fixed-evidence.json) cover both authoring routes.

## Check borrowed and transferred tickets in C#

Build the two ticket packages separately. They have the same namespace
but different rules for `RetainTicket`.

```sh
clients=integrations/guarantees/consumers
out=build/dotnet-tickets
node "$clients/build.mjs" "$out" nuget borrow transfer
node "$clients/dotnet-owned.mjs" "$out"
```

The [runner](dotnet-owned.mjs) restores one archive per project, inserts
the optional checks into the [guide examples](../../../docs/consume/dotnet.md#consuming-inputs),
and compiles them with nullable warnings as errors. The [ticket client](Tickets.cs)
tries to transfer the same resource twice, use an expired view, and cross a
thread boundary. It counts callbacks before and after handoff and checks
that the original exception reaches the caller. The [results](dotnet-owned-evidence.json)
identify the archives and XML documentation for both authoring routes.

## Check callbacks and returned functions in C#

```sh
clients=integrations/guarantees/consumers
out=build/dotnet-callbacks
node "$clients/build.mjs" "$out" nuget callbacksubtypes
node "$clients/dotnet-callbacks.mjs" "$out"
```

The [runner](dotnet-callbacks.mjs) compiles both snippets from the
[callback guide](../../../docs/consume/dotnet.md#find-out-why-a-callback-failed)
and checks the installed XML. The [client](CallbackChecks.cs) calls Lean
again inside a callback and checks which argument failed in each call.
It also tests thrown exceptions, closed functions, thread ownership,
and recovery. The [results](dotnet-callbacks-evidence.json) record both
installations.

## Check recursive C# inputs

```sh
clients=integrations/guarantees/consumers
out=build/dotnet-graph
node "$clients/build.mjs" "$out" nuget recursive
node "$clients/dotnet-graph.mjs" "$out"
```

The [runner](dotnet-graph.mjs) installs both packages in separate clients.
It runs the [original consumer](../../../tests/fixtures/structured-types/recursive-dotnet-installed.cs)
and the [guide examples](../../../docs/consume/dotnet.md#recursive-values).
[TreeChecks.cs](TreeChecks.cs) checks the location of a negative number in
the second argument, changes the original array and a returned array, and
tests the depth and size limits. The [results](dotnet-graph-evidence.json)
record the installed XML and the program output.

## Check Lean rules in nested C# records

```sh
clients=integrations/guarantees/consumers
out=build/dotnet-mutual
node "$clients/build.mjs" "$out" nuget mutualcheckedrecords
node "$clients/dotnet-mutual.mjs" "$out"
```

The [client](dotnet-mutual.mjs) runs the
[nested example](../../../docs/consume/dotnet.md#check-a-rule-inside-a-nested-record)
and the original C# tests. It checks that a saved input uses the right
constructor, even after another call fails. The
[results](dotnet-mutual-evidence.json) include both installations.

## Check C# cursors, tasks, and streams

```sh
clients=integrations/guarantees/consumers
out=build/dotnet-delivery
node "$clients/build.mjs" "$out" nuget dials pulse
node "$clients/dotnet-delivery.mjs" "$out"
```

The [runner](dotnet-delivery.mjs) compares the XML in each installation
with the declaration in its package. [Dials](DialsChecks.cs) counts opens,
pulls, and closes. [Pulse](PulseChecks.cs) checks repeat awaits, cancellation,
and the difference between an error value and a failed pull. The
[results](dotnet-delivery-evidence.json) include the output of both examples.

## Pass C# objects to Lean

Use .NET 8 on Linux x86-64. Start with an empty output directory:

```sh
clients=integrations/guarantees/consumers
out=build/dotnet-host
node "$clients/build.mjs" "$out" nuget workshop gauge workers
node "$clients/dotnet-host.mjs" "$out"
```

The [runner](dotnet-host.mjs) installs each package in a separate project.
All three use the same namespace, `LeanBridge.Workshop`. The
[class examples](../../../docs/consume/dotnet.md#let-lean-call-your-c-class)
show which changes Lean sees through a shared reference and which bytes
it copies. Gauge prints `42` and then `7`. The clients also check null
arguments, calls after disposal, and cancellation while another callback
is active. Compare the [recorded results](dotnet-host-evidence.json)
with each run.

## Check intervals and seat reservations in Python

Use CPython 3.11 or newer on Linux x86-64 with glibc 2.38 or newer.
Set `LEAN_BRIDGE_PYTHON` to the absolute path of a Python interpreter
with venv and pip. Set `LEAN_BRIDGE_MYPY_PYTHON` to the interpreter
where you installed mypy 2.3.1. Use a new directory for the builds:

```sh
clients=integrations/guarantees/consumers
out=build/python-consumers
node "$clients/build.mjs" "$out" pypi intervals capacity parties
node "$clients/python-intervals.mjs" "$out"
node "$clients/python-fixed.mjs" "$out"
```

The [installer](pypi.mjs) checks each receipt, installs the wheel offline
in its own virtual environment, and runs strict mypy on the installed
stub and the [guide examples](../../../docs/consume/python.md#check-an-interval-before-using-it).
The [interval results](python-intervals-evidence.json) show how a saved copy
behaves after an edit. The [seat results](python-fixed-evidence.json)
cover integer limits and the rule that a group must include a leader.

## Check Python ticket ownership

Use the interpreters from the Python interval example. On Python 3.11,
set `LEAN_BRIDGE_PYTHON_TYPING_WHEELS` to the directory containing
`4.16.0/typing_extensions-4.16.0-py3-none-any.whl` for offline installation.

```sh
clients=integrations/guarantees/consumers
out=build/python-tickets
node "$clients/build.mjs" "$out" pypi borrow transfer
node "$clients/python-owned.mjs" "$out"
```

The two wheels use the same import name, so the runner installs each in
its own environment. It type-checks and runs the [ticket examples](../../../docs/consume/python.md#check-before-transferring-a-ticket)
and checks that mypy rejects an integer in place of a ticket.
The [runtime checks](tickets.py) confirm that inspecting a transfer
neither consumes the ticket nor invokes a callback. Once the real call
takes ownership, a callback failure leaves the ticket closed and returns
the original exception to the caller. See the [results for both build routes](python-owned-evidence.json).

## Audit the Python stubs

Keep the Python, mypy, and offline wheel paths from the two examples
above. Use the exact interval and ticket archives from those runs:

```sh
node integrations/guarantees/consumers/python-rejections.mjs build/python-consumers build/python-tickets
```

The [runner](python-rejections.mjs) checks the installed stubs with
strict mypy and records the file, line, and error code for each
[invalid call](python-rejections-evidence.json). The [interval client](intervals.py)
also checks inputs that pass static typing, such as `Interval(True, 4)`.
A [separate client](intervals-forged.py) tries to call a method with
an uninitialized object or a token for a different operation.

## Check Python callbacks and returned functions

Use the Python interpreters and offline dependencies from the ticket example.

```sh
clients=integrations/guarantees/consumers
out=build/python-callbacks
node "$clients/build.mjs" "$out" pypi callbacksubtypes
node "$clients/python-callbacks.mjs" "$out"
```

The runner installs both wheels and checks the [guide examples](../../../docs/consume/python.md#find-out-why-a-callback-failed)
with strict mypy. The [client](callbacks.py) counts calls, makes a nested call
into Lean, and tests what happens when a callback returns zero or raises a
Python exception. It also checks the index of a bad value inside a list,
reuses a function after rejection, and confirms that closing it prevents
further calls. The [recorded results](python-callbacks-evidence.json) include
both the ordinary `callback` keyword and the reviewed `handler` keyword.

## Check recursive Python inputs

Use the same Python interpreters and offline typing dependency as the ticket
example. Build both examples in a new directory:

```sh
clients=integrations/guarantees/consumers
out=build/python-graphs
node "$clients/build.mjs" "$out" pypi mutualcheckedrecords recursive
node "$clients/python-graphs.mjs" "$out"
```

The runner type-checks and executes the [tree](../../../docs/consume/python.md#find-a-cycle-in-a-tree)
and [nested record](../../../docs/consume/python.md#check-a-rule-inside-a-nested-record)
examples. The [tree client](trees.py) checks the index of an invalid child,
saved copies, depth and node limits, and recovery. The [envelope client](envelopes.py)
checks which constructor runs, what it changes, and where it failed.
The [results](python-graphs-evidence.json) include a separate run of the
existing recursive client on each installed Recursive wheel.

## Check Python tasks, callbacks, and iterators

Use a CPython 3.11 interpreter with matching development headers and the
separate mypy interpreter from the interval example. Start in a fresh output
directory:

```sh
clients=integrations/guarantees/consumers
out=build/python-effects
node "$clients/build.mjs" "$out" pypi counting timers retained
node "$clients/python-effects.mjs" "$out"
```

The runner asks pip for just the component in a fresh environment. It checks
that pip installs the matching runtime from the same offline directory and
that both archives match the release receipt. It compares the installed
functions with their stubs, type-checks and runs the [Python guide examples](../../../docs/consume/python.md#await-a-lean-task),
and checks that mypy rejects a bad argument or callback result.

The [results](python-effects-evidence.json) record both ordinary and reviewed
packages. The clients distinguish opening a cursor from pulling an item,
cancel a pending read, check when the cursor closes, and confirm that a
callback exception reaches the caller as the same Python object.

## Check Python application objects

Use the same CPython and mypy setup as the task examples. The three examples
export different versions of the meter API under the same distribution name.
Install them in separate environments, as the runner does:

```sh
clients=integrations/guarantees/consumers
out=build/python-objects
node "$clients/build.mjs" "$out" pypi rack closures meters
node "$clients/python-objects.mjs" "$out"
```

The [guide](../../../docs/consume/python.md#bind-a-python-object-that-lean-calls)
starts with a meter whose `read()` method returns an integer. The runner checks
that mypy rejects a method returning text and that the installed package
rejects out-of-range readings. It then uses the same class in a record, a
returned Lean function, and an asynchronous callback. The
[results](python-objects-evidence.json) include the help for `Box.read`,
binding lifetimes, and the outcome of each installed client.

## Check Ruby intervals and seat reservations

Use MRI Ruby 3.3 on Linux x86-64 with glibc 2.38 or newer. The checks use
RBS 3.4.0. Set `LEAN_BRIDGE_RUBY` to the absolute path of your Ruby executable.
Use a fresh output directory for the builds:

```sh
clients=integrations/guarantees/consumers
out=build/ruby-copies
node "$clients/build.mjs" "$out" rubygems intervals capacity parties
node "$clients/ruby-copies.mjs" "$out"
```

The runner installs each gem offline, moves the installation, checks its files
against the receipt, and validates the shipped RBS. It compares the signatures
with Ruby's parameter names, reads the selected theorems, and runs the
[guide examples](../../../docs/consume/ruby.md#check-an-interval-before-using-it).
The [interval client](intervals.rb) changes an input and a previous result,
then calls the saved operation again. It also checks rejection, recovery,
and the copy budget. Compare the [six results](ruby-copies-evidence.json).

To compare a fixed limit with a limit supplied by the caller, use the same
Ruby setup and a new output directory:

```sh
clients=integrations/guarantees/consumers
out=build/ruby-bounds
node "$clients/build.mjs" "$out" rubygems bounds
node "$clients/ruby-bounds.mjs" "$out"
```

The [Bounds example](Bounds.lean) numbers seats and days. The runner checks
the [guide example](../../../docs/consume/ruby.md#check-a-seat-index),
the argument names and limits in both signatures, and the errors for invalid
indices. Compare the [two installed gems](ruby-bounds-evidence.json).

## Check Ruby ticket ownership

Use the same Ruby setup to compare two versions of a ticket library. Each
gem uses the module `LeanBridge::OwnedAggregates`. Install them separately
so Ruby loads the version you intend to test:

```sh
clients=integrations/guarantees/consumers
out=build/ruby-tickets
node "$clients/build.mjs" "$out" rubygems borrow transfer
node "$clients/ruby-owned.mjs" "$out"
```

The runner starts a fresh process for each
[guide example](../../../docs/consume/ruby.md#check-before-transferring-a-ticket).
It compares every check signature with its operation in Ruby and RBS.
The [ticket client](tickets.rb) tries to transfer an alias twice, use a
borrow after its owner closes, and return an invalid callback result.
Compare the [four installed gems](ruby-owned-evidence.json).

## Audit Ruby signatures and errors

Run the [Ruby audit](ruby-rejections.mjs) on the same gem archives:

```sh
node integrations/guarantees/consumers/ruby-rejections.mjs build/ruby-copies build/ruby-tickets build/ruby-tickets
```

The runner validates the RBS files and compares public parameter names
with the methods on the installed gem. The [client](rejections.rb)
records each call separately. For example, a rejected transfer leaves
the original ticket usable. A successful transfer invalidates its
aliases but leaves a separately retained copy usable.

The [results](ruby-rejections-evidence.json) identify ownership errors
by the public `LeanBridgeError` constant and the status. Ruby can give
the class a different name because the constant is an alias.

## Check Ruby callbacks and returned functions

With the Ruby setup above, run both package routes:

```sh
clients=integrations/guarantees/consumers
out=build/ruby-callbacks
node "$clients/build.mjs" "$out" rubygems callbacksubtypes
node "$clients/ruby-callbacks.mjs" "$out"
```

The runner executes the [guide examples](../../../docs/consume/ruby.md#find-out-why-a-callback-failed)
and the existing callback acceptance client. The [additional checks](callbacks.rb)
distinguish a rejected recovery value from an invalid reply and a rejected
closure argument. They also exercise nested calls, copying mutable recovery
data, reusing a function after a rejection, and closing it. Compare the
[installed results](ruby-callbacks-evidence.json).

## Check Ruby trees and nested records

Use the same Ruby setup to build both examples and install each gem offline
in its own client:

```sh
clients=integrations/guarantees/consumers
out=build/ruby-graphs
node "$clients/build.mjs" "$out" rubygems mutualcheckedrecords recursive
node "$clients/ruby-graphs.mjs" "$out"
```

The runner verifies the archives, checks Ruby and RBS parameter names, and
runs the [guide examples](../../../docs/consume/ruby.md#find-a-cycle-in-a-tree).
The [tree client](trees.rb) locates a cycle and checks that changes to the
original tree leave the saved copy intact. The [record client](envelopes.rb)
locates the field that failed a Lean check inside a nested record. Compare
the [installed results](ruby-graphs-evidence.json) for both package routes.

## Check Ruby blocks and callable objects

Build the ordinary and reviewed gems and check their
[callback signatures](../../../docs/consume/ruby.md#read-a-callback-signature):

```sh
clients=integrations/guarantees/consumers
out=build/ruby-structured
node "$clients/build.mjs" "$out" rubygems structured
node "$clients/ruby-structured.mjs" "$out"
```

The runner installs each gem offline, moves it, and runs the array example
from the guide. The [installed client](../../../tests/fixtures/structured-callable-consumers/ruby.rb)
checks eight kinds of data, including records, variants, and aliases. It
also tries to call an expired callback and checks that Ruby gets the original
exception back when a callback fails. Compare the
[installed results](ruby-structured-evidence.json).

## Check Ruby cursors, tasks, and streams

Build the Ruby versions of the Python examples, then run each installed
gem in a separate process:

```sh
clients=integrations/guarantees/consumers
out=build/ruby-effects
node "$clients/build.mjs" "$out" rubygems counting timers retained
node "$clients/ruby-effects.mjs" "$out"
```

The runner checks the [guide examples](../../../docs/consume/ruby.md#read-a-cursor-or-task-signature)
and the names, descriptions, and return types in the installed files. The
[cursor client](counting.rb) checks errors at open and during a read.
The [task client](timers.rb) distinguishes a returned error value from a
failed stream and checks cancellation. The [callback client](retained.rb)
awaits the same task twice and counts calls to the Ruby function. Compare
the [six installed results](ruby-effects-evidence.json).

## Check Ruby classes supplied by an application

Build the ordinary and reviewed gems and run the
[examples that use a box](../../../docs/consume/ruby.md#supply-a-ruby-object-to-lean):

```sh
clients=integrations/guarantees/consumers
out=build/ruby-hosts
node "$clients/build.mjs" "$out" rubygems workshop station workers
node "$clients/ruby-hosts.mjs" "$out"
```

The [closure client](../../../tests/fixtures/ruby-host-closures/consumer.rb)
checks that a returned function closes when the binding ends. The
[panel client](../../../tests/fixtures/ruby-host-record/consumer.rb) checks
that closing the panel does not close the boxes it holds. The runner changes
only the panel client's require path and module name to use the Station gem.
The [worker client](workers.rb) checks that the callback runs on the original
fiber, receives the same box, and cannot run after the binding ends. Compare
the [installed results](ruby-hosts-evidence.json).

## Check intervals in Perl

Set `LEAN_BRIDGE_PERLS` to a JSON array of four absolute paths to Perl:
5.36.3 threaded, 5.36.3 unthreaded, 5.38.2 threaded, and 5.38.2 unthreaded,
in that order. Run from the repository root with a new output directory:

```sh
clients=integrations/guarantees/consumers
out=build/perl-intervals
node "$clients/build.mjs" "$out" cpan intervals
node "$clients/cpan.mjs" "$out"
```

The runner verifies both receipts, installs the runtime and component with
`Makefile.PL` in prebuilt-only mode, and moves each installation before
running the [caller](intervals.pl) and the [guide examples](../../../docs/consume/perl.md#check-an-interval-before-using-it).
The installed help calls the first argument `value` in the ordinary package
and `interval` in the reviewed package. Both report the same nested field
when a row contains a reversed interval.

Compare the [installed results](perl-intervals-evidence.json). These local
Linux x86-64 builds used `LEAN_BRIDGE_PERL_TEST_GLIBC_FLOOR=2.36` to test on
glibc 2.36. This test setting does not change the release default of 2.38.

## Check fixed and variable limits in Perl

Using the same Perl interpreters and a fresh directory, run:

```sh
clients=integrations/guarantees/consumers
out=build/perl-bounds
node "$clients/build.mjs" "$out" cpan bounds
node "$clients/cpan.mjs" "$out" both bounds
```

The [caller](bounds.pl) tries the last valid seat and the first invalid one
in rows of different sizes, including a row with no seats. It checks the
argument names in the error and verifies that editing the row size after
validation doesn’t change the saved copy. Compare the
[installed results](perl-bounds-evidence.json).

## Check group bookings in Perl

With the same four interpreters, build the Parties package and run the
[caller](parties.pl) and both examples from the Perl guide:

```sh
clients=integrations/guarantees/consumers
out=build/perl-parties
node "$clients/build.mjs" "$out" cpan parties
node "$clients/cpan.mjs" "$out" both parties
```

The CPAN example appends [a second constructor](PartiesGuide.lean) to
[Parties.lean](Parties.lean). One constructor preserves the number of
people. The other adds a guide. A saved input works only with the
operation that checked it. Compare the [installed results](perl-parties-evidence.json).

## Check ticket transfers in Perl

Using the same Perl setup, build the ordinary and reviewed packages:

```sh
clients=integrations/guarantees/consumers
out=build/perl-transfer
node "$clients/build.mjs" "$out" cpan transfer
node "$clients/cpan.mjs" "$out" both transfer
```

The [caller](transfer.pl) checks that forged and duplicated owners fail
without consuming a ticket. Then a callback throws after a successful
handoff. The original ticket stays closed, a retained ticket still works,
and the number of live identities returns to its starting value. The
[installed results](perl-transfer-evidence.json) cover both authoring routes.

## Check borrowed tickets in Perl

Use the Perl interpreters configured above:

```sh
clients=integrations/guarantees/consumers
out=build/perl-borrow
node "$clients/build.mjs" "$out" cpan borrow
node "$clients/cpan.mjs" "$out" both borrow
```

The [caller](borrow.pl) checks borrowed views, conflicting uses of the
same ticket, and an empty array whose owner closes between the check and
the call. It also verifies that an independent handle survives the original
owner’s transfer. Compare the [installed results](perl-borrow-evidence.json).

## Check callback replies and returned functions in Perl

Use the same four Perl interpreters:

```sh
clients=integrations/guarantees/consumers
out=build/perl-callbacks
node "$clients/build.mjs" "$out" cpan callbacksubtypes
node "$clients/cpan.mjs" "$out" both callbacksubtypes
```

The [caller](callbacksubtypes.pl) distinguishes a rejected recovery value
from a bad reply, reenters Lean, and checks that an exception reaches the
caller unchanged. It locates a bad argument in a nested array and checks
that the function still accepts a valid argument afterward. Compare the
[installed results](perl-callbacksubtypes-evidence.json).

## Audit rejected Perl calls

Use the four output directories above and the same `LEAN_BRIDGE_PERLS`
setting. The [audit](perl-rejections.mjs) installs each pair of CPAN
archives on all four Perl builds and checks both authoring routes.

```sh
node integrations/guarantees/consumers/perl-rejections.mjs \
  build/perl-intervals build/perl-borrow build/perl-transfer build/perl-callbacks
```

The [results](perl-rejections-evidence.json) list how many times each
named assertion passed. For example, the borrowing client tries to borrow
and move the same ticket using the owner, an alias, and a view. All three
attempts must fail. Other checks distinguish a wrong argument type from
a reversed interval or an invalid callback reply. The audit also compares
the installed help, caller, complete test output, and guide results with
the original run for that Perl build.

## Check linked envelopes in Perl

Use the same four Perl interpreters:

```sh
clients=integrations/guarantees/consumers
out=build/perl-envelopes
node "$clients/build.mjs" "$out" cpan mutualcheckedrecords
node "$clients/cpan.mjs" "$out" both mutualcheckedrecords
```

The [caller](mutualcheckedrecords.pl) checks bounds inside linked records,
separates two constructors for the same record, and mutates the original
and returned data to test the saved copy. Compare the
[installed results](perl-mutualcheckedrecords-evidence.json).

## Check recursive trees in Perl

Use the same four Perl interpreters:

```sh
clients=integrations/guarantees/consumers
out=build/perl-trees
node "$clients/build.mjs" "$out" cpan recursive
node "$clients/cpan.mjs" "$out" both recursive
```

The [caller](recursive.pl) tests repeated branches, input and output
isolation, cycles, depth and node limits, and recovery after fixing the
tree. Compare the [installed results](perl-recursive-evidence.json).

## Call a Perl object from a Lean worker

Use the same four Perl interpreters. For this example, point
`LEAN_BRIDGE_PERL_TASK_DEPS` at the library directories for Future 0.54,
IO::Async 0.805, and Struct::Dumb 0.14, separated by colons. The component
needs them when it loads. They are not part of Lean Bridge's runtime.

```sh
export PERL5LIB="$LEAN_BRIDGE_PERL_TASK_DEPS"
clients=integrations/guarantees/consumers
out=build/perl-workshop
node "$clients/build.mjs" "$out" cpan workshop
node "$clients/cpan.mjs" "$out" both workshop
```

The [installed caller](../../../tests/fixtures/perl-host-workers/public.pl)
checks object identity, callback errors, cancellation, and cleanup when
the host binding closes. Both packages include the parameter names
`box` and `visit`. The reviewed package also includes the author's
description of `relay`. Compare the [installed results](perl-workshop-evidence.json).

## Read immediate and asynchronous results in Perl

Use the four interpreters above. Counting works without an event loop.
For Timers and Retained, keep the [worker dependencies](#call-a-perl-object-from-a-lean-worker)
on `PERL5LIB` and set `LEAN_BRIDGE_PERL_TASK_DEPS` as above.

```sh
clients=integrations/guarantees/consumers
for example in counting timers retained; do
    out="build/perl-$example"
    node "$clients/build.mjs" "$out" cpan "$example"
    node "$clients/cpan.mjs" "$out" both "$example"
done
```

The [Counting client](counting.pl) checks that a single `undef` is an
item and that a failed pull throws instead of ending the stream.
The [Timers client](timers.pl) receives the same error text in two ways:
as an item and as a failed pull. It checks that only the latter closes
the cursor. Compare the [Counting](perl-counting-evidence.json) and
[Timers](perl-timers-evidence.json) results.

The [Retained client](../../../tests/fixtures/perl-retained-tasks/installed.t)
checks that the original Perl exception reaches the caller when Lean
propagates it. It also checks that callbacks stop when the task loses
its last owner. Compare the [Retained results](perl-retained-evidence.json).

## Check an interval in WIT

Use wasm-tools 1.245.1, the Wasmtime 42.0.1 C API, and a C11 compiler.
Set `LEAN_BRIDGE_WASM_TOOLS` to the executable and
`LEAN_BRIDGE_WASMTIME_C_API` to the extracted SDK directory.

```sh
clients=integrations/guarantees/consumers
out=build/wit-intervals
node "$clients/build.mjs" "$out" wit-wasi intervals
node "$clients/wit.mjs" "$out"
```

The [runner](wit.mjs) checks the names in both the WIT source and
compiled component. It verifies the four theorem references and runs
the [installed client](intervals-wit.c) before and after moving the SDK.
The client uses both the generated session helpers and a caller-owned
Wasmtime linker. It checks the field path on a rejected row, borrows
a saved interval after freeing the original, and rejects stale handles
and handles from another session or operation.
Compare the [results](wit-intervals-evidence.json). These local checks
used `LEAN_BRIDGE_NATIVE_TEST_GLIBC_FLOOR=2.36`. The release default
remains 2.38.

## Check bounds and group sizes in WIT

Use the same tools as the interval example. Give each build a new
directory. The runner checks both the original and reviewed names in
the installed WIT and the compiled component.

```sh
clients=integrations/guarantees/consumers
for example in bounds parties; do
  out="build/wit-$example"
  node "$clients/build.mjs" "$out" wit-wasi "$example"
  node "$clients/wit.mjs" "$out" "$example"
done
```

The [bounds client](bounds-wit.c) checks a fixed limit, an empty row,
and a row with 2^2048 seats. The [group client](parties-wit.c) checks
two different rules on the same input type. One reserves a seat for
the leader. The other adds a guide. Calling the second function twice
on the same saved group of four should return five each time.
Compare the [bounds results](wit-bounds-evidence.json) and
[group results](wit-parties-evidence.json).

## Use two WIT packages together

The [client](wit-composition.c) uses the width of an interval as the
number of seats in a row. Run the [installation check](wit-composition.mjs)
on Linux with GCC and the two package sets:

```sh
clients=integrations/guarantees/consumers
node "$clients/build.mjs" build/wit-rows wit-wasi intervals
node "$clients/build.mjs" build/wit-seats wit-wasi bounds
node "$clients/wit-composition.mjs" build/wit-rows build/wit-seats
```

Both routes print `Seat 7`. The [results](wit-composition-evidence.json)
record the archives, shared runtime, and rejection checks. See
[how to lay out the libraries](../../../docs/consume/wit-wasi.md#use-a-result-in-a-second-package).

## Check ticket ownership in WIT

The [runner](wit-owned.mjs) compiles the [ticket client](tickets.c)
against the generated Wasmtime header in a relocated installation.
Run it once for each ownership rule:

```sh
clients=integrations/guarantees/consumers
for example in transfer borrow; do
  out="build/wit-$example"
  node "$clients/build.mjs" "$out" wit-wasi "$example"
  node "$clients/wit-owned.mjs" "$out" "$example"
done
```

The package named `ticket-borrow` uses a longer name because WIT
reserves the word `borrow`. Both examples check the public parameter
names, reject incorrect owner arguments at compile time, and run the
[guide example](../../../docs/consume/wit-wasi.md#check-a-ticket-before-handing-it-over).
The client checks expired views, repeated identities in a record,
failed transfers, and recovery after a callback fails. See the
[transfer results](wit-transfer-evidence.json) and
[borrow results](wit-borrow-evidence.json).

## Check callbacks in WIT

Use the same tools as for [Intervals](#check-an-interval-in-wit).
From the repository root, run:

```sh
clients=integrations/guarantees/consumers
node "$clients/build.mjs" build/wit-callbacks wit-wasi callbacksubtypes
node "$clients/wit-callbacks.mjs" build/wit-callbacks
```

The [runner](wit-callbacks.mjs) compiles the
[guide snippet](../../../docs/consume/wit-wasi.md#tell-a-bad-fallback-from-a-bad-reply)
and the [checked calls](wit-callbacks.c) alongside the ordinary client.
It compares parameter names in the WIT file and the compiled component.
The client counts callback invocations, checks nested rejection paths,
and fills all 1,024 token slots before trying one more registration.
It runs twice after relocation, without the build directory or C source.
See the [installed results](wit-callbacksubtypes-evidence.json).

## Check intervals in Rust

Use Rust 1.90 or newer on Linux x86-64 with glibc 2.38 or newer. Cache the
crate dependencies in Cargo before going offline. From the repository root,
choose a new build directory and run:

```sh
node integrations/guarantees/consumers/build.mjs build/rust-inputs cargo intervals
node integrations/guarantees/consumers/rust.mjs build/rust-inputs
```

The first command builds two crates with the same name. The second checks
each release receipt and extracts its archive into a separate Cargo project.
It checks the Rustdoc link to the constructor and runs both versions of the
[guide example](../../../docs/consume/rust.md#check-an-interval-before-calculating-its-width).

The [client](intervals.rs) checks a table of intervals, corrects one endpoint,
and calculates the widths again. Four more programs must fail to compile.
They try to bypass the constructor, pass the wrong type, edit a borrowed
interval, or move it before the last call. Compare the output with
[the recorded results](rust-intervals-evidence.json).

## Check ownership in Rust

Use the same Rust toolchain and Cargo cache as above. To save space,
`--handoff-only` stages each build in a temporary directory and keeps
the verified archive, package receipt, and receipt hash. It doesn’t change
the crate. Omit the flag to inspect the full build.

```sh
node integrations/guarantees/consumers/build.mjs build/rust-tickets cargo --handoff-only borrow transfer
node integrations/guarantees/consumers/rust.mjs build/rust-tickets borrow
node integrations/guarantees/consumers/rust.mjs build/rust-tickets transfer
```

The [borrow client](borrow.rs) follows two views of the same ticket and
keeps an independent handle. The [transfer client](transfer.rs) tries
to transfer the same ticket twice, corrects the input, and tries again.
Both clients check the non-consuming call first. The compiler must reject
using a moved ticket, passing an immutable reference to a consuming call,
and sending a ticket to another thread. Compare both builds with the
[borrow results](rust-borrow-evidence.json) and
[transfer results](rust-transfer-evidence.json).

## Check a Rust callback and a returned function

```sh
node integrations/guarantees/consumers/build.mjs build/rust-callbacks cargo --handoff-only callbacksubtypes
node integrations/guarantees/consumers/rust.mjs build/rust-callbacks callbacksubtypes
```

The [client](callbacksubtypes.rs) checks the fallback before the callback
runs. It then tries a bad reply once per API, distinguishes the application’s
own error from a rejected reply, and corrects a bad argument to a returned
function. The [recorded results](rust-callbacksubtypes-evidence.json) include
the guide example and the expected compiler errors. Both installations also
run the [original 17 checks](../../../tests/fixtures/callback-subtype-consumers/rust.rs).

## Audit Rust rejection sites

Use the four crate builds above with Rust 1.90.0. The two ticket crates
share a build directory, so pass that directory twice:

```sh
node integrations/guarantees/consumers/rust.mjs --audit \
  build/rust-inputs build/rust-tickets build/rust-tickets build/rust-callbacks
```

The [audit](rust.mjs) runs each working client before compiling the invalid
calls. For example, reversing the endpoints compiles, but Lean rejects the
interval at runtime. Editing an endpoint while a checked input still
borrows the interval fails at compile time with `E0506`.

Compare the output with the [recorded diagnostics](rust-rejections-evidence.json).
Both builds exercise 13 invalid calls each. Rust can report two reasons
for rejecting one call: a ticket may contain both a raw pointer and a
reference-counted handle that cannot move to another thread. The audit
checks each reason separately, even when both point to the same line.

## Check Rust tasks and iterators

Use a new output directory and set `CARGO_HOME` to the absolute path of
your Cargo cache. Run the first command online to fetch the pinned
dependencies. The remaining commands can run offline.

```sh
node scripts/warm-rust-task-deps.mjs
out="$PWD/build/rust-delivery"
clients=integrations/guarantees/consumers
LEAN_BRIDGE_RUST_TASK_TEST=1 \
LEAN_BRIDGE_RUST_TASK_EVIDENCE="$out/tasks" \
LEAN_BRIDGE_RUST_TASK_DUAL_OUTPUT="$out/tasks/dual" \
LEAN_BRIDGE_RUST_TASK_PARKED_OUTPUT="$out/tasks/parked" \
node --test tests/helpers/rust-task-installed.mjs
node "$clients/build.mjs" "$out/cursors" cargo dials
node "$clients/rust-delivery.mjs" "$out/tasks" "$out/cursors"
```

The installed task test builds and installs both task crates. It swaps the
primary dependency, then runs each executable without Cargo or Lean.
The Dials example uses ordinary synchronous iterators. Its reviewed
package adds an author’s description of where the count stops.
The [final check](rust-delivery.mjs) reads both sets of Rustdoc pages,
runs the guide examples, and checks that Dials pulls in no asynchronous
executor. It also checks that the four packages share one runtime archive.
It creates a new consumer lockfile because Cargo can replay a lockfile
that contains a yanked crate even when a new project can’t select it.
Compare the [recorded results](rust-delivery-evidence.json).

## Check Rust object bindings

Use the Rust toolchain and Cargo cache described above. Run the two
profiles separately so their results go to different directories.

```sh
out="$PWD/build/rust-objects"
test_file=tests/helpers/rust-host-packages.mjs
LEAN_BRIDGE_RUST_HOST_DOCS_OUTPUT="$out/sync" \
LEAN_BRIDGE_RUST_HOST_ERROR_OUTPUT="$out/sync-execution" \
node --test --test-name-pattern='Rust host' "$test_file"
LEAN_BRIDGE_RUST_HOST_DOCS_OUTPUT="$out/workers" \
LEAN_BRIDGE_RUST_WORKER_OBJECT_OUTPUT="$out/worker-execution" \
node --test --test-name-pattern='Rust worker' "$test_file"
```

Each test builds ordinary and reviewed Workshop packages and installs
them alongside a second package that uses the same runtime. It checks
every public Lean method on `Binding` in the installed Rustdoc. The
[Rust guide](../../../docs/consume/rust.md#let-lean-call-your-rust-objects)
provides the code that runs against the application’s meter and dial.
The worker package also runs the example that awaits a callback and
pulls one item from a stream. Compare the receipt hashes and method
counts with the [recorded results](rust-host-evidence.json).

## Check Rust records and returned functions

With the same Cargo cache, run these tests separately. Each installs
the Workshop package using an offline registry, generates Rustdoc with
warnings treated as errors, and runs the corresponding Rust guide
example with the application's own meter type.

```sh
out="$PWD/build/rust-values"
LEAN_BRIDGE_RUST_VALUE_DOCS_OUTPUT="$out/record/docs" \
LEAN_BRIDGE_RUST_HOST_RECORD_OUTPUT="$out/record/executions" \
node --test tests/helpers/rust-host-record-installed.mjs
LEAN_BRIDGE_RUST_VALUE_DOCS_OUTPUT="$out/closures/docs" \
node --test tests/helpers/rust-host-closures-installed.mjs
```

The record test checks the constructor's field order, the difference
between an object handle and a copy, and an author's description in the
reviewed package. The returned-function test checks the binding lifetime
and repeats the example in a package with worker support. The
[results](rust-values-evidence.json) identify the installed receipts,
the examples, and the types inspected.

## Check recursive Rust values

Run the recursive Cargo installation test with the copied-value
dependencies available in your Cargo cache. Set the output directory
to generate Rustdoc for each installed crate and exercise an explicit
review of the parameter names and description for `join_trees`.

```sh
LEAN_BRIDGE_RUST_GRAPH_DOCS_OUTPUT="$PWD/build/recursive/rust-docs" \
LEAN_BRIDGE_RUST_GRAPH_PACKAGE_TEST=1 \
node --test --test-name-pattern='prepared recursive Cargo crates install' \
  tests/rust-graph-package.test.mjs
node integrations/guarantees/consumers/rust-graph.mjs \
  build/recursive/rust-packages.json build/recursive/rust-docs
```

The test checks the installed Rustdoc against the public interface,
then runs the [guide example](../../../docs/consume/rust.md#recursive-values)
after removing the producer and consumer sources. The second command
checks that the Rustdoc and installed tests used the same public source
and that the example in the guide matches the one they ran. Compare the
argument names and compiler errors with the [recorded checks](rust-graph-evidence.json).
Receipt hashes identify a specific build and can differ on a new build.

## Check intervals in Java and Kotlin

Use JDK 22, Kotlin 2.2.0, and Maven. Set `LEAN_BRIDGE_CONSUMER_MAVEN_FEED`
to the pinned `maven-plugin-closure.tar.gz` used by the offline JVM tests.
The first command builds both packages and needs the author toolchain.
The clients only need the release, the Maven feed, and the JVM tools.

```sh
clients=integrations/guarantees/consumers
out=build/jvm-examples
node "$clients/build.mjs" "$out" maven intervals
for route in ordinary reviewed; do
  for language in java kotlin; do
    node "$clients/jvm.mjs" "$out/$route/intervals/release" "$route" "$language"
  done
done
```

Each run installs the JAR, POM, and matching source attachment in a fresh
Maven repository. The [Java client](Intervals.java) reads the argument name
from the class file. The [Kotlin client](Intervals.kt) uses named calls.
The ordinary package uses `value`, and the reviewed one uses `interval`.
Both clients try a reversed interval, correct the input, and change the
original array after checking it. The checked copy still gives a width of 7.
The [recorded results](jvm-intervals-evidence.json) include archive hashes,
the compiler errors for incorrect calls, and the nested rejection path.

## Check ticket ownership

Use the same JDK, Kotlin compiler, Maven, and offline feed as in the
[interval example](#check-intervals-in-java-and-kotlin). Build the two
packages in a new directory:

```sh
clients=integrations/guarantees/consumers
out=build/jvm-tickets
node "$clients/build.mjs" "$out" maven borrow transfer
for route in ordinary reviewed; do
  for example in borrow transfer; do
    for language in java kotlin; do
      node "$clients/jvm.mjs" "$out/$route/$example/release" "$route" "$language" "$example"
    done
  done
done
```

The borrowing clients ([Java](Borrow.java) and [Kotlin](Borrow.kt)) keep a
view alive with a shared handle. A transfer closes all shared handles. The
transfer clients ([Java](Transfer.java) and [Kotlin](Transfer.kt)) first
try to transfer the same ticket twice in a single call. Lean Bridge rejects
the call before consuming the ticket. The next transfer succeeds.

The [installed results](jvm-ownership-evidence.json) record each archive,
source attachment, and client. Status 1 means the input was rejected,
status 4 means a handle expired, and 42 is the serial number read from the
independently retained ticket.

## Check synchronous JVM callbacks

Use the [interval example’s tools and offline feed](#check-intervals-in-java-and-kotlin).

```sh
clients=integrations/guarantees/consumers
out=build/jvm-callbacks
node "$clients/build.mjs" "$out" maven callbacksubtypes
for route in ordinary reviewed; do
  for language in java kotlin; do
    node "$clients/jvm.mjs" "$out/$route/callbacksubtypes/release" "$route" "$language" callbacksubtypes
  done
done
```

The [Java](Callbacks.java) and [Kotlin](Callbacks.kt) clients count calls
to a callback that returns zero instead of a positive number. An invalid
fallback prevents the call. A valid fallback lets the callback run once,
but the caller still gets the error. The [results](jvm-callbacks-evidence.json)
also record a nested rejection, a successful retry, and closure cleanup.

## Audit Java and Kotlin calls

Use the interval, ticket, and callback releases above with JDK 22 and
Kotlin 2.2.0. Pass each pair in order: ordinary first, then reviewed.

```sh
node integrations/guarantees/consumers/jvm-rejections.mjs \
  build/jvm-examples/ordinary/intervals/release build/jvm-examples/reviewed/intervals/release \
  build/jvm-tickets/ordinary/borrow/release build/jvm-tickets/reviewed/borrow/release \
  build/jvm-tickets/ordinary/transfer/release build/jvm-tickets/reviewed/transfer/release \
  build/jvm-callbacks/ordinary/callbacksubtypes/release build/jvm-callbacks/reviewed/callbacksubtypes/release
```

The [audit](jvm-rejections.mjs) installs each release in a fresh offline
Maven repository. Both compilers reject an integer where the API expects
an interval. Kotlin also rejects `null` and a named argument from the
other release. Java callers pass arguments by position, so the Java
client reads the name from the installed class instead.

Reversing the endpoints is different. Both programs compile, and Lean
rejects the input when the program runs. The [results](jvm-rejections-evidence.json)
pair the runtime output with each invalid call’s source location and
compiler error. A missing import cannot count as a rejected call.

## Check Java futures and Kotlin coroutines

Use the JDK and Kotlin versions from the interval example. Here the offline
Maven repository needs the task dependencies as well as the plugins. Set
`LEAN_BRIDGE_JVM_TASK_M2_SEED` to the absolute path of a repository seeded
with [these dependencies](../../../tests/fixtures/jvm-tasks/prerequisites.xml),
Maven Install Plugin 3.1.4, and Maven Dependency Plugin 3.8.1. Leave
`com.acme` out of the seed so the clients install the freshly built JARs.

```sh
clients=integrations/guarantees/consumers
out=build/jvm-timers
LEAN_BRIDGE_JVM_TASK_BUILD="$out" node --test tests/helpers/jvm-tasks-installed.mjs
for route in ordinary reviewed; do
  for language in java kotlin; do
    node "$clients/jvm.mjs" "$out/$route/handoff" "$route" "$language" timers
  done
done
LEAN_BRIDGE_JVM_TASK_CAPTURE="$out" LEAN_BRIDGE_JVM_PARKED_PULL_OUTPUT="$out/parked" \
  node --test tests/helpers/jvm-tasks-acceptance.mjs
```

The [Java client](Timers.java) reads the parameter name from the class
file. The [Kotlin client](Timers.kt) passes the same argument by name.
Both [installed clients](jvm-timers-evidence.json) get 42 from the task,
count two stream items, and retry with zero after a rejected negative input.
The final command runs the examples in the guides and loads Timers and
Alarm in both orders. The [stream results](jvm-streams-evidence.json)
include cancellation while the next item is still pending. Run the build
and capture in a fresh directory each time.

## Pass an application object to Lean

Use the [offline task dependencies](#check-java-futures-and-kotlin-coroutines).
Leave `org.leanbridge` out of the seed, too. This builds Workshop and a
second package with its own binding to the same meter class.

```sh
clients=integrations/guarantees/consumers
out=$(mktemp -d)
export LEAN_BRIDGE_JVM_IO_M2_SEED="$LEAN_BRIDGE_JVM_TASK_M2_SEED"
LEAN_BRIDGE_JVM_WORKER_HANDOFFS="$out" LEAN_BRIDGE_JVM_WORKER_OBJECT_OUTPUT="$out/reports" \
  node --test tests/helpers/jvm-worker-packages.mjs
for route in ordinary reviewed; do
  for language in java kotlin; do
    node "$clients/jvm.mjs" "$out"/jvm-worker-releases-*/"$route" "$route" "$language" workshop
  done
done
```

The [Java client](Workshop.java) checks parameter names in the class file.
The [Kotlin client](Workshop.kt) makes named calls on the worker binding.
Both set the level to 34, check that the callback returned the original
meter, and read the meter again after closing the binding. Compare the
[installed results](jvm-workshop-evidence.json) to the two worker reports
using the package receipt digest.

To exercise the Java binding without workers, run
`node --test tests/helpers/jvm-host-packages.mjs` with the same seed.
That test also compiles Kotlin clients that call the Java methods by position.

## Run the npm packages in a browser

With the repository’s Playwright browsers and system dependencies installed, run:

```sh
node "$clients/browser.mjs" "$out"
```

Each case loads a new page in Chromium, Firefox, and WebKit. An import map points to the installed public entries. Playwright serves the client’s local files and rejects outside requests. The test checks that both Wasm modules load and that valid calls still work after a rejection. It also checks that a borrowed ticket stops working when its owner releases it.

[Browser results](browser-evidence.json) record the engines, versions, component archives, rejection outcomes, and shared runtime. A number or a `TypeError` for an ownership conflict is distinct from an interval constructor’s named validation error.

### React

```sh
node "$clients/browser.mjs" "$out" react
```

The [React component](react.mjs) deliberately finishes one request after a newer one and another after unmount. Both completions must be ignored. It also checks rejection, recovery, and remount. The [results](react-evidence.json) count effect cleanups and released tickets. Cancellation here means skipping a pending update, not interrupting a synchronous Lean call.

### Dedicated workers

```sh
node "$clients/browser.mjs" "$out" worker
```

The [worker template](worker.mts) imports the installed package. The [build script](worker-build.mjs) substitutes its name and operation, checks the program with ES2022 and WebWorker types, and bundles it with Vite. A temporary loopback server serves only the worker assets for that installation.

The [page](worker-page.mjs) waits for the worker’s ready message before sending input. It changes the original immediately after sending it. The worker should still see the original endpoints but reject a copied token or ticket. The page checks that its own ticket still works after it terminates the worker and starts another one. The [results](worker-evidence.json) record both starts for each case.

[Recorded results](node-evidence.json) identify the archives, receipts, declarations, checks, and Lean evidence used in this run. The components were built with pinned local Lean and Emscripten through the test transport. This run checks installed behavior, not isolation in Nix or Docker. Compare the identities from your own build; changing the toolchain or source can change the hashes.

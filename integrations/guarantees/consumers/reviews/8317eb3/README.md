# Installed example checks for 8317eb3

We checked [8317eb3](https://github.com/seanmorris/lean-bridge/commit/8317eb30c2c191a180b4953e1c9198fc55fd2543)
on 17 language and runtime profiles. All 96 package sets matched their
source projects and both builds. All 136 installed client results matched
those packages. The [review index](reports/index.json) lists 11 family
reports and nine separate checks for profiles that share a family.
No profiles were skipped. This review doesn't authorize publication.

Each target has four examples: interval checks, callbacks, borrowing a
ticket, and transferring a ticket. Each example has two ways to select
exports: ordinary Lean declarations and a reviewed interface. We built
each combination twice from separate checkouts using a locked Nix
environment in Docker. The two builds had to produce identical files.

| Target | Build records | Installed client results |
| --- | --- | --- |
| C (local build) | [Eight pairs](builds/c.json) | [C review](observed/c/review.json) |
| C++ ([hosted build](https://github.com/seanmorris/lean-bridge/actions/runs/51367854162/job/158705288956)) | [Eight pairs](builds/cpp.json) | [C++ review](observed/cpp/review.json) |
| Python ([hosted build](https://github.com/seanmorris/lean-bridge/actions/runs/51376521628/job/158738915357)) | [Eight pairs](builds/pypi.json) | [Python review](observed/pypi/review.json) |
| Perl ([hosted build](https://github.com/seanmorris/lean-bridge/actions/runs/51376521628/job/158738915236)) | [Eight pairs](builds/cpan.json) | [Perl review](observed/cpan/review.json) |
| Rust ([hosted build](https://github.com/seanmorris/lean-bridge/actions/runs/51376521628/job/158738915337)) | [Eight pairs](builds/cargo.json) | [Rust review](observed/cargo/review.json) |
| Java and Kotlin ([hosted build](https://github.com/seanmorris/lean-bridge/actions/runs/51386179220/job/158774702610)) | [Eight pairs](builds/maven.json) | [Maven review](observed/maven/review.json) |
| .NET ([hosted build](https://github.com/seanmorris/lean-bridge/actions/runs/51386179220/job/158774702819)) | [Eight pairs](builds/nuget.json) | [NuGet review](observed/nuget/review.json) |
| Ruby ([hosted build](https://github.com/seanmorris/lean-bridge/actions/runs/51391123701/job/158791424553)) | [Eight pairs](builds/rubygems.json) | [Ruby review](observed/rubygems/review.json) |
| Native PHP ([hosted build](https://github.com/seanmorris/lean-bridge/actions/runs/51400692010/job/158819065705)) | [Eight pairs](builds/php-native.json) | [Native PHP review](observed/php-native/review.json) |
| PHP-Wasm ([hosted build](https://github.com/seanmorris/lean-bridge/actions/runs/51397006727/job/158807040069)) | [Eight pairs](builds/php-wasm.json) | [PHP-Wasm review](observed/php-wasm/review.json) |
| WIT/WASI ([hosted build](https://github.com/seanmorris/lean-bridge/actions/runs/51403775210/job/158829835719)) | [Eight pairs](builds/wit-wasi.json) | [WIT/WASI review](observed/wit-wasi/review.json) |
| JavaScript and TypeScript ([hosted build](https://github.com/seanmorris/lean-bridge/actions/runs/51398348916/job/158810881801)) | [Eight pairs](builds/npm.json) | [npm review](observed/npm/review.json) |

We ran the native and WIT/WASI clients in fresh Debian trixie containers
without Lean, Nix, or network access. We tested the npm and PHP-Wasm
packages on the host. For every package set, we removed a receipt,
substituted a stale binding identifier, and changed each archive in turn.
The checks rejected each altered copy.

The [npm report](reports/family-npm.json) covers five clients: JavaScript
and TypeScript in Node, browser JavaScript, React, and a browser worker.
The three browser clients each ran in Chromium, Firefox, and WebKit.
The [PHP report](reports/family-php.json) distinguishes native PHP from
PHP-Wasm. Each uses its own set of eight packages.

For example, the [C client](observed/c/c-intervals-evidence.json) reported
`interval.reversed` at `[1, 2, "hi"]`, identifying the field that failed
inside a nested input. Valid inputs returned widths of 7, 0, and 2.
The [C++ client](observed/cpp/cpp-intervals-evidence.json) still read a
saved width of 7 after the current width changed to 17.
The [.NET client](observed/nuget/dotnet-intervals-evidence.json) reported
the same two widths.

Java and Kotlin installed the same eight Maven packages. We checked each
language separately, so eight pairs account for 16 client results.
In the [callback example](observed/maven/jvm-callbacks-evidence.json),
both clients identified the rejected value at `[1, value]`, recovered,
and closed the callback.

The [Ruby example](observed/rubygems/ruby-owned-evidence.json) tried to
transfer a ticket through a borrowed view. The package refused the transfer,
and the owner could still read the ticket’s value, 42.

## Replay the records

From the repository root, run this command with Node 22:

```sh
node --test integrations/guarantees/consumers/reviews/8317eb3/replay.mjs
```

The replay compares the recorded build inventories, receipts, builder
identities, and installed client results. It tests what happens when a
client reports a wrong interval result even though the package is correct.
It also rejects a changed receipt, a missing second build, and a stale
binding. A separate checksum covers the full set of JSON observations,
including tool versions and example identifiers. The replay doesn't
reinstall packages or authenticate who produced the records. It compares
the combined reports with each installed result, including its receipt
and the checks on altered copies. To rebuild and run the clients, follow
[the full comparison instructions](../../README.md#match-all-17-clients-to-two-builds-of-each-package)
at the reviewed revision.

All eight npm publication checks passed with the producer’s Node version,
**22.23.5**. On Node 22.24.0, the four checks that rebuild the runtime
(borrowing and transfer) failed. The four copied-package checks passed.
Recompressing all 16 original archives at level 9 gave identical bytes on
both versions. The recorded Node and zlib versions changed the runtime
identity, even though compression produced the same bytes. You don’t need
22.23.5 to call the installed library or replay the JSON records.

### Check which package the author requested

Open the [Rust inputs](inputs/cargo.json) and find `ordinary/intervals`.
The `settings.targets` field names Cargo. Each entry in `files` gives
the SHA-256 hash of one source file, including the export settings. The
reviewed examples also include a file ending in `.binding-ir.json` that
describes the reviewed interface.

Replay checks the settings against their file hash and the list of file
hashes against the package receipt. It then checks the target itself.
This last step catches a project that consistently names the wrong
package format. The inventory doesn't contain the full Lean sources.
To check those bytes as well, use the original build’s `inputs` directory.

## Recheck the Perl client

The locked builder shipped the Perl adapter (XS) as source. The client at
`8317eb3` requested a precompiled adapter and stopped at `Makefile.PL` on
all eight packages. We [repeated the failures](cpan-original.json) with
that client and recorded the first configuration it tried, threaded
Perl 5.36.3. Each call exited with status 255 because the requested
adapter wasn't in the package. Replay matches each failed attempt's
receipt to the later successful installation.

The [corrected client](https://github.com/seanmorris/lean-bridge/commit/337c4f58f9f94326255593c2811bc9b1e89827c2)
reads the manifests in the verified archives before choosing how to install
them. It compiles the adapter for source-only pairs. If the packages include
precompiled adapters, it still requires a compatible one.

All eight original packages passed with the corrected client. Each result
covers four installations: threaded and unthreaded Perl 5.36.3 and 5.38.2.
The [interval observations](observed/cpan/perl-intervals-evidence.json)
show the `build-xs` mode and the rejected field for each installation.

To repeat this check, keep the producer checkout at
`8317eb30c2c191a180b4953e1c9198fc55fd2543` and a separate client checkout at
`337c4f58f9f94326255593c2811bc9b1e89827c2`. Both must be clean.
Set `LEAN_BRIDGE_PERLS` to the four interpreter paths in the
[Perl example](../../README.md#check-intervals-in-perl) and install Make,
a C compiler, and the matching Perl headers. You don’t need Lean.

Run this from the producer checkout. Set `REVIEW` to the absolute path of
the directory containing this README, `CLIENT` to the client checkout, and
`CPAN_GATES` to the unpacked `cpan` directory from the
[original build](https://github.com/seanmorris/lean-bridge/actions/runs/51376521628/job/158738915236).
Choose a new output directory.

```sh
node "$REVIEW/collect-cpan.mjs" "$CLIENT" "$CPAN_GATES" ./cpan-results
```

The producer validates each pair of independent builds before the client
installs the archives. The client moves the installed files before running
the Perl examples. Look for the installation mode in each row of
`perl-*-evidence.json` and any failures in `checks.json`.

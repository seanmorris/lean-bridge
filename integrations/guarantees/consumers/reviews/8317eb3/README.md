# Installed example checks for 8317eb3

This is a partial review of [8317eb3](https://github.com/seanmorris/lean-bridge/commit/8317eb30c2c191a180b4953e1c9198fc55fd2543).
It covers 64 of 96 build pairs and 72 of 136 client results. It doesn't
authorize publication.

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

We ran the clients in fresh Debian trixie containers with Node 22.24.0,
no Lean or Nix installation, and networking disabled. For each pair we
also tested copies with a missing receipt, a stale binding identifier,
and an altered archive. The checks rejected all three changes.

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
reinstall packages or authenticate who
produced the records. To rebuild the packages and run the clients, follow
[the full comparison instructions](../../README.md#match-all-17-clients-to-two-builds-of-each-package)
at the reviewed revision.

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

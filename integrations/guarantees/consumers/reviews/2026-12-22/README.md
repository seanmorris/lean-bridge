# Installed packages: December 22, 2026

**Release decision: hold.** All 17 profiles passed the local checks. The
packages came from different revisions. Before release, build each package
twice from the same revision in independent, isolated environments and run
the clients against those exact outputs. This review does not authorize
publication.

## Replay the observations

From the repository root with Node.js 22, run:

```sh
node --test integrations/guarantees/consumers/reviews/2026-12-22/replay.mjs
```

Use the commit containing this report. For a sparse checkout, include
`package.json`, `config/`, `src/`, `integrations/guarantees/`, `tests/helpers/`,
and `tests/fixtures/type-corpus/`. The replay checks recorded behavior
against the example clients in that checkout. It reads 16 [local results](observed/)
and reuses 27 [existing records](../../) with identical observations.
It compares the results with the family and profile reports below and
checks each file against the [index](index.json). It does not reinstall
the packages, repeat the builds, or authenticate a publisher.

## What we ran

Each profile covered intervals, callback checks, borrowing, and transfers.
We installed each example twice: once from ordinary Lean exports and once
from a reviewed interface. That gives eight observations per profile and
136 in total. Some clients share packages, so we checked 96 package sets.

| Family report | Profiles | Observations |
| --- | --- | ---: |
| [npm](family-npm.json) | [Node.js](profile-node-javascript.json), [TypeScript](profile-node-typescript.json), [Browser](profile-browser-javascript.json), [React](profile-browser-react.json), [Worker](profile-browser-worker.json) | 40 |
| [PHP](family-php.json) | [Native PHP](profile-php-native.json), [PHP-Wasm](profile-php-wasm.json) | 16 |
| [JVM](family-jvm.json) | [Java](profile-java.json), [Kotlin](profile-kotlin.json) | 16 |
| [Cargo](family-rust.json) | Rust | 8 |
| [C](family-c.json) | C | 8 |
| [C++](family-cpp.json) | C++ | 8 |
| [NuGet](family-dotnet.json) | .NET | 8 |
| [PyPI](family-python.json) | Python | 8 |
| [RubyGems](family-ruby.json) | Ruby | 8 |
| [CPAN](family-perl.json) | Perl | 8 |
| [WIT](family-wit.json) | WIT/WASI | 8 |

The nine separate profile reports show the same observations as the
corresponding family reports. They are not additional runs.

## What the source check caught

The Java and Kotlin clients passed with four earlier JARs whose export
settings named PHP. The source hashes matched the PHP projects. We rebuilt
both ticket examples on both routes with Maven settings and reran both
clients. All eight passed. Only the producer's elaboration hash changed
in the generated interface. The public API stayed the same.

We used the updated [source and archive checks](../../README.md#inventory-the-installed-examples)
at `5359d25`. All 96 receipts matched the supplied project files and
requested export targets. For the four Rust ticket packages, we regenerated
the input projects and matched them against the original receipts.
All profiles supplied binding and receipt identities. On private copies,
the checks rejected all 96 missing receipts, 96 stale binding identities,
and 136 single-byte archive changes.

The npm runs used the local Lean and Emscripten toolchains through a test
transport at `335315c`. The candidate IDs identify those runs. They do
not demonstrate isolation in Docker or Nix. To repeat the installation and
archive checks, follow the [collection instructions](../../README.md#collect-the-results-of-an-installed-run)
with your own packages, receipts, and project directories.

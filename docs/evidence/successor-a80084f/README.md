# Reproducible PHP-Wasm iterator packages

The [successor compiler](https://github.com/seanmorris/lean-bridge/commit/a80084ffba10e1209dadb752e57b35220d083a51) no longer puts its temporary Lean header directory into the Zend extension. On the [frozen release](../candidate-226b7fe8/zend-pulls-local.md), the same application passed its behavioral checks but the component npm archive changed on each build.

Two independent local builds of the ordinary Lean project now agree byte for byte on all three archives and the package-set receipt. The two builds from the independently reviewed interface agree as well. The two author routes have different source identities and are compared **within**, not across, routes. These are the [receipt hashes printed by the four producers](php-wasm-iterator-builds.json).

The [installed consumer report](php-wasm-iterator-install.json) records 64 executions: four fresh installations × Node and Chromium × embedded and Composer loading × startup and lazy loading × strict and weak PHP. The application requested only its component by name. The installer removed the feed and cache and moved the application before testing. Each execution checked ordered values, exhaustion, early termination, iterator and factory errors, unit, an ordinary error value, and exactly-once cleanup.

The test used prepared compiler-input manifest SHA-256 `30ca997151efdf111cefe2dcbce10c83e16e0da8aaf1d5f95e66055fe89acd2e`. Package and extension digests, installer source identities and host versions are in the report. This is local evidence for the synchronous PHP-Wasm iterator—not a pass for another host, profile or an earlier candidate.

[GitHub run 48863225420](https://github.com/seanmorris/lean-bridge/actions/runs/48863225420) independently rebuilt both routes twice and passed all 64 installed checks. The [authenticated replay](php-wasm-iterator-hosted.json) checked its original upload and repeated those 64 observations in new local applications. The hosted job supplied a different shared runtime from the first local producer; each build pair reproduced with its own inputs. The independent replay used the **hosted bytes**, and matched the hosted dependency graphs, extension identities and observations. This establishes the ordinary and reviewed PHP-Wasm `iterator/signature` cases.

## Reproduce

Use a clean product checkout at the commit above with the original fixture commit `226b7fe8` available (a depth of eight suffices), and a separate verifier checkout. Set the compiler-input, Lean and Emscripten paths [as for the original comparison](../candidate-226b7fe8/zend-pulls-local.md#reproduce). Provide Node 22, npm, Composer, Chromium (`CHROMIUM_PATH`), a verified upstream `php-wasm@0.1.0` tarball, and a temporary filesystem with 1 GiB free.

```sh
node scripts/qualify-successor-php-wasm-iterators.mjs \
  /absolute/path/to/product /absolute/path/to/new-results /absolute/path/to/php-wasm-0.1.0.tgz
```

The [hosted qualification](../../../.github/workflows/candidate-zend-envelope.yml) runs the same command on Ubuntu and retains both sets of original archives. It uses the authenticated shared runtime when available and never restores a prebuilt iterator component.

# The WIT synchronous iterator works until the installed application moves

All four frozen Dials packages let a downstream C application open, pull and close a synchronous iterator. After the application and SDK moved together, **the unchanged executable failed before the first call**: the loader could not find `libdials_wasmtime.so`. Compiling the same caller again at the destination worked. The earlier [installation test](../wit-immediate-iterators-20261125.md) moved the SDK *before* linking; that sequence does not exercise the failure.

| Installed caller | First installation | Same binary after moving | Caller relinked at destination |
| --- | --- | --- | --- |
| Unchanged producer archive | Pass | Exit 127: library not found | Pass |
| Private metadata experiment | — | Pass with only `$ORIGIN/../lib` in RUNPATH | Not needed |

The [receipt](wit-dials-deployment.json) records two independent, cache-disabled builds for each authoring route. The two builds on each route produced byte-identical archives and package-set receipts. The reviewed build selected the four Dials declarations from the [existing reviewed interface](../../../tests/fixtures/candidate-perl-immediate/Dials.binding-ir.json); it did not copy the interface emitted by the ordinary build.

The [public caller](../../../tests/fixtures/wit-sync-io/cursor.c) checked ordered delivery, exhaustion, a yielded unit, factory and step errors, wrong-kind and wrong-store borrows, early drop, and finalization. With both the packaged store and an application-owned Wasmtime store it saw six opens, eight pulls and six closes. A separate process returned with a cursor open; its finalizer wrote the expected file. Another process injected a post-open trap: the output stayed unchanged, the peer session retired and no new finalizer file appeared. All four scenarios ran from a directory outside the SDK without author tools or loader overrides. The verifier also checked the resolved package-library paths and hashes.

**Repair experiment.** Only after observing the exact archive did the checker change a private copy of `lib/pkgconfig/dials-wit.pc` and add the 26-byte [linker response file](systems-layout-experiment.md). It linked once, moved the application and SDK, and repeated all four scenarios. They all passed on all four packages. This identifies a fix for [the synchronous WIT generator](../../../src/release/wit-sync-io-package.mjs); it does not change the frozen release. The two `wit-wasi/iterator` signature rows remain in the missing-receipt count, not an additional two failures on top of it.

## Reproduce or check a successor

The build requires a clean producer checkout with its pinned dependencies and Lean 4.32.2. Set `LEAN_BRIDGE_LEAN_PREFIX`, `LEAN_BRIDGE_WASMTIME_C_API` (42.0.1) and `LEAN_BRIDGE_WASM_TOOLS` (1.245.1). From the verifier checkout on x86-64 GNU/Linux:

```sh
node scripts/build-candidate-wit-dials.mjs "$CANDIDATE_CHECKOUT" "$NEW_BUILD_DIRECTORY"
node scripts/check-candidate-wit-dials.mjs "$NEW_BUILD_DIRECTORY" \
  50141d1f1a7caf059b87b4ec2751a313350166e6ee91fba28e1379e9ed22bd3d \
  "$NEW_REPORT" --probe-repair
```

The second command uses the original caller, GCC, pkg-config, Python, wasm-tools and the two sets of receipt-named archives. It does not need Lean. On the frozen input it writes the report and exits **2** for the measured failure. Compare it with the [stored receipt](wit-dials-deployment.json).

For a successor, pass `--revision FULL_COMMIT_SHA` to the builder and use an independently trusted SHA-256 of its `author.json` when calling the checker. Omit `--probe-repair`: the real archives must pass as delivered. Success requires both clean builds to agree and *every* unchanged installed caller to survive the move with portable search paths. Files copied into two directories are not proof of two builds; retain the original producer record or make two new clean builds. Exit **1** means invalid evidence or an unexpected test failure; a passing local check is not by itself a hosted release qualification.

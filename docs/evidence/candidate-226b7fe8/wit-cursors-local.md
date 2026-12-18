# The shipped WIT cursor runner moves; the pkg-config caller does not

Four Watch packages were built twice from the frozen candidate. Both author
routes (ordinary Lean and independently archived reviewed IR) reproduced on
both WIT ABIs. Each caller first ran in the installed application, then the
whole application and SDK moved together. The old prefix no longer existed.
No run used a loader override. [Local build and consumer receipts](wit-cursors-local.json).

| Public entry point | Before moving | Same binary after moving | Same source relinked at destination |
| --- | --- | --- | --- |
| Canonical stream, shipped `bin/watch-run` | Passed | Passed | Not needed |
| Pollable cursor, `pkg-config --cflags --libs watch-wit` | Passed | Loader exit 127: missing `libwatch_wasmtime.so` | Passed |

This is a deployment failure, not a disagreement in cursor values. The
callers observed 73, an ordinary error-valued item, normal exhaustion,
an IO failure and a declared step failure. Each checked exactly four close
calls, including the cursor dropped early. The canonical ABI carries the
last two failures as outer errors from different operations; the pollable
ABI exposes different status codes.

The [pkg-config generator](https://github.com/seanmorris/lean-bridge/blob/226b7fe8db2bfef130b0587bcfabd9b218e1f759/src/release/wit-sync-io-package.mjs#L27)
puts `${libdir}` in the executable's runtime search path. The unchanged
binary therefore searches the *old* installation even though the library
is present in the new one. The canonical runner uses `$ORIGIN/../lib`.
The [earlier Watch test](../wit-cursor-io-20261124.md) moved the package
before linking; that validates installation at a new path, not moving an
already-linked application.

These are local results: no hosted runner was used, no matrix position was
credited, and the ten previously recorded hosted default-launch failures
remain counted separately. Rechecking a repaired candidate requires
fresh archives and executing the already-linked caller without overrides.

To reproduce with the frozen checkout, the [WIT publisher tools](../../publish/wit-wasi.md),
Wasmtime 42 (`LEAN_BRIDGE_WASMTIME_C_API`) and 51
(`LEAN_BRIDGE_ASYNC_WASMTIME_C_API`), run from the verifier checkout:

```sh
for round in first second; do
  node scripts/build-candidate-wit-cursors.mjs "$CANDIDATE_CHECKOUT" "$PARENT/$round"
  node scripts/run-candidate-wit-cursors.mjs "$CANDIDATE_CHECKOUT" "$PARENT/$round" "$PARENT/$round/client.json"
done
diff -qr "$PARENT/first" "$PARENT/second"
```

### Check a repair without changing the expected result

The historical observation above records what failed. The [two-build deployment check](../../../scripts/check-candidate-watch-deployment.mjs) asks a different question: did **every** unchanged caller work after the move, using the libraries in the SDK that moved with it? It requires both authoring routes and both WIT ABIs. Relinking at the destination is diagnostic only.

The [frozen-candidate control](wit-cursors-deployment.json) came from eight fresh package builds. At startup, each application selected four package files: the Watch adapter, the Lean Bridge native library, the Lean shared library, and Wasmtime. The canonical launchers selected the same four file digests after relocation. In the two pollable routes the original executable failed before it could run; there is no successful post-move library list for either. These results concern startup dependencies, not libraries a different application might open later.

From the verifier checkout, use a clean producer checkout at the **full** commit you want to check. Use the author tools listed above and a new build directory for each round:

```sh
revision=$(git -C "$PRODUCER" rev-parse HEAD)
for round in first second; do
  node scripts/build-candidate-wit-cursors.mjs "$PRODUCER" "$WORK/$round" --revision "$revision"
done
node scripts/check-candidate-watch-deployment.mjs "$revision" "$WORK/first" "$WORK/second" "$WORK/deployment.json"
```

The last command takes the handoffs, **not** the producer checkout. On Linux x86-64 it needs Node, a downstream C toolchain, pkg-config, readelf, tar, glibc's loader, and wasm-tools. It verifies the archives, runs from an unrelated directory without loader overrides, and compares the actual startup paths and SHA-256s to the shipped manifests. It retains both raw observations in `deployment.json.reports/` beside the verdict.

A repair passes only if both independent builds agree and all four routes pass. Exit **2** reports the known relocation failure, a nonportable search path, or disagreement; an invalid handoff or unexpected execution error exits **1**. Distinct directories alone do not establish two clean builds: keep the independent author build logs for a hosted qualification. This local check assigns no release-matrix credit.

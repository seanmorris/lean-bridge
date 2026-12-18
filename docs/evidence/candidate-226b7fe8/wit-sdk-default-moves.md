# A moved WIT application can load the wrong SDK

Eight real applications returned the right results from the wrong release. The [frozen package generator](https://github.com/seanmorris/lean-bridge/blob/226b7fe8db2bfef130b0587bcfabd9b218e1f759/src/release/native-wasi.mjs#L76-L85) puts the absolute SDK directory into the deployed executable's search path. Move the application and its SDK together, and the executable still looks in the original directory.

We tested the public native Wasmtime host included with each package. For each SDK, we compiled the original caller with the shipped pkg-config flags, installed it in `bin/` alongside the SDK's `lib/`, and moved the whole installation without relinking. The second test put the *other real author route's SDK* in the vacated directory. All calls ran from an unrelated working directory with no loader overrides.

| With the shipped metadata | Result |
| --- | --- |
| In the original directory | 8/8 returned the expected answers and loaded their own SDK. |
| Moved, with old directory absent | 8/8 failed to find the package's Wasmtime host library. |
| Moved, with the other SDK at the old directory | 8/8 returned the expected answers, but loaded the other SDK. **None passed the identity check.** |

The [receipt](wit-sdk-default-moves.json) records the public caller, original archive and receipt hashes, selected author route, library-set digest and ELF search path for each stage. The loader trace was compared against every packaged shared library. For callers that also enumerate loaded libraries in-process, both sources agreed.

| Original suite | Checks per successful call of the test program | Open deployment positions covered at the time of this replay |
| --- | ---: | ---: |
| [Primitive callables](https://github.com/seanmorris/lean-bridge/actions/runs/48047995329/job/147414039821) | 4,905 | 92 |
| [Structured callables](https://github.com/seanmorris/lean-bridge/actions/runs/48050198292) | 470,573 | 40 |
| [Copied compounds](https://github.com/seanmorris/lean-bridge/actions/runs/48047995329) | 390,113 | 16 |
| [Collections](https://github.com/seanmorris/lean-bridge/actions/runs/48080552279) | 800,719 | 30 |

Each suite ran on both the ordinary-source and reviewed-IR archives. The two clean build receipts within each route agreed. The **178 positions** already had installed *behavior* evidence; neither rerunning it nor observing a launch failure adds a new position to the matrix.

## What the control establishes

We compiled a second copy of each public caller using a private copy of the package metadata, changing only its embedded library search path to `$ORIGIN/../lib`. Those executables loaded their own SDK in all three stages, including when the other release occupied the old directory. This isolates a packaging-level repair for the tested `bin/` and sibling `lib/` layout. It does not establish a policy for applications installed separately from their SDK, nor does it repair or qualify an original archive. The control's private metadata was removed before the programs ran.

## Reproduce

Use the verifier checkout on x86-64 Ubuntu 24.04 with GCC, pkg-config, binutils, tar, unzip and Node. The [checker](../../../scripts/check-candidate-wit-sdk-move.mjs) takes the original GitHub uploads, in the order below. It authenticates each upload and both build receipts, and checks the original caller source digest. It compiles no Lean code and needs no network connection to run.

```sh
node scripts/check-candidate-wit-sdk-move.mjs \
  "$PRIMITIVE_UPLOAD" "$STRUCTURED_UPLOAD" "$COMPOUND_UPLOAD" "$COLLECTION_UPLOAD" \
  > wit-sdk-local.json
```

Upload IDs, in order: `16161414484`, `16163526172`, `16161932716`, `16178233208`. Invalid inputs or an incomplete run are errors (exit 1). A complete run with a failing stock relocation or a wrong SDK exits 2. The gate reports these separately under `localWitSdkDeployment`; a passing control cannot turn either failure green.

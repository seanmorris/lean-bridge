# The WIT object runner works after installation and relocation

The [local receipt](wit-meters-local.json) covers the `lead` and `spare`
fields of `Meters.Pair`. The ordinary and reviewed Workshop packages and
their Gauge companion each reproduced byte-for-byte in two independent
build directories. The reviewed binding IR came from the earlier
[reviewed WIT archive](../wit-host-record-20261126/reviewed.json), not the
ordinary build under test.

The consumer extracts each archive, moves the installation, and compiles
application guests against the installed WIT. The two shipped commands
resolve libraries relative to themselves (`$ORIGIN/../lib`). With no
loader overrides or author tools on the execution path, Workshop ran
alone and in both package orders with Gauge. Twelve executions checked
distinct and aliased field identities, a declared member error and the
next successful call. The guest also read a field after releasing the
record that originally owned it.

This is the default **object IO** profile for an author configuration with
`hostImports`. It does not use the C/C++ downstream linker flags or the
opt-in canonical task ABI. It does not clear the separately observed
pkg-config/CMake relocation failures. No matrix row is credited by this
local receipt alone. The [independent hosted-archive replay](wit-meters.json)
supplies the evidence for the two field positions. To repeat that replay,
use a clean checkout of the same candidate, an authenticated GitHub CLI,
and the pinned wasm-tools. From the verifier checkout:

```sh
node scripts/replay-candidate-wit-meters.mjs "$CANDIDATE_CHECKOUT" "$PARENT/replay.json" "$ORIGINAL_UPLOAD_ZIP"
```

To repeat with the SDKs in [the publisher guide](../../publish/wit-wasi.md),
provide a clean checkout of candidate `226b7fe8` and an empty parent
directory. Run the following from the verifier checkout:

```sh
for round in first second; do
  node scripts/build-candidate-wit-meters.mjs "$CANDIDATE_CHECKOUT" "$PARENT/$round"
  node scripts/run-candidate-wit-meters.mjs "$CANDIDATE_CHECKOUT" "$PARENT/$round" "$PARENT/$round/client.json"
done
diff -qr "$PARENT/first" "$PARENT/second"
```

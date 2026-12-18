# C and C++ callbacks work in place but not after installation and relocation

Eight SDKs from the [original native callback run](https://github.com/seanmorris/lean-bridge/actions/runs/48035895691) passed their public callers in the CMake build tree and in the original pkg-config installation. None of the eight CMake-installed programs could start. None of the sixteen programs could start after moving with their SDK.

| Suite | Assertions per successful caller | Missing library at launch | Open default-deployment positions |
| --- | ---: | --- | ---: |
| C callbacks | 47,037 | `libcallables_gmp.so` | 90 |
| C++ callbacks | 23,896 | `libcallables.so` | 90 |
| C structured callbacks | 5,999 | `libstructured_gmp.so` | 40 |
| C++ structured callbacks | 9,366 | `libstructured.so` | 40 |

Each suite used ordinary Lean source and independently reviewed IR. The verifier authenticated both original build receipts within each route, compiled the exact original caller against the shipped interfaces, and compared each successful program's output and loaded libraries with its release. Both installed binaries moved unchanged with the SDK after the build directory had been removed. No application received compiler tools or loader overrides on its execution path.

The [receipt](native-callback-sdk-moves.json) records the selected library hashes and search paths. In every pkg-config executable, the path still pointed at the initial SDK directory. The installed CMake executables had no runtime search path. The libraries were present and byte-identical after moving. These are 24 launch failures across **260 already open positions**, not 260 new failures in callback behavior. They point to the same [native C-family package writer](https://github.com/seanmorris/lean-bridge/blob/226b7fe8db2bfef130b0587bcfabd9b218e1f759/src/release/native-c-family.mjs#L136-L175) as the [Shop and Telemetry packages](native-oracle-deployment.md).

### Check a packaging repair first

On x86-64 Linux with glibc 2.38 or newer, use a verifier checkout with its Node dependencies, C/C++, CMake, pkg-config, Python 3, tar and binutils. Start with a complete release handoff for an unchanged callback example. Use its package-set receipt digest from an independent source. The test checks both discovery mechanisms, removes the build tree and runs the moved executables again without relinking.

```sh
node scripts/check-candidate-callback-sdk-handoff.mjs c-callables ordinary-source \
  --repo-caller "$HANDOFF" "$TRUSTED_RECEIPT_SHA" "$WORK/result.json"
```

The four suite names are `c-callables`, `cpp-callables`, `c-structured-callables` and `cpp-structured-callables`; the other route is `reviewed-ir`. The verifier reproduces the original caller from repository fixtures and checks its digest before compiling it. The archive, source tree, binding and public header are checked too. A packager can test a new release without retrieving an old CI upload. Exit 0 means this handoff passed, exit 2 means a completed deployment check failed, and exit 1 means the verifier could not establish the result. One successful handoff does not certify a release matrix.

### Repeat the frozen comparison

Supply the four original Actions ZIPs in one directory, named for their suites. Artifact IDs in table order: `16159970704`, `16158659511`, `16159955243`, `16159860410`. This bulk replay also requires unzip. Each ZIP is checked against the original size and SHA-256 before it is used.

```sh
node scripts/check-candidate-callback-sdk-moves.mjs "$ORIGINAL_ZIPS" > "$WORK/comparison.json"
```

The frozen candidate exits 2. The release gate reports this separately under `localNativeCallbackDeployment`; it does not grant any new installed or relocated positions.

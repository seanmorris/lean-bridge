# The installed C and C++ iterator clients fail before their first pull

The C11 and C++20 clients pass when they load the packaged Dials library. With the unchanged package defaults, neither executable can find that library after the application and SDK move together. This explains four missing iterator-signature cases: C and C++, each from ordinary source and reviewed IR. It adds no passing case to the matrix.

| How the application found the SDK | Before installation | Installed in the original SDK | Same installed executable after moving the SDK |
| --- | --- | --- | --- |
| pkg-config, linked directly into `bin/` | — | Passes | Exit 127: the recorded search path names the original SDK |
| Shipped CMake config target | Passes from the build tree | Exit 127: the installed executable has no runtime search path | Exit 127 |

Every failure named the shipped `liblbc_dials.so`. The Lean finalizer did not run in those processes. The launch environment supplied no library search path, and neither application set its own rpath.

The [C caller](../../../tests/fixtures/native-immediate-cursor/consumer.c) checks typed factory and step errors, stale handles, thread affinity, exhaustion versus a yielded unit, and five closes. The [C++ caller](../../../tests/fixtures/native-immediate-cursor/consumer.cpp) also checks that destroying a cursor on a worker thread defers its close to the owner thread. On each successful execution the verifier checked the finalizer's `closed` file and the paths and hashes of the libraries selected by the loader. The earlier [native iterator test](../native-sync-iterators-20261125.md) established behavior; it did not establish that these same installed binaries run after relocation with stock metadata.

The [receipt](native-dials-deployment.json) records eight cache-disabled builds of the frozen candidate. The two builds of each target and route had identical package and receipt bytes. Both repetitions produced the same execution outcomes. The package writer for this profile is [c-task-package.mjs](https://github.com/seanmorris/lean-bridge/blob/226b7fe8db2bfef130b0587bcfabd9b218e1f759/src/release/c-task-package.mjs#L208-L221), not the writer for the plain-value SDK.

To reproduce on Linux x86-64 with the pinned Lean toolchain, C/C++, CMake, pkg-config, binutils and glibc, start with a clean checkout of the candidate and an empty work directory. Run the commands from the verifier checkout:

```sh
node scripts/build-candidate-wit-dials.mjs "$CANDIDATE_CHECKOUT" "$WORK/c" --target c
node scripts/build-candidate-wit-dials.mjs "$CANDIDATE_CHECKOUT" "$WORK/cpp" --target cpp
node scripts/check-candidate-native-dials.mjs "$WORK" \
  eedc934186ab0ebba8b78c52497ad7b390a9f826004b7d1c3fe42e2c878c1786 \
  b1ad3b88525a12937c40147442cc9c89785a3156abc41c3285316a9ac411492b "$WORK/diagnosis.json"
```

Exit 2 means the consumers ran and a deployment check failed. Exit 1 is an invalid input or failed verification. For a successor, build with `--revision FULL_SHA` and supply its independently verified author record hashes. Exit 0 requires both discovery methods on both source routes to work after installation **and** relocation, loading their own packaged libraries without a stale search path. This checks synchronous iterators, not async streams or the rest of the release.

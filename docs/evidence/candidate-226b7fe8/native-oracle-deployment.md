# Moving the Shop and Telemetry C and C++ packages

The original [native-oracle run](https://github.com/seanmorris/lean-bridge/actions/runs/48007325332/job/147276576566) verified public calls in both libraries. Its caller replaced the package's linker search path with `$ORIGIN/lib`. That established behavior, but not whether an ordinary consumer could move the installed package. We replayed the same C11 and C++20 callers using only the flags and imported targets shipped in the archives.

| Consumer stage | Passed | What the operating system found |
| --- | ---: | --- |
| CMake build tree | 8/8 | All runtime libraries came from the installed SDK. |
| pkg-config, original install | 8/8 | Same packaged libraries and oracle answers. |
| pkg-config, after moving the installation | 0/8 | The executable still searched the original absolute SDK path. |
| CMake, after installing the executable | 0/8 | The installed executable had no runtime search path. |
| CMake, after moving the installation | 0/8 | The packaged library was still missing from the loader's search path. |

The eight SDKs are Shop and Telemetry, each built from ordinary Lean source and reviewed IR, each consumed through C and C++. All eight include the correct library. The *loader* could not find it: `libshop_gmp.so` or `libtelemetry_gmp.so` for C, `libshop.so` or `libtelemetry.so` for C++. Relocation moved both the binaries and their SDK without changing the binaries. No caller linked again, set a loader variable, or installed the libraries globally. The 24 launch failures span 164 already-tested type positions; they are not 24 or 164 additional missing behaviors.

The [candidate's package generator](https://github.com/seanmorris/lean-bridge/blob/226b7fe8db2bfef130b0587bcfabd9b218e1f759/src/release/native-c-family.mjs#L139-L175) writes the SDK's library directory into the pkg-config link flags. The imported CMake target specifies where the library lives at build time, but no search path for a deployed executable. The receipt includes the ELF search path at each stage so the two failures can be distinguished without inferring them from the loader error.

## Reproduce

On x86-64 Linux with the Ubuntu 24.04 host ABI, install GCC/G++, CMake, pkg-config, binutils, tar, unzip and Node. Use the verifier checkout and the **original** uploaded ZIP (artifact 16144399393). The runner needs neither a Lean installation nor the producer checkout.

```sh
node scripts/check-candidate-oracle-deployment.mjs "$ORACLE_UPLOAD" > native-oracle-local.json
```

The [runner](../../../scripts/check-candidate-oracle-deployment.mjs) verifies the ZIP digest, both clean build receipts for each author route, and the exact package and caller bytes. It compares successful calls with the hosted observations, checks every runtime library loaded from the SDK, and checks that the executables have not changed after moving them. An incomplete trial or incompatible host is an error (exit 1), not a deployment verdict. A completed trial with a failing integration exits 2; all default stages must pass for exit 0. On Debian 12 with glibc 2.36, the bundled GMP fails to link because it requires `__isoc23_strtol@GLIBC_2.38`; use the recorded ABI for this replay.

The [full receipt](native-oracle-deployment.json) records the compiler, libc, original input hashes, oracle outcomes and ELF paths. The release gate reports it under `localNativeOracleDeployment`, independently of the installed-behavior count. A repair has to address **both** the absolute pkg-config path and the installed CMake consumer. Changing only the test to supply an RPATH would recreate the original evidence gap.

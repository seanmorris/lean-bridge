# Qualifying the repaired callback SDKs

This gate tests product commit [626b0b4](https://github.com/seanmorris/lean-bridge/commit/626b0b4db7f6669e33599e392d447527f08a2cb6). Its only change from e1955b8 makes the C++ sanitizer test recognize the SDK's verified library-directory alias in a stack trace. Its results do not change the [frozen candidate ledger](../candidate-226b7fe8/README.md).

Each suite builds its ordinary Lean project and its reviewed-IR counterpart twice in fresh directories, with the package build cache disabled. The original test still runs all of its assertions, including its compiler refusals and fault controls where present. A test helper keeps the exact package sets before the test removes its temporary files.

A second consumer compiles the original, digest-checked C11 or C++20 program using the installed pkg-config and CMake interfaces. After deleting the build tree, it moves both executables and the SDK without relinking. It checks the public output and the identity of each library actually selected by the loader. An unchanged source tree, header and binding model are required for comparison with the earlier callback observations. A success in one suite does not qualify any other suite or release.

## Reproduce one suite

Use a clean product checkout at the commit above and a separate verifier checkout containing [the runner](../../../scripts/run-successor-callback-qualification.mjs). On Ubuntu 24.04 x86-64 install the pinned Lean toolchain, Node 22, GCC/G++, Boost headers, CMake, pkg-config and the dependencies listed in [the workflow](../../../.github/workflows/successor-callback-sdk.yml). Set `LEAN_BRIDGE_LEAN_PREFIX` to the pinned compiler prefix. Run from the verifier with a **new** output directory:

```sh
node scripts/run-successor-callback-qualification.mjs \
  /absolute/path/to/product cpp-structured-callables /absolute/path/to/output
```

The other suite names are `c-callables`, `cpp-callables` and `c-structured-callables`. On success, `comparison.json` identifies both builds' common archive and binding hashes for each route. Under `first/` and `second/` are the original TAP, reports, models, package receipts and deployment observations. Successful hosted uploads keep one copy of each byte-identical archive under `first/`; failed jobs keep both originals. A missing comparison or unsuccessful job is not a pass.

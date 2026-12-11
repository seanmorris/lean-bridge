# Qualifying the repaired callback SDKs

This gate tests product commit [626b0b4](https://github.com/seanmorris/lean-bridge/commit/626b0b4db7f6669e33599e392d447527f08a2cb6). Its only change from e1955b8 makes the C++ sanitizer test recognize the SDK's verified library-directory alias in a stack trace. Its results do not change the [frozen candidate ledger](../candidate-226b7fe8/README.md).

Each suite builds its ordinary Lean project and its reviewed-IR counterpart twice in fresh directories, with the package build cache disabled. The original test still runs all of its assertions, including its compiler refusals and fault controls where present. A test helper keeps the exact package sets before the test removes its temporary files.

A second consumer compiles the original, digest-checked C11 or C++20 program using the installed pkg-config and CMake interfaces. After deleting the build tree, it moves both executables and the SDK without relinking. It checks the public output and the identity of each library actually selected by the loader. An unchanged source tree, header and binding model are required for comparison with the earlier callback observations. A success in one suite does not qualify any other suite or release.

## Hosted results

All four jobs in [run 48861555942](https://github.com/seanmorris/lean-bridge/actions/runs/48861555942) passed. The verifier independently authenticated the job and original upload for each suite, verified the complete package-set receipts against the archived bytes, matched both builds' TAP and deployment records, and checked the exercised source positions against the original public caller and binding model.

| Verified upload | Checks per public caller execution | Distinct positions witnessed | Previously attributed to this suite |
| --- | ---: | ---: | ---: |
| [C primitive callbacks](c-callables-hosted.json) | 47,037 | 154 | 90 |
| [C++ primitive callbacks](cpp-callables-hosted.json) | 23,896 | 154 | 90 |
| [C structured callbacks](c-structured-callables-hosted.json) | 5,999 | 60 | 40 |
| [C++ structured callbacks](cpp-structured-callables-hosted.json) | 9,366 | 60 | 40 |

The [coverage comparison](callback-coverage.json) joins the successor witnesses to the frozen matrix by exact position ID. **All 260** previously attributed open deployment positions have matching successor observations. The same callers covered **168 more** open IDs for which the frozen ledger had selected a different witness. These 428 matches are evidence for the successor SDKs, not retroactive passes for the frozen archives or a complete successor release count.

## Reproduce one suite

Use a clean product checkout at the commit above and a separate verifier checkout containing [the runner](../../../scripts/run-successor-callback-qualification.mjs). On Ubuntu 24.04 x86-64 install the pinned Lean toolchain, Node 22, GCC/G++, Boost headers, CMake, pkg-config and the dependencies listed in [the workflow](../../../.github/workflows/successor-callback-sdk.yml). Set `LEAN_BRIDGE_LEAN_PREFIX` to the pinned compiler prefix. Run from the verifier with a **new** output directory:

```sh
node scripts/run-successor-callback-qualification.mjs \
  /absolute/path/to/product cpp-structured-callables /absolute/path/to/output
```

The other suite names are `c-callables`, `cpp-callables` and `c-structured-callables`. On success, `comparison.json` identifies both builds' common archive and binding hashes for each route. Under `first/` and `second/` are the original TAP, reports, models, package receipts and deployment observations. Successful hosted uploads keep one copy of each byte-identical archive under `first/`; failed jobs keep both originals. A missing comparison or unsuccessful job is not a pass.

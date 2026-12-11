# Successor package checks for VO #1224

The successor fixes two failures observed on `226b7fe8`: installed Linux applications could lose their shared libraries after a move, and the Perl binding could report success after Lean rejected a callback reply. These are local runs on **rebuilt** releases. They do not change the verdict for the frozen archives or certify other interfaces.

| Rebuilt release | Consumer check | Record |
| --- | --- | --- |
| Dials C and C++ | Each of eight builds passed the CMake and direct pkg-config clients, both installed and moved. The clients used their own libraries and ran the Lean close finalizer. | [Native Dials](native-dials.json) |
| Dials WIT | Four builds passed the original native Wasmtime caller before and after moving, without relinking or setting a loader path. The unchanged trap guest still failed as expected. | [WIT Dials](wit-dials.json) |
| Primitive callbacks, C | The original ordinary-source caller passed 47,037 checks per execution through both discovery methods, including after the move. | [C ordinary](c-callbacks-ordinary.json) |
| Primitive callbacks, C++ | Both author routes passed 23,896 checks per execution. The loader selected the moved SDK, not the original directory. | [C++ ordinary](cpp-callbacks-ordinary.json), [C++ reviewed](cpp-callbacks-reviewed.json) |
| Optional bounded callback replies, Perl | All 32 installations passed in place and after relocation. Each ran nine valid checks, a Perl exception control, and six invalid replies followed by valid calls. | [Perl matrix](perl-callbacks.json) |

The Dials builds used packaging commit `c3ff46348ecd6825b8754717b24734bb3f7564ec`: ordinary source and independently reviewed IR, twice per target with the build cache off. Each repetition produced identical package and receipt bytes. The installed executables contain `$ORIGIN/../lib`; the packaged response file is read at link time, not by the running application. The [fast regression](../../../tests/linux-sdk-layout.test.mjs) puts a library returning a *different* answer at the old installation path.

The Perl producer used `cdd19a706038ca76ab877fd6060ef41ca8a07d83` on glibc 2.39, with the package's default 2.38 minimum. Its four archive sets cover both author routes, each built twice. We tested Perl 5.36.3 and 5.38.2, threaded and unthreaded, with prebuilt XS and locally compiled XS. Returning five where Lean required `Fin 5` raised a Perl exception. The continuation never ran; the next independent valid call returned 101. The same check rejected a present value at bound zero and values at or above a bound wider than 64 bits.

## Reproduce

Use the pinned [verifier checkout](https://github.com/seanmorris/lean-bridge/tree/7a01acb4a5f9f630ae0ddf50e8b7192d4fa881ff), a separate clean product checkout, and empty output directories. Supply the pinned Lean 4.32.2 compiler, GNU/Linux native toolchain, CMake, pkg-config, wasm-tools and Wasmtime C API. The Perl check also needs the four named interpreter builds and a host meeting the package's glibc floor.

- [C and C++ Dials instructions](https://github.com/seanmorris/lean-bridge/blob/7a01acb4a5f9f630ae0ddf50e8b7192d4fa881ff/docs/evidence/candidate-226b7fe8/native-dials-deployment.md): pass `--revision` with the packaging commit above to both builds. Check their new `author.json` digests, not the frozen digests.
- [WIT Dials instructions](https://github.com/seanmorris/lean-bridge/blob/7a01acb4a5f9f630ae0ddf50e8b7192d4fa881ff/docs/evidence/candidate-226b7fe8/wit-dials-deployment.md): use the same revision and run the stock check without `--probe-repair`.
- [Callback handoff checker](https://github.com/seanmorris/lean-bridge/blob/7a01acb4a5f9f630ae0ddf50e8b7192d4fa881ff/docs/evidence/candidate-226b7fe8/native-callback-sdk-moves.md): use the original project for the specified route and pass `--repo-caller` and the authenticated digest of the new handoff.
- [Perl matrix instructions](https://github.com/seanmorris/lean-bridge/blob/7a01acb4a5f9f630ae0ddf50e8b7192d4fa881ff/docs/evidence/candidate-226b7fe8/perl-option-fin-boundaries.md): pass the Perl producer commit above as the fourth producer argument. For this run, the independently hashed author record was `74d2552d67b70aa86a83e0503e219d5b4ba833d8463a6e39b89df83f2d17744b`.

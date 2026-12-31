# PHP extension shutdown on Linux x86-64

**VO #2642 · 30 December 2026 · Diagnostic only**

The PHP 8.5.10 command-line extension covers 6 operations and 2 live View sites. On both routes, strict and weak callers each passed 262 checks, including 49 expected refusals. The two typing modes differed on 19 of 47 calls. For example, PHP converted `7.5` to `7` for a weak caller when the extension declared `int|string`. The `mixed` entry point checked the original value and rejected `7.5` in both modes.

The extension lets the library finish a visit before propagating `exit` or a memory error. That released the pin in the callback tests. PHP FFI still has the [callback limit](../php/README.md). The matrix tracks FFI. The extension covers only part of the interface.

## What happened when PHP unloaded the libraries

The [original comparison](../php/README.md#unloading-at-process-exit) used 300 processes per variant and route. The replay used 100. Each count below includes both authoring routes and shows processes that ended with a signal over the total number of processes.

| How the caller loaded the runtime | Original comparison | Replay from SDK archives |
| --- | ---: | ---: |
| Extension, ordinary link | 105 / 1,200 | 81 / 400 |
| Extension, `-z nodelete` | 0 / 1,200 | 0 / 400 |
| `FFI::cdef` with a library path | 101 / 600 | 64 / 200 |
| FFI client that retains the libraries | 0 / 600 | 0 / 200 |

For each extension build, half of the processes made no call and half opened and destroyed a session. In the ordinary link replay, 47 processes ended with a signal without making a call and 34 did so after destroying the session. The [ordinary](ordinary-zend-php.json) and [reviewed](reviewed-zend-php.json) reports keep the counts separate. The original investigation found a Lean runtime thread still active while the main thread unloaded the library.

The retained builds completed these runs on a non-thread-safe CLI. A server that executes many requests in one process needs its own tests. The counts vary with machine load.

## Replay from the combined ZIP

From `research/vo2627/m8`, run the first two commands to verify both sets of saved records. The last command builds and tests the extension and its two controls. It intentionally runs the unload cases in disposable child processes with core dumps disabled.

```bash
bash php/run.sh check
python3 php-replay/check.py
PHP=/app/.toolchains/php-8.5.10-ffi/bin/php UNLOAD_RUNS=100 bash php-install.sh zend
```

Use PHP 8.5.10 with FFI, its matching `php-config`, GCC 12.2, binutils 2.40, and the [native replay tools](../native/README.md#replay). Set `PHP_CONFIG` if it is outside the PHP binary directory. The installer extracts and verifies both SDKs and the runtime in a private directory. It builds all modules from source. The verifier compares the results for each route byte for byte, reports the variable shutdown counts, and rejects a signal in any variant that keeps the libraries loaded.

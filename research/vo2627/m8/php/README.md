# PHP callers for the installed M4 to M6 packages

**VO #2642 · 30 December 2026**

This directory covers PHP native in two ways. Through FFI, a PHP client loads the installed shared libraries of the M4 to M6 fixture and calls every copied operation, every dictionary operation, and the live View interface. It ran against the ordinary and the reviewed package, with strict and with weak callers, on PHP 8.5.10 and PHP 8.2.36. Both library orders on each version and typing mode recorded the same 1,829 checks and 351 expected refusals, and the two routes agree on everything except their identities.

A hand-written Zend extension links against the same libraries. It wraps a few operations of each capability, enough to compare what PHP does at the boundary of an extension with what it does through FFI. It is no qualification of the whole interface. Two results from it apply to FFI as well: [a caller's typing mode changes what an extension receives](#declared-types-and-the-two-typing-modes), and [unloading the package at process exit can end the process with a signal](#unloading-at-process-exit).

The [32-bit PHP-Wasm study](../php-wasm/README.md) has its own client, extension, release records and loading tests.

| M8 cell | Copies | Dictionaries | Live Views |
| --- | --- | --- | --- |
| PHP native, FFI, ordinary | pass | pass | pass through the [scoped client](#failure-and-cleanup) |
| PHP native, FFI, reviewed | pass | pass | pass through the scoped client |
| PHP native, Zend extension, ordinary | 2 of 26 operations pass | 2 of 5 operations pass | 2 of 7 sites pass |
| PHP native, Zend extension, reviewed | 2 of 26 operations pass | 2 of 5 operations pass | 2 of 7 sites pass |
| PHP-Wasm, startup and lazy | pass | pass | pass with both extensions loaded before visits |

## What ran through FFI

[`ffi/Vo.php`](ffi/Vo.php) is the client. It reads the four installed C headers, loads `libvo_copies.so` and `libvo_views.so` by absolute path, and converts values by the field names of the C types. It has no generated code and needs no extension besides FFI.

| Caller | Checks | Refusals | Refused in PHP | Refused by the package |
| --- | ---: | ---: | ---: | ---: |
| [`copies.php`](ffi/copies.php), 26 operations | 624 | 90 | 73 | 17 |
| [`dictionaries.php`](ffi/dictionaries.php), 5 operations | 180 | 29 | 13 | 16 |
| [`views.php`](ffi/views.php), 7 sites | 1,025 | 232 | 26 | 206 |
| Total | 1,829 | 351 | 112 | 239 |

The counts include repeated checks and the recovery check after each refusal. Every caller ends with nothing live in the package.

[`layout.php`](ffi/layout.php) adds 305 checks of its own. It compares the size, alignment, and 198 field offsets that FFI computes for 53 types with `metadata/sizes.txt`, which the package's C compiler measured. It also shows that FFI refuses to load a declaration the libraries lack, so all 63 declared functions resolved.

The records are [ordinary](evidence/ffi/ordinary.json) and [reviewed](evidence/ffi/reviewed.json). They name no PHP version and were byte-identical across the two PHP versions and across both builds of each route.

## What PHP does to the values

**Exact integers.** The client takes a natural number as a non-negative int or as a canonical decimal string, and returns an int up to `PHP_INT_MAX` and a decimal string above it. The conversion is plain PHP and uses neither GMP nor BCMath. A float, a negative number, a padded string such as `"01"`, and `"1e3"` are refused in PHP. 2^521 − 1 round-trips.

**Numeric-string keys.** PHP turns an array key such as `"10"` into the int 10. The client therefore never returns a dictionary as a PHP map. It returns a list of pairs whose keys are strings. Of 22 test keys, a PHP map turned exactly five into ints: `"-1"`, `"0"`, `"10"`, `"2"`, and `"9223372036854775807"`. Keys such as `"007"`, `"00"`, `"-0"`, `"1e3"`, and `"9223372036854775808"` stay strings. Casting each key back to a string restores every key. `array_merge` renumbers the five int keys and loses them. `ksort` needs `SORT_STRING` to give the package's order. Pairs rebuilt from a map without the cast are refused in PHP, because a key must be a string.

**Strict and weak callers.** The client's methods take `mixed` and check each value themselves, so `declare(strict_types=1)` in the caller changes nothing the package sees. An int offered as a key is refused in both modes. The only recorded difference is the caller's own function with a `string` parameter: it refuses an int in strict mode and converts it in weak mode.

**Limits.** The deepest accepted values are the lines M7 measured from C and JavaScript: 63 steps for a tree, 62 for pairs, 42 for the outline, and 31 for the nested shape. One more step is refused by the package with status 2. A value 5,000 levels deep is refused in PHP before the package is called.

## Failure and cleanup

[`faults.php`](ffi/faults.php) ends a process in fourteen ways while one owner and one borrow are open. A shutdown function then asks the package what it holds and destroys the context.

| The script ends by | Exit status | `vo_destroy` at shutdown |
| --- | ---: | ---: |
| returning | 0 | 0 |
| `exit(7)` | 7 | 0 |
| an uncaught exception | 255 | 0 |
| a call to an undefined function | 255 | 0 |
| exceeding the memory limit | 255 | 0 |
| an exception thrown inside a visit callback and caught by the caller | 0 | 0 |
| an uncaught error inside a visit callback | 255 | 0 |
| `exit(9)` inside a visit callback | 9 | 0 |
| exceeding the memory limit inside a visit callback | 255 | 0 |
| an uncaught exception inside a visit callback | 255 | 0 |
| `exit(11)` inside a nested visit | 11 | 0 |
| direct FFI control with `exit(9)` | 255 | 7 |
| direct FFI control with a memory limit | 255 | 7 |
| direct FFI control with a thrown exception | 255 | 7 |

The client calls `vo_retain` and returns from FFI before invoking user code. An extra owner keeps the value alive even if the callback closes its parent. Each visit consumes a slot and can fail before entry. The client refuses destruction during a visit, with a maximum of 128 active visits per session. It releases the owner in `finally` and registers a shutdown handler when the first session opens. The handler closes outstanding visit owners even when PHP skips `finally`. A later shutdown handler observed one original owner and one child, created a new root and destroyed the context. No process in these fourteen scenarios ended with a signal.

The three controls pass PHP directly into `vo_visit`. PHP can jump over its native frame. Status 7 records the surviving pin. Keep user callbacks on the scoped client. The shutdown tests cover PHP CLI behavior with handlers registered in that order. They give no guarantee for forced process termination or a server that reuses requests.

The [timing client](ffi/measure.php) also checks failed retention, 128 nested visits, refusal at 129, two suspended Fibers, out-of-order completion and abandonment. The [access study](../access.md) records reads, edits, memory and cleanup.

A View object closes its token when PHP destroys it. The View suite shows this for a scope that ends, for a dropped reference, for an exception that unwinds past an owner, and for a reference cycle, which stays open until the cycle collector runs.

## Stack

The [PHP build record](evidence/ffi/ordinary-php.json) holds what depends on the PHP binary. On PHP 8.5.10 the deepest tree copies and snapshots on the main stack and inside a Fiber of 2 MiB, 512 KiB, 256 KiB, and 128 KiB. At 64 KiB PHP's own stack check stops the script when it compares the copied tree with the original.

One control uses no package. PHP alone ends with signal 11 when it frees a 5,000-level array inside a 256 KiB Fiber, and frees it at 512 KiB. That is why the 5,000-level refusal is measured on the main stack.

## The Zend extension

[`zend/vozend.c`](zend/vozend.c) wraps `checked` and `tree`, `entry_trees` and `bad_entries`, and Views at the tree site and the tree dictionary site. [`zend/build.sh`](zend/build.sh) compiles it with warnings as errors against the installed headers and links it with `-lvo_copies -lvo_views`. It was built for PHP 8.5.10, the only PHP here with development headers.

[`zend/checks.php`](zend/checks.php) recorded 262 checks and 49 expected refusals per route and typing mode: 24 refusals before the package was called and 25 by the package. They repeat the value rules above through the extension: exact integers up to 2^521 − 1, canonical order for the same 22 keys, the 63-step depth line, and View lifetimes. The package itself refuses a key that is not UTF-8 with status 1. The records are [ordinary](evidence/zend/ordinary.json) and [reviewed](evidence/zend/reviewed.json).

### Declared types and the two typing modes

The FFI client takes `mixed` and checks every value itself, so strict and weak callers see the same thing. An extension declares parameter types, and PHP checks and converts the arguments before the extension runs. Of 47 recorded calls, 19 differ between the two modes. In each of the 19 the strict caller gets a `TypeError`.

| Call | Strict caller | Weak caller |
| --- | --- | --- |
| `lookup(10)`, key declared `string` | `TypeError` | finds the key `"10"` |
| `lookup(true)` | `TypeError` | finds the key `"1"` |
| `lookup(null)` | `TypeError` | finds the key `""`, with a deprecation notice |
| `child(1.5)`, index declared `int` | `TypeError` | child 1, with a deprecation notice |
| `checked(7.5, 1)`, number declared `int\|string` | `TypeError` | 7, with a deprecation notice |
| `checked_exact(7.5, 1)`, number declared `mixed` | `TypeError` | `TypeError` |

The fifth row is the one that matters for exact integers. PHP turns a weak caller's 7.5 into 7 before the extension sees it. `vozend_checked_exact` declares `mixed` and accepts only an int or a canonical decimal string, in both modes. An extension that must keep natural numbers exact has to declare them that way.

PHP converts nothing inside an array, so a float leaf or an int key is a `TypeError` in both modes. An extension function refuses an extra argument with `ArgumentCountError`. A PHP function ignores it.

### What an extension can clean up

[`zend/faults.php`](zend/faults.php) ends a process in ten ways, nine of them the FFI caller's, and never destroys the context itself. The extension writes its own report when the module shuts down, after the last PHP code has run. In all ten scenarios that report shows one context opened, the same context destroyed by its free handler, none left busy, and nothing live in the package. PHP calls the free handler of every object when a request ends, after a fatal error too.

The two bindings use different mechanisms to keep a visit safe.

| Inside a visit callback | FFI | Zend extension |
| --- | --- | --- |
| an exception | released on unwind | released |
| `exit(9)` | exit status 9, context destroyed | exit status 9, context destroyed |
| a memory limit | context destroyed | context destroyed |

An exception and `exit` both come back to the extension as a pending exception, and its callback returns to the package normally. A memory limit is a `longjmp`. The extension catches it, lets the package return and unpin the view, and then lets the jump continue. It does the same while it reads a result: when PHP ran out of memory during the conversion of 60,000 leaves, the extension released the result before the jump went on.

A control build of the same source without those two guards shows what they do. After the memory limit in a callback the context stayed busy and could not be destroyed. After the memory limit while reading a result, 60,001 values stayed live. The exception and `exit` scenarios gave the same result with and without the guards.

### Unloading at process exit

PHP calls `dlclose` on every extension when the process shuts down. For an extension linked against the package in the ordinary way, that unmaps `libleanshared.so` while a thread of the Lean runtime is still running, and the process sometimes ends with signal 11 after the script has finished. A core file showed the main thread in `zend_unload_modules` and `dlclose`, and the other thread in `lean::lthread::imp::_main`.

[`zend/unload.php`](zend/unload.php) holds scripts that end normally. The harness ran each 300 times per route, one run of each in turn, and counted the runs a signal ended.

| How the package was loaded | Script | ordinary | reviewed |
| --- | --- | ---: | ---: |
| Extension, ordinary link | calls nothing | 22 | 37 |
| Extension, ordinary link | opens a session and destroys it with status 0 | 19 | 27 |
| Extension, linked with `-z nodelete` | calls nothing | 0 | 0 |
| Extension, linked with `-z nodelete` | opens and destroys a session | 0 | 0 |
| `FFI::cdef` with a library path | opens and destroys a session | 32 | 69 |
| The FFI client of this directory | opens and destroys a session | 0 | 0 |

The crash does not depend on the session. It happens when the script never calls the package, and when the session was destroyed cleanly first. It depends on the unload. `build.sh` therefore links the extension with `-z nodelete`, and the recorded checks ran on that build.

The usual FFI form has the same fault. `FFI::cdef` with a library path closes that library when its object is freed. The client here opens both libraries through `dlopen` and never closes them, which is why the FFI runs above never ended with a signal. The counts are chance and change with machine load. Other runs of the ordinary-link control here gave between 1 of 200 and 37 of 300. They are in the [PHP build record](evidence/zend/ordinary-php.json), which a replay does not compare.

Marking the package's own libraries `nodelete` when they are linked would protect every host that unloads them. That was not tried here.

## Caveats

- Only the command line was run. PHP's default `ffi.enable=preload` allows `FFI::cdef` in the CLI and in preloaded files only, so a web server needs preloading or `ffi.enable=1`.
- Both PHP builds are 64-bit and not thread-safe. A thread-safe build was not tried.
- The archive replay installs a private copy of `lib/libleanshared.so` from the verified Lean 4.37.1 runtime archive. Its digest is recorded with the other thirteen installed files.
- The libraries are loaded with `RTLD_GLOBAL` and stay loaded for the life of the process.
- The stack results are observations of these two PHP builds, not minimum safe sizes.
- The extension covers 6 operations and 2 View sites, was built for PHP 8.5.10 only, and refuses to compile for a thread-safe PHP because it keeps process-wide counters.
- The CLI runs one request per process. A server runs many, and module shutdown then comes once at the end. That was not tried.

## Replay

`bash run.sh check` verifies the recorded evidence with Node alone. `bash run.sh replay` copies the FFI client and each package into an empty directory, runs every caller again, and requires the same records. It took 14 to 19 seconds here on two low-priority CPUs. `bash run.sh zend` does the same for the extension: it builds three modules per route with the C compiler and `php-config`, runs the checks and the exit scenarios, and requires the same records. The unload counts are reported and not compared, except that the three variants that never crashed must stay at zero. It took 34 to 47 seconds here with the default 100 runs per variant.

Both read `PACKAGES` (the directory that holds `ordinary1` and `reviewed1`, default `/app/build/vo2645/installed`), `PHP` (a 64-bit PHP 8.2 or later with FFI), `NODE`, and `WORK`. `replay` also reads `PHP_OTHER` (an optional second PHP that must observe the same). `zend` also reads `PHP_CONFIG`, `CC`, and `UNLOAD_RUNS` (default 100 per variant). Before each route it checks the four installed C headers against the recorded digests. The record was made with:

```
PHP=/app/.toolchains/php-8.5.10-ffi/bin/php PHP_OTHER=/usr/bin/php bash run.sh replay
PHP=/app/.toolchains/php-8.5.10-ffi/bin/php UNLOAD_RUNS=300 bash run.sh zend
```

Child processes run with core dumps disabled. No binary is stored here.

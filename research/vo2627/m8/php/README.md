# PHP callers for the installed M4 to M6 packages

**VO #2642 · 30 December 2026**

This directory covers PHP native through FFI. A PHP client loads the installed shared libraries of the M4 to M6 fixture and calls every copied operation, every dictionary operation, and the live View interface. It ran against the ordinary and the reviewed package, with strict and with weak callers, on PHP 8.5.10 and PHP 8.2.35. All four combinations per route recorded the same 1,829 checks and 351 expected refusals, and the two routes agree on everything except their identities.

The Zend extension and PHP-Wasm have no evidence here. PHP-Wasm needs a 32-bit build of the fixture, which no producer emits yet.

| M8 cell | Copies | Dictionaries | Live Views |
| --- | --- | --- | --- |
| PHP native, FFI, ordinary | pass | pass | pass |
| PHP native, FFI, reviewed | pass | pass | pass |
| PHP native, Zend extension | not recorded | not recorded | not recorded |
| PHP-Wasm, startup and lazy | no 32-bit package | no 32-bit package | no 32-bit package |

## What ran

[`ffi/Vo.php`](ffi/Vo.php) is the client. It reads the four installed C headers, loads `libvo_copies.so` and `libvo_views.so` by absolute path, and converts values by the field names of the C types. It has no generated code and needs no extension besides FFI.

| Caller | Checks | Refusals | Refused in PHP | Refused by the package |
| --- | ---: | ---: | ---: | ---: |
| [`copies.php`](ffi/copies.php), 26 operations | 624 | 90 | 73 | 17 |
| [`dictionaries.php`](ffi/dictionaries.php), 5 operations | 180 | 29 | 13 | 16 |
| [`views.php`](ffi/views.php), 7 sites | 1,025 | 232 | 24 | 208 |
| Total | 1,829 | 351 | 110 | 241 |

The counts include repeated checks and the recovery check after each refusal. Every caller ends with nothing live in the package.

[`layout.php`](ffi/layout.php) adds 305 checks of its own. It compares the size, alignment, and 198 field offsets that FFI computes for 53 types with `metadata/sizes.txt`, which the package's C compiler measured. It also shows that FFI refuses to load a declaration the libraries lack, so all 63 declared functions resolved.

The records are [ordinary](evidence/ffi/ordinary.json) and [reviewed](evidence/ffi/reviewed.json). They name no PHP version and were byte-identical across the two PHP versions and across both builds of each route.

## What PHP does to the values

**Exact integers.** The client takes a natural number as a non-negative int or as a canonical decimal string, and returns an int up to `PHP_INT_MAX` and a decimal string above it. The conversion is plain PHP and uses neither GMP nor BCMath. A float, a negative number, a padded string such as `"01"`, and `"1e3"` are refused in PHP. 2^521 − 1 round-trips.

**Numeric-string keys.** PHP turns an array key such as `"10"` into the int 10. The client therefore never returns a dictionary as a PHP map. It returns a list of pairs whose keys are strings. Of 22 test keys, a PHP map turned exactly five into ints: `"-1"`, `"0"`, `"10"`, `"2"`, and `"9223372036854775807"`. Keys such as `"007"`, `"00"`, `"-0"`, `"1e3"`, and `"9223372036854775808"` stay strings. Casting each key back to a string restores every key. `array_merge` renumbers the five int keys and loses them. `ksort` needs `SORT_STRING` to give the package's order. Pairs rebuilt from a map without the cast are refused in PHP, because a key must be a string.

**Strict and weak callers.** The client's methods take `mixed` and check each value themselves, so `declare(strict_types=1)` in the caller changes nothing the package sees. An int offered as a key is refused in both modes. The only recorded difference is the caller's own function with a `string` parameter: it refuses an int in strict mode and converts it in weak mode.

**Limits.** The deepest accepted values are the lines M7 measured from C and JavaScript: 63 steps for a tree, 62 for pairs, 42 for the outline, and 31 for the nested shape. One more step is refused by the package with status 2. A value 5,000 levels deep is refused in PHP before the package is called.

## Failure and cleanup

[`faults.php`](ffi/faults.php) ends a process in ten ways while one owner and one borrow are open. A shutdown function then asks the package what it holds and destroys the context.

| The script ends by | Exit status | `vo_destroy` at shutdown |
| --- | ---: | ---: |
| returning | 0 | 0 |
| `exit(7)` | 7 | 0 |
| an uncaught exception | 255 | 0 |
| a call to an undefined function | 255 | 0 |
| exceeding the memory limit | 255 | 0 |
| an exception thrown inside a visit callback and caught by the caller | 0 | 0 |
| an uncaught error inside a visit callback | 255 | 0 |
| `exit(9)` inside a visit callback | 255 | 7 |
| exceeding the memory limit inside a visit callback | 255 | 7 |
| an exception inside a callback without the client's guard | 255 | 7 |

No scenario ended with a signal. The shutdown function ran every time and the context still served a new root.

Status 7 means a view was still pinned. PHP stops with "Throwing from FFI callbacks is not allowed" when anything leaves an FFI callback, and it does so by jumping over the package's frame, so `vo_visit` never returns and never unpins. The client avoids this for exceptions: it catches whatever the callback throws, lets the package return, and throws the same object again. It cannot do so for `exit` or for a memory limit, which PHP does not let a script catch. In those cases the context stays busy until the process ends, and `exit(9)` reports status 255.

A View object closes its token when PHP destroys it. The View suite shows this for a scope that ends, for a dropped reference, for an exception that unwinds past an owner, and for a reference cycle, which stays open until the cycle collector runs.

## Stack

The [PHP build record](evidence/ffi/ordinary-php.json) holds what depends on the PHP binary. On PHP 8.5.10 the deepest tree copies and snapshots on the main stack and inside a Fiber of 2 MiB, 512 KiB, 256 KiB, and 128 KiB. At 64 KiB PHP's own stack check stops the script when it compares the copied tree with the original.

One control uses no package. PHP alone ends with signal 11 when it frees a 5,000-level array inside a 256 KiB Fiber, and frees it at 512 KiB. That is why the 5,000-level refusal is measured on the main stack.

## Caveats

- Only the command line was run. PHP's default `ffi.enable=preload` allows `FFI::cdef` in the CLI and in preloaded files only, so a web server needs preloading or `ffi.enable=1`.
- Both PHP builds are 64-bit and not thread-safe. A thread-safe build was not tried.
- `lib/libleanshared.so` is a link to the local Lean 4.37.1 toolchain. Its digest is recorded with the other thirteen installed files.
- The libraries are loaded with `RTLD_GLOBAL` and stay loaded for the life of the process.
- The stack results are observations of these two PHP builds, not minimum safe sizes.

## Replay

`bash run.sh check` verifies the recorded evidence with Node alone. `bash run.sh replay` copies the client and each package into an empty directory, runs every caller again, and requires the same records. It took about 15 seconds here on two low-priority CPUs.

A replay reads `PACKAGES` (the directory that holds `ordinary1` and `reviewed1`, default `/app/build/vo2645/installed`), `PHP` (a 64-bit PHP 8.2 or later with FFI), `PHP_OTHER` (an optional second PHP that must observe the same), `NODE`, and `WORK`. Before each route it checks the four installed C headers against the recorded digests. The record was made with:

```
PHP=/app/.toolchains/php-8.5.10-ffi/bin/php PHP_OTHER=/usr/bin/php bash run.sh replay
```

The [archive installer](../php-install.sh) extracts and verifies both packages and the shared runtime from the ZIP. It copies the runtime into each private installation. The second interpreter is optional. When present it must reproduce the primary interpreter’s layout, suites and shutdown observations. The verifier reports its version separately. Only the primary interpreter runs the stack probes.

Child processes run with core dumps disabled. No binary is stored here.

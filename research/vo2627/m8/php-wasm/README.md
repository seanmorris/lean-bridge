# A PHP-Wasm caller for the M4 to M6 packages, built for wasm32

**VO #2642 · 30 December 2026 · PHP-Wasm 0.1.0 on Node 22.24.0, Linux x86-64**

The fixture of the verified native packages was built for wasm32 and loaded into PHP 8.4.1 inside PHP-Wasm, where a PHP int has 32 bits. Both authoring routes passed all 26 copied operations, the 5 dictionary operations, and live Views at all 7 sites. Each caller ran with its extension loaded at startup and loaded by `dl()`, as a strict caller and as a weak one. The three installed suites counted exactly what they counted through FFI on 64-bit PHP: 1,829 checks and 351 expected refusals. With the callers written for this host, each route made 2,402 checks.

| M8 cell | Copies | Dictionaries | Live Views |
| --- | --- | --- | --- |
| PHP-Wasm, Zend extension, ordinary | pass | pass | pass |
| PHP-Wasm, Zend extension, reviewed | pass | pass | pass |

This is a research build. No product code changed, and the wasm32 package exists only as the archives named under [Replay](#replay).

Six results shape how a program can use the package here:

- [A number past 2,147,483,647 is text](#integers-on-32-bits). PHP turns a larger integer literal into a float, and the client refuses every float.
- [The size line moved](#differences-from-64-bits). The largest text the package copies is 8,388,568 bytes, 32 more than on 64 bits. The depth and width lines did not move.
- [`dl()` inside a visit block loses the instance](#loading). Load both extensions before a visit starts.
- [A fatal error is a jump](#abrupt-ends). The extension stops it at the callback's edge. Without that the context can never be destroyed.
- [The package outlives a PHP request](#one-instance-many-requests). A refresh keeps its memory, so the client destroys a context that PHP forgets.
- [PHP cannot free an array nested about 6,800 levels deep](#limits-of-the-host). The JavaScript stack overflows and the run ends.

## The producer

The generic producer for copied transport already supports 32-bit inputs.

`src/backends/c/native-graph-adapters.mjs:472` exports `generateNativeCopiedGraphAdapters(ir, abi, { wordBits })`, and the product's own PHP-Wasm path calls it with 32. The research lowering in `m4/lower.mjs:96` calls it with no option and always gets 64. [`lower32.mjs`](lower32.mjs) builds the same inputs, regenerates the recorded 64-bit `native.c` and both headers byte for byte as its control, and then asks for 32 bits: 31 operations and 53 types. The two graph headers are identical at both widths and equal the native package's. Only `native.c` differs.

What stood in the way, each seen with PHP-Wasm's pinned Emscripten 3.1.68:

1. **The recorded transport refuses a 32-bit target.** `native.c:7: error: static assertion failed due to requirement 'sizeof(unsigned long) == 8': native graph transport requires 64-bit Lean`. The 32-bit file from the same generator compiles.
2. **The owner code pins x86-64 sizes.** `m6/live/owners.c:35: error: static assertion failed due to requirement 'sizeof(struct probe_checked_nat_t) == 80': wrong carrier sizes`, with the note `expression evaluates to '40 == 80'`. The eight sizes on wasm32 are 40, 28, 36, 24, 52, 60, 32, and 32. On x86-64 they are 80, 56, 72, 48, 104, 120, 48, and 32. [`build.sh`](build.sh) sets the wasm32 numbers in its copy, where `../native/link.sh` already patches the same file. With them the file compiles under `-Wall -Wextra -Werror`.
3. **The research build scripts are native only.** `m4/build.mjs` and `m5/build.mjs` set `wordBits: 64, platform: "linux-x64"`, assert the host platform, and stamp `cc`, `ld`, `strip`, `leanc`, and eleven static archives. The three `compile.sh` files call `leanc`, `cc`, and `ld -r`.
4. **There is no Std for Wasm.** `scripts/build-lean-runtime.sh:140` builds `Init` only, and `m2/Portable.lean:1` imports `Std.Data.HashMap.Basic`. The five compiled modules need exactly one Std symbol, `initialize_Std_Data_HashMap_Basic`. The build compiled that module and the seven Std modules it imports for wasm32, in `/app/build/vo2642-wasm-std`. The release records name each of the eight objects by its digest.
5. **No Lean 4.37.1 runtime side module existed.** The PHP-Wasm compiler-inputs archive found on this machine, `lean-bridge-php-wasm-inputs-30ca997151efdf111cef.tgz`, pins Lean `f3b06c7`. [`runtime.mjs`](runtime.mjs) calls the product's `buildPhpWasmCopiedRuntime` on the Lean 4.37.1 target for PHP-Wasm, which took 231 seconds on two CPUs.
6. **PHP-Wasm's main module exports no `getrandom`.** `owners.c:45` calls it for its nonces, and the first `vo_open` ended in `TypeError: resolved is not a function`. The Views extension defines `getrandom` over `php_random_bytes`, which the main module does export.
7. **This PHP has no FFI.** `extension_loaded('ffi')` is false. So the caller is a Zend extension, described under [The extension and the client](#the-extension-and-the-client).

What needed no change: the C that Lean emitted for `Portable`, `Corpus`, `Cases`, `Dictionaries`, and `Live`, and `../native/context.c`. The M6 site generator, run on the 32-bit transport, gives the recorded `sites.inc` and `Live.lean` byte for byte, so neither depends on the width.

## The package

Four modules, as the native package has four libraries:

| Module | Bytes | Holds |
| --- | ---: | --- |
| `liblean_bridge_php_wasm_copied_bfabeb0c83b6bbdcdff5.so` | 9,445,737 | The Lean 4.37.1 runtime. The same file for both routes. |
| `libvo_graph.so` | 199,821 | The five Lean modules, the eight Std modules, and the admission state. Exports what `../native/link.sh` exports. |
| `php8.4-vo_copies.so` | 104,176 | The copies bridge and its PHP entry points. Exports only `get_module`. |
| `php8.4-vo_views.so` | 58,127 | The Views bridge and its PHP entry points. Exports only `get_module`. |

Loading either extension makes PHP-Wasm ask for `libvo_graph.so` and then for the runtime. Both extensions then report one runtime and share one memory.

The 32-bit package has its own `PROBE_ID` and `VO_COMPONENT`: each is the digest of the 64-bit identity, the width, and the digest of the 32-bit `native.c`. The package refused both 64-bit identities: `probe_open` with status 5, and `vo_open` with status 1.

Two builds of each route gave the same archives and the same [release record](evidence/ordinary/release.json). The routes differ in `probe.h`, `views.h`, `libvo_graph.so`, and `php8.4-vo_views.so`.

## The extension and the client

[`vowasm.c`](vowasm.c) is compiled twice, once per bridge. It gives PHP blocks of memory (`alloc`, `free`, `read`, `write`, `release`), calls by name (`call`), and for Views a guarded `visit`. [`generate.mjs`](generate.mjs) reads the installed headers and writes one typed C stub per function, so the wasm32 compiler settles every calling convention, including the 32-byte View token passed by value. `call` takes ints only: a float or a numeric string is a `TypeError`, as written and with the caller's strict typing line removed.

[`client/Vo.php`](client/Vo.php) does the rest in PHP. It has the classes and methods of the FFI client in `../php/ffi/Vo.php`. It parses the installed types header, computes each struct layout by the C rules for wasm32, and writes and reads values as bytes. [`callers/layout.php`](callers/layout.php) compares that with the compiler: each extension reports `sizeof`, `_Alignof`, and `offsetof` for all 53 types as it was built. All 198 offsets agree, and all 63 declared functions are reachable with the declared number of arguments.

## Checks and refusals

| Caller | Checks | Refusals | Refused in PHP | Refused by the package |
| --- | ---: | ---: | ---: | ---: |
| `copies.php`, 26 operations | 624 | 90 | 73 | 17 |
| `dictionaries.php`, 5 operations | 180 | 29 | 13 | 16 |
| `views.php`, 7 sites | 1,025 | 232 | 24 | 208 |
| [`integers.php`](callers/integers.php) | 319 | 11 | 11 | 0 |
| [`layout.php`](callers/layout.php) | 254 | 7 | 7 | 0 |
| Total | 2,402 | 369 | 128 | 241 |

The first four ran four times each: at startup and through `dl()`, as written and with the caller's `declare(strict_types=1)` removed. The harness requires one report from all four. Each ran with only the extension it needs registered. The records are [ordinary](evidence/ordinary.json) and [reviewed](evidence/reviewed.json), and they agree on everything except identities and the four files named above.

The first three callers are the FFI suites themselves. [`suites.mjs`](suites.mjs) derives them from `../php/ffi` through a table of 16 differences, and stops if an entry no longer matches its file. The verifier compares each report with the FFI evidence in `../php/evidence/ffi`: the host name, integer width and layer attributed to two busy refusals differ. All totals agree.

## Differences from 64 bits

The 16 differences, by cause:

- **A PHP int has 32 bits** (7). The suite's numbers past 2,147,483,647 are written as decimal strings and come back as strings. The dictionary keys at the edge of an int are `2147483647` and `2147483648`. `failAfter(-1)` disables failure injection, because `PHP_INT_MAX` is no longer `SIZE_MAX`.
- **The size line moved** (3). The package charges carrier bytes against a budget of 16 MiB. The wasm32 carriers are smaller, so `standard` copies a text of 8,388,568 bytes and refuses 8,388,569 with status 2. On 64 bits the line is 8,388,536.
- **PHP cannot free a very deep array here** (2). The suite's value 5,000 steps deep became 1,000 steps deep. That is still past the client's own limit of 1,000 levels.
- **A token is an address** (1). The forging test flips a bit in memory through `View::flip`.
- **The embedded PHP has no `STDERR`** (1). A failed check prints one line of output.
- **The host name in the report** (1).
- **Visit protection** (1). Zend reports two busy refusals in the native library. The native PHP FFI client now refuses those two calls in PHP.

Nothing else differs. The deepest accepted values are 63 steps for a tree, 62 for pairs, 42 for the outline, and 31 for the nested shape, as on every 64-bit host. A tree copies 65,535 leaves and is refused at 65,536.

## Integers on 32 bits

[`integers.php`](callers/integers.php) shows where 32-bit PHP changes a number before the client sees it:

- `2147483647` stays an int. `'2147483648'` and everything above comes back as a canonical decimal string.
- The literal `2147483648` is a float. So are `PHP_INT_MAX + 1`, `65536 * 65536`, and `0x80000000`. The client refuses all eight such values tried.
- The literal `9007199254740993` is already 9007199254740992. As text it crosses exactly.
- `(int) '9007199254740993'` and `intval('4294967296')` both give 2147483647.
- `json_decode` makes a large number a float, which the client refuses. With `JSON_BIGINT_AS_STRING` it keeps the digits, and leaves 2147483647 an int.

The client converts between decimal text and the package's 32-bit limbs in PHP, and no step leaves the range of a 32-bit int. The caller checks 63 numbers around limb boundaries against `bcmath`, which this PHP has. It has no `gmp`.

PHP turns the key `'2147483647'` into an int and leaves `'2147483648'` a string. The dictionary suite covers what that does to a map: of its 22 keys, PHP made 5 into ints.

## Loading

[`callers/loading.php`](callers/loading.php) ran in eight arrangements: both extensions in `php.ini` in either order, both through `dl()` in either order of first use, and each mixed pair in either order of use. All eight gave the same 29 checks. Loading one half did not load the other. A second `dl()` of a loaded extension returns false, and PHP prints `Module "vo_copies" is already loaded` as a core warning that no error handler receives.

[`callers/alone.php`](callers/alone.php) ran each half with the other not registered at all, at startup and through `dl()`. Asking for the absent half fails with `Cannot load the views extension`.

As on the native hosts, `probe_open` is one switch for the whole instance. An open the package refuses closes the copies for every caller until `Copies::open` runs again. Views are unaffected. A refused `vo_open` gives no context and changes nothing.

**Do not call `dl()` inside a visit block.** The run ended with `RuntimeError: unreachable`, raised in PHP-Wasm's resume step and outside any promise, and nothing more could be asked of that instance. The product's own loader refuses this case: it says `dl` may suspend the host, and the synchronous Lean stack cannot take part in that.

## One instance, many requests

A PHP-Wasm instance keeps running after a script ends. Variables, functions, and classes stay until `refresh()`. [`callers/facts.php`](callers/facts.php) shows what a refresh keeps:

- The extension named in `php.ini` is still there, with its C state.
- The PHP functions of an extension that `dl()` loaded are gone. `dl()` loads it again, and its C state is as it was.
- Memory the package allocated is still allocated.

So a View context that PHP forgets would stay in the instance. The client's `Views::__destruct` destroys the context, and frees its holder only when the package let it go.

## Abrupt ends

[`callers/faults.php`](callers/faults.php) ran each case in a new instance. [`callers/after.php`](callers/after.php) then asked the package what it held, in the next run and again after a refresh. While a block runs, `vo_destroy` answers 7.

| The visit block | PHP-Wasm's response | The context afterwards |
| --- | --- | --- |
| throws, and the caller catches | went on | intact, destroyed with status 0 |
| throws, and nobody catches | printed `Uncaught DomainException`, `run` returned 2, went on | intact, destroyed with status 0 |
| calls `exit(9)` | `run` returned 0, later runs printed nothing until a refresh | the client's destructor destroyed it with status 0 |
| calls `exit(9)`, guard off | the same | the same |
| hits a fatal error | printed the error, `run` returned 1, went on | destroyed with status 0. PHP ran no destructor. |
| hits a fatal error, guard off | the same | **status 7 for good**, also after a refresh |
| calls `dl()` | `RuntimeError: unreachable` | instance lost |
| recurses without end | `Program terminated with exit(1)` | instance lost, a refresh does not help |

An exception does not jump: the callback returns to the package with the exception pending, the package unpins the view, and PHP throws afterwards. `exit` left nothing pinned with or without the guard, which fits PHP 8 unwinding an exit like an exception. A fatal error does jump. The extension stops the jump at the callback's edge, lets the package return, and then lets the jump go on. The control without the guard shows the cost: the visit never ends, and the context refuses to be destroyed.

After a fatal error PHP runs no destructors, so the client cannot clean up. The context stays, with one owner, until a caller destroys it or the instance ends. A new context worked in every case that left PHP running.

## Limits of the host

- **Deep arrays.** PHP frees a nested array by recursion, and the JavaScript engine's stack ends first. An array 2,000 levels deep was freed. One 20,000 levels deep ended the run with `RangeError: Maximum call stack size exceeded`. One search put the line between 6,738 and 6,836 levels on this Node. The limit belongs to the engine, so it is in the [host record](evidence/ordinary-host.json) and not in the record a replay must reproduce.
- **No memory limit.** With `memory_limit` set to `8M`, PHP allocated a string of 32 MiB.
- **`run` hides `exit`.** After `exit(9)` the `run` call returned 0.
- **One thread.** The package's rule that only the opening thread may call it has no second thread to refuse here.

## Caveats

- Node only. Chromium, Firefox, and WebKit were not tried, and neither were web workers.
- The Std objects, the Lean target, and the PHP headers are inputs from other directories on this machine. The release records name them by digest or by pin.
- `getrandom` in the Views extension uses PHP's random source. That is a choice of this build.
- The extension trusts the addresses PHP gives it, as a C library trusts its caller. `read` and `write` refuse ranges outside the memory. A wrong address passed to `call` can still end the instance.
- The timing study below uses a fresh process for each route and loader.

## Access and memory

The [measurements](../access.md) cover the last leaf and a full 128-leaf scan at startup and with lazy loading on both routes. The [timing host](measure.mjs) also runs the ownership example. The interpreter returned zero for both PHP heap counters. The recorded host RSS includes the Node process and Wasm instance and cannot tell how much PHP heap remained. Retire a failed instance before handling another request.

## Replay

`bash run.sh check` verifies the recorded evidence with Node alone.

`bash run.sh replay` installs both routes from their archives, runs every caller again in PHP-Wasm, and requires the same records. It took 136 seconds here on two low-priority CPUs. It needs the `php-wasm` 0.1.0 npm package:

```
PHP_WASM=/app/build/vo1224-gauge-replay.E03HUMTF/node_modules/php-wasm bash run.sh replay
```

The archives are in `/app/build/vo2642-php-wasm/archives`:

| File | SHA-256 |
| --- | --- |
| `ordinary1/sdk.tgz` and `ordinary2/sdk.tgz` | `c7618aaf1fe36610d942191c22a092d3c60757f0d55a8377c5159c25feb6b0be` |
| `reviewed1/sdk.tgz` and `reviewed2/sdk.tgz` | `3a9c9b54272fe4ed0c8617827604542c740a35487fa7f55db00966a12c5c2c04` |
| `runtime.tgz` | `2404fa5b03ea5a47b6194aca02fda7b2102cde6c46edaca554c7cdf4ce9d6738` |

Each build directory also holds its `release.json`. [`install.py`](install.py) requires the recorded release byte for byte, then the digest of each archive and of each unpacked file.

`bash run.sh build` builds both routes twice from source and requires the recorded release records. It took 96 seconds here. It needs Lean 4.37.1 and Node 22.24.0 on `PATH`, and these inputs:

```
EMSDK=/app/.toolchains/emsdk-php-wasm
RUNTIME=/app/build/vo2642-php-wasm/runtime
PHP_HEADERS=/app/build/vo1224-zend-envelope.NKseucbb/compiler-inputs/php
STD_OBJECTS=/app/build/vo2642-wasm-std/obj
EM_CACHE=a private directory
```

`RUNTIME` is what `node runtime.mjs LEAN_TARGET EMSDK OUTPUT` writes. `../native/compile.sh` fails its M5 comparison under any Node but 22.24.0, because its stamp is the digest of the Node binary.

No binary is stored here.

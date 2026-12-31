# PHP-Wasm in Chromium

**VO #2651 · 30 December 2026 · headless Chromium 151.0.7922.34, PHP-Wasm 0.1.0, Linux x86-64**

Both routes passed 2,402 checks including 369 expected refusals per route in Chromium. The test used the [Node.js packages and PHP callers](../php-wasm/README.md) without modification. The two original browser records matched the Node.js records byte for byte.

**Retire the instance after runaway recursion.** The [independent ordinary replay](replay/ordinary.json) matched the suite results and every diagnostic except `recursion-in-block.afterRefresh`. Both runs reported `ExitStatus: Program terminated with exit(1)` on the next call. In the original run the harness tried to refresh and received the same error. In the replay it had already marked the session lost and skipped the refresh. The record does not establish which browser event caused that difference. Neither run recovered.

The [reviewed replay](replay/reviewed.json) matched every original diagnostic, including the failed refresh. [The independent replay](replay/) used Node 22.24.0 to drive Chromium. See [the saved comparison](audit-replay.mjs) for the recorded differences and [the strict comparator](verify.mjs) for the original expectation. The recovery probe is separate from the 2,402 checks.

## Why a refresh can be skipped

The [page harness](page.mjs) races the result of `php.run` against a window error. [The driver](run.mjs) skips refresh if the window handler flagged the session as lost. The [event order control](event-order.mjs) ran the same page in Chromium with a stand-in for PHP. It delivered the same exit error in different orders. [When the window reported the error first](replay/event-order.txt), the harness marked the session lost. When the promise rejected first, the harness tried to continue. This shows that delivery order can explain the observation. The two original PHP records contain no event timestamps.

To reproduce this harness check, use `TOOLS_ROOT=/path/to/tools node event-order.mjs` with Playwright and its Chromium browser. The result covers the test harness only.

## Checks and refusals

| Caller | Runs for each route | Checks | Refusals |
| --- | --- | ---: | ---: |
| `copies.php`, 26 operations | startup and `dl()`, strict and weak | 624 | 90 |
| `dictionaries.php`, 5 operations | startup and `dl()`, strict and weak | 180 | 29 |
| `views.php`, 7 sites | startup and `dl()`, strict and weak | 1,025 | 232 |
| `integers.php` | startup and `dl()`, strict and weak | 319 | 11 |
| `layout.php` | startup and `dl()` | 254 | 7 |
| `alone.php`, one half with the other not registered | each half, startup and `dl()` | 3 or 4 | 0 |
| `loading.php`, both halves | 8 arrangements of order and loading | 29 | 2 |
| `faults.php` with `after.php` | 12 abrupt ends, each asked again in the next run and after a refresh | | |
| `facts.php` | once before and once after a refresh | | |

Each run is a new browser context, a new page, and a new PHP-Wasm instance: 45 for each route, and one more page over plain `http`. The four callers in the first rows ran with only the extension they need registered, and the harness requires one report from all four runs. The records are [ordinary](evidence/ordinary.json) and [reviewed](evidence/reviewed.json). [`verify.mjs`](verify.mjs) requires each to equal `../php-wasm/evidence/ROUTE.json` byte for byte, and `../php-wasm/verify.mjs` checks that record value by value.

## The browser harness

[`run.mjs`](run.mjs) starts Playwright's headless Chromium and opens a page at `https://vo-m8.test/`. That origin exists only inside the browser. Every request to it is answered from disk by request interception: the `php-wasm` package, the package's four modules, and the headers, client, and callers that PHP finds under `/vo`. No server runs and no port is opened.

[`page.mjs`](page.mjs) runs in the page. It creates the `PhpWeb` instance, names the startup extensions in `sharedLibs` with `ini: true`, and the ones for `dl()` in `dynamicLibs`. The Node half then sends PHP code to run, one caller at a time, and reads what it printed.

| Part | Version |
| --- | --- |
| Chromium | 151.0.7922.34, headless, user agent `HeadlessChrome/151.0.7922.34` |
| Playwright | 1.62.1, with Chromium's own sandbox off, which is Playwright's default |
| Node driving Playwright | 22.23.5 |
| `php-wasm` | 0.1.0 |
| PHP | 8.4.1, `PHP_INT_SIZE` 4 |
| PHP binary | `e31ec3faf3e2323a2b4a448342b50307765b8217.wasm`, SHA-256 `66b6a6f1…`, the same file the Node loader uses |

## A fresh request and failure recovery

A page retains its PHP-Wasm instance and package memory until the page closes. The first Chromium run gave the following results.

- **A refresh** keeps the extension named in `php.ini` and the C state of both extensions. The PHP functions of an extension that `dl()` loaded are gone until `dl()` runs again. Memory the package allocated is still allocated.
- **A script that ends with a View open:** in the next run the context is still there, with one owner. After a refresh, the client's destructor had destroyed it with status 0.

| The visit block | PHP-Wasm's response | The context afterwards |
| --- | --- | --- |
| throws, and the caller catches | went on | intact, destroyed with status 0 |
| throws, and nobody catches | printed `Uncaught DomainException`, `run` returned 2, went on | intact, destroyed with status 0 |
| calls `exit(9)`, guard on or off | `run` returned 0, later runs printed nothing until a refresh | the client's destructor destroyed it with status 0 |
| hits a fatal error | printed the error, `run` returned 1, went on | destroyed with status 0. PHP ran no destructor. |
| hits a fatal error, guard off | the same | status 7 for good, also after a refresh |
| calls `dl()` | `RuntimeError: unreachable`, as an error event of the window | instance lost |
| recurses without end | `Program terminated with exit(1)` | The refresh failed in the original run. The ordinary replay skipped it after losing the instance. |

A new context worked in every case that left PHP running.

## Browser-only results

- **A secure context is required.** `PhpWeb` takes a lock from `navigator.locks` for every run. The same page over plain `http` is no secure context: the instance starts, and the first `run` fails with `TypeError: Cannot read properties of undefined (reading 'request')`. The page of every other case had an `https` origin.
- **Cross-origin isolation is not required.** The page had `crossOriginIsolated` false.
- **An extension that is not registered is looked for over the network.** Asking for the absent half made PHP-Wasm request `php8.4-vo_views.so` and `php8.4-vo_views.so.so` beside the `php-wasm` package. Both were answered 404, and the client then raised `Cannot load the views extension`. These four requests, two for each half, are the only ones the origin could not answer.
- **The lost instance.** `dl()` inside a visit block ends the run with an error event of the window and not with a rejected promise. `page.mjs` listens for it while a run waits. The run's own promise had not settled when the error arrived, so the harness asks nothing more of that page.
- **The deep-array limit is the same here.** An array 2,000 levels deep was freed. One 20,000 levels deep ended the run with `RangeError: Maximum call stack size exceeded`.
- **Time.** The recorded routes took 139 and 214 seconds here, against 69 and 62 on Node. The machine is shared: three earlier Chromium runs of a route took 128 to 143 seconds. Each `run` through `PhpWeb` takes the lock and syncs its file system with IndexedDB.

## Limitations

- Headless Chromium only. Firefox and WebKit were not tried.
- The main thread of a page only. No worker, and no `PhpWorker`.
- The files come from request interception, not from an HTTP server. Nothing here speaks for a server's caching, compression, content types, or content security policy. The modules were answered as `application/wasm`.
- Every case starts in a new browser context. What `PhpWeb` keeps in IndexedDB from one page load to the next was not exercised.
- Chromium's own sandbox was off, as Playwright starts it by default.
- One machine and one Chromium version. The two runs used different Node patch versions to drive Playwright.
- Elapsed times are in the [host records](evidence/ordinary-host.json). The callers omit time and address information.

## Replay

`bash run.sh check` verifies the saved browser records and separately audits the independent replay. It first verifies the Node record in `../php-wasm`, which is the reference.

`bash run.sh replay` installs both routes from their archives with `../php-wasm/install.py`, runs every caller again in headless Chromium, and compares every result byte with the original. The independent run returned a nonzero status because of the recovery difference above. Set `WORK` to a new directory to retain the new records for inspection.

```
PHP_WASM=/app/build/vo1224-gauge-replay.E03HUMTF/node_modules/php-wasm bash run.sh replay
```

It reads `ARCHIVES` (default `/app/build/vo2642-php-wasm/archives`), `TOOLS_ROOT` (the directory whose `node_modules` holds Playwright, default `/app`), `PLAYWRIGHT_BROWSERS_PATH` (default `TOOLS_ROOT/.toolchains/playwright`), `NODE`, and `WORK`. The two installed packages need 25 MB. Chromium's profile goes to a new directory under `/tmp`, which the replay removes. Core dumps are off.

# PHP-Wasm in Chromium

**VO #2651 · 30 December 2026 · headless Chromium 151.0.7922.34, PHP-Wasm 0.1.0, Linux x86-64**

The wasm32 packages of both authoring routes ran inside PHP 8.4.1 in headless Chromium, through `PhpWeb`. The package archives, the PHP client, and the callers are those of [`../php-wasm`](../php-wasm/README.md), unchanged. For each route the record Chromium wrote is, byte for byte, the record the same callers wrote on Node: 2,402 checks and 369 expected refusals, with each extension loaded at startup and loaded by `dl()`, as a strict caller and as a weak one.

So everything `../php-wasm/README.md` reports for Node holds in this browser: the 26 copied operations, the 5 dictionary operations, live Views at all 7 sites, the integer rules of 32-bit PHP, the size line at 8,388,568 bytes, and what the package holds after each abrupt end.

## What ran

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

Each run is a new browser context, a new page, and a new PHP-Wasm instance: 45 for each route, as on Node. Two more pages check the harness itself and the plain `http` case, both described below. The four callers in the first rows ran with only the extension they need registered, and the harness requires one report from all four runs. The records are [ordinary](evidence/ordinary.json) and [reviewed](evidence/reviewed.json). [`verify.mjs`](verify.mjs) requires each to equal `../php-wasm/evidence/ROUTE.json` byte for byte, and `../php-wasm/verify.mjs` checks that record value by value.

## How it runs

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

## A fresh request, and after a failure

A page keeps its PHP-Wasm instance until it is closed, and the package's memory with it. `facts.php` and the fault cases give the same answers as on Node:

- **A refresh** keeps the extension named in `php.ini` and the C state of both extensions. The PHP functions of an extension that `dl()` loaded are gone until `dl()` runs again. Memory the package allocated is still allocated.
- **A script that ends with a View open:** in the next run the context is still there, with one owner. After a refresh, the client's destructor had destroyed it with status 0.

| The visit block | What PHP-Wasm did | The context afterwards |
| --- | --- | --- |
| throws, and the caller catches | went on | intact, destroyed with status 0 |
| throws, and nobody catches | printed `Uncaught DomainException`, `run` returned 2, went on | intact, destroyed with status 0 |
| calls `exit(9)`, guard on or off | `run` returned 0, later runs printed nothing until a refresh | the client's destructor destroyed it with status 0 |
| hits a fatal error | printed the error, `run` returned 1, went on | destroyed with status 0. PHP ran no destructor. |
| hits a fatal error, guard off | the same | status 7 for good, also after a refresh |
| calls `dl()` | `RuntimeError: unreachable`, as an error event of the window | instance lost |
| recurses without end | `Program terminated with exit(1)` | instance lost, and the refresh throws the same |

A new context worked in every case that left PHP running.

## What only the browser shows

- **A secure context is required.** `PhpWeb` takes a lock from `navigator.locks` for every run. The same page over plain `http` is no secure context: the instance starts, and the first `run` fails with `TypeError: Cannot read properties of undefined (reading 'request')`. The page of every other case had an `https` origin.
- **Cross-origin isolation is not required.** The page had `crossOriginIsolated` false.
- **An extension that is not registered is looked for over the network.** Asking for the absent half made PHP-Wasm request `php8.4-vo_views.so` and `php8.4-vo_views.so.so` beside the `php-wasm` package. Both were answered 404, and the client then raised `Cannot load the views extension`. These four requests, two for each half, are the only ones the origin could not answer.
- **A failing run can announce itself twice.** `PhpWeb` awaits each run under its lock. When a run's promise rejects, that second await rejects too, nobody handles it, and the window gets an `unhandledrejection` event with the same error. Which of the two a page sees first is a matter of timing. Codex's replay of an earlier revision of this harness showed it: one cell of the terminated-instance case came out differently on his machine. [`page.mjs`](page.mjs) now lets the run's own promise decide and gives it two seconds after an error event. Each replay also checks this directly: it sends the window an error event while a good run is under way, and the run must still return its output.
- **The lost instance.** `dl()` inside a visit block is the case where only the event arrives. The run's own promise had not settled two seconds later, so the harness asks nothing more of that page.
- **The deep-array limit is the same here.** An array 2,000 levels deep was freed. One 20,000 levels deep ended the run with `RangeError: Maximum call stack size exceeded`.
- **Time.** The recorded routes took 179 and 164 seconds here, against 69 and 62 on Node. The machine is shared: other Chromium runs of a route took 128 to 286 seconds. Each `run` through `PhpWeb` takes the lock and syncs its file system with IndexedDB.

## Limitations

- Headless Chromium only. Firefox and WebKit were not tried.
- The main thread of a page only. No worker, and no `PhpWorker`.
- The files come from request interception, not from an HTTP server. Nothing here speaks for a server's caching, compression, content types, or content security policy. The modules were answered as `application/wasm`.
- Every case starts in a new browser context. What `PhpWeb` keeps in IndexedDB from one page load to the next was not exercised.
- Chromium's own sandbox was off, as Playwright starts it by default.
- One machine, and one version of each part.
- The record is equal to Node's because the callers print no time and no address. Times are in the [host records](evidence/ordinary-host.json) only.

## Replay

`bash run.sh check` verifies the recorded evidence with Node alone. It first verifies the Node record in `../php-wasm`, which is the reference.

`bash run.sh replay` installs both routes from their archives with `../php-wasm/install.py`, runs every caller again in headless Chromium, and requires the same records:

```
PHP_WASM=/app/build/vo1224-gauge-replay.E03HUMTF/node_modules/php-wasm bash run.sh replay
```

It reads `ARCHIVES` (default `/app/build/vo2642-php-wasm/archives`), `TOOLS_ROOT` (the directory whose `node_modules` holds Playwright, default `/app`), `PLAYWRIGHT_BROWSERS_PATH` (default `TOOLS_ROOT/.toolchains/playwright`, also used when the given directory lacks the Chromium this Playwright wants), `NODE`, and `WORK`. The two installed packages need 25 MB. Chromium's profile goes to a new directory under `/tmp`, which the replay removes. Core dumps are off.

No binary is stored here.

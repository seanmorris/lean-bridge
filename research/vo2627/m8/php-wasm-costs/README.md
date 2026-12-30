# What the PHP caller costs in PHP-Wasm on Node

**VO #2651 · 30 December 2026 · Node 22.24.0, php-wasm 0.1.0 with PHP 8.4.1, Linux x86-64**

The PHP client of the wasm32 package ran the workload of the [CPython study](../python/times.md) inside PHP-Wasm on Node, on both authoring routes: a tree of 128 leaves, with three ways to read one leaf and three ways to read them all. The two extensions were named in `php.ini` in half of the processes and loaded by `dl()` in the other half. 36 fresh Node processes timed the workload, 12 more measured memory, failures, and cleanup, and 2 measured PHP alone. Every timed case checked its answer.

The package archives and the client are those of [`../php-wasm`](../php-wasm/README.md), read and not changed. The [access study](../access.md) already times a single read and a scan there and lists PHP's memory counters as unavailable. This study adds the six cases of the script hosts and the memory those counters do not show.

The tables are in [`times.md`](times.md). What they show:

- **To read one leaf, read a child of an open root.** It was fastest in all 36 processes, at 79 to 85 microseconds. A root opened for the one read took 3.6 to 4.1 milliseconds, and a copy of the tree 5.3 to 6.2.
- **To read all 128 leaves, take one snapshot.** It was fastest in all 36 processes, at 1.8 to 2.0 milliseconds. A copy took 5.3 to 6.0, and reading the children one by one 9.2 to 10.4.
- **PHP's memory counters answer zero.** `memory_get_usage()`, `memory_get_usage(true)`, and `memory_get_peak_usage(true)` gave 0 at all 222 readings, with 24 MiB of trees held or with nothing held. The allocator inside the Wasm memory does count, and the host reads it.
- **Steady work adds nothing.** Each of the 24 batches of 500 rounds changed the heap in use by 0 bytes, and the end of the heap did not move.
- **The widest tree comes back, except for PHP's own collector buffer.** A tree of 65,535 leaves put 23.4 MiB on the heap. After it was closed, 458,832 bytes stayed in use. 458,752 of them are the root buffer of PHP's cycle collector, and PHP alone leaves the other 80.
- **The Wasm memory does not shrink.** It was 128 MiB from the start, and the end of the heap inside it rose to 90.8 or 91.4 MiB and stayed. Node got the memory back only when the instance was dropped: `external` fell from 139 MiB to 2.0. `rss` stayed 152 to 170 MiB above Node alone.
- **`dl()` moves the loading cost and does not save it.** With `php.ini`, PHP-Wasm started in 0.70 to 0.72 seconds and the client loaded in 0.20 to 0.23. With `dl()` it started in 0.23, and loading then took 0.89.
- **All six failures recover.** After each one the package held what it held before, the next read worked, and the six cases cost what they cost before.

The machine is shared and the processes ran at low priority on two CPUs, so read the times as ranges.

## The workload

[`callers/timing.php`](callers/timing.php) follows `../python/timing.py` case for case, through [`../php-wasm/client/Vo.php`](../php-wasm/client/Vo.php). The tree has 128 leaves numbered 1 to 128.

| Case | What it does | Answer |
| --- | --- | ---: |
| `one_copy` | copies the tree and reads leaf 64 of the copy | 64 |
| `one_fresh` | roots the tree, reads child 64, closes both | 64 |
| `one_existing` | reads child 64 of a root that is already open | 64 |
| `scan_copy` | copies the tree and adds up the copy | 8,256 |
| `scan_snapshot` | takes one snapshot of the open root and adds it up | 8,256 |
| `scan_children` | reads all 128 children of the open root in turn | 8,256 |

A process is one Node process with one PHP-Wasm instance. It runs twelve rounds of the six cases and scores the last nine. The order of the cases rotates by one each round and starts at the process's index. After each case the caller requires the answer, one owner, one slot, and no live copy allocation. At the end it requires no owner, and every process reported 1,572 snapshots, as the CPython, Ruby, and Perl processes did. Nine processes ran for each route and each way of loading, and the two ways of loading took turns process by process. Times come from `hrtime(true)` inside PHP, which is a float of nanoseconds on 32-bit PHP.

| Cost | What it covers |
| --- | --- |
| Start PHP-Wasm | from before the import of `PhpNode.mjs` until `php.binary` resolves |
| Load client and copies | `require` of the client, reading the four headers, and `new Copies`. Under `dl()` this includes `dl()` of the copies extension. |
| Open session | `new Views`. Under `dl()` this includes `dl()` of the views extension. |
| First copy | the first `tree` copy, compared with the input |
| Create root | the first root of the tree |
| Close session | `destroy` after the root was closed |

## Times

Medians of nine processes, from [`times.md`](times.md):

| Route | Loading | Start PHP-Wasm | Load client and copies | Open session | First copy | Create root |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| ordinary | `php.ini` | 705 ms | 204 ms | 0.8 ms | 27 ms | 18 ms |
| ordinary | `dl()` | 230 ms | 893 ms | 26 ms | 16 ms | 14 ms |
| reviewed | `php.ini` | 720 ms | 231 ms | 0.9 ms | 43 ms | 27 ms |
| reviewed | `dl()` | 231 ms | 894 ms | 26 ms | 20 ms | 18 ms |

Under `dl()` the instance starts as PHP alone does: its heap in use is 1,467,288 bytes, the same as the control's to the byte. The Lean runtime and the package library arrive with the first `dl()`. Until a session is open, the medians add up to about 0.91 to 0.95 seconds with `php.ini` and 1.15 seconds with `dl()`.

The first copy cost 16 to 43 milliseconds and the first root 14 to 27. Once the process has made them a few times, a copy with one read costs 5.3 to 6.2 milliseconds, and a root with one read 3.6 to 4.1.

The reads, in microseconds. Each cell is the median of nine process medians, and the last column counts the processes in which each way was the fastest.

| Route | Loading | Read | Copy | Fresh root or one snapshot | Child on existing root | Wins in column order |
| --- | --- | --- | ---: | ---: | ---: | --- |
| ordinary | `php.ini` | One leaf | 6,167.2 | 4,105.2 | 84.9 | 0 / 0 / 9 |
| ordinary | `php.ini` | All 128 | 6,038.2 | 2,031.1 | 10,373.6 | 0 / 9 / 0 |
| ordinary | `dl()` | One leaf | 5,254.2 | 3,710.8 | 80.5 | 0 / 0 / 9 |
| ordinary | `dl()` | All 128 | 5,258.6 | 1,858.7 | 9,166.8 | 0 / 9 / 0 |
| reviewed | `php.ini` | One leaf | 5,727.6 | 3,966.0 | 85.1 | 0 / 0 / 9 |
| reviewed | `php.ini` | All 128 | 5,855.0 | 2,023.5 | 10,034.9 | 0 / 9 / 0 |
| reviewed | `dl()` | One leaf | 5,387.8 | 3,635.5 | 79.4 | 0 / 0 / 9 |
| reviewed | `dl()` | All 128 | 5,255.6 | 1,814.0 | 9,509.1 | 0 / 9 / 0 |

In all 12 pairs of cells the `php.ini` row is slower than the `dl()` row of the same route, by 5.5% to 17%. The two ways of loading alternated process by process, so drift of the machine does not explain it. This study does not say what does.

The widest tree, 65,535 leaves, took 2.6 seconds to copy and add up, 1.6 to 1.7 seconds to root, and 0.9 seconds to read in one snapshot. One leaf more was refused with status 2: the client adds no limit of its own.

## Memory

Four parties can report memory here, and they disagree by design:

| Who | What was read | What it showed |
| --- | --- | --- |
| PHP | `memory_get_usage()`, `memory_get_usage(true)`, `memory_get_peak_usage(true)` | 0 at all 222 readings |
| The package and the extension | owners, slots, live copy allocations, blocks handed to PHP | exact, and back to zero after the close |
| The allocator inside the Wasm memory | `sbrk(0)` and `mallinfo()` of the PHP module | exact, and the same to the byte in every process of the same kind |
| Node | `process.memoryUsage()` after a collection | varies from process to process |

**Why PHP answers zero.** This PHP runs with `USE_ZEND_ALLOC=0` in its environment, which [`callers/lifecycle.php`](callers/lifecycle.php) records. PHP's own memory manager is off, so nothing counts and nothing enforces `memory_limit`: the control held 160 MiB of strings under a limit of `128M`. PHP's cycle collector still reports through `gc_status()`.

**How the host reads the allocator.** php-wasm hands out no access to the exports of its module. [`host.mjs`](host.mjs) wraps `WebAssembly.instantiate` before it imports php-wasm and keeps the exports of the first instance, which is PHP. `sbrk(0)` is the end of the heap. `mallinfo()` gives the bytes the allocator has handed out and the bytes it holds back. In every process the two add up to the heap, and the verifier requires that.

### Inside the Wasm memory

Heap in use, in KiB. The values are identical in all three processes of a row and on both routes.

| Loading | Started | Session open | One root open | After 100 rounds | Wide tree open | Wide tree closed | Session closed | After refresh | Second session closed |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `php.ini` | 2,402 | 3,124 | 3,129 | 3,129 | 27,129 | 3,577 | 3,338 | 2,508 | 2,890 |
| `dl()` | 1,433 | 3,125 | 3,129 | 3,129 | 27,129 | 3,577 | 3,338 | 2,505 | 2,890 |

- **Loading.** The package, its two extensions, and the client take 1.7 MiB of heap: 1,732,288 bytes from start to open session under `dl()`.
- **Rounds.** After 100 rounds of warming up, the first process of each row ran four batches of 500 rounds and the other two ran one. All 24 batches changed the heap in use by 0 bytes. A run that did no work changed it by 32 or 40 bytes.
- **The widest tree.** With the tree copied, rooted, and read, 24,576,344 bytes more were in use. The control shows that PHP's own array of 65,535 leaves takes 22,020,240 of them, 336 bytes a leaf. The collector's buffer takes 458,752. That leaves 2,097,352 for the open root, 32 bytes a leaf.
- **After the widest tree.** Closing it left 458,832 bytes in use, the same after each of four passes. PHP's cycle collector ran 12 times in those passes, collected no cycle, and grew its root buffer from 16,384 roots to 131,072 at four bytes a root, which is 458,752 bytes. The control leaves the other 80 bytes with no package loaded.
- **Close and refresh.** Closing the session freed the client's objects. The refresh freed PHP's request. Under `dl()` a second session after the refresh had to load both extensions again. Under both ways of loading it gave the same answers and did not move the end of the heap.

The end of the heap never moved back. It stood at 36.8 MiB with one root open, at 89.7 after the first wide tree, and at 90.8 or 91.4 when the session closed, with 54 MiB of that free. The Wasm memory itself stayed at 128 MiB at every reading with the package.

### PHP alone

[`callers/control.php`](callers/control.php) runs in the same PHP-Wasm with no package.

| Stage | Wasm memory | End of heap | Heap in use |
| --- | ---: | ---: | ---: |
| Started | 128.0 MiB | 35.1 MiB | 1.4 MiB |
| Widest tree held | 128.0 MiB | 84.1 MiB | 22.4 MiB |
| Widest tree dropped, twice | 128.0 MiB | 84.1 MiB | 1.4 MiB |
| 160 MiB of strings held | 195.1 MiB | 195.1 MiB | 161.4 MiB |
| Strings dropped | 234.2 MiB | 195.1 MiB | 1.4 MiB |
| After refresh | 234.2 MiB | 195.1 MiB | 1.4 MiB |

The Wasm memory grows when the heap passes its end, and by more than was asked: the run that dropped the strings moved the end of the heap by 32 KiB, and the memory grew by 39 MiB. Nothing gave it back, neither freeing the strings nor the refresh.

### The Node process

Medians of three processes, in MiB. A cell with two values gives the ordinary route and then the reviewed one.

| Loading | Reading | Node alone | PHP-Wasm started | Session open | Wide tree open | Session closed | Instance dropped |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| `php.ini` | `rss` | 44.4, 44.5 | 181.5, 181.7 | 282.2, 283.4 | 311.5, 295.9 | 313.6, 297.9 | 214.1, 196.5 |
| `php.ini` | `heapUsed` | 4.1 | 43.6 | 43.7 | 43.8 | 43.8 | 5.7 |
| `php.ini` | `external` | 1.8 | 139.6 | 139.2 | 139.2 | 139.2 | 2.0 |
| `dl()` | `rss` | 44.5, 44.4 | 107.9, 106.0 | 258.4, 256.4 | 317.1, 313.6 | 318.4, 316.2 | 203.9, 210.4 |
| `dl()` | `heapUsed` | 4.1 | 15.0 | 43.7 | 43.8 | 43.8 | 5.7 |
| `dl()` | `external` | 1.8 | 130.1 | 139.6 | 139.2 | 139.2 | 2.0 |

- Node counts the Wasm memory as `external`: 130 MiB as soon as PHP alone has started.
- Loading the package adds 28.7 MiB to the JavaScript heap and 9.5 MiB to `external`, against 1.7 MiB on the Wasm heap.
- `rss` rose by about 150 MiB with the package loaded under `dl()`. It also moves for reasons that are not the package's: under `php.ini` it fell by 24 and 43 MiB between the open session and the hundredth round, while the heap in the instance grew by 4 KiB.
- Dropping the instance, with every reference to it and two collections, returned `external` and the JavaScript heap. `rss` did not come back to where Node started.

## Failures

`callers/lifecycle.php` provokes six failures in a session that holds one open root. After each it reads leaf 64 through that root and requires the same counters as before.

| Failure | Outcome | The failing call | The next read |
| --- | --- | ---: | ---: |
| A checked record with a zero count | status 4 | 1.9 ms | 127 µs |
| A tree one step deeper than the package accepts | status 2 | 1.7 ms | 100 µs |
| An allocation failing during a copy, at each point in turn | status 3, 129 times, then the copy succeeds | 453 ms in all | 118 µs |
| An allocation failing for a new root | status 3 | 3.3 ms | 89 µs |
| A borrowed child used after its owner closed | status 5 | 3.2 ms | 70 µs |
| An error raised inside a visit block | the same error reaches the caller | 0.2 ms | 81 µs |

The six cases were timed nine times before the failures and nine times after. The medians after, divided by the medians before, are 0.97 to 1.04. The failures changed the heap in use by 0 bytes.

## Caveats

- One machine, shared with other work. Two CPUs at low priority. One version of Node, of php-wasm, and of PHP.
- V8 compiles the Wasm code in tiers while the process runs. Every time here includes that, and the first calls show it most.
- The allocator figures need `sbrk` and `mallinfo` among the exports of the PHP module, and the host takes them by wrapping `WebAssembly.instantiate`. That is a way to measure in a test. It is no interface of php-wasm, and another build may not export them. `mallinfo` counts the chunks the allocator handed out with their bookkeeping, which is more than the bytes PHP asked for.
- No growth was measured for this workload only: trees of leaves that hold small numbers. Text, dictionaries, and the other six View sites were not measured for cost.
- The widest tree was opened four times at most. At the end of the fourth pass the collector's threshold stood at 130,001 roots against a buffer of 131,072, so the buffer is about to grow again. A run of six passes made while this study was built showed that step, 524,288 bytes, at the fifth pass. It is not in the record.
- The control imitates the values the client returns with a deep copy made by `unserialize`. Its copies give the collector no roots, so its buffer did not grow. It shows PHP's own share of the heap, not an exact share of the time.
- The host loads each caller file once in a request and calls into it afterwards. PHP-Wasm keeps one request open from run to run. An earlier revision of the host required the caller file in every run, and the heap in use then rose with every run until the refresh. A caller that runs the same file many times in one request should expect that. Those runs are not in the record.
- `rss` is a number of the whole Node process. It includes V8's compiled code and pages that Node keeps after freeing them.
- Chromium was not measured for cost. [`../php-wasm-browser`](../php-wasm-browser/README.md) covers what the same callers do there.

## Files

| File | What it is |
| --- | --- |
| [`callers/timing.php`](callers/timing.php) | the six cases and the session costs, one process |
| [`callers/lifecycle.php`](callers/lifecycle.php) | rounds, failures, the widest tree, close, and a second session, one phase in each run |
| [`callers/control.php`](callers/control.php) | PHP alone: the widest tree and 160 MiB of strings |
| [`host.mjs`](host.mjs) | starts one PHP-Wasm instance, runs one caller, reads the allocator and Node between phases |
| [`run.py`](run.py) | runs every process of one route and writes its two records |
| [`verify.py`](verify.py) | checks records and builds the tables |
| [`times.md`](times.md) | every table, built from the records |
| [`evidence`](evidence) | `times.json` and `lifecycle.json` for each route |

## Replay

`bash run.sh check` verifies the recorded samples, the counters, the relations between the memory readings, and the tables with Python alone.

`bash run.sh measure` installs both routes from their archives with `../php-wasm/install.py`, which checks each archive against its recorded release, measures again, checks the new records, and prints their tables. Times and Node's figures differ from run to run, so the check is for the same workloads, answers, counters, and refusals, and for the same relations between the memory readings. The recorded measurement took 618 seconds. One full replay through this command took 615 seconds and passed that check. In it a child of an open root again read one leaf fastest in all 36 processes, and one snapshot again read all 128 fastest in all 36. Its tables of the heap inside the Wasm memory equal the recorded ones digit for digit. The `php.ini` rows were again slower than the `dl()` rows in all 12 pairs, by 2% to 10%. Both runs used:

```
PHP_WASM=/app/build/vo1224-gauge-replay.E03HUMTF/node_modules/php-wasm \
NODE=/app/build/claude-fail-visible/tools/node-v22.24.0/x/node-v22.24.0-linux-x64/bin/node \
bash run.sh measure
```

It reads `ARCHIVES` (default `/app/build/vo2642-php-wasm/archives`), `PROCESSES`, `LIFECYCLES`, and `WORK`. The two installed packages need 25 MB. Without `WORK` they go to a new directory under `/var/tmp`, which the run removes. Core dumps are off.

The verifier refused 82 of 82 changed records. No binary is stored here.

# PHP-Wasm caller measurements on Node

Times are microseconds. Each cell gives the median of 9 processes, and for a read the median of their medians. Loading names how the two extensions arrived: named in `php.ini`, or by `dl()`.

| Route | Loading | Start PHP-Wasm | Load client and copies | Open session | First copy | Create root | Close session |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| ordinary | php.ini | 704,764.9 | 203,533.9 | 849.0 | 27,301.8 | 18,024.0 | 75.7 |
| ordinary | dl() | 230,445.0 | 893,044.1 | 25,971.1 | 15,509.8 | 14,217.7 | 71.8 |
| reviewed | php.ini | 720,248.8 | 230,919.5 | 867.2 | 42,539.7 | 27,440.7 | 83.0 |
| reviewed | dl() | 230,779.7 | 893,586.5 | 26,309.4 | 20,102.0 | 17,578.7 | 72.4 |

| Route | Loading | Read | Copy | Fresh root or one snapshot | Child on existing root | Wins in column order |
| --- | --- | --- | ---: | ---: | ---: | --- |
| ordinary | php.ini | One leaf | 6,167.2 | 4,105.2 | 84.9 | 0 / 0 / 9 |
| ordinary | php.ini | All 128 | 6,038.2 | 2,031.1 | 10,373.6 | 0 / 9 / 0 |
| ordinary | dl() | One leaf | 5,254.2 | 3,710.8 | 80.5 | 0 / 0 / 9 |
| ordinary | dl() | All 128 | 5,258.6 | 1,858.7 | 9,166.8 | 0 / 9 / 0 |
| reviewed | php.ini | One leaf | 5,727.6 | 3,966.0 | 85.1 | 0 / 0 / 9 |
| reviewed | php.ini | All 128 | 5,855.0 | 2,023.5 | 10,034.9 | 0 / 9 / 0 |
| reviewed | dl() | One leaf | 5,387.8 | 3,635.5 | 79.4 | 0 / 0 / 9 |
| reviewed | dl() | All 128 | 5,255.6 | 1,814.0 | 9,509.1 | 0 / 9 / 0 |

## Memory

PHP's own counters `memory_get_usage()`, `memory_get_usage(true)` and `memory_get_peak_usage(true)` answered 0 at all 222 readings.

### Inside the Wasm memory

Heap in use in KiB, by the allocator's own count. Each cell gives the median of 3 processes. The wide tree has 65,535 leaves.

| Route | Loading | Started | Session open | One root open | After 100 rounds | Wide tree open | Wide tree closed | Session closed | After refresh | Second session closed |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| ordinary | php.ini | 2,402 | 3,124 | 3,129 | 3,129 | 27,129 | 3,577 | 3,338 | 2,508 | 2,890 |
| ordinary | dl() | 1,433 | 3,125 | 3,129 | 3,129 | 27,129 | 3,577 | 3,338 | 2,505 | 2,890 |
| reviewed | php.ini | 2,402 | 3,124 | 3,129 | 3,129 | 27,129 | 3,577 | 3,338 | 2,508 | 2,890 |
| reviewed | dl() | 1,433 | 3,125 | 3,129 | 3,129 | 27,129 | 3,577 | 3,338 | 2,505 | 2,890 |

The Wasm memory itself was 128.0 MiB at every reading. The end of the heap inside it, in MiB:

| Route | Loading | Started | One root open | After 100 rounds | First wide tree closed | Session closed | Second session closed |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| ordinary | php.ini | 36.0 | 36.8 | 36.8 | 89.6 | 91.4 | 91.4 |
| ordinary | dl() | 35.1 | 36.8 | 36.8 | 89.7 | 90.8 | 90.8 |
| reviewed | php.ini | 36.0 | 36.8 | 36.8 | 89.6 | 91.4 | 91.4 |
| reviewed | dl() | 35.1 | 36.8 | 36.8 | 89.7 | 90.8 | 90.8 |

Change of the heap in use over each batch of 500 rounds of the six cases, in bytes, after 100 rounds of warming up. The first process of each row ran four batches. The last column is a run that did no work. The end of the heap did not move in any of them.

| Route | Loading | Four batches of the first process | One batch of each other process | A run with no rounds |
| --- | --- | --- | --- | --- |
| ordinary | php.ini | 0, 0, 0, 0 | 0, 0 | 40, 40, 40 |
| ordinary | dl() | 0, 0, 0, 0 | 0, 0 | 32, 32, 32 |
| reviewed | php.ini | 0, 0, 0, 0 | 0, 0 | 40, 40, 40 |
| reviewed | dl() | 0, 0, 0, 0 | 0, 0 | 32, 32, 32 |

Heap in use after each of four wide trees was closed, over the heap in use before the first, in bytes. The middle column is the growth of the root buffer of PHP's cycle collector, at four bytes a root.

| Route | Loading | Left in use | Of that, the collector's buffer | Remainder | Collector runs, cycles collected |
| --- | --- | --- | --- | --- | --- |
| ordinary | php.ini | 458,832, 458,832, 458,832, 458,832 | 458,752, 458,752, 458,752, 458,752 | 80, 80, 80, 80 | 12, 0 |
| ordinary | dl() | 458,832, 458,832, 458,832, 458,832 | 458,752, 458,752, 458,752, 458,752 | 80, 80, 80, 80 | 12, 0 |
| reviewed | php.ini | 458,832, 458,832, 458,832, 458,832 | 458,752, 458,752, 458,752, 458,752 | 80, 80, 80, 80 | 12, 0 |
| reviewed | dl() | 458,832, 458,832, 458,832, 458,832 | 458,752, 458,752, 458,752, 458,752 | 80, 80, 80, 80 | 12, 0 |

### The Node process

MiB, read from `process.memoryUsage()` after a collection. Each cell gives the median of 3 processes.

| Route | Loading | Reading | Node alone | PHP-Wasm started | Session open | After 100 rounds | Wide tree open | Session closed | Instance dropped |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| ordinary | php.ini | `rss` | 44.4 | 181.5 | 282.2 | 258.2 | 311.5 | 313.6 | 214.1 |
| ordinary | php.ini | `heapUsed` | 4.1 | 43.6 | 43.7 | 43.7 | 43.8 | 43.8 | 5.7 |
| ordinary | php.ini | `external` | 1.8 | 139.6 | 139.2 | 139.2 | 139.2 | 139.2 | 2.0 |
| ordinary | dl() | `rss` | 44.5 | 107.9 | 258.4 | 260.6 | 317.1 | 318.4 | 203.9 |
| ordinary | dl() | `heapUsed` | 4.1 | 15.0 | 43.7 | 43.7 | 43.8 | 43.8 | 5.7 |
| ordinary | dl() | `external` | 1.8 | 130.1 | 139.6 | 139.2 | 139.2 | 139.2 | 2.0 |
| reviewed | php.ini | `rss` | 44.5 | 181.7 | 283.4 | 240.0 | 295.9 | 297.9 | 196.5 |
| reviewed | php.ini | `heapUsed` | 4.1 | 43.6 | 43.7 | 43.7 | 43.8 | 43.8 | 5.7 |
| reviewed | php.ini | `external` | 1.8 | 139.6 | 139.2 | 139.2 | 139.2 | 139.2 | 2.0 |
| reviewed | dl() | `rss` | 44.4 | 106.0 | 256.4 | 259.7 | 313.6 | 316.2 | 210.4 |
| reviewed | dl() | `heapUsed` | 4.1 | 15.0 | 43.7 | 43.7 | 43.8 | 43.8 | 5.7 |
| reviewed | dl() | `external` | 1.8 | 130.1 | 139.6 | 139.2 | 139.2 | 139.2 | 2.0 |

### PHP alone

The same PHP-Wasm with no package: it builds the widest tree, copies it twice in PHP and drops it, twice over, and then holds 160 MiB of strings. MiB, the median of 2 processes.

| Stage | Wasm memory | End of heap | Heap in use | `rss` | `external` |
| --- | ---: | ---: | ---: | ---: | ---: |
| PHP-Wasm started | 128.0 | 35.1 | 1.4 | 107.4 | 130.0 |
| After a first script | 128.0 | 35.1 | 1.4 | 132.4 | 130.0 |
| Wide tree held | 128.0 | 84.1 | 22.4 | 230.7 | 130.0 |
| Wide tree dropped, twice | 128.0 | 84.1 | 1.4 | 217.8 | 130.0 |
| 160 MiB of strings held | 195.1 | 195.1 | 161.4 | 331.0 | 197.1 |
| Strings dropped | 234.2 | 195.1 | 1.4 | 331.2 | 236.2 |
| After refresh | 234.2 | 195.1 | 1.4 | 332.9 | 236.2 |
| Instance dropped |  |  |  | 120.2 | 2.0 |

## The widest tree

Milliseconds for a tree of 65,535 leaves. Each cell gives the median over every pass of every process.

| Route | Loading | Copy and sum | Create root | One snapshot and sum |
| --- | --- | ---: | ---: | ---: |
| ordinary | php.ini | 2,570 | 1,651 | 911 |
| ordinary | dl() | 2,595 | 1,676 | 915 |
| reviewed | php.ini | 2,569 | 1,629 | 917 |
| reviewed | dl() | 2,589 | 1,680 | 919 |

## Failures

Times are microseconds: the failing call, and the read of one leaf that follows it. Each cell gives the median over both routes, both ways of loading and every process, 12 in all.

| Failure | Outcome | Failure | Next read |
| --- | --- | ---: | ---: |
| A value the package refuses | status 4 | 1,910.2 | 127.2 |
| A tree one step too deep | status 2 | 1,714.8 | 99.9 |
| Allocations that fail during a copy | status 3, 129 times | 452,690.1 | 117.8 |
| An allocation that fails for a new root | status 3 | 3,290.5 | 89.2 |
| A borrow used after its owner closed | status 5 | 3,215.2 | 69.8 |
| An error raised inside a visit block | the same error | 223.7 | 80.6 |

The six cases after the failures, divided by the same cases before them. Each cell gives the median over both routes and every process.

| Loading | one_copy | one_fresh | one_existing | scan_copy | scan_snapshot | scan_children |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| php.ini | 0.99 | 1.02 | 1.00 | 0.98 | 0.97 | 1.04 |
| dl() | 1.02 | 0.99 | 1.00 | 1.00 | 1.01 | 1.01 |

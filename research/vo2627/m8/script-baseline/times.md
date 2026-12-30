# Ruby gem and Perl distribution measurements

Times are microseconds. Each cell gives the median of 9 process medians.

| Route | Host | Load | Open session | First copy | Create root | Close session |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| ordinary | Ruby 3.3.12 | 19,249.2 | 119.3 | 2,315.1 | 1,668.0 | 52.5 |
| ordinary | Ruby 3.1.2 | 38,204.2 | 182.3 | 3,973.6 | 1,359.1 | 102.2 |
| ordinary | Perl 5.36.3-unthreaded | 48,432.0 | 28.1 | 2,705.0 | 454.8 | 46.4 |
| ordinary | Perl 5.36.3-threaded | 53,024.8 | 22.9 | 1,783.4 | 365.8 | 35.3 |
| ordinary | Perl 5.38.2-unthreaded | 38,728.0 | 22.2 | 1,084.6 | 219.8 | 29.4 |
| ordinary | Perl 5.38.2-threaded | 30,124.8 | 18.9 | 977.3 | 212.6 | 26.8 |
| reviewed | Ruby 3.3.12 | 28,662.9 | 122.6 | 3,558.4 | 1,726.4 | 57.3 |
| reviewed | Ruby 3.1.2 | 26,929.5 | 146.9 | 2,819.0 | 946.4 | 85.4 |
| reviewed | Perl 5.36.3-unthreaded | 44,702.4 | 21.3 | 982.1 | 339.8 | 25.9 |
| reviewed | Perl 5.36.3-threaded | 35,340.0 | 23.0 | 1,205.0 | 249.7 | 27.8 |
| reviewed | Perl 5.38.2-unthreaded | 28,506.2 | 18.8 | 981.1 | 188.2 | 24.2 |
| reviewed | Perl 5.38.2-threaded | 34,963.7 | 22.1 | 1,011.7 | 231.8 | 32.3 |

| Route | Host | Read | Copy | Fresh root or one snapshot | Child on existing root | Wins in column order |
| --- | --- | --- | ---: | ---: | ---: | --- |
| ordinary | Ruby 3.3.12 | One leaf | 1,486.2 | 1,025.6 | 48.4 | 0 / 0 / 9 |
| ordinary | Ruby 3.3.12 | All 128 | 1,426.3 | 517.2 | 5,356.2 | 0 / 9 / 0 |
| ordinary | Ruby 3.1.2 | One leaf | 2,979.4 | 2,140.8 | 71.2 | 0 / 0 / 9 |
| ordinary | Ruby 3.1.2 | All 128 | 2,539.1 | 866.9 | 10,223.9 | 0 / 9 / 0 |
| ordinary | Perl 5.36.3-unthreaded | One leaf | 1,657.7 | 448.7 | 42.6 | 0 / 0 / 9 |
| ordinary | Perl 5.36.3-unthreaded | All 128 | 1,906.1 | 1,742.0 | 5,638.0 | 2 / 7 / 0 |
| ordinary | Perl 5.36.3-threaded | One leaf | 1,504.9 | 348.2 | 36.8 | 0 / 0 / 9 |
| ordinary | Perl 5.36.3-threaded | All 128 | 2,137.7 | 1,373.2 | 4,499.8 | 0 / 9 / 0 |
| ordinary | Perl 5.38.2-unthreaded | One leaf | 1,107.4 | 314.7 | 31.8 | 0 / 0 / 9 |
| ordinary | Perl 5.38.2-unthreaded | All 128 | 1,352.4 | 977.3 | 3,764.3 | 3 / 6 / 0 |
| ordinary | Perl 5.38.2-threaded | One leaf | 962.1 | 264.4 | 26.0 | 0 / 0 / 9 |
| ordinary | Perl 5.38.2-threaded | All 128 | 1,093.8 | 908.0 | 2,889.4 | 1 / 8 / 0 |
| reviewed | Ruby 3.3.12 | One leaf | 1,567.8 | 1,046.0 | 38.2 | 0 / 0 / 9 |
| reviewed | Ruby 3.3.12 | All 128 | 1,202.6 | 427.6 | 6,198.7 | 0 / 9 / 0 |
| reviewed | Ruby 3.1.2 | One leaf | 1,824.4 | 1,292.1 | 47.2 | 0 / 0 / 9 |
| reviewed | Ruby 3.1.2 | All 128 | 1,575.0 | 603.3 | 6,780.2 | 0 / 9 / 0 |
| reviewed | Perl 5.36.3-unthreaded | One leaf | 947.5 | 243.1 | 25.6 | 0 / 0 / 9 |
| reviewed | Perl 5.36.3-unthreaded | All 128 | 1,095.8 | 901.7 | 3,053.3 | 3 / 6 / 0 |
| reviewed | Perl 5.36.3-threaded | One leaf | 1,289.4 | 320.4 | 33.0 | 0 / 0 / 9 |
| reviewed | Perl 5.36.3-threaded | All 128 | 1,388.1 | 1,168.4 | 3,225.3 | 1 / 8 / 0 |
| reviewed | Perl 5.38.2-unthreaded | One leaf | 890.5 | 241.4 | 23.5 | 0 / 0 / 9 |
| reviewed | Perl 5.38.2-unthreaded | All 128 | 1,082.6 | 876.4 | 2,665.2 | 0 / 9 / 0 |
| reviewed | Perl 5.38.2-threaded | One leaf | 1,049.1 | 328.3 | 33.9 | 0 / 0 / 9 |
| reviewed | Perl 5.38.2-threaded | All 128 | 1,220.7 | 959.8 | 2,929.7 | 0 / 9 / 0 |

## Memory

Resident memory in MiB, read from `/proc/self/status`. Each cell gives the median of 3 processes. The wide tree has 65,535 leaves for Ruby and 17,335 for Perl. The last column is the interpreter alone, after it built, copied and dropped the same tree twice.

| Route | Host | Start | Loaded | One root open | After 100 rounds | Wide tree open | Peak | All closed | Interpreter alone |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| ordinary | Ruby 3.3.12 | 11.0 | 32.0 | 32.2 | 32.4 | 96.4 | 106.9 | 86.7 | 42.2 |
| ordinary | Ruby 3.1.2 | 13.6 | 34.3 | 34.6 | 34.8 | 107.1 | 107.2 | 105.3 | 60.7 |
| ordinary | Perl 5.36.3-unthreaded | 7.6 | 35.1 | 35.5 | 35.5 | 79.8 | 80.7 | 79.8 | 40.0 |
| ordinary | Perl 5.36.3-threaded | 8.0 | 37.8 | 38.1 | 38.1 | 83.2 | 83.2 | 83.2 | 40.8 |
| ordinary | Perl 5.38.2-unthreaded | 7.6 | 37.2 | 37.6 | 37.6 | 85.5 | 85.4 | 83.8 | 42.2 |
| ordinary | Perl 5.38.2-threaded | 7.9 | 37.6 | 38.0 | 38.0 | 85.8 | 85.7 | 84.2 | 42.6 |
| reviewed | Ruby 3.3.12 | 11.1 | 32.9 | 33.1 | 33.4 | 97.5 | 108.1 | 88.0 | 42.4 |
| reviewed | Ruby 3.1.2 | 13.5 | 35.2 | 35.5 | 35.7 | 110.8 | 112.0 | 109.7 | 60.9 |
| reviewed | Perl 5.36.3-unthreaded | 7.6 | 37.7 | 38.1 | 38.1 | 85.0 | 84.9 | 83.5 | 39.9 |
| reviewed | Perl 5.36.3-threaded | 7.9 | 38.5 | 38.9 | 38.9 | 85.9 | 85.8 | 84.3 | 40.8 |
| reviewed | Perl 5.38.2-unthreaded | 7.6 | 38.2 | 38.6 | 38.6 | 86.4 | 86.3 | 84.8 | 42.4 |
| reviewed | Perl 5.38.2-threaded | 7.8 | 38.5 | 38.9 | 38.9 | 86.8 | 86.8 | 86.8 | 42.7 |

Anonymous memory after 1,000 more rounds of the six cases, less the same reading before them, in kB. One value for each process.

| Route | Host | Growth |
| --- | --- | --- |
| ordinary | Ruby 3.3.12 | 180, 180, 224 |
| ordinary | Ruby 3.1.2 | 4, 20, 20 |
| ordinary | Perl 5.36.3-unthreaded | 4, 4, 4 |
| ordinary | Perl 5.36.3-threaded | 0, 4, 0 |
| ordinary | Perl 5.38.2-unthreaded | 0, 0, 0 |
| ordinary | Perl 5.38.2-threaded | 4, 4, 4 |
| reviewed | Ruby 3.3.12 | 228, 184, 180 |
| reviewed | Ruby 3.1.2 | 0, 20, 20 |
| reviewed | Perl 5.36.3-unthreaded | 4, 4, 4 |
| reviewed | Perl 5.36.3-threaded | 4, 0, 0 |
| reviewed | Perl 5.38.2-unthreaded | 0, 0, 0 |
| reviewed | Perl 5.38.2-threaded | 4, 4, 4 |

## Failures

Times are microseconds: the failing call, and the read of one leaf that follows it. Each cell gives the median over both routes, every interpreter of that language and every process.

| Failure | Outcome | Ruby: failure | Ruby: next read | Perl: failure | Perl: next read |
| --- | --- | ---: | ---: | ---: | ---: |
| A value the package refuses | status 4 | 88.9 | 48.7 | 90.1 | 27.7 |
| A tree one step too deep | status 2 | 873.8 | 78.4 | 115.1 | 34.3 |
| Allocations that fail during a copy | status 3, 129 times | 246,659.4 | 91.4 | 39,586.8 | 63.7 |
| An allocation that fails for a new root | status 3 | 1,181.4 | 59.7 | 193.9 | 36.5 |
| A borrow used after its owner closed | status 5 | 1,128.9 | 71.1 | 210.3 | 26.8 |
| An error raised inside a visit block | the same error | 263.1 | 58.1 | 9.3 | 25.1 |

The six cases after the failures, divided by the same cases before them. Each cell gives the median over the processes of that language.

| Language | one_copy | one_fresh | one_existing | scan_copy | scan_snapshot | scan_children |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Ruby | 0.94 | 0.82 | 0.85 | 0.84 | 0.98 | 1.01 |
| Perl | 1.03 | 1.02 | 1.01 | 1.03 | 1.03 | 0.98 |

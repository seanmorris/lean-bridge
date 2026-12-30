# Ruby gem and Perl distribution measurements

Times are microseconds. Each cell gives the median of 9 process medians.

| Route | Host | Load | Open session | First copy | Create root | Close session |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| ordinary | Ruby 3.3.12 | 20,340.8 | 134.4 | 1,960.7 | 1,591.0 | 58.8 |
| ordinary | Ruby 3.1.2 | 20,984.6 | 125.4 | 2,670.8 | 758.5 | 54.3 |
| ordinary | Perl 5.36.3-unthreaded | 34,802.6 | 27.5 | 1,509.7 | 294.5 | 29.1 |
| ordinary | Perl 5.36.3-threaded | 38,375.3 | 17.9 | 947.9 | 201.2 | 25.7 |
| ordinary | Perl 5.38.2-unthreaded | 45,940.4 | 24.5 | 1,390.2 | 294.4 | 30.4 |
| ordinary | Perl 5.38.2-threaded | 35,523.9 | 20.3 | 983.3 | 228.1 | 26.7 |
| reviewed | Ruby 3.3.12 | 17,591.6 | 163.4 | 2,090.0 | 1,514.7 | 42.3 |
| reviewed | Ruby 3.1.2 | 25,131.8 | 137.5 | 2,321.8 | 834.3 | 68.5 |
| reviewed | Perl 5.36.3-unthreaded | 29,158.9 | 17.1 | 848.0 | 166.5 | 26.5 |
| reviewed | Perl 5.36.3-threaded | 29,428.9 | 19.7 | 876.8 | 275.8 | 25.6 |
| reviewed | Perl 5.38.2-unthreaded | 31,242.7 | 21.9 | 971.8 | 202.8 | 24.5 |
| reviewed | Perl 5.38.2-threaded | 41,756.3 | 19.6 | 994.5 | 223.0 | 24.9 |

| Route | Host | Read | Copy | Fresh root or one snapshot | Child on existing root | Wins in column order |
| --- | --- | --- | ---: | ---: | ---: | --- |
| ordinary | Ruby 3.3.12 | One leaf | 1,350.3 | 963.3 | 36.9 | 0 / 0 / 9 |
| ordinary | Ruby 3.3.12 | All 128 | 1,303.8 | 464.7 | 5,606.2 | 0 / 9 / 0 |
| ordinary | Ruby 3.1.2 | One leaf | 1,252.6 | 947.2 | 40.6 | 0 / 0 / 9 |
| ordinary | Ruby 3.1.2 | All 128 | 1,240.4 | 445.6 | 5,144.4 | 0 / 9 / 0 |
| ordinary | Perl 5.36.3-unthreaded | One leaf | 1,111.7 | 370.4 | 38.0 | 0 / 0 / 9 |
| ordinary | Perl 5.36.3-unthreaded | All 128 | 1,248.9 | 977.2 | 2,881.7 | 1 / 8 / 0 |
| ordinary | Perl 5.36.3-threaded | One leaf | 1,013.5 | 258.6 | 25.7 | 0 / 0 / 9 |
| ordinary | Perl 5.36.3-threaded | All 128 | 1,233.0 | 1,156.7 | 2,785.5 | 0 / 9 / 0 |
| ordinary | Perl 5.38.2-unthreaded | One leaf | 1,107.4 | 304.3 | 26.9 | 0 / 0 / 9 |
| ordinary | Perl 5.38.2-unthreaded | All 128 | 1,094.4 | 943.3 | 3,530.5 | 0 / 9 / 0 |
| ordinary | Perl 5.38.2-threaded | One leaf | 997.8 | 284.6 | 26.9 | 0 / 0 / 9 |
| ordinary | Perl 5.38.2-threaded | All 128 | 1,375.1 | 1,092.0 | 2,934.2 | 0 / 9 / 0 |
| reviewed | Ruby 3.3.12 | One leaf | 1,108.7 | 780.9 | 33.8 | 0 / 0 / 9 |
| reviewed | Ruby 3.3.12 | All 128 | 1,091.5 | 355.1 | 4,528.6 | 0 / 9 / 0 |
| reviewed | Ruby 3.1.2 | One leaf | 1,551.6 | 1,012.1 | 38.5 | 0 / 0 / 9 |
| reviewed | Ruby 3.1.2 | All 128 | 1,424.2 | 426.6 | 5,505.2 | 0 / 9 / 0 |
| reviewed | Perl 5.36.3-unthreaded | One leaf | 810.8 | 230.5 | 25.1 | 0 / 0 / 9 |
| reviewed | Perl 5.36.3-unthreaded | All 128 | 904.1 | 787.4 | 2,503.3 | 1 / 8 / 0 |
| reviewed | Perl 5.36.3-threaded | One leaf | 889.6 | 263.5 | 30.8 | 0 / 0 / 9 |
| reviewed | Perl 5.36.3-threaded | All 128 | 974.1 | 867.4 | 2,639.6 | 1 / 8 / 0 |
| reviewed | Perl 5.38.2-unthreaded | One leaf | 835.1 | 237.8 | 26.0 | 0 / 0 / 9 |
| reviewed | Perl 5.38.2-unthreaded | All 128 | 1,111.7 | 845.7 | 2,565.4 | 1 / 8 / 0 |
| reviewed | Perl 5.38.2-threaded | One leaf | 1,023.1 | 266.3 | 26.2 | 0 / 0 / 9 |
| reviewed | Perl 5.38.2-threaded | All 128 | 1,202.0 | 938.8 | 3,658.8 | 3 / 6 / 0 |

## Memory

Resident memory in MiB, read from `/proc/self/status`. Each cell gives the median of 3 processes. The wide tree has 65,535 leaves for Ruby and 17,335 for Perl. The last column is the interpreter alone, after it built, copied and dropped the same tree twice.

| Route | Host | Start | Loaded | One root open | After 100 rounds | Wide tree open | Peak | All closed | Interpreter alone |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| ordinary | Ruby 3.3.12 | 11.1 | 31.8 | 31.9 | 32.2 | 96.3 | 106.7 | 86.6 | 42.3 |
| ordinary | Ruby 3.1.2 | 13.5 | 34.0 | 34.3 | 34.5 | 117.1 | 116.9 | 110.9 | 60.8 |
| ordinary | Perl 5.36.3-unthreaded | 7.6 | 36.6 | 36.9 | 36.9 | 82.3 | 82.2 | 80.8 | 40.0 |
| ordinary | Perl 5.36.3-threaded | 8.0 | 37.4 | 37.8 | 37.8 | 84.1 | 84.5 | 83.1 | 40.8 |
| ordinary | Perl 5.38.2-unthreaded | 7.7 | 37.1 | 37.4 | 37.5 | 85.4 | 85.2 | 83.8 | 42.3 |
| ordinary | Perl 5.38.2-threaded | 7.9 | 37.4 | 37.8 | 37.8 | 85.7 | 85.6 | 84.1 | 42.6 |
| reviewed | Ruby 3.3.12 | 11.1 | 32.9 | 33.1 | 33.3 | 97.6 | 108.1 | 87.7 | 42.5 |
| reviewed | Ruby 3.1.2 | 13.5 | 35.2 | 35.5 | 35.7 | 117.6 | 117.4 | 110.9 | 60.8 |
| reviewed | Perl 5.36.3-unthreaded | 7.7 | 37.8 | 38.2 | 38.2 | 85.1 | 85.1 | 85.1 | 40.1 |
| reviewed | Perl 5.36.3-threaded | 7.9 | 38.5 | 38.9 | 38.9 | 85.9 | 85.9 | 85.9 | 40.8 |
| reviewed | Perl 5.38.2-unthreaded | 7.7 | 38.2 | 38.5 | 38.5 | 86.5 | 86.4 | 85.0 | 42.3 |
| reviewed | Perl 5.38.2-threaded | 7.9 | 38.6 | 39.0 | 39.0 | 86.9 | 86.7 | 86.7 | 42.7 |

Growth of anonymous memory in kB over 1,000 rounds of the six cases, after 100 rounds of warming up. The middle column has one value for each process. The first process of each interpreter went on to 4,000 rounds, and the last column is what its last 1,000 added.

| Route | Host | First 1,000 rounds | Rounds 3,001 to 4,000 |
| --- | --- | --- | ---: |
| ordinary | Ruby 3.3.12 | 180, 180, 180 | 0 |
| ordinary | Ruby 3.1.2 | 20, 28, 20 | 0 |
| ordinary | Perl 5.36.3-unthreaded | 4, 4, 4 | 0 |
| ordinary | Perl 5.36.3-threaded | 0, 4, 0 | 0 |
| ordinary | Perl 5.38.2-unthreaded | 0, 0, 0 | 0 |
| ordinary | Perl 5.38.2-threaded | 4, 4, 4 | 0 |
| reviewed | Ruby 3.3.12 | 180, 176, 180 | 0 |
| reviewed | Ruby 3.1.2 | 20, 8, 0 | 0 |
| reviewed | Perl 5.36.3-unthreaded | 4, 4, 4 | 4 |
| reviewed | Perl 5.36.3-threaded | 0, 0, 0 | 0 |
| reviewed | Perl 5.38.2-unthreaded | 0, 4, 0 | 0 |
| reviewed | Perl 5.38.2-threaded | 8, 4, 8 | 4 |

## Failures

Times are microseconds: the failing call, and the read of one leaf that follows it. Each cell gives the median over both routes, every interpreter of that language and every process.

| Failure | Outcome | Ruby: failure | Ruby: next read | Perl: failure | Perl: next read |
| --- | --- | ---: | ---: | ---: | ---: |
| A value the package refuses | status 4 | 85.9 | 42.6 | 84.9 | 27.4 |
| A tree one step too deep | status 2 | 684.3 | 49.0 | 107.7 | 29.9 |
| Allocations that fail during a copy | status 3, 129 times | 137,669.7 | 65.0 | 36,285.1 | 82.6 |
| An allocation that fails for a new root | status 3 | 903.3 | 48.3 | 280.7 | 43.4 |
| A borrow used after its owner closed | status 5 | 824.0 | 39.8 | 271.9 | 30.2 |
| An error raised inside a visit block | the same error | 255.5 | 47.5 | 9.9 | 26.2 |

The six cases after the failures, divided by the same cases before them. Each cell gives the median over the processes of that language.

| Language | one_copy | one_fresh | one_existing | scan_copy | scan_snapshot | scan_children |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Ruby | 1.07 | 1.04 | 1.01 | 1.05 | 1.03 | 1.01 |
| Perl | 0.96 | 0.97 | 0.98 | 1.00 | 1.00 | 0.97 |

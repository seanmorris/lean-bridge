# Managed reads of a 128-leaf tree

Times are medians in microseconds per read across six batches. Each batch rotates the order of copying the input through Lean, taking a snapshot of a live root and borrowing children from that root. Each borrow includes the child snapshot and disposal. A single read must return 127. A scan must total 8,128.

| Route | Client | First library | One, copy | One, snapshot | One, child | All, copy | All, snapshot | All, children |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| ordinary | Java | copies | 2770.43 | 1373.75 | 230.91 | 660.97 | 232.14 | 6940.65 |
| ordinary | Java | views | 3464.43 | 1125.37 | 179.57 | 391.07 | 268.89 | 5419.82 |
| ordinary | Kotlin | copies | 3535.12 | 1371.51 | 200.46 | 2270.29 | 335.03 | 22960.51 |
| ordinary | Kotlin | views | 3715.65 | 1189.08 | 201.44 | 1890.67 | 352.74 | 9654.75 |
| ordinary | .NET | copies | 681.58 | 209.88 | 10.30 | 568.85 | 156.50 | 859.05 |
| ordinary | .NET | views | 689.51 | 165.98 | 8.71 | 874.70 | 237.25 | 1150.60 |
| reviewed | Java | copies | 2975.49 | 850.15 | 352.04 | 571.79 | 282.69 | 10929.22 |
| reviewed | Java | views | 3505.04 | 1211.92 | 346.48 | 2041.55 | 287.86 | 10367.53 |
| reviewed | Kotlin | copies | 1653.83 | 1519.33 | 401.92 | 612.70 | 310.20 | 9223.01 |
| reviewed | Kotlin | views | 3197.35 | 617.09 | 449.58 | 562.56 | 196.48 | 9589.75 |
| reviewed | .NET | copies | 544.20 | 146.59 | 6.35 | 546.40 | 131.90 | 1018.15 |
| reviewed | .NET | views | 812.15 | 147.19 | 6.83 | 499.02 | 135.27 | 866.40 |

## Process memory

Resident memory and managed heap are in MiB before the first copy and after closing the session. Each host requests collection before sampling. The JVM can defer a collection. The process keeps its runtime and libraries loaded. These values include class loading, compilation and caches. An increase alone cannot establish a leak.

| Route | Client | First library | RSS before | Heap before | RSS after | Heap after |
| --- | --- | --- | ---: | ---: | ---: | ---: |
| ordinary | Java | copies | 51.64 | 1.50 | 133.18 | 2.32 |
| ordinary | Java | views | 49.75 | 1.50 | 134.26 | 2.32 |
| ordinary | Kotlin | copies | 54.76 | 1.61 | 128.36 | 2.48 |
| ordinary | Kotlin | views | 54.97 | 1.61 | 126.96 | 2.48 |
| ordinary | .NET | copies | 24.23 | 0.08 | 77.47 | 0.20 |
| ordinary | .NET | views | 24.25 | 0.08 | 77.48 | 0.20 |
| reviewed | Java | copies | 51.54 | 1.50 | 125.09 | 2.32 |
| reviewed | Java | views | 51.79 | 1.50 | 125.68 | 2.32 |
| reviewed | Kotlin | copies | 54.54 | 1.61 | 139.28 | 2.48 |
| reviewed | Kotlin | views | 54.83 | 1.61 | 132.50 | 2.48 |
| reviewed | .NET | copies | 24.36 | 0.08 | 77.60 | 0.20 |
| reviewed | .NET | views | 24.30 | 0.08 | 77.64 | 0.20 |

Each process checks the first copy and warms every case with eight reads. It runs eight single reads or two scans per timed batch. The effect batches time eight pass-backs, edits and misses per method. Each client verifies the edited sum of 8,384 and the original sum, injects an allocation failure, checks the original again and closes the owner. Zero owners, handles and copy allocations remained after release.

The [ordinary](ordinary.json) and [reviewed](reviewed.json) records store nanoseconds for each batch and lifecycle operation, plus bytes at five stages. Use these observations within a host. Shared machine load and JIT compilation affect the times. No threshold follows from these samples.

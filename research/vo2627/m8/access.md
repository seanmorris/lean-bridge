# Reading a 128-leaf tree in Node.js and PHP

Each time is the median in milliseconds per read over six batches. A single read must return 127 and a full scan must total 8,128. The copy starts from host data. The snapshot and child operations start with the same live root. Every borrowed child closes inside the timed loop.

The JavaScript and strict TypeScript suites run independently. Both use the same compiled measurement code in separate processes. The two imports select which package the caller requests first. Each Node copy invokes a native process. A live session keeps one private process until shutdown.

PHP runs both native library orders. The separate Wasm runs load both extensions at startup or on demand. The 32-bit interpreter stores large numbers as decimal strings in this client.

| Route | Caller | Order | One, copy | One, snapshot | One, child | All, copy | All, snapshot | All, children |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| ordinary | Node.js | copy-first | 5.6491 | 0.8313 | 0.2248 | 3.9467 | 0.4069 | 14.0269 |
| ordinary | Node.js | view-first | 5.5129 | 0.8812 | 0.2090 | 4.3506 | 0.4709 | 15.0583 |
| ordinary | TypeScript | copy-first | 10.5684 | 2.3153 | 0.6044 | 5.4088 | 0.4442 | 22.7514 |
| ordinary | TypeScript | view-first | 11.7639 | 2.5286 | 1.0463 | 6.3545 | 0.7738 | 31.1249 |
| ordinary | PHP 8.5.10 | copies,views | 4.2928 | 3.0558 | 0.0213 | 4.4450 | 1.9498 | 6.4249 |
| ordinary | PHP 8.5.10 | views,copies | 3.4559 | 1.6523 | 0.0173 | 3.2105 | 1.3727 | 4.7523 |
| ordinary | PHP 8.2.36 | copies,views | 4.9062 | 2.2560 | 0.0161 | 2.0986 | 0.8171 | 4.5233 |
| ordinary | PHP 8.2.36 | views,copies | 4.6233 | 2.2353 | 0.0238 | 5.0408 | 2.5601 | 6.7403 |
| ordinary | PHP-Wasm | startup | 12.1366 | 4.6652 | 0.2105 | 7.5177 | 2.9016 | 16.0039 |
| ordinary | PHP-Wasm | dl | 13.6603 | 4.4353 | 0.2724 | 12.6632 | 4.5144 | 21.0832 |
| reviewed | Node.js | copy-first | 5.9467 | 1.1268 | 0.2904 | 4.3445 | 0.5844 | 15.1601 |
| reviewed | Node.js | view-first | 6.1020 | 1.1437 | 0.2379 | 4.4530 | 0.4041 | 15.7864 |
| reviewed | TypeScript | copy-first | 5.9132 | 0.9895 | 0.2548 | 4.3963 | 0.5144 | 16.0115 |
| reviewed | TypeScript | view-first | 6.2971 | 1.3140 | 0.3367 | 4.4058 | 0.4633 | 16.6985 |
| reviewed | PHP 8.5.10 | copies,views | 3.0466 | 1.1845 | 0.0140 | 2.2637 | 0.8506 | 2.9571 |
| reviewed | PHP 8.5.10 | views,copies | 3.6744 | 1.3725 | 0.0227 | 1.8986 | 0.6891 | 2.1107 |
| reviewed | PHP 8.2.36 | copies,views | 3.0216 | 1.1948 | 0.0227 | 2.2447 | 1.3916 | 3.9824 |
| reviewed | PHP 8.2.36 | views,copies | 2.8803 | 0.7978 | 0.0147 | 2.0582 | 0.7776 | 2.2396 |
| reviewed | PHP-Wasm | startup | 17.1336 | 4.0309 | 0.1737 | 13.5266 | 4.9436 | 23.4430 |
| reviewed | PHP-Wasm | dl | 12.6058 | 4.1692 | 0.0926 | 11.3109 | 5.4097 | 22.6810 |

## Memory around a session

RSS is resident memory for the host process in MiB. The last two columns give heap usage in KiB after garbage collection. The raw Node samples also record RSS for the private process while the root is held and after release. That process exited before the final measurement. Native PHP keeps the libraries loaded. The PHP-Wasm interpreter returned zero for both heap counters, so its rows give only the enclosing Node process RSS before startup and after the request with the engine loaded.

These differences include warmup and memory retained by the runtime. They cannot establish a leak or set a performance threshold. The runs shared a Linux host. Each final count of owners, slots and outstanding copies was zero.

| Route | Caller | Order | RSS before | RSS after | Heap before | Heap after |
| --- | --- | --- | ---: | ---: | ---: | ---: |
| ordinary | Node.js | copy-first | 75.29 | 93.57 | 5189.4 | 5902.4 |
| ordinary | Node.js | view-first | 70.91 | 94.23 | 5191.8 | 5876.2 |
| ordinary | TypeScript | copy-first | 70.91 | 93.86 | 5189.4 | 5895.3 |
| ordinary | TypeScript | view-first | 70.95 | 92.18 | 5191.8 | 5911.2 |
| ordinary | PHP 8.5.10 | copies,views | 10.27 | 32.18 | 730.8 | 1230.4 |
| ordinary | PHP 8.5.10 | views,copies | 11.59 | 34.65 | 730.8 | 1230.4 |
| ordinary | PHP 8.2.36 | copies,views | 33.56 | 57.35 | 658.3 | 1008.1 |
| ordinary | PHP 8.2.36 | views,copies | 33.89 | 59.56 | 658.3 | 1008.1 |
| ordinary | PHP-Wasm | startup | 67.52 | 284.27 | Unavailable | Unavailable |
| ordinary | PHP-Wasm | dl | 67.52 | 293.16 | Unavailable | Unavailable |
| reviewed | Node.js | copy-first | 70.87 | 91.86 | 5189.4 | 5879.7 |
| reviewed | Node.js | view-first | 70.73 | 94.43 | 5191.7 | 5875.7 |
| reviewed | TypeScript | copy-first | 71.01 | 94.34 | 5189.4 | 5874.2 |
| reviewed | TypeScript | view-first | 75.07 | 92.88 | 5191.8 | 5903.5 |
| reviewed | PHP 8.5.10 | copies,views | 11.62 | 34.78 | 730.8 | 1230.4 |
| reviewed | PHP 8.5.10 | views,copies | 11.56 | 34.74 | 730.8 | 1230.4 |
| reviewed | PHP 8.2.36 | copies,views | 33.49 | 59.04 | 658.3 | 1008.1 |
| reviewed | PHP 8.2.36 | views,copies | 33.96 | 59.61 | 658.3 | 1008.1 |
| reviewed | PHP-Wasm | startup | 67.70 | 300.52 | Unavailable | Unavailable |
| reviewed | PHP-Wasm | dl | 67.42 | 293.16 | Unavailable | Unavailable |

Raw data and commands are in the [Node](node/README.md), [PHP FFI](php/README.md) and [PHP-Wasm](php-wasm/README.md) guides. Each row includes six batches of eight pass-backs, edits and misses. Each Node batch measures four single reads or two scans per method. PHP measures sixteen single reads or four scans. Setup, the first copy, release, shutdown and the memory samples are outside the read batches.

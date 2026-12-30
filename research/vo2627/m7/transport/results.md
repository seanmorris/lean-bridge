# Paired Node conversion results

Time columns give medians in microseconds. Each pair shows preserved then projected. The last two columns show the median change in public call time within matched pairs for each batch. A positive change means slower calls.

## ordinary

Runtime bytes 5260 / 5626

Plan generation 5999.5 / 6490.2 µs

V8 module compilation 461.2 / 494.0 µs

| Shape | Call | Encode | Decode | Batch 1 | Batch 2 |
| --- | ---: | ---: | ---: | ---: | ---: |
| direct array | 11556.2 / 10870.3 | 558.6 / 548.6 | 440.5 / 508.9 | -2.7% | -4.8% |
| wrapped array | 10024.5 / 9198.5 | 248.0 / 236.8 | 341.0 / 278.5 | -4.9% | -5.7% |
| wrapped pairs | 13799.5 / 12867.3 | 574.8 / 624.9 | 607.1 / 806.4 | -0.4% | 15.5% |
| nested pairs | 11247.9 / 9058.2 | 154.6 / 154.7 | 204.0 / 184.3 | -18.0% | -1.0% |
| direct recursion | 8211.4 / 7928.9 | 142.3 / 138.3 | 130.1 / 125.8 | -5.3% | 4.0% |
| wrapped recursion | 6828.2 / 7303.3 | 120.9 / 134.4 | 125.6 / 120.6 | 4.5% | 9.1% |
| repeated A | 6139.0 / 6181.4 | 115.3 / 105.4 | 36.3 / 37.3 | -2.7% | 9.2% |
| mutual Even and Odd | 7437.0 / 6883.0 | 121.2 / 119.0 | 93.9 / 110.7 | -8.5% | -11.0% |

| Shape | Input / output bytes | Visits in / out | Input buffers | Output containers | Field arrays before / after |
| --- | ---: | ---: | ---: | ---: | ---: |
| direct array | 1616 / 1544 | 258 / 258 | 390 | 130 | 258 / 258 |
| wrapped array | 1616 / 1544 | 259 / 259 | 390 | 131 | 260 / 258 |
| wrapped pairs | 2188 / 2116 | 514 / 514 | 645 | 258 | 258 / 256 |
| nested pairs | 444 / 372 | 152 / 152 | 127 | 121 | 122 / 62 |
| direct recursion | 404 / 332 | 82 / 82 | 87 | 81 | 82 / 82 |
| wrapped recursion | 404 / 332 | 122 / 122 | 87 | 121 | 162 / 82 |
| repeated A | 344 / 272 | 4 / 5 | 8 | 3 | 4 / 0 |
| mutual Even and Odd | 312 / 240 | 120 / 120 | 64 | 120 | 238 / 118 |

## reviewed

Runtime bytes 5260 / 5626

Plan generation 8133.3 / 7046.1 µs

V8 module compilation 557.1 / 518.8 µs

| Shape | Call | Encode | Decode | Batch 1 | Batch 2 |
| --- | ---: | ---: | ---: | ---: | ---: |
| direct array | 11567.5 / 11471.4 | 658.2 / 724.0 | 535.7 / 590.5 | -8.0% | 1.7% |
| wrapped array | 8881.3 / 10010.7 | 233.1 / 270.6 | 326.5 / 390.3 | -18.5% | 13.9% |
| wrapped pairs | 11132.9 / 10445.4 | 596.7 / 843.4 | 706.8 / 773.9 | -9.1% | 0.1% |
| nested pairs | 8115.1 / 8019.9 | 127.6 / 140.4 | 166.0 / 161.9 | -14.8% | -7.8% |
| direct recursion | 6603.5 / 7207.5 | 117.1 / 123.3 | 118.9 / 111.9 | 2.8% | 14.8% |
| wrapped recursion | 6286.1 / 6406.1 | 132.7 / 100.7 | 133.8 / 105.2 | 16.2% | -8.2% |
| repeated A | 6569.6 / 6896.4 | 95.5 / 106.9 | 39.7 / 37.6 | -16.6% | 3.2% |
| mutual Even and Odd | 6343.4 / 7081.4 | 129.2 / 113.3 | 112.2 / 85.5 | 15.7% | 9.3% |

| Shape | Input / output bytes | Visits in / out | Input buffers | Output containers | Field arrays before / after |
| --- | ---: | ---: | ---: | ---: | ---: |
| direct array | 1616 / 1544 | 258 / 258 | 390 | 130 | 258 / 258 |
| wrapped array | 1616 / 1544 | 259 / 259 | 390 | 131 | 260 / 258 |
| wrapped pairs | 2188 / 2116 | 514 / 514 | 645 | 258 | 258 / 256 |
| nested pairs | 444 / 372 | 152 / 152 | 127 | 121 | 122 / 62 |
| direct recursion | 404 / 332 | 82 / 82 | 87 | 81 | 82 / 82 |
| wrapped recursion | 404 / 332 | 122 / 122 | 87 | 121 | 162 / 82 |
| repeated A | 344 / 272 | 4 / 5 | 8 | 3 | 4 / 0 |
| mutual Even and Odd | 312 / 240 | 120 / 120 | 64 | 120 | 238 / 118 |

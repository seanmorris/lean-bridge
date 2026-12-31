# CPython wheel measurements

Times are microseconds. Each cell gives the median of nine process medians.

| Route | CPython | Import | Open session | First copy | Create root | Close session |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| ordinary | 3.11.16 | 597,363.0 | 1,219.7 | 1,473.1 | 862.2 | 32.9 |
| ordinary | 3.12.14 | 585,188.9 | 1,861.5 | 1,821.1 | 970.1 | 29.9 |
| reviewed | 3.11.16 | 583,141.0 | 1,153.3 | 1,481.3 | 850.8 | 29.9 |
| reviewed | 3.12.14 | 590,665.0 | 1,369.6 | 1,814.6 | 1,137.4 | 30.1 |

| Route | CPython | Read | Copy | Fresh root or one snapshot | Child on existing root | Wins in column order |
| --- | --- | --- | ---: | ---: | ---: | --- |
| ordinary | 3.11.16 | One leaf | 1,354.7 | 862.9 | 30.1 | 0 / 0 / 9 |
| ordinary | 3.11.16 | All 128 | 1,283.0 | 448.5 | 3,065.9 | 0 / 9 / 0 |
| ordinary | 3.12.14 | One leaf | 1,706.2 | 1,057.5 | 35.3 | 0 / 0 / 9 |
| ordinary | 3.12.14 | All 128 | 1,596.7 | 539.2 | 3,546.9 | 0 / 9 / 0 |
| reviewed | 3.11.16 | One leaf | 1,283.5 | 866.3 | 29.9 | 0 / 0 / 9 |
| reviewed | 3.11.16 | All 128 | 1,264.7 | 445.6 | 2,968.2 | 0 / 9 / 0 |
| reviewed | 3.12.14 | One leaf | 1,633.8 | 1,046.9 | 35.5 | 0 / 0 / 9 |
| reviewed | 3.12.14 | All 128 | 1,580.2 | 541.5 | 3,852.9 | 0 / 9 / 0 |

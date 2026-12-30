| Route | Caller | Read | Copy | Child reads | Snapshot | Fastest in 9 processes |
|---|---|---|---:|---:|---:|---:|
| ordinary | c | One leaf | 116.75 | 36.78 | 147.46 | 0 / 9 / 0 |
| ordinary | c | All leaves | 102.02 | 1115.25 | 147.68 | 9 / 0 / 0 |
| ordinary | cpp | One leaf | 115.14 | 52.83 | 141.35 | 1 / 8 / 0 |
| ordinary | cpp | All leaves | 132.56 | 1196.54 | 159.74 | 8 / 0 / 1 |
| ordinary | rust | One leaf | 130.79 | 58.16 | 156.10 | 1 / 8 / 0 |
| ordinary | rust | All leaves | 143.97 | 972.12 | 148.17 | 7 / 0 / 2 |
| reviewed | c | One leaf | 97.44 | 35.55 | 115.06 | 0 / 9 / 0 |
| reviewed | c | All leaves | 106.07 | 580.73 | 115.36 | 7 / 0 / 2 |
| reviewed | cpp | One leaf | 127.21 | 53.57 | 162.75 | 0 / 9 / 0 |
| reviewed | cpp | All leaves | 139.34 | 1132.30 | 148.13 | 7 / 0 / 2 |
| reviewed | rust | One leaf | 142.86 | 65.10 | 155.99 | 0 / 9 / 0 |
| reviewed | rust | All leaves | 141.94 | 906.25 | 164.26 | 7 / 0 / 2 |

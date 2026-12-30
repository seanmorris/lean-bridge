| Route | Open session | First copy | Create root | Dispose session |
|---|---:|---:|---:|---:|
| ordinary | 163,339.2 | 1,454.4 | 632.2 | 243.4 |
| reviewed | 226,535.5 | 1,887.1 | 586.1 | 249.6 |

| Route | Read | Copy | Fresh View or whole snapshot | Child reads on existing root | Fastest in nine processes |
|---|---|---:|---:|---:|---:|
| ordinary | One leaf | 1,212.4 | 989.2 | 206.1 | 0 / 0 / 9 |
| ordinary | All leaves | 1,176.7 | 680.4 | 54,760.9 | 0 / 9 / 0 |
| reviewed | One leaf | 1,292.4 | 951.8 | 221.7 | 0 / 0 / 9 |
| reviewed | All leaves | 1,238.0 | 768.9 | 76,831.1 | 2 / 7 / 0 |

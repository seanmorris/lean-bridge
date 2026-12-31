| Route | Open session | First copy | Create root | Dispose session |
|---|---:|---:|---:|---:|
| ordinary | 39,632.2 | 809.8 | 323.8 | 151.6 |
| reviewed | 36,198.2 | 889.0 | 337.3 | 159.4 |

| Route | Read | Copy | Fresh View or whole snapshot | Child reads on existing root | Fastest in nine processes |
|---|---|---:|---:|---:|---:|
| ordinary | One leaf | 699.7 | 569.8 | 136.9 | 0 / 0 / 9 |
| ordinary | All leaves | 657.3 | 434.6 | 19,099.2 | 0 / 9 / 0 |
| reviewed | One leaf | 695.7 | 575.9 | 140.3 | 0 / 0 / 9 |
| reviewed | All leaves | 657.6 | 415.0 | 19,748.1 | 0 / 9 / 0 |

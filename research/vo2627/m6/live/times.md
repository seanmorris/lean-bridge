# Installed Node timings

Each row shows medians in milliseconds for ten matched runs on the same 128-leaf input. Setup measures opening a session once in each batch. It is excluded from each per-root timing. The copy path launches its own process on every call. See [the measurement notes](README.md#measurement) for scope.

| Route | Batch | Setup | Leaves read | M5 copy | M6 snapshot | M6 individual reads |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| ordinary | 1 | 19.044 | 1 | 8.368 | 1.984 | 1.034 |
| ordinary | 1 | 19.044 | 128 | 7.553 | 1.478 | 20.112 |
| ordinary | 2 | 18.395 | 1 | 5.667 | 2.109 | 0.798 |
| ordinary | 2 | 18.395 | 128 | 6.217 | 1.148 | 17.798 |
| reviewed | 1 | 20.633 | 1 | 5.378 | 1.358 | 1.015 |
| reviewed | 1 | 20.633 | 128 | 6.784 | 1.036 | 18.064 |
| reviewed | 2 | 17.171 | 1 | 6.590 | 1.652 | 0.796 |
| reviewed | 2 | 17.171 | 128 | 5.627 | 1.139 | 16.695 |

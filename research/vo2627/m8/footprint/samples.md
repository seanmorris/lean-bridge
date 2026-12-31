# Memory and browser access measurements

Linux process RSS in MiB. The three samples bracket setup, final release or disposal, and teardown. The [sampling guide](README.md) identifies the boundary for each host.

| Route | Client | First requested | Start | Before disposal | After disposal |
| --- | --- | --- | ---: | ---: | ---: |
| ordinary | c | copies | 15.61 | 26.11 | 26.10 |
| ordinary | c | views | 15.73 | 26.15 | 26.15 |
| ordinary | cpp | copies | 17.34 | 27.76 | 27.75 |
| ordinary | cpp | views | 17.34 | 29.85 | 29.84 |
| ordinary | wit | copies | 17.09 | 41.08 | 40.97 |
| ordinary | wit | views | 17.07 | 40.93 | 40.82 |
| ordinary | rust | copies | 16.25 | 26.68 | 26.68 |
| ordinary | rust | views | 16.35 | 26.57 | 26.57 |
| reviewed | c | copies | 15.65 | 26.03 | 26.03 |
| reviewed | c | views | 15.58 | 26.10 | 26.10 |
| reviewed | cpp | copies | 17.53 | 27.73 | 27.73 |
| reviewed | cpp | views | 17.50 | 27.64 | 27.64 |
| reviewed | wit | copies | 17.25 | 40.58 | 40.47 |
| reviewed | wit | views | 17.05 | 40.82 | 40.71 |
| reviewed | rust | copies | 16.50 | 26.73 | 26.73 |
| reviewed | rust | views | 16.11 | 26.59 | 26.59 |
| ordinary | python311 | copies | 11.26 | 58.18 | 58.18 |
| ordinary | python311 | views | 11.26 | 60.18 | 60.18 |
| ordinary | python312 | copies | 12.30 | 68.26 | 68.26 |
| ordinary | python312 | views | 12.42 | 68.18 | 68.18 |
| reviewed | python311 | copies | 11.22 | 60.01 | 60.01 |
| reviewed | python311 | views | 11.26 | 60.34 | 60.34 |
| reviewed | python312 | copies | 12.41 | 65.20 | 65.20 |
| reviewed | python312 | views | 12.42 | 68.19 | 68.19 |

## Browser sessions

The WebAssembly memory stayed at 32 MiB at all three sample points in all 18 runs. A single read returned 127. A scan returned 8,128. Times are medians in microseconds per read over six batches per operation.

| Route | Engine | Client | One, copy | One, snapshot | One, child | All, copy | All, snapshot | All, children |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| ordinary | chromium | page | 1009.37 | 566.41 | 39.06 | 1231.25 | 681.25 | 5075.00 |
| ordinary | chromium | react | 834.38 | 455.47 | 53.91 | 937.50 | 337.50 | 3681.25 |
| ordinary | chromium | worker | 813.28 | 406.25 | 44.53 | 706.25 | 412.50 | 3775.00 |
| ordinary | firefox | page | 1687.50 | 820.31 | 140.62 | 1937.50 | 1000.00 | 25562.50 |
| ordinary | firefox | react | 2351.56 | 1015.62 | 187.50 | 3812.50 | 1312.50 | 31812.50 |
| ordinary | firefox | worker | 1960.94 | 960.94 | 148.44 | 2000.00 | 875.00 | 23937.50 |
| ordinary | webkit | page | 843.75 | 523.44 | 23.44 | 500.00 | 250.00 | 2125.00 |
| ordinary | webkit | react | 1320.31 | 671.88 | 31.25 | 2250.00 | 937.50 | 6125.00 |
| ordinary | webkit | worker | 1203.12 | 562.50 | 46.88 | 875.00 | 375.00 | 2625.00 |
| reviewed | chromium | page | 1025.00 | 703.12 | 35.94 | 1343.75 | 425.00 | 4568.75 |
| reviewed | chromium | react | 1206.25 | 530.47 | 46.09 | 1006.25 | 568.75 | 5512.50 |
| reviewed | chromium | worker | 1724.22 | 685.94 | 85.16 | 1256.25 | 837.50 | 5168.75 |
| reviewed | firefox | page | 1773.44 | 937.50 | 187.50 | 3562.50 | 812.50 | 27375.00 |
| reviewed | firefox | react | 2523.44 | 1242.19 | 226.56 | 6312.50 | 4125.00 | 38187.50 |
| reviewed | firefox | worker | 1984.38 | 820.31 | 179.69 | 1562.50 | 687.50 | 20500.00 |
| reviewed | webkit | page | 1078.12 | 570.31 | 46.88 | 562.50 | 437.50 | 2125.00 |
| reviewed | webkit | react | 1085.94 | 593.75 | 15.62 | 625.00 | 312.50 | 1937.50 |
| reviewed | webkit | worker | 1203.12 | 750.00 | 15.62 | 750.00 | 312.50 | 2562.50 |

# Reading one of 64 settings in the browser

Each cell gives the median of three fresh browser session medians, in microseconds per selection. Warm reads reuse the parsed copy or root. Fresh reads include parsing and View disposal. All methods update a DOM text node. Layout and paint are outside this interval.

| Build | Engine | Warm copy | Warm child | Warm full snapshot | Fresh copy | Fresh child |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| pinned | chromium | 3.91 | 6.25 | 1,417.97 | 3,062.50 | 1,912.50 |
| pinned | firefox | 0.00 | 7.81 | 2,039.06 | 11,000.00 | 7,000.00 |
| pinned | webkit | 0.00 | 7.81 | 1,468.75 | 7,125.00 | 4,000.00 |
| ordinary | chromium | 3.91 | 6.25 | 1,262.50 | 2,712.50 | 1,400.00 |
| ordinary | firefox | 0.00 | 7.81 | 1,671.88 | 10,750.00 | 6,875.00 |
| ordinary | webkit | 0.00 | 7.81 | 1,507.81 | 5,875.00 | 4,500.00 |
| reviewed | chromium | 3.91 | 4.69 | 1,243.75 | 3,725.00 | 2,512.50 |
| reviewed | firefox | 7.81 | 7.81 | 1,945.31 | 10,375.00 | 7,500.00 |
| reviewed | webkit | 7.81 | 0.00 | 1,523.44 | 8,625.00 | 5,125.00 |

chromium 151.0.7922.34, firefox 153.0, webkit 26.5.

The 27 sessions checked 93,312 warm selections and 1,296 fresh parses after the correctness suite. Browser clock resolution can round short batches to zero. The warm copy is an ordinary JavaScript lookup. A full snapshot converts the entire mapping on every selection. Fresh parses use an already loaded module. These distributions are observations on a shared host. They do not set a budget.

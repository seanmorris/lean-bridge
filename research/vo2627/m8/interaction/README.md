# React list updates with installed Views

Each row reports the median milliseconds from starting a read to committing a new list to the DOM. The adjacent percentage is the share spent obtaining the selected values, summed over the six measured blocks. The table takes the median of the three independent session values for each measure. Timer resolution can make a small read or commit indistinguishable from zero. Treat rounded shares near either endpoint with care.

| Route | Engine | Items | Copy | Read share | Snapshot | Read share | Children | Read share |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| ordinary | chromium | 1 | 1.228 | 94% | 0.612 | 91% | 0.081 | 77% |
| ordinary | chromium | 16 | 0.891 | 93% | 0.484 | 90% | 0.547 | 93% |
| ordinary | chromium | 128 | 0.934 | 87% | 0.537 | 77% | 3.772 | 94% |
| ordinary | firefox | 1 | 2.250 | 91% | 1.188 | 83% | 0.344 | 68% |
| ordinary | firefox | 16 | 1.844 | 87% | 0.875 | 86% | 2.469 | 94% |
| ordinary | firefox | 128 | 2.062 | 90% | 1.094 | 81% | 17.781 | 98% |
| ordinary | webkit | 1 | 1.281 | 92% | 0.875 | 92% | 0.062 | 67% |
| ordinary | webkit | 16 | 1.469 | 92% | 0.625 | 90% | 0.688 | 87% |
| ordinary | webkit | 128 | 1.062 | 85% | 0.594 | 69% | 2.688 | 91% |
| reviewed | chromium | 1 | 1.391 | 94% | 0.734 | 91% | 0.116 | 76% |
| reviewed | chromium | 16 | 0.872 | 94% | 0.503 | 89% | 0.550 | 92% |
| reviewed | chromium | 128 | 1.006 | 89% | 0.541 | 74% | 3.988 | 95% |
| reviewed | firefox | 1 | 1.750 | 93% | 0.750 | 88% | 0.250 | 74% |
| reviewed | firefox | 16 | 1.938 | 93% | 0.750 | 88% | 2.656 | 95% |
| reviewed | firefox | 128 | 2.062 | 89% | 1.219 | 84% | 18.000 | 98% |
| reviewed | webkit | 1 | 1.375 | 90% | 0.969 | 90% | 0.125 | 76% |
| reviewed | webkit | 16 | 1.125 | 95% | 0.656 | 95% | 0.719 | 86% |
| reviewed | webkit | 128 | 0.938 | 84% | 0.562 | 81% | 2.844 | 93% |

The [caller](page.mjs) uses one installed session per fresh browser process. Each update selects a different range from the same 128-leaf tree. Copy passes the input through Lean. Snapshot reads the live root once. Children borrows, reads and releases one View per selected leaf. The last method includes disposal. All three render identical values through the same React component and synchronous DOM commit.

Each method gets four warmup updates per width and six blocks of 16 measured updates in rotating order. The client checks every list length and every displayed value outside the timer, for 900 commits per run including warmup. It unmounts the component, closes the root, checks for zero handles, owners and outstanding allocations and then closes the session.

This selection fixture measures a local React update. It excludes network, event dispatch, first load, layout, paint and GPU work. The [ordinary](ordinary.json) and [reviewed](reviewed.json) observations give startup separately. Use independent runs of the intended application before setting budgets.

Check the saved evidence with `python3 check.py`. To repeat it from this directory with the [browser toolchain](../browser/README.md), use `bash run.sh /absolute/path/to/new-results`. The runner verifies the package and installation receipts before replacing only the staged application entry point.

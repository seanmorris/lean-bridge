# Installed CPython wheels

**M8 · VO #2644 · Linux x86-64 · 30 December 2026**

The ordinary and reviewed wheels each expose 26 copy operations, 5 dictionary operations and 7 live View sites for the recursive fixture. Each uses the same private Lean 4.37.1 runtime wheel. These experimental packages require the main thread of the main CPython 3.11 or 3.12 interpreter. The tests used CPython 3.11.16 and 3.12.14 with glibc 2.39. A separate glibc 2.36 replay serves as a diagnostic. The release guide still requires glibc 2.38 or newer.

## Borrow and retain

```python
from lean_probe import TreeChildren, TreeLeaf
from lean_probe.views import Session

with Session() as session:
    with session.tree(TreeChildren((TreeLeaf(17),))) as root:
        with root.child(0) as child:
            kept = child.retain()
    with kept:
        result = kept.snapshot()

assert result == TreeLeaf(17)
```

Closing a root invalidates its borrowed children. Retaining a child gives it an independent lifetime within the session. Closing the session invalidates all its handles. The snapshot in this example remains usable afterward. Callback exceptions reach Python after native cleanup releases the pin.

Use `with` or `close()` for timely disposal. If the final reference disappears on another thread, the next main-thread session operation drains the release queue. Call `lean_probe.views.collect()` to drain it explicitly on the main thread. Start a fresh interpreter to use a copy in another process. The disposable fork test checks refusal of inherited handles. CPython 3.12 can warn about forking after threads have started.

## What ran

[The generator](generate.mjs) replays the M3 route receipt, checks the generated copy surface against its recorded digests and adds the selected dictionary and View sites from the installed SDK. [The builder](build.py) compares two clean builds byte for byte and removes the producer directories. [The installer](install.py) checks the external records and exact wheel inventory before offline installation with pip, then moves the environment before running each consumer. It checks 13 altered installed files and a wheel from the other route. These local checksums require a trusted copy of the records.

Each combination of route, interpreter and library order passed 895 checks. Separate subprocesses tested exit with owners still open.

| Suite | Checks | Expected refusals | Coverage |
| --- | ---: | ---: | --- |
| Copies | 132 | 42 | 26 operations and three allocation failures |
| Dictionaries | 114 | 52 | Five operations and 18 distinct keys |
| Views | 268 | 66 | Seven sites, borrowing, retention and exception cleanup |
| Layout | 367 | 0 | 53 types and 198 field offsets |
| Isolation | 14 | 1 | Thread, interpreter, fork and deferred release |

The [ordinary](evidence/ordinary/results.json) and [reviewed](evidence/reviewed/results.json) results cover both library orders. Each directory also contains a release record, a separate `diagnostic236.json` and the raw timing samples.

## Replay

Run from this directory on Linux x86-64 with Bash, Python 3.11, GNU coreutils and util-linux. The first command verifies the saved records and tests their rejection paths. The next two use the combined ZIP. Both pinned interpreters need `venv` and pip with `--python` support. `PY311` and `PY312` override the default executables under `/app/.toolchains/python311/bin/python3` and `/app/.toolchains/python312/bin/python3`. The results include the executable digests.

```bash
bash run.sh check
bash run.sh install
bash run.sh measure
```

The installer uses the host libc for pip. To use the private glibc 2.39 loader for the relocated clients, set `PYTHON_GLIBC` to a directory matching [the recorded files](glibc239.json). The ZIP omits glibc and the interpreters. With no override, clients use the host loader. The replay accepts the exact 2.39 results or reports a matching 2.36 diagnostic separately.

For two fresh builds per route, run `bash run.sh build` from a full checkout with Node 22.24.0 and the generator sources. Set `NATIVE_PACKAGES` to the extracted `m8/native/packages` directory and `PYTHON_PACKAGES` to `m8/python/packages` if they are outside the checkout. The latter includes the pinned `typing_extensions` wheel used on 3.11.

## Measurements

Across [36 local timing processes](times.md), reading a child from an existing root was fastest for one leaf every time. A single snapshot was fastest for all 128 leaves every time. The four group medians ranged from 29.9 to 35.5 microseconds for a child and from 445.6 to 541.5 microseconds for a snapshot. Import, including library verification, took 583 to 597 milliseconds. The table reports root creation and session costs separately. The existing-root cases exclude root creation. These timings describe this fixture and machine.

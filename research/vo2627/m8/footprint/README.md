# What the memory readings cover

The [sample table](samples.md) pairs 24 Linux processes and 18 browser sessions with their route and host. Use `python3 check.py` to check the saved grid, operation counts and medians. The [native and Python runner](sample.py) inserts untimed sampling calls into separate copies of the validated timing clients. It uses the installed SDK, WIT component, engine or wheel. The original timing distributions remain separate.

## Linux

- [C, C++, Rust and Wasmtime](foot-native.json) record three values in bytes at each point. The first is resident memory from `/proc/self/status`. The next two come from glibc `mallinfo2`. They count allocated arena space and mapped space respectively. They exclude allocations outside glibc's accounting. Samples are taken on entry to the caller, just before final disposal and immediately afterwards. The first library is the order requested from the linker. Refer to the installed controls for runtime identity.
- [CPython](foot-python.json) records process RSS and currently traced Python allocations after a collection before the import, before closing the root and after shutdown. `tracemalloc` omits native allocations outside its tracing domains.
- Each timing caller checks results before the run can contribute a record. A final RSS above the baseline may reflect shared libraries, runtime pools, code or other cached pages. None of these counters isolates live Lean data. A single process per configuration cannot establish a trend.

## Browser

The [measurement runner](browser.sh) verifies the browser installation, then adapts only the staged caller. It runs the [matched reads](../browser/measure.mjs) in a private session in each page, React effect and worker. The runner observes instance creation during opening and restores both WebAssembly functions immediately afterwards. It holds a reference to the memory through the last observation. The three readings are after opening, just before root release and after session close. All 54 observations showed a 32 MiB linear memory. This measures addressable capacity. A released allocation can remain inside that capacity.

Chromium exposed the JS heap counter on the page and in React. The worker, Firefox and WebKit records contain `null` where unavailable. The page and React share a JS realm. No collection was forced. The raw [ordinary](ordinary.json) and [reviewed](reviewed.json) samples include the number of live handles and allocations, operation counts, timings and available memory counters. The independent page, component and worker suites must still match the saved results after instrumentation.

## Repeat from the combined archive

Run from this directory on Linux x86-64 using the toolchains in the [native](../native/README.md), [Wasmtime](../wit/README.md), [Python](../python/README.md) and [browser](../browser/README.md) guides. Set `PYTHON_GLIBC` for the wheel runs and the Playwright paths for the browser. Use absolute paths for optional package overrides. Select a new output directory for the browser.

```bash
python3 sample.py native /var/tmp/foot-native.json
python3 sample.py python /var/tmp/foot-python.json
bash browser.sh /var/tmp/foot-browser
```

Compare counts first. Times and process memory are host observations and vary between runs.

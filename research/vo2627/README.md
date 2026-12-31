# Live Lean Views and portable dictionaries

**VO #2627 · Local implementation evidence · 30 December 2026**

[Open the roadmap](preview.html) or [read the Markdown](implementation-plan.md). Milestones M1 through M7 passed for their stated scopes. Both authoring routes passed the Linux and browser View experiments. The [M8 matrix](m8/matrix.html) now has installed evidence for all 102 entries across 17 profiles and both routes. The [review](m8/review.md) separates the measured cases from unresolved host and deployment limits. The [PHP FFI client](m8/php/README.md) released its temporary owner after abrupt exits. Direct native callbacks still left a pin in the controls.

| Milestone | Evidence | Status |
| --- | --- | --- |
| [M1](m1/README.md) | Compatibility baseline and legacy controls | Passed |
| [M2](m2/README.md) | Closed type graph and refusal paths | Passed |
| [M3](m3/README.md) | Stable names and review across 17 source profiles | Passed |
| [M4](m4/README.md) | Installed Node JavaScript, strict TypeScript and C11 copies | Passed on Linux x86-64 |
| [M5](m5/README.md) | Installed, explicitly selected dictionary copies | Passed on Linux x86-64 |
| [M6](m6/README.md) | [Seven installed live operations](m6/live/README.md), immutable edits, borrowing and [timings](m6/live/times.md) | Linux and [three browser engines](m6/browser/README.md) passed |
| [M7](m7/README.md) | Physical conversion and depth boundaries | Retain wrappers and depth 128 |
| [M8](m8/README.md) | Qualification across 17 installed profiles and two authoring routes | In progress |

The [PHP-Wasm browser comparison](m8/php-wasm-browser/README.md) checks the same two packages on Node.js and headless Chromium 151. The browser client needs a secure context. A separate recovery replay differed after unbounded recursion. Replace the instance in that case.

The [release review](m8/review.md) covers 34 route decisions and the [dependency rehearsal](m8/yaml-next/README.md). All 102 installation entries pass. Keep M8 open for application budgets, memory attribution and recovery. Keep the L4YAML pin pending upstream review. The [installed writer study](m8/yaml-next/installed/README.md) tests the proposed fix in Node, three browser engines and CPython.

## Run the checks

Use Bash in this directory on Linux x86-64 with the recorded Node 22.24.0. The commands below check saved evidence through the M8 installation review. They need Python 3, GNU coreutils and util-linux.

```bash
bash m6/browser/run.sh check
bash m7/run.sh check
python3 m8/matrix.py
bash m8/native/run.sh check
bash m8/php/run.sh check
python3 m8/php-replay/check.py
bash m8/wit/run.sh check
bash m8/python/run.sh check
bash m8/ruby/run.sh check
bash m8/perl/run.sh check
bash m8/dotnet/run.sh check
bash m8/jvm/run.sh check
bash m8/browser/run.sh check
bash m8/node/run.sh check
bash m8/php-wasm/run.sh check
bash m8/php-wasm-browser/run.sh check
python3 m8/access.py
python3 m8/managed-costs/run.py
python3 m8/footprint/check.py
python3 m8/interaction/check.py
bash m8/script-baseline/run.sh check
bash m8/script-costs/run.sh check
bash m8/php-recovery/run.sh check
bash m8/yaml-next/run.sh check
bash m8/yaml-next/installed/run.sh check
python3 m8/release.py
```

For the [installed clients](m8/README.md#replay-from-this-directory), the ZIP includes both M8 SDKs, the shared Lean runtime, PHP-Wasm packages with their runtime, [browser npm archives](m8/browser/README.md), [NuGet feeds](m8/dotnet/README.md), [JARs and POMs](m8/jvm/README.md), the Ruby gems, Perl source distributions, [Python wheels](m8/python/README.md#replay) and the [WIT components and Wasmtime engine](m8/wit/README.md).

The combined ZIP also includes the M4, M5 and M6 archives, their external release records and the existing YAML parser. Installations run offline in disposable directories. Use the pinned Node executable, npm 10.9.9, GNU tar, GCC 12.2 and TypeScript 5.9.3. Set `TSC_JS` to the absolute path of `typescript/lib/tsc.js` if it is outside the checkout.

```bash
bash m4/run.sh install
bash m5/run.sh install
bash m6/run.sh install
bash m6/live/run.sh install
bash m6/live/run.sh measure
bash m6/browser/run.sh browser
bash m7/run.sh measure
```

The [browser guide](m6/browser/README.md) lists the local Vite, React, Playwright and browser prerequisites. Its installers verify both the Wasm packages and the generated browser companions before import.

M7 measures both accepted and rejected requests, including disposable native runners under small stack limits. It can take several minutes. The typed Lean rebuilds require the full checkout with the M4 toolchain. The companion Git bundle contains the local commits after `407abaf19be0058932e3e95365ab5f16056d6757`. The package archives are in the ZIP only.

Nothing in this evidence changes production APIs, publishes a package or qualifies an untested host. The existing site preview is separate from this local roadmap.

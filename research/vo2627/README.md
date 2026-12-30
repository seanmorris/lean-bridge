# Live Lean Views and portable dictionaries

**VO #2627 · Local implementation evidence · 30 December 2026**

[Open the roadmap](preview.html) or [read the Markdown](implementation-plan.md). Milestones M1 through M7 passed for their stated scopes. Both authoring routes passed the Linux and browser View experiments. The [17-profile installation matrix](m8/matrix.html) includes C, C++, Rust, [CPython](m8/python/README.md), [Ruby](m8/ruby/README.md), [Perl](m8/perl/README.md), [.NET](m8/dotnet/README.md), [Java and Kotlin](m8/jvm/README.md), [browser pages, React and workers](m8/browser/README.md), WIT/WASI, and PHP FFI on both routes. Calling `exit` or exhausting memory inside a PHP FFI visit callback can leave a View pinned until the process ends. The [Zend diagnostic](m8/php-replay/README.md) separates callback cleanup from a shutdown crash when PHP unloads the extension.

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

## Run the checks

Use Bash in this directory on Linux x86-64 with the recorded Node 22.24.0. The commands below check saved evidence through the first M8 installations. They need Python 3, GNU coreutils and util-linux.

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
```

For the [first native installations](m8/README.md#replay), the ZIP includes both M8 SDKs, the shared Lean runtime, [browser npm archives](m8/browser/README.md), [NuGet feeds](m8/dotnet/README.md), [JARs and POMs](m8/jvm/README.md), the Ruby gems, Perl source distributions, [Python wheels](m8/python/README.md#replay) and the [WIT components and Wasmtime engine](m8/wit/README.md).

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

# Reproducing VO #2662

## Inspect the saved run

From this directory on Linux with Node 22.24.0, run the following. No installed project, compiler or network is needed to validate the saved observations.

```bash
sha256sum --quiet -c SHA256SUMS
node check.mjs
```

To regenerate the standalone reading copy, run `python3 report.py > ../vo2662-report.html` with `markdown-it-py` 4.3.0 installed. It renders the Markdown, embeds the measured comparison and includes the fixtures and raw evidence.

The checks cover the observed successes and refusals, compiler parity on replay, erased proofs, distinct aliases, nameability counts, source probes, codec limits, sample medians, installed execution and lifecycle checks. They impose no timing threshold. A hash verifies the supplied bytes. Rebuilding with trusted tools is necessary to authenticate the original compiler and package facts independently.

## Rebuild from the research checkpoint

The project in #2627 uses `407abaf19be0058932e3e95365ab5f16056d6757`. The active workspace was on an older branch. The investigation used a separate archive of the checkpoint with matching local SDKs. The following Bash example creates an equivalent scratch source tree in this workspace. It leaves the current checkout alone. For a different machine, set `repo` to the checkout containing that commit and supply the same prepared tools and runtimes. The repository's package tests write to the scratch engine's `build/` directory. Use a different scratch engine for a simultaneous run.

```bash
set -euo pipefail
lab=$PWD
repo=/app
rev=407abaf19be0058932e3e95365ab5f16056d6757
export ENGINE=$(mktemp -d /var/tmp/vo2662-engine.XXXXXXXX)
export ELAN_HOME=$repo/.toolchains/elan
export PATH=$ELAN_HOME/bin:$PATH
(
  cd "$repo"
  mapfile -t records < <(git ls-tree --name-only "$rev:docs/evidence" |
    grep '\.json$' | sed 's|^|docs/evidence/|')
  git archive "$rev" -- src schema config tests scripts patches notices nix poc \
    integrations/dictionaries demos/lean-yaml/views demos/shared lean-toolchain \
    flake.lock flake.nix package.json package-lock.json LICENSE containers \
    bridge.config.json docs/type-surface.v1.json 'site/*.mjs' "${records[@]}" |
    tar -xf - -C "$ENGINE"
)
ln -s "$repo/.toolchains" "$ENGINE/.toolchains"
ln -s "$repo/node_modules" "$ENGINE/node_modules"
bash "$lab/run.sh" core
```

The archive includes the top-level JSON evidence read during package checks. A full disposable checkout of the same revision also works as the source tree. `run.sh` selects up to two CPUs from the current affinity mask, sets positive niceness and constrains build parallelism. Local experiments used CPUs 0 and 1 with niceness at least 15. The runner prints its new results directory and removes the temporary consumers. Keep the scratch engine separate from this directory. Temporary consumers live under `/var/tmp` to avoid ambient Node type declarations.

* `core` runs [Corpus.lean](Corpus.lean) through [probe.mjs](probe.mjs) for component and native extraction. The two `*-ordinary.json` files preserve requests, report digests, selected declarations and diagnostics. `*-ir.json` contains their supported IR. `*-results.json` includes per-export review outcomes. `*-replay.json` contains fresh compiler observations on the six selected signatures. The probe removes compiler-only attestations before replay and checks for contract differences.
* [Facts.lean](Facts.lean) independently asks Lean for instantiated constructor signatures, alias candidates and proof erasure in a closed, bounded universe-zero fixture. [compare.mjs](compare.mjs) simulates naming policies. [profiles.mjs](profiles.mjs) generates seven slices twice per successful profile probe. `integrations/dictionaries/check.sh` runs the real Lean adapter verification and Node companion tests. [compile.mjs](compile.mjs) measures Lean-to-C builds. [transport.mjs](transport.mjs) exercises the component codec and counts generated adapter bytes.
* `installed` runs the exact test filters in [run.sh](run.sh) on two ordinary and independently reviewed controls, generic records and recursive copies. It collects native and npm reports, including the C++ run coupled to the recursive C test. The generic native runs select only C. The tests include relocated, offline consumers. Building the producers requires the prepared SDK, dependency sources, npm dependencies, C/C++ toolchain, CMake, pkg-config and the project's Wasm build prerequisites.
* `views` checks the three archive digests in [views-input.json](views-input.json) before offline installation. [views.mjs](views.mjs) compiles and executes the strict caller, runs the installed lifecycle test and the existing benchmark, then runs [select.mjs](select.mjs) in a fresh process.
* `all` runs all three groups sequentially in a single results directory. Use `node check.mjs /path/to/results core`, replacing the mode as needed, to recheck any fresh group.

## Installed dependencies

The measurement host was x86-64 Linux, Intel i7-7700K, GCC 12.2.0, Node 22.24.0, npm 10.9.9, TypeScript 5.9.3, Emscripten 6.0.6 and Lean 4.37.1 at `6be762c4573d467cf3159beda61a8e74cc269a36`. The runner checks the Lean revision. The local browser SDK has `cmake/include` and `source/src/include`. The prepared lazy runtime's `main.mjs` hashes to `9aab8066e7d939eaf760f05bd6320e0b082f728a04bb6221bbce947223923aeb` and `main.wasm` to `4e1d73bc8838747a13b6fa056807f0b0b3d0b47e11d9d8cc1fc00434fedbad0c`.

The existing unsigned `lean-scoped-views-preview.zip` comes from `81450fe272c95734ad3852318706a1ff4cd3f83d`. Its SHA-256 is `511383ff67255a20d92b7377b5f6a64deafd46d96cbaaa52350f820e0e499d51`. The adapter and benchmark directories under `demos/lean-yaml/views` and `demos/shared` were unchanged between that revision and the investigation checkpoint. The following uses the original local paths. The research archive includes the archive hashes and evidence. It omits third-party SDKs and binary packages.

```bash
export LEAN_BRIDGE_RUNTIME_ROOT=/app/build/lean437-lab.BaFYjwH3/repo/build/lean-runtime/6be762c4573d467cf3159beda61a8e74cc269a36-cde3b5c909c1da0cfedf80f8b7abe7b5202dada2dd1add0d1be46b3eb2297e7d-browser
export LEAN_BRIDGE_LAKE_RUNTIME_ROOT=/app/build/vo-five.53l5gnoa/scoped/build/lean-link-spike/lazy
preview=$(mktemp -d /var/tmp/vo2662-preview.XXXXXXXX)
unzip -q /mnt/data/lean-scoped-views-preview.zip 'packages/*' -d "$preview"
export VIEW_PACKAGES=$preview/packages
bash "$lab/run.sh" views
bash "$lab/run.sh" installed
```

Source digests, failure reasons and discrete counts are more useful for comparison than timings. Paths, compiler builds, runtime receipts and elapsed times can vary. The native installation suite can take many minutes. The supplied numbers are single-machine observations with no new CI budget.

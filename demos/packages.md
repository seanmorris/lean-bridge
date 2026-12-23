# Generated-package gallery

All workbenches share a content-addressed JavaScript loader and Wasm runtime. The JSON package record ties the verified npm handoff to the input and bundle hashes. The proof receipt checks Lean sources separately. The browser does not download the compiler, npm archives, or other demos.

For HTTP previews on a LAN, browsers may omit Web Crypto. The gallery bundler supplies a portable SHA-256 fallback for the generated loader, and the proof viewer uses the same implementation. Both still compare the actual bytes to their expected digests. Use HTTPS for deployment: a checksum served over HTTP cannot authenticate its own origin.

## Check the gallery without rebuilding

Run these commands from the repository root. Neither command installs a package or starts a compiler.

```sh
node demos/package-build.mjs --plan
node demos/package-build.mjs --check
```

The plan lists the current npm name, the build engine, and the proposed `@lean-bridge` name. It also identifies the packages with other consumers. The check compares the example imports, source files, browser bundles, and shared runtime against the package records. Both commands report problems across the whole gallery.

The gallery now contains 21 packages. Discount and Policy also have installed-client records. When changing names, update each export file and example together. Check the dependency graph package, discount comparison, and offline trial imports too. Rerun the installed checks for Discount (npm, Composer, and PyPI) and Policy (npm and PyPI) with the new handoffs. Keep the original receipts until the new results pass.

## Rebuild

Use Node 22 and the repository's pinned toolchains from the checkout root. With a prepared browser runtime, skip the first two commands.

The published gallery packages were built on the host with the local author SDK, so this rebuild selects `LEAN_BRIDGE_BUILD_BACKEND=host` to reproduce them. They are demonstration builds, not release builds, and have not yet been rebuilt in Docker or Nix.

```sh
npm run bootstrap
bash scripts/build-lean-runtime.sh
bash demos/prepare-runtime.sh
source scripts/env.sh
export LEAN_BRIDGE_LEAN_PREFIX="$(lean --print-prefix)"
export LEAN_BRIDGE_JS_EMSDK="$LEAN_WASM_EMSDK"
export LEAN_BRIDGE_BUILD_BACKEND=host
npm ci --prefix integrations/vite
node demos/package-build.mjs --gallery
for lab in $(node -p 'require("./demos/manifest.json").demos.map(d => d.slug.slice(5)).join(" ")'); do
  node --test "demos/lean-$lab/test.mjs"
done
npm run demos:site
npm run site:check
```

The gallery links its own single-agent runtime in `build/gallery/runtime`. It uses the pinned SDK's side-module ABI and a bounded positive symbol cache. Only use it with resident, non-unloading components. The preparation script checks the before and after source digests and applies the patch to a build copy. It does not edit the SDK or any release input.

The gallery build prints one private scratch directory per npm handoff under `build/gallery` and a final bundle directory. It verifies every package-set receipt, installs the archives together offline, runs each example, and specializes a single shared runtime for all components. No registry credentials or uploads are involved. To repeat just the bundle step, run `node demos/package-bundle.mjs --specialize` followed by all the absolute handoff directory paths. A single demo's `build.sh --package` uses the universal runtime for development. Rebuild the whole gallery before publishing. See [browser specialization](../docs/concepts/shared-runtime.md#specialize-a-browser-build) for the consumer configuration and limitations.

When the shared runtime changes, rebuild all demos together, review the changed hashes, and update the generated-loader entry in ESLint. Pages reads the shared filenames from the Backoff record and checks the published bytes against every demo’s digests.

## Check an isolated rebuild

Use `LEAN_BRIDGE_BUILD_BACKEND=auto` instead of `host` in the rebuild instructions to select Docker or native Nix. Use the Node version in `config/npm-packing.node-version` when comparing npm builds. After rebuilding, run `node demos/package-build.mjs --check-isolated` before the browser tests. The current gallery predates builder records, so this stricter check reports every missing record.

New bundles retain the npm receipt and builder identity in `runtime/package-info.json`. The builder identifies the whole build, whose archive paths start with `packages/npm/`. The browser shows the digest of the npm receipt, whose paths are relative to that directory. The check verifies both digests, the source identity, and the selected engine. This checks consistency, not who ran the build.

## Prepare an offline trial

To let another developer try the discount calculation, the differential
test, and the matching checker, use the two npm handoffs from the gallery
build. Point `discount` and `matching` at the respective directories that
contain `package-set-receipt.json` and the two archives.

```sh
node integrations/adoption/pack.mjs build/pilot "$discount" "$matching"
```

The output directory must be new. The command verifies both receipts
against the recorded demos and includes one copy of the shared runtime.
It checks that each package and its proof record refer to the same
Lean source. Give the developer the entire folder, including the
[trial instructions](../integrations/adoption/README.md). They can check
the files, install offline, and try all three examples with Node.js 22
and npm. Nothing goes to a registry.

## Calling a package

Each demo's `example.mjs` imports the installed package by name. The browser uses the same exports. For the typed-array demos, `runtime.mjs` validates inputs, snapshots them before the first await, and converts the returned values into the objects the UI needs. A prepared graph, matcher, or trace is a lease: call `dispose()` in a `finally` block. Results remain readable after disposal. Each call to a prepared solver executes Lean again.

The packed adapters use little-endian 32-bit words. Sweep-and-prune interprets coordinates as signed words. Aho–Corasick takes literal bytes for patterns and input. Token bucket reads large results in pages of 500,000 events so no copy exceeds the runtime's 16 MiB limit.

## What is measured

Dijkstra's browser benchmark measures repeated queries on a prepared graph. To include graph preparation and disposal, run `LEAN_DIJKSTRA_BENCH_ITERATIONS=100 node demos/lean-dijkstra/benchmark.mjs --assert`. On Node 22.24.0, the median one-shot call on the 504-vertex graph took 0.27 ms through the former C adapter and 0.75 ms through the generated package. The original limit is 1.50 ms. The package shares a runtime, so its component size alone does not represent the first download.

For rendezvous, ring, matching, voxel, backoff, and Life, five unmeasured warm-ups precede 100 alternating matched samples. The timer includes crossing the package boundary. It excludes download, first import, rendering, verification of equal results, and worker startup. On the development host a warm Node spot check measured about 12 ms for 1,024 placements, 6.4 ms for 64 history writes, 0.73 ms for matching, 0.55 ms for a traversal, and 1.1 ms for 128 retry delays. These are local observations, not browser targets. Investigate a repeatable doubling under the same inputs and hardware.

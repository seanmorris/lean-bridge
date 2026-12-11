# Installed release evidence for c601940

[coverage.json](coverage.json) compares the successor to positions that were open on the frozen release, `226b7fe8`. Each position is identified by host, type, author route and use in the public API. Multiple compilers, installation modes or builds can verify the same position; the total counts it once.

To list exactly what still needs evidence, run this from the repository root:

```sh
node scripts/compare-unified-candidate-coverage.mjs docs/evidence/successor-c601940 --remaining
```

The command checks the published counts against their source receipts and writes JSON to stdout. It does not run a build or change a receipt.

- `remaining.deployment`: an installed call was observed on the frozen release, but there is no matching successor witness for the package's normal library resolution after relocation.
- `remaining.installed`: no successor receipt yet closes that specific missing installed call.
- `previousSources`: names of earlier tests associated with a position. Use them to locate callers; they do not verify the successor.
- `compilerRefusals`: separate proof-result cases. A compiler refusal is not a successful installed call.

This comparison does not qualify the entire release. The full gate also checks the rest of the required matrix, reproducible release archives, unsupported inputs, shared runtime identity and agreement across hosts.

For the ownership-aware Wasmtime SDK, `scripts/qualify-successor-owned-wit.mjs <product-checkout> <new-output-directory>` runs four configurations: full and result-only, each from ordinary Lean source and reviewed binding IR. Each configuration gets two fresh cache-disabled builds. The unchanged C caller is linked through pkg-config and CMake, then executed after installation, after moving the SDK, and with the old install path occupied again. The verifier checks the actual paths and hashes of all six loaded libraries. Passing an optional third argument such as `ordinary-result-only` runs a single diagnostic; it does not produce a qualification receipt.

The recursive-callback Wasmtime SDK advertises pkg-config. Its installed test uses those flags unchanged. To check both author routes in a local run, use `node scripts/check-recursive-wit-deployment-report.mjs <path-to-wit-packages.json>`. This validates the four callers, the injected error cases, and library selection before and after moving the SDK. It does not substitute for a second build or an authenticated hosted upload.

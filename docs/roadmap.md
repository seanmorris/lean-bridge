# Roadmap

Lean Bridge turns a Lean library into packages you can install with familiar tools. The next release review focuses on three things: how values cross language boundaries, how much each call costs, and what happens when a call ends early.

## Available today

Library authors can [adapt a Lean library](lean/existing-package.md) and [build packages for other languages](publishing.md). Application developers can [install a prepared release](consume/receive-package.md) without installing Lean.

The [interactive demos](../demos/) use generated npm packages. Try [flood fill](../demos/lean-flood-fill/): pick up a key, watch the set of reachable rooms change, and inspect the proof and the JavaScript call on the same page.

The project has tested the release archives in clean applications across 17 language and runtime configurations. The [cross-language test plan](architecture/cross-language-authoring.md) lists the checks for each family of Lean types.

## In progress

### Type conversions

The goal is to answer a practical question before you write any code: which values can you pass to a function, and what comes back? For example, a missing argument, a null value, and Lean’s `Option.none` can mean different things.

We’re checking the [conversion tables](reference/types.md) against calls to installed packages and running the examples in each [language guide](consume.md) as written.

### Builds in Docker or Nix for every language

Lean Bridge's own releases build in Nix. For your own library, npm packages of primitive and owned values and packages for every native language (C, C++, Python, Perl, Ruby, native PHP, .NET, Java, Kotlin, Rust, and WIT/WASI) build in Docker or Nix. So do sets that combine native packages with npm, and npm packages with IO or host imports. PHP-Wasm and npm packages with threaded tasks still build only with the tools installed on your machine, and only when you ask for that with `LEAN_BRIDGE_BUILD_BACKEND=host`. They're next.

When that work is done, `lean-bridge publish` will accept only packages built twice in Docker or Nix and compared, and each package will record how it was built. Builds with your installed tools will stay available for local work.

### Performance and cleanup

We’re measuring startup separately from repeated calls, including calls that copy large integers, pass nested records, or invoke callbacks. The [benchmark guide](concepts/benchmarks.md) explains how to read the timings.

When two packages [share a runtime](concepts/shared-runtime.md), canceling a task in one package should leave the other usable. We’re checking that both packages release the resources they own, even when a callback fails or an application stops reading a stream early.

## Next: release review

Before publishing Lean Bridge, reviewers will compare independent builds, verify the exact archives used in the installation tests, and check the documentation against those results. Each supported type must work everywhere the guide advertises it, including in callback arguments and return values.

The [production release procedure](contributing/production-release.md) lists the approvals the project still needs. Library authors can already [publish their own packages](publishing.md).

## Research

**Proofs in the editor.** Selecting a function could show which properties Lean proved, which assumptions the proof uses, and where the function calls code outside the proof.

**Counterexamples from ordinary use.** An application could check a conjecture against inputs it already processes. A failed check would save a candidate counterexample locally. Sharing it would require consent, and an independent Lean proof would establish whether the example disproves the conjecture.

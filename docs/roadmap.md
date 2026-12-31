# Roadmap

Lean Bridge packages Lean functions for use in other languages. You can install a package without installing Lean. We’re working on ways to read large values one piece at a time and to shorten the first build.

## Available today

[Choose your language](consume.md#choose-your-language) to install a prepared package and call its functions. If you maintain a Lean library, you can [select the functions to export](lean/existing-package.md) and [build packages for your users](publishing.md).

### Browser demos

A $10 coupon split across three $10 items leaves a cent after rounding. In the [checkout demo](../demos/lean-discount/), the first item gets $3.34 off. Returning it refunds the $6.66 the customer paid. You can [compare your own calculation with Lean’s](../demos/lean-discount/differential/README.md) during testing.

The [YAML editor](../demos/lean-yaml/) compares your edits with the original document. It uses L4YAML 0.7.0 to read the rewritten text back and check that the values and structure survived the rewrite.

In the [role editor](../demos/lean-policy/), an editor has permission to publish until a parent role imposes a freeze. The inherited denial overrides the direct grant. Your application authenticates the user and enforces the decision.

A JavaScript scheduler assigns flights to gates in the [airport demo](../demos/lean-matching/). Lean checks the assignment and a certificate that no other assignment could accommodate more flights.

### Type conversions

Each [language guide](consume.md#choose-your-language) explains how Lean values map to your language. Check the conversion table before treating an omitted argument, a null value, and Lean’s `Option.none` as interchangeable.

You can [check an input before calling a function](concepts/auditable-claims.md#try-both-calls). For an npm package, you can also [inspect a function offline](concepts/auditable-claims.md#inspect-an-installed-function) to see which claims apply to it.

## Editor support

In TypeScript, IntelliSense uses the declarations in a Lean Bridge package to autocomplete function names. The language guides explain which inputs a function accepts and how long its results stay valid.

| Language | API documentation and examples |
| --- | --- |
| JavaScript and TypeScript | [Hover over a parameter](javascript-typescript.md#read-the-constraints-in-your-editor) to see its constraint and Lean source. |
| Python | Use [type stubs or `help()`](consume/python.md#check-an-interval-before-using-it) to see how to save a checked interval. |
| Rust | [Rustdoc](consume/rust.md#check-a-transfer-before-committing-to-it) explains how to check a transfer while you still own the ticket. |
| C | Find the theorem behind a seat reservation in the [installed header](consume/c.md#reserve-seats-with-fixed-width-integers). |
| C++ | The [generated header](consume/cpp.md#borrowed-results) explains when a borrowed ticket expires. |
| C# | The [XML documentation for the Intervals package](consume/dotnet.md#check-an-interval-before-using-it) specifies that the lower endpoint must be less than or equal to the upper endpoint. |
| Java | [Attach the Maven sources](consume/java.md#borrowed-results-and-whole-owners) to see which argument keeps a result alive. |
| Kotlin | [KDoc in the source JAR](consume/kotlin.md#await-tasks-and-consume-streams) describes suspending functions and streams. |
| Ruby | Check argument names and order in the gem’s [RBS signatures](consume/ruby.md#read-a-ruby-signature). |
| Perl | The [installed POD](consume/perl.md#check-a-ticket-before-handing-it-off) identifies which calls take ownership of a ticket. |
| PHP | [PHPDoc](php.md#read-a-function-signature-in-your-editor) connects named arguments to their Lean input rules. |
| WIT/WASI | Compare the [field types in the interface](consume/wit-wasi.md#inspect-an-interval-before-calling-lean) with the rules Lean checks at runtime. |

## In progress

### Recursive generics, dictionaries, and Views

These features are experimental. Existing packages keep their current APIs.

- **Recursive types.** Each link in a chain of numbers can point to another chain of numbers. The prototype recognizes `Chain Nat` when it appears inside `Option (Chain Nat)` and keeps it distinct from `Chain String`. See [how to name a generic type today](lean/existing-package.md#name-instantiations-of-generic-structures).
- **Dictionaries.** Authors can enable key lookup for a specific argument or result. That choice requires unique keys. An ordinary array of pairs keeps its order and can repeat a key.
- **View objects.** A [View](concepts/ownership.md#view-objects) lets you read one branch while the rest of the tree stays in Lean. Borrow the branch while its owner is open, retain it for later, or [take one snapshot](concepts/ownership.md#when-to-copy-a-collection) to read the entire tree.

The [Ticket and YAML examples](concepts/ownership.md#borrow-a-child-view) let you try this style of access in JavaScript and TypeScript. We’re checking how much memory each approach uses and what happens to open Views when a call fails or a worker stops.

### YAML editing

We’re testing a YAML reader that preserves blank lines in more blocks of text. The writer can still drop a trailing line break. Before updating the [YAML demo](../demos/lean-yaml/), we want edits to preserve those breaks even between documents in a stream.

### Faster builds in Docker or Nix

The first build can spend much of its time compiling tools. We’re testing prebuilt Docker images to shorten that wait. For now, you can [build with Docker or use Nix on x86-64 Linux](lean/setup.md#select-the-build-backend).

### Package compatibility with Lean 4.37.1

The repository builds with Lean 4.37.1. We’re still checking browser, threaded, PHP-Wasm, and native packages built with this version. Each release’s build record identifies the compiler that produced it.

### Performance and cleanup

When two packages [share a runtime](concepts/shared-runtime.md), canceling work in one should leave the other usable. We’re testing cleanup when a callback fails or a caller stops reading a stream early. The [benchmark guide](concepts/benchmarks.md) separates startup time from the cost of repeated calls.

## Next release review

Before releasing Lean Bridge, we’ll check that independent builds produce the same packages and that the examples run against the exact archives users receive. See [current platform support](consumers.md) before choosing a package for your application.

## Research

We’re exploring whether an application could use inputs it already processes to find exceptions to a proposed rule. It would save a candidate counterexample locally and ask before sharing it. A separate Lean proof would establish whether the example disproves the rule.

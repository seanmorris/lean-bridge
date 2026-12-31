# Roadmap

Lean Bridge lets you call the same Lean function from applications written in different languages. For example, a library author can ship a refund calculation as an npm package for a storefront and a Python wheel for a billing service. Each team installs the package with its usual tools and can call the function without installing Lean.

## Available today

If you have a package from a publisher, [choose your language](consume.md#choose-your-language) for installation instructions and a first call. Many examples use local archives. The name in a guide may belong to a sample package that the author never published to a public registry. Use the archive and version your publisher supplied.

If you maintain a Lean library, [select the functions to export](lean/existing-package.md) and [build packages for your users](publishing.md). The generated API describes the arguments in the caller's language. The package also checks rules that the language's type system cannot express.

### Browser demos

A $10 coupon split across three $10 items leaves a cent after rounding. In the [checkout demo](../demos/lean-discount/), the first item gets $3.34 off. Returning it refunds the $6.66 the customer paid. You can [compare your own calculation with Lean's](../demos/lean-discount/differential/README.md) during testing.

The [YAML editor](../demos/lean-yaml/) compares your edits with the original document. It uses L4YAML 0.7.0 to read the rewritten text back and check that the values and structure survived the rewrite. Formatting can change even when that check succeeds.

In the [role editor](../demos/lean-policy/), an editor has permission to publish until a parent role imposes a freeze. The inherited denial overrides the direct grant. Your application authenticates the user and enforces the decision.

A JavaScript scheduler assigns flights to gates in the [airport demo](../demos/lean-matching/). Lean checks the assignment and a certificate that no other assignment could accommodate more flights. Double-book a gate and the checker rejects the proposed change, leaving the last valid assignment on the board.

### Type conversions

A missing value can have different meanings at a call site. Omitting an argument with a default lets the function use that default. To pass Lean's `Option.none` explicitly, JavaScript callers use `{ tag: "none" }` and Python callers use `None`. For [nested options in Python](consume/python.md#options-results-and-products), `Some(None)` means that the outer option is present and the inner one is empty.

You can [check an input before calling a function](concepts/auditable-claims.md#try-both-calls). For example, a form can save a checked interval from 3 to 10. If the user later changes the first endpoint to 12, the package rejects the edited interval. The saved copy still has width 7. For npm packages, you can [inspect the function offline](concepts/auditable-claims.md#inspect-an-installed-function) to read the Lean statements behind its checks.

## Editor support

In TypeScript, IntelliSense uses the declarations in a Lean Bridge package to autocomplete function names. The language guides explain which inputs a function accepts and how long its results stay valid.

Python and C# also support autocomplete. With the [policy wheel](../demos/lean-policy/README.md) installed, Python tools that read type stubs can complete `lean_policy.ev` to `evaluate` and show the parameters `p: Model` and `action: int`. In C#, the assembly supplies method signatures. If a signature appears without its description, check for the matching XML file beside the assembly.

| Language | API documentation and examples |
| --- | --- |
| JavaScript and TypeScript | [Signature help for `mirror`](javascript-typescript.md#read-the-constraints-in-your-editor) explains why `mirror(8n, 8n)` fails even though both arguments are `bigint`. With eight positions, the last valid index is 7. |
| Python | Check [the installed stub or `help(width)`](consume/python.md#read-the-interval-theorems-offline) before using a keyword argument. In the Intervals example the ordinary wheel uses `value`, while the reviewed wheel uses `interval`. Both accept it by position. |
| Rust | The [Transfer example](consume/rust.md#check-a-transfer-before-committing-to-it) uses `checked::retain_ticket(&ticket)` to check the ticket while you still own it. Calling `retain_ticket(&mut ticket)` hands it to Lean. |
| C | The comment above `capacity_reserve` in [`capacity.h`](consume/c.md#reserve-seats-with-fixed-width-integers) names the theorem that limits a booking to the seats available. A request for ten seats in an eight-seat van reserves eight. |
| C++ | A [borrowed result](consume/cpp.md#borrowed-results) uses `Value<T>`. The wrapper checks the owner when you call `get()`, even when the result is an empty collection. |
| C# | The [XML documentation for `Api.Width`](consume/dotnet.md#check-an-interval-before-using-it) describes the interval rules. Equal endpoints give a width of zero. A lower endpoint greater than the upper one is invalid. |
| Java | Attach the matching Maven source JAR to read [the Javadoc for a borrowed result](consume/java.md#borrowed-results-and-whole-owners). It names the argument that must stay alive while you use the result. |
| Kotlin | The [KDoc in the source JAR](consume/kotlin.md#await-tasks-and-consume-streams) explains why `Api.immediate` requires a nonnegative argument. The `suspend` signature tells you to call it from a coroutine. |
| Ruby | In an editor that reads RBS, look up [`LeanBridge::Intervals.width`](consume/ruby.md#read-a-ruby-signature). The gem also ships the signature in `sig/lean_bridge/intervals.rbs`. |
| Perl | The [installed POD](consume/perl.md#check-a-ticket-before-handing-it-off) identifies calls that take ownership. After `retain_ticket` takes the original ticket, every variable that refers to it sees it as closed. |
| PHP | [PHPDoc for `add`](php.md#read-a-function-signature-in-your-editor) gives the names `$left` and `$right` for named calls. Both arguments must be nonnegative. |
| WIT/WASI | The [WIT interface](consume/wit-wasi.md#inspect-an-interval-before-calling-lean) lists the fields `lo` and `hi`. Lean checks that `lo` is less than or equal to `hi` when you call the function. |

## In progress

### Recursive generics, dictionaries, and Views

These features are experimental. Existing packages keep their current APIs.

**Recursive types.** Suppose you publish a chain of numbers as `NatChain`. Each link has a tail of type `Option (Chain Nat)`. The prototype recognizes that the tail refers to the same type you already named. A chain of strings still gets a distinct type. The [author guide](lean/existing-package.md#name-instantiations-of-generic-structures) covers naming concrete types with the current compiler.

**Dictionaries.** A configuration file might contain two entries for the same key. An array of pairs can preserve both entries in their original order. If the author selects dictionary access for that argument, the package rejects the duplicate instead of silently choosing one value.

**View objects.** A [View](concepts/ownership.md#view-objects) lets you read one branch while the rest of the tree stays in Lean. A YAML editor could read just the selected task to show its details. To search every task, it may be faster to [take one snapshot](concepts/ownership.md#individual-reads-and-full-scans) and search the copy locally.

The [Ticket and YAML examples](concepts/ownership.md#borrow-a-child-view) let you try both approaches in JavaScript and TypeScript. We're checking how much memory each approach uses and which handles remain usable after a failed call or a worker restart.

### YAML editing

A line break at the end of a YAML text block can be part of the value. In one case, the reader correctly returned a string containing a single newline. After the writer saved the document, the same reader returned an empty string. We're testing a fix across single documents and streams before changing the version in the [YAML editor](../demos/lean-yaml/).

### Faster builds in Docker or Nix

A first build needs Lean and the compilers for your target package. For example, a C package needs a C compiler as well as Lean. We're testing prebuilt Docker images so authors can download the compiler environment once and reuse it across projects. Today, the [automatic build setting](lean/setup.md#select-the-build-backend) uses Docker when its daemon is running and native Nix otherwise. You can also require a specific backend.

### Package compatibility with Lean 4.37.1

The repository builds with Lean 4.37.1. We're still checking browser, threaded, PHP-Wasm, and native packages built with this version. If you use a prepared release, its build record identifies the compiler that produced it. If you rebuild from source with the host toolchain, check the [local Lean version](lean/setup.md#check-lean-locally) first.

### Performance and cleanup

When two packages [share a runtime](concepts/shared-runtime.md), canceling work in one should leave the other usable. We're testing what happens when a callback fails or a reader stops after the first item in a stream. The [benchmark guide](concepts/benchmarks.md) separates the cost of starting a runtime from the cost of repeated calls.

## Next release review

Before releasing Lean Bridge, we'll check that independent builds produce the same packages and that the examples run against the exact archives users receive. See [current platform support](consumers.md) before choosing a package for your application.

## Research

Suppose a developer expects identical items to receive identical discounts. In the [checkout example](../demos/lean-discount/), splitting $10 across three items gives one item an extra cent. We're exploring whether an application could flag a case like this during normal use. It would save the example locally and ask before sharing it. A separate Lean proof would establish whether the example disproves the proposed rule.

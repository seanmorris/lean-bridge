# Role permissions

Can Sam publish an article during an editorial freeze? In the [editor](https://seanmorris.github.io/lean-bridge/demos/lean-policy/), Editor grants permission, but Editor also inherits Freeze. Freeze denies permission. Remove that inheritance link to allow publication.

## Use the decision

The [JavaScript example](example.mjs) imports `@lean-bridge/policy`. The [Python example](consumer.py) imports `lean_policy` from the `lean-bridge-policy` wheel. These are local packages, not registry listings.

Give `evaluate(model, action)` the roles assigned to one user and a list of rules. Each link points from a child to a parent. A role inherits all its parents’ rules, even through a cycle. A loop alone grants nothing.

- `allowed`: at least one effective role grants this action and none denies it.
- `vetoed`: at least one effective role denies this action. This takes priority over any grant.
- `noGrant`: no effective role has a rule for this action. Deny by default.

Each decision includes the effective roles, granting roles, and denying roles in ascending order without duplicates. A role can appear in both rule lists.

Use unsigned 32-bit IDs. Role IDs start at zero and must be below the role count. Action IDs need no registration. The model allows up to 32 roles, 64 assignments, 128 links, and 256 rules. An invalid model returns `policy.invalid`. A malformed host value can fail before it reaches Lean.

For repeated queries, call `prepare(model)` once, then `query(snapshot, action)`. Release the snapshot with `dispose()` in JavaScript or a context manager in Python. Replace it whenever assignments or policy change.

The [proofs](Proof.lean) relate the [evaluator](Policy.lean) to reachability from assigned roles. They cover the verdict, all three explanation lists, and how adding one rule affects access. The host must authenticate the user, supply authoritative inputs, and enforce the decision. Proceed only on an explicit allow. A browser preview is not an enforcement point.

## Editor hints

After [installing the example packages](#reproduce-the-checks), open the
consumer project in your editor. In Python, select the interpreter that
has the wheel installed and add `import lean_policy`. Type `lean_policy.ev`
to request a completion for `evaluate`. The wheel's `__init__.pyi` file
gives the argument types `p: Model` and `action: int`. The docstring also
explains why a role ID must be below the role count while an action ID
can be new.

In TypeScript, enter `ev` between the braces of
`import { } from "@lean-bridge/policy"`. The completion for `evaluate`
includes its Lean description. For repeated queries, hover over
`prepare` to see the disposal instructions. The [editor check](../../integrations/guarantees/README.md#read-constraints-from-a-package)
runs against the installed npm declarations.

## Reproduce the checks

From the repository root with the pinned Lean toolchain:

```sh
bash demos/lean-policy/build.sh --proof-only
node --test demos/lean-policy/test.mjs
```

The browser tests compare all three-role graphs and assignment subsets against a separate traversal with fixed rules. The [shared corpus](vectors.json) also checks conflicting rules, invalid IDs, duplicates, disconnected cycles, and unknown actions.

Follow the [gallery setup](../packages.md) and [native build instructions](../../docs/publish/c.md#build-an-ordinary-lean-project). Use Linux x86-64 with glibc 2.38 or later, Node.js 22, npm, Python 3.11 or later, and pip. Run `node demos/lean-policy/build-installed.mjs` to build both packages, verify the receipts, install offline, and run the same corpus in both languages. To repeat just the installs, pass the two printed build directories to `node demos/lean-policy/check-installed.mjs`, npm first.

The [recorded local run](installed.json) identifies the source, proof, packages, and test files. It is not a Docker build attestation or a public release.

# M6 · View negotiation in progress

**VO #2630 · 30 December 2026**

This is an executable proposal for the loader contract. The positive protocol example uses two explicit test byte strings. There is no live runtime, owner or handle in this milestone directory yet. The loader must still verify generated packages against independently approved measurements and actual runtime operations before enabling any View.

## Selection

[The descriptor](contract.mjs) selects seven unary result sites from the authenticated M5 fixture. Each selection includes its exact parameter for pass-back. The proposed identity covers the binding, closed carrier, public alias and any site-specific dictionary projection. Ordinary pairs have no dictionary operations. The two Entries projections and HashMap retain distinct identities even when they share a carrier with an ordinary copy.

| Result site | Proposed changes on a fresh root |
| --- | --- |
| `Probe.checked` | Replace fields through `Probe.accept`. Reject a zero count. |
| `Probe.tree` | Replace the variant or an array element. |
| `Probe.entries` | Replace one pair by index. Repeated keys stay legal. |
| `Probe.Nested.nested` | Replace the variant or a pair by index. |
| `Selected.entryTrees` and `Selected.hashTrees` | Lookup, insert and remove using their own M5 adapter rules. |
| `Selected.nestedTrees` | Replace the variant. Limit dictionary operations to authorized branch children. |

## Required lifetime behavior

- **Root and child.** An opt-in call roots its result before exposure. Child navigation borrows from the same anchor. Every access, including a cache hit, checks runtime, component, execution context, worker, owner, slot, generation, projection, type and operation.
- **Retention and disposal.** Retaining a live child creates an independent owning root. Close is idempotent, expires borrows and leaves retained owners live. Pin through reentrant callbacks. A transfer is consumed exactly once. Worker-local handles stay with their owning context.
- **Snapshot and pass-back.** A snapshot detaches the selected subtree under the copy budgets. Pass-back uses a compatible live reference directly on its owning runtime. Reject expired, foreign or mistyped references before entering Lean.
- **Edits.** Run the selected Lean constructors to produce a new immutable root. Preserve the original on success and failure. Release provisional outputs on failure, or retire the runtime when safe recovery is impossible.

## Evidence so far

A null request stays on the copy path. An explicit request must match the recomputed canonical descriptor, including its route, v5 IR, M5 projection, measured layout, lifetime and ordered operations. The independent approval pins the offered receipt, runtime and component. The offer must agree on every field even when its own digest is valid.

The [protocol tests](evidence/protocol.json) reject 50 alterations across both routes. [Installed checks](evidence/install.json) additionally refuse all eight M4 and M5 C and Node copy archives as View releases. Node still copies after rejection. These controls test the selection and receipt boundary only. The generated positive installation, lifecycle, browser, C, worker and performance checks remain open.

Run `bash run.sh check` in this directory for the protocol comparison. For the eight real archive refusals, use `bash run.sh install` on the pinned Linux x86-64 Node executable. The combined replay ZIP supplies both sets. Set `COPIES` and `DICTIONARIES` to alternate M4 and M5 roots containing `ordinary1` and `reviewed1` if needed.

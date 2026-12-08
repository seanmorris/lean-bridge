# Exchanging Tickets through installed Maven, NuGet and Composer packages

Java, Kotlin, C# and native PHP each create a Ticket, pass it into Lean, and
receive it back as a borrowed callback argument. The callback supplies a different
Ticket: giving it 42 must return serial 43, and giving it 71 must return 72.
Returning the input or the recovery Ticket (serial 800) would fail. Each client
also checks that an application callback failure survives the boundary and that
the live-owner count reaches zero at shutdown.

The [original job](https://github.com/seanmorris/lean-bridge/actions/runs/48160815516/job/147812504134)
built the ordinary-source and reviewed-IR projects twice. On each route the
three release packages contain the same compiled Lean component. Java and
Kotlin use the same JAR but have separate compiled callers and results.

The [receipt](managed-exchange.json) adds **60 cases**:

| Witness in the installed client | Positions per language and authoring route | Cases |
| --- | ---: | ---: |
| All four languages: Ticket argument and result, callback argument and callback result | 4 | 32 |
| All four: return a host function, pass it into a callback, and return it from a callback | 3 | 24 |
| C# only: read a Lean-created closure from a field, forward it, dispose the original, and invoke the retained closure | 2 | 4 |

The exchange itself returns a serial number. The Ticket result comes from the
constructor. No case here covers a Ticket in a record field or a host object.

To reproduce, use a clean candidate checkout at `$candidate`
(`226b7fe8db2bfef130b0587bcfabd9b218e1f759`), dependencies installed in both
checkouts, a new output path, and read access to the retained Actions artifacts:

```sh
node scripts/replay-candidate-managed-exchange.mjs "$candidate" verified-exchange.json
cmp verified-exchange.json docs/evidence/candidate-226b7fe8/managed-exchange.json
```

# Telling a host callback from a Lean closure

The [consumer job](https://github.com/seanmorris/lean-bridge/actions/runs/48167240672/job/147835288288)
installed the previously verified [Maven, NuGet and Composer releases](managed-exchange.md).
It did not rebuild Lean. Each [downstream program](../../../scripts/fixtures/candidate-managed-fields/)
exercises two different ownership rules:

- A host function stored in a record field can read captured application state
  during a call. An escaped view cannot call it later. A counter confirms the
  refused call never entered the host function.
- Lean creates a price function. The client passes it into Lean and receives
  it as a borrowed callback argument. After the call, that view expires.
  A separately retained function still works after the original is disposed;
  it can also be returned to Lean from a callback.

Java, Kotlin, C# and PHP each report the actual results before and after moving
the installed application. With base 4,294,967,294, the three observed
`UInt32` prices are 0, 1 and 2. Returning the fallback price instead would not
match. Both source-authoring routes passed.

The [receipt](managed-fields.json) witnesses 40 language/route/position cases.
Four C# cases already had evidence, so it adds **36**, not 40.
To reproduce from the verifier checkout with dependencies installed, the pinned
verifier commit available, and read access to the original Actions uploads:

```sh
node scripts/replay-candidate-managed-fields.mjs verified-fields.json
cmp verified-fields.json docs/evidence/candidate-226b7fe8/managed-fields.json
```

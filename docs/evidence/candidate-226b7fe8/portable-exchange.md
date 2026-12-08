# Ticket exchange from an installed wheel, gem, or crate

Python, Ruby and Rust each pass a Ticket to Lean, read its serial inside a
callback, and return a different Ticket. The applications also test rejected
callbacks and forward functions returned by Lean. A separate observer records
when leases have been released, without configuring the application's runtime.

The [original run](https://github.com/seanmorris/lean-bridge/actions/runs/48163093146/job/147820575542)
built the ordinary-source and reviewed-IR packages twice. Both CPython 3.11.18
and 3.12.16 ran the wheel; MRI 3.3.12 ran the gem. The Rust 1.90.0 client built
offline using the crate's lock and 14 vendored dependencies. Its [Ticket
program](../../../scripts/fixtures/candidate-ticket-exchange.rs) accepted
serials 0, 42, 71, and 4,294,967,295, rejected a callback for each, and
confirmed that each input remained usable. The binary returned identical
results from two locations after the application build tree was removed.

The [receipt](portable-exchange.json) covers **54 cases**: four Ticket
positions, three host-function positions, and two Lean closure positions
(field and argument), for three languages on two authoring routes. Extra
interpreter versions and relocations provide checks, not extra cases.

To replay the original uploads while they are retained, use a clean checkout
of `226b7fe8db2bfef130b0587bcfabd9b218e1f759` at `$candidate`, install
dependencies in both checkouts, and run from the verifier with Actions read
access and a new output path:

```sh
node scripts/replay-candidate-managed-exchange.mjs "$candidate" portable-verified.json --portable
cmp portable-verified.json docs/evidence/candidate-226b7fe8/portable-exchange.json
```

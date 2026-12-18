# Perl synchronous cursor witnesses

The frozen candidate's `native-immediate-cursor/consumer.pl` exercises iteration,
destruction at shutdown, fork isolation and (on threaded Perl) interpreter clones.
`observations.pl` supplements it with returned list shapes, typed exceptions,
ticket identity, and a successful call after failure. Both clients use the
installed `LeanBridge::Dials` module.

`Dials.binding-ir.json` is the exact `first/dials.binding-ir.json` from the
[JVM producer's reviewed upload](https://github.com/seanmorris/lean-bridge/actions/runs/48369584487/job/148537809517)
(artifact 16317570965, ZIP SHA-256
`38f99e750d568fda17d25732dc0edee6a0b381f5f8a18884a553e27e0a2cc82c`).
The [JVM](../../../docs/evidence/candidate-226b7fe8/jvm-immediate.json) and
[.NET](../../../docs/evidence/candidate-226b7fe8/clr-immediate.json) receipts
both record SHA-256 `d033d80af9149e237ea5101b533977acf79cd3c86643d821f8753968ccdc8af1`
for that interface. The Perl author declares its own CPAN distribution.
Neither the interface nor these other hosts' receipts are installed Perl evidence.

# Nullable values in Java, Kotlin and C#

The [JVM producer](https://github.com/seanmorris/lean-bridge/actions/runs/48142963232/job/147749283086)
and [.NET producer](https://github.com/seanmorris/lean-bridge/actions/runs/48144256863/job/147753818820)
each built the ordinary-source and reviewed-IR routes twice. The corresponding
archives matched byte for byte across builds. The tests distinguish host null
from a missing Lean option, including when those types are nested.

A [separate Ubuntu consumer job](https://github.com/seanmorris/lean-bridge/actions/runs/48146360679/job/147761303671)
installed the original JARs and NuGet packages without Lean. Each application
ran 22 checks, moved its installation and ran them again. The release matrix
credits five positions (argument, result, field, callback argument and callback
result) for three languages on two authoring routes: **30 cases**. It does not
count rebuilds, relocations or individual assertions as additional cases.

To reproduce the [receipt](managed-host-null.json), use a clean checkout of
`226b7fe8db2bfef130b0587bcfabd9b218e1f759` at `$candidate` and run from
the verifier checkout with its dependencies installed and Actions read access:

```sh
node scripts/replay-candidate-managed-host-null.mjs jvm "$candidate" --inspect jvm-inspection.json
node scripts/replay-candidate-managed-host-null.mjs dotnet "$candidate" --inspect dotnet-inspection.json
node scripts/accept-candidate-managed-host-null.mjs jvm-inspection.json dotnet-inspection.json 48146360679 result.json
cmp result.json docs/evidence/candidate-226b7fe8/managed-host-null.json
```

The online steps read the original Actions uploads while retained. The checked-in
receipt keeps the archive digests and per-language observations so the normal
gap report can verify the evidence offline.

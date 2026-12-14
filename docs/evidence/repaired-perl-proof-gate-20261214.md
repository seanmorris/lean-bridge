# Exact installed Perl proof-erasure gate

This is work toward the four remaining Perl proof-erasure cases in VO #1224.
The immutable product is `f3376a057d6bef9e0a88ea157d7e21c4245dfcf9`.
No new installed cases are accepted by this document or the build-only producer.

Reuse the ordinary and independently reviewed `DirectProofErasure.keep`
fixture. The generated Lean reconstructs both `True.intro` witnesses; only
one UInt32 payload appears in the compiled model and public API.

The scoped `repaired-perl-proofs.yml` job builds twice from relocated,
cache-off author roots per route. Each native component is compiled once,
then projected into a separate CPAN component and runtime with prebuilt XS
for Perl 5.36.3/5.38.2, threaded and unthreaded. The producer binds its actual
canonical-build return to both package roles, captured source/configuration/
Lake snapshot, compiler models and erased proof metadata. Both builds must
agree on all archive and compiler-record bytes.

Independent acceptance must authenticate the successful job and exact
uploads, recheck both compiler captures against the archived model and
payloads, and run clean public-name installs on every declared ABI. Require
both prebuilt-only and generated-XS-only modes, with the runtime resolved
transitively from the component name. No Lean compiler, author checkout,
network or manually preinstalled runtime belongs in these consumers.

Run both the original 1,005-call program and a boundary program before and
after relocation. Check UInt32 zero/midpoint/maximum, arity rejection of zero
and three arguments, negative/overflow rejection and a successful call after
rejection. Validate both XS install traces and unchanged native payloads.

Establish the independent verifier against the older authenticated four-ABI
proof release first. That control is not repaired-product evidence. Count
only four mathematical matrix sites after actual repaired installs pass:
ordinary/reviewed parameter and signature, not repeated ABIs or modes.
The rest of #1224 and its final acceptance audit remain separate.

## Independent verifier control

The older four-ABI proof producer is run `48018021590`, job `147311780489`,
artifact `16147964953`. Its original archive SHA-256 is
`81376baba78f31be114d95c05672bc41a12ff6f1c895c8d14eab94283b341f83`.
The independent original checker replay accepted both cold-build records and
all 16 retained installation records, receipt SHA-256
`2dc142839a00e7ff7dd5c5a77c84f155a16a33261239557262af396b0e613d2b`.

New stock component-name installations also passed both author routes, all
four ABIs and both forced XS modes. Both callers ran before and after each
relocation. Only the component is requested; stock cpanm resolves its runtime.
The immutable consumer image is
`sha256:a6f988fdb1c1e546579f3a8166b7cb5c664c7c1e67f43b82fe888d427ad3d3c6`.
The complete new control is `package-repair-f3376a0/perl-proof-control.json`,
SHA-256 `65d0165b88afde9c6befab2860ee28118eec7fa19f50afb1fd1ddb50a794f4d0`.
This control earns no repaired-product cases.

## Producer correction

The first scoped run `49213457140` failed correctly before uploading evidence:
preflight measured a Lake snapshot, but the standalone native invocation did
not receive it. The default simple-project build therefore omitted compiler-owned
Lake snapshot metadata. Fix `4d5c84abfd7b29b01684b37a9cb5c13507976fae`
retains and passes the actual snapshot object, with a regression test that
rejects an absent or stale object before compilation. The missing-snapshot
assertion was not relaxed and no metadata was synthesized after compilation.

The replacement scoped producer is run `49214080398`, job `151400316632`.
Its uploaded packages still require independent installed acceptance.

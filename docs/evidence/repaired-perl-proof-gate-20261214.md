# Exact installed Perl proof-erasure gate

This records the four installed Perl proof-erasure cases in VO #1224.
The immutable product is `f3376a057d6bef9e0a88ea157d7e21c4245dfcf9`.
The build-only producer earns no installed credit on its own; independent
acceptance is recorded below.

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

The [replacement scoped producer](https://github.com/seanmorris/lean-bridge/actions/runs/49214080398/job/151400316632)
passed all four real cold builds and their strict snapshot checks.

## Repaired release acceptance

The exact authenticated uploads are:

| Author route | Actions artifact | ZIP SHA-256 |
|---|---|---|
| Ordinary source | `16718855471` | `a4770a4e8e8ea00c831ea32c205a16af66dd9292e2108885c04ba3f6d97f14eb` |
| Reviewed IR | `16718840594` | `963fcf3edb7df925c2061ab2e21688453e39573edbc401322a60abff06d531a6` |

The independent verifier checked the exact tag/SHA/workflow, successful
first-attempt job, ordered build logs and upload events. It reopened both
compiler captures per route and every member of both archives, binding the
packaged model and native receipt to the retained compiler records and
the two reconstructed witnesses. All four prebuilt ABI variants were present.

Fresh, offline component-name installs then passed on all four ABIs in both
forced XS modes for both author routes. Both programs ran before and after
relocation. Stock cpanm selected the exact runtime transitively. The verifier
rechecked resolver records, interpreter identities, installed-file hashes,
both XS traces and the unchanged native payloads. Public XS inspection
confirmed one runtime slot and payload-only dispatch; proof metadata alone
was not treated as an installed execution.

The complete repaired receipt is `package-repair-f3376a0/perl-proof-installs.json`,
SHA-256 `a56081295835194ca1737c90113fdd4ee8bfe431755d756dbee91310b3840083`.
`installedPerlProofCases` admits these two exact receipts and qualifies four
distinct parameter/signature sites, never repeated ABIs, modes or placements.
The combined Perl/PHP proof and scalar-Fin regressions pass 92/92, including
rejection of historical compiler credit, substituted archives/models,
missing snapshots or witnesses, reused/cached roots, wrong threading,
missing installed ABIs, false fallback claims and stale relocated output.

The full release ledger now verifies **6,630 of 6,698 installed cases**,
with **68 remaining** and **34/34 compiler refusal controls**. No proof-erasure
matrix cases remain unverified. Other type families and the final full-gate
acceptance audit remain open under #1224. Nothing was merged or published.

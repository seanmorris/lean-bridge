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

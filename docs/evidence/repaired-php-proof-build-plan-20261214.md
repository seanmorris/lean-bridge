# Exact native PHP and PHP-Wasm proof-erasure release gate

This is work toward VO #1224, not a completed installed-release receipt.
The immutable product is `f3376a057d6bef9e0a88ea157d7e21c4245dfcf9`.

The existing `DirectProofErasure.keep` fixture takes a UInt32 between two
closed `True` proofs. The generated Lean adapter must reconstruct both
`True.intro` witnesses, while the public API exposes exactly one runtime
argument. Ordinary-source and independently reviewed Binding IR routes retain
their respective `arg0` and `value` parameter names.

The scoped `repaired-php-proofs.yml` producer makes two relocated, cache-off
mixed-profile builds per author route. Each build compiles once for the native
64-bit profile and once for the PHP-Wasm 32-bit profile. It authenticates the
actual canonical-build return against the captured source/configuration/Lake
snapshot, both compiler models, profile receipts and combined archive receipt.
Both builds must agree byte-for-byte. Both sets of compiler documents are
retained; identical archive bytes are retained once per route, separately for
the native Composer and three-package PHP-Wasm handoffs.

This job does not execute installed consumers and earns no installed-case
credit. Its source-only preflight and synthetic verifier tests are not compiler
or runtime evidence either.

Before accepting the eight parameter/signature cases, independently authenticate
the successful hosted job and exact uploads, recheck the original compiler
documents, and install the receipt-named archives using public package names.
Native PHP must run in weak and strict mode before and after relocation, with
no Lean compiler, source checkout or network. PHP-Wasm must resolve its runtime
and engine transitively and run in Node and Chromium, embedded/Composer,
startup/lazy and weak/strict modes before and after relocation. Run the original
caller and a boundary caller covering zero, UInt32 maximum, rejection of both
erased proof argument names and out-of-range inputs, and a successful call
after rejection. Establish the verifier against the authenticated older PHP
proof release as a separate control, never as repaired-product credit.

Only retain case coverage after these actual clean installations pass. Final
#1224 acceptance still requires the complete matrix and reproducibility audit.

## Independent verifier control

The historical producer's original artifact `16149818305` was authenticated
against successful job `147312497999` in run `48010228804`. Both original
route checkers replayed successfully; the acceptance digest is
`60c941bb5267275fa89404d3eb670b97a77624a142ca72676ec4f446e4945a87`.

The new independent installations also passed for both routes: four native
PHP executions per caller and 24 PHP-Wasm executions per caller (12 before
and 12 after relocation). The downstream app declares only its component;
npm resolves the runtime and PHP engine transitively. Composer resolves the
API and Brick Math, with scripts/plugins disabled. Native runs use stock
PHP 8.3.6 in the immutable image
`sha256:1cff38a0bd745acc90176ba40549ef3523855a60a374a9bbabd6af8ed7fd7df3`,
with no network, checkout or compiler.

The complete new control is `package-repair-f3376a0/php-proof-control.json`,
SHA-256 `6f1b7dd2b051a332b6e21fd2dc1e58eac15a2102905c399470dc7ea1184428c6`.
Its old combined receipt is explicitly projected into profile-local receipts;
the PHP-Wasm inventory is explicitly derived from the authenticated archives
because the old upload did not retain that packager inventory. Neither is
presented as a new compiler result or a historical execution observation.
No repaired-product cells are counted from this control.

The repaired producer is run `49210264902`, job `151388100131`, verifier
`48b97366c16c5b0e20bccc8d2321ff0361f086dc`. It must finish successfully and
its own uploads must pass independent installed execution before acceptance.

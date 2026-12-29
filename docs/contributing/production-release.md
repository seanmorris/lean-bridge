# Review a production release

Lean Bridge's universal project release checks the versioned deployment profile before reading registry credentials. The checked-in profile currently has candidate status and no approvals, so that production release is blocked. Downstream authors publish ordinary components with their own [npm configuration](../publish/npm.md#publish-an-ordinary-component).

## Inspect the approval state

Run this from the Lean Bridge checkout:

```sh
npm run deployment:check
```

Exit code `2` means the profile is not eligible. The output identifies missing approval roles and the evidence categories required for review. Follow the required [project release approval policy](../../src/release/README.md#project-release-approval-policy) in Contributing for reviewer roles, evidence, and authorization of the exact profile revision.

The evaluator checks profile state and approval records. Reviewers must inspect the referenced evidence; the evaluator does not perform those external reviews for them. Editing `status` or inserting names does not supply approval.

## Freeze the candidate and authority

Start with the complete candidate from the [sandbox tutorial](sandbox-release.md#rehearse-a-registry-release), including its authorization, manifest, archives, comparison evidence, and sandbox result. Verify the candidate again before any external write:

```sh
npm run verify:release-authorization -- \
  --authorization build/reproducibility-gate \
  --candidate build/reproducibility-gate/release
```

Check the exact source revision, package coordinates, target order, archive hashes, and installation evidence. Rebuilds or target changes produce a new candidate and require renewed review. Preserve the signed input when recovering an interrupted transaction.

The universal release integration must supply the accepted signer policy and signer provider described in the [sandbox tutorial](sandbox-release.md#configure-the-publisher-integration). Version-two CLI configuration supplies these inputs for ordinary component publication; universal release integration uses the handler factory.

The npm adapter also requires the exact production opt-in value `LEAN_BRIDGE_NPM_PRODUCTION_OPT_IN=publish-to-production` before it writes. That value expresses the operator's intent; it does not replace the deployment approvals, candidate verification, signer policy, or registry permissions. Keep production tokens in the approved credential provider, not in a committed configuration or command transcript.

Execution consumes one universal `--manifest`. It rejects separate `--output`, `--bundle`, and `--authorization` inputs. Optional target arguments must match the authorized plan. The installed CLI provides only the npm registry adapter; another registry target requires an additional reviewed adapter.

## Retain the transaction records

The publisher verifies the pre-publication signature before accessing target-scoped credentials. It preflights every target, records progress durably, and signs a completion receipt only after the whole transaction completes.

Retain these records with the approved release:

| Record | Purpose |
|---|---|
| Universal authorization, manifest, and their hashes | Identify the reproduced candidate and requested publication. |
| Public signer policy and its independently distributed identity | Tell verifiers which signer to trust. |
| Publication attestation | Bind the accepted signature to the exact candidate and plan. |
| `registry-transaction.json` | Preserve each target's observed state, attempts, and completion. |
| `release-receipt.json` and `release-receipt.sha256` | Bind the completed transaction to package coordinates and archive hashes. |

## Verify the completed release

With the complete gate directory still present, verify its signed receipt against a policy obtained through your trusted release channel:

```sh
npm run verify:release-receipt -- \
  --receipt build/reproducibility-gate/release-receipt.json \
  --policy trusted-publication-signer-policy.json
```

Give recipients the signed receipt, its hash sidecar, and the public signer policy. Supply the expected signer-policy SHA-256, package coordinate, and signed subject path through an independent trusted channel. Recipients use a [separately installed CLI](../consume/receive-package.md#install-the-verifier-cli), even for offline checks. The [release receipt guide](../evidence/release-receipt.md) gives the exact per-archive command and subject selection.

An adjacent unsigned policy cannot authenticate itself. The archive verifier checks that the supplied policy matches the trusted policy hash before accepting the receipt's signer.

## Recover an interrupted release

A multi-target transaction cannot roll back every registry atomically. If a process stops after one target accepts an upload, keep the same manifest, attestation, and transaction record. Re-preflight determines whether the registry contains the expected bytes, has no publication, or has a collision.

Do not delete an existing transaction lock automatically. Confirm which process owns it and follow the team's recovery procedure. Do not edit archive hashes, clear partial results, or create a replacement manifest to conceal an uncertain write.

If the package itself needs correction, the release owner chooses an approved corrective release and any registry-specific recovery action. The [transactional release record](../evidence/transactional-registry-release.md) documents the supported recovery classifications.

The repository's [reproducible-release workflow](../../.github/workflows/reproducible-release.yml) builds and verifies candidate artifacts. Its `release-ready` job does not publish a registry package. The [Pages workflow](github-pages.md) deploys website files under separate authority.

For registry-specific package preparation and upload commands, choose an [ecosystem publishing guide](../publishing.md#choose-the-package-ecosystem). Operator-run uploads require an approved distribution workflow and retain their own upload evidence; they do not generate the signed records described on this page.

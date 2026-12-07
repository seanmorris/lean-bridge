# PR #11 exact-archive ledger: `226b7fe8`

The [Node npm job](https://github.com/seanmorris/lean-bridge/actions/runs/47795643655/job/146548644297) passed on this revision. [VO #1224 receipt 5924](nominal-subtype-npm.json) records the original ZIP digest, component and runtime archive digests, package receipts, runtime, and installed/relocated outcomes. Both author routes reproduce their component and runtime archives from two builds. Each full consumer ran 1,213 checks (283 rejections); each result-only consumer ran 578 checks. Local replay verified the original installed records, not a new compilation.

**12 of 6,732 required cells have scoped evidence on this SHA.** They are nominal primitive-base Subtypes at parameter, result, and field positions for Node JavaScript and strict TypeScript, through ordinary and reviewed authoring. Full API evidence covers all three positions; a result-only run does not establish input validation. This does not cover direct primitive APIs, callbacks, or browsers.

```sh
npm run --silent candidate:gaps -- --candidate 226b7fe8
npm run --silent candidate:gaps -- --candidate 226b7fe8 --rows node-typescript
```

To replay the npm receipt from its original GitHub upload, use a new directory. The checker requires the candidate Git object, authenticated GitHub CLI access, and the original Actions archive and job log.

```sh
node scripts/check-nominal-subtype-npm-candidate.mjs \
  226b7fe8db2bfef130b0587bcfabd9b218e1f759 47795643655 build/npm-47795643655-replay
```

## Reconciliation against the previous candidate

The [old ledger](../candidate-95fcc027/README.md) remains valid for its own revision. The two candidate trees differ only in `nix/component-engine-source-boundary.json`; the fixture sources and the type inventory blob are unchanged. Hashing each exact Git tree's engine inputs using `identifyBuildEngine` yields 175 files on the old revision and 179 on the new one, with different engine identities.

The [per-receipt comparison](predecessor-reconciliation.json) covers all 12 older receipt files (11 package lanes plus the supplemental npm owned-Subtype receipt). It compares the archive digests named in their 46 routes against the newly accepted npm handoffs. For the older receipts without individual archive hashes, the comparison reads the package-set receipts from the digest-verified original ZIPs and checks their hashes against the old ledger.

The shared npm runtime is byte-identical on four old checked-record routes and two old owned-Subtype routes. None of the 72 prior archive entries match a newly verified **component**. These are different component families: no conclusion about whether rebuilding an old component would reproduce its original bytes follows from this comparison. No old receipt or supported cell transfers merely because the runtime or source tree matches.

## Browser coverage

The [single browser job](https://github.com/seanmorris/lean-bridge/actions/runs/47805586712/job/146582599555) exercises Chromium, Firefox and WebKit on the same commit. Its dispatch is separate from the accepted Node receipt. Add browser cells only after checking its own original package, installed observations and host-specific reports.

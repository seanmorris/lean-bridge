# Installed evidence after the author CLI package repair

The [original Workshop job](https://github.com/seanmorris/lean-bridge/actions/runs/48957314597/job/150578223907) failed before producing a release. Seven modules in the author CLI imported `src/release/linux-sdk-layout.mjs`, which neither npm file list included. [The repair](https://github.com/seanmorris/lean-bridge/commit/f3376a057d6bef9e0a88ea157d7e21c4245dfcf9) adds that same source file to both lists. It does not change its contents or the implementation of any importer.

Set `PRODUCT` to a clean checkout of `f3376a057d6bef9e0a88ea157d7e21c4245dfcf9`. Run `node scripts/check-workshop-author-cli.mjs "$PRODUCT"` from the verifier. It builds the standalone CLI tarball, installs it offline with lifecycle scripts disabled, loads the canonical build and the seven importers, and invokes the installed CLI. The locally checked archive SHA-256 is `42bf3acc08ad45ffbff5ff47d86b23fc64fe5f09911354d8d9d2a844ae2e28a4`. This checks the author, not a downstream Workshop application.

After a successful hosted build, independently verify both original Workshop releases using:

```sh
node scripts/replay-candidate-workshop-objects.mjs --successor "$PRODUCT" \
  "$RUN_ID" "$JOB_ID" docs/evidence/package-repair-f3376a0/npm-workshop-objects-hosted.json
```

Keep results for this product separate from the [c601940 inventory](../successor-c601940/README.md). The source repair alone does not certify any previously counted downstream package on the new revision.

# Replaying the installed native IO packages

[The hosted run](https://github.com/seanmorris/lean-bridge/actions/runs/48069626314/job/147488683086) builds the pinned release twice for each selection. Journal exercises synchronous calls from installed C, C++, Python and Rust packages. Workshop exercises a different contract: a separately installed Peer can still use a host-owned object after the binding that threw it has closed. Its C and C++ callers use both pkg-config and CMake, with each link order.

From the verifier checkout, pass a clean checkout of `226b7fe8db2bfef130b0587bcfabd9b218e1f759`, the suite, and a new receipt filename:

```sh
node scripts/replay-candidate-native-io.mjs "$CANDIDATE" journal-c journal-c.json
```

The other suites are `journal-cpp`, `journal-python311`, `journal-python312`, `journal-rust`, `workshop-c` and `workshop-cpp`. Set `TMPDIR` to a directory with room for one upload and its extraction. An optional fourth argument names an original ZIP already on disk; the replay checks its digest against GitHub and does not delete it.

The initial Rust caller stopped at offline dependency resolution before execution. Only the [Rust-specific run](https://github.com/seanmorris/lean-bridge/actions/runs/48072888639/job/147500129486) can qualify that suite. Its setup vendors the 14 third-party crates in the candidate's lockfile and checks their registry checksums. Installed consumers still start in a separate directory, resolve the prepared release and run offline.

The command checks the terminal job and the selected steps, verifies both package-set receipts, opens the component archives, compares the shipped interfaces and elaboration evidence with both builds, and checks the installed callers' observations against the comparison digest in the job log. The second build omits duplicate archives only after the producer verified the original bytes and ran its installed consumer. A failed consumer, a missing observation, or an upload from a different attempt cannot produce a receipt.

Journal qualifies the immediate IO signature on each author route. The ledger requires all its accepted language profiles to agree on their source tree, binding interface and runtime identity; it does not require their native binaries to be identical. Python needs both ABI-specific wheels for that one profile. Workshop qualifies the EIO and declared-error signatures and host-object parameters and results. It does not qualify fields, callback positions, or other hosts. The independent Peer, repeated runs and alternate link orders strengthen those claims without adding matrix rows. The [release ledger](ledger.json) records which original uploads have passed replay.

# Photo library: Rendezvous hashing

Only files on a removed drive must change owners. Adding a drive can only move files to that drive. These guarantees do not assume balanced loads.

Each call scores K keys against D destinations in O(KD) time. The nonempty set is represented by a required first ID and an array of remaining IDs. IDs and keys are unsigned 32-bit integers. Ties favor the largest ID; the mix is not cryptographic. The demo compares sorted modulo placement against this rule, not physical I/O. Regenerate the 32×32 PNGs with `node demos/lean-rendezvous/generate.mjs`.

## Check and use

From the repository root with the pinned toolchain:

```sh
bash demos/lean-rendezvous/build.sh --proof-only
node --test demos/lean-rendezvous/test.mjs
```

The [consumer](example.mjs) uses only generated public exports. See [gallery builds](../packages.md) for the offline npm install, shared runtime, and reproduction instructions. The browser benchmark measures 1024 keys on five drives, including package calls and excluding module initialization.

[Algorithm reference](https://github.com/dgryski/go-rendezvous/blob/9f7001d12a5f0021fd3283525f888b5814ccee27/rdv.go) (MIT). The Lean code and independent JavaScript check were written for this repository; no reference source was copied.

# Laser laboratory: Amanatides–Woo traversal

For center-to-center rays, Lean proves the visit times include every axis crossing in order. Simultaneous crossings advance together. Point-only contacts do not count.

Endpoints are distinct UInt8 voxel indices, sampled at cell centers. The exact DDA merges three lists of boundary times instead of accumulating floats. Ties emit one visit, using the cell occupied just after the event. In the worst case tie filtering costs O(C²) for C crossings; storage is O(C). Cell IDs pack x, y, z into successive bytes, least significant first. Breaking the loop closes the generated cursor. The first-obstacle theorem concerns the ordered list; the host supplies the wall predicate.

## Check and use

From the repository root with the pinned toolchain:

```sh
bash demos/lean-voxel/build.sh --proof-only
node --test demos/lean-voxel/test.mjs
```

The [consumer](example.mjs) uses only generated public exports. See [gallery builds](../packages.md) for the offline npm install, shared runtime, and reproduction instructions. The browser benchmark measures one ray across a 32³ volume, including package calls and excluding module initialization.

[Algorithm reference](https://github.com/francisengelmann/fast_voxel_traversal/blob/9664f0bde1943e69dbd1942f95efc31901fbbd42/main.cpp) (MIT). The Lean code and independent JavaScript check were written for this repository; no reference source was copied.

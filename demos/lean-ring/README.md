# Rewind time: Ring buffer

The buffer retains the newest frame and shifts older frames by one age until capacity. Resizing keeps the selected suffix. Physics and rendering run in JavaScript.

The generic buffer indexes by age, with zero the newest. A push wraps the head backwards and overwrites the oldest slot when full. The demo specializes to UTF-8 snapshot strings and UInt16 capacity. Lookup is constant time before copying the string. Push may copy the slot array when shared; resizing is linear in the new capacity. Release the old lease after obtaining a new frame. A zero-capacity buffer reads as empty.

## Check and use

From the repository root with the pinned toolchain:

```sh
bash demos/lean-ring/build.sh --proof-only
node --test demos/lean-ring/test.mjs
```

The [consumer](example.mjs) uses only generated public exports. See [gallery builds](../packages.md) for the offline npm install, shared runtime, and reproduction instructions. The browser benchmark measures 64 writes into 24 slots, including package calls and excluding module initialization.

[Algorithm reference](https://github.com/boostorg/circular_buffer/blob/ffd2d5615bd864010245387a3603c5e0ae27a928/include/boost/circular_buffer/base.hpp) (Boost Software License 1.0). The Lean code and independent JavaScript check were written for this repository; no reference source was copied.

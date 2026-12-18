# Thundering herd: Exponential backoff with jitter

The exponential ceiling increases until capped. Each seeded sample is positive and bounded by that ceiling. Individual delays need not increase.

Use positive UInt32 delays, a UInt8 attempt and a UInt32 seed. The ceiling saturates at the cap. Integer jitter chooses a value from one through that ceiling, not a uniform real number. The maximum exponent is 255. Invalid zero inputs throw a declared error. The demo owns the seeded random stream; wall time, traffic and the service are simulated. Each policy scans N clients per tick until all succeed or reach the attempt limit.

## Check and use

From the repository root with the pinned toolchain:

```sh
bash demos/lean-backoff/build.sh --proof-only
node --test demos/lean-backoff/test.mjs
```

The [consumer](example.mjs) uses only generated public exports. See [gallery builds](../packages.md) for the offline npm install, shared runtime, and reproduction instructions. The browser benchmark measures 128 seeded delay calculations, including package calls and excluding module initialization.

[Algorithm reference](https://github.com/litl/backoff/blob/d82b23c42d7a7e2402903e71e7a7f03014a00076/backoff/_jitter.py) (MIT). The Lean code and independent JavaScript check were written for this repository; no reference source was copied.

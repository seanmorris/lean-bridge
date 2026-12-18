# Fin across npm callback boundaries

The [hosted run](https://github.com/seanmorris/lean-bridge/actions/runs/48135960150/job/147724382423) built both the ordinary Lean source and the reviewed interface twice each. The [replayed receipt](npm-fin-callbacks.json) qualifies four positions: a function argument, its result, a callback argument, and a callback result. These account for 40 cases across five consumer hosts and two authoring routes. The existing record-field case is separate.

The clients pass the three valid values of `Fin 3`, reject negative and out-of-range inputs, distinguish invalid callback replies from failures in the enclosing call, and verify that valid calls still work afterward. The browser evidence comes from Chromium, Firefox and WebKit. The independent replay installs the original packages offline, relocates them, and runs both JavaScript and emitted strict TypeScript.

To reproduce, use a clean candidate checkout at `226b7fe8db2bfef130b0587bcfabd9b218e1f759`, the locked Node dependencies, a GitHub CLI login with Actions read access, and a new output path:

```sh
node scripts/replay-candidate-npm-specializations.mjs --fin-callbacks \
  /path/to/candidate 48135960150 /tmp/fin-callbacks-replay.json
```

# Finite Lean specializations in C and C++

The public [C](../../../tests/fixtures/specialization-consumers/c.c) and
[C++](../../../tests/fixtures/specialization-consumers/cpp.cpp) clients exercise
the same ten closed Lean functions. They pass Unicode text, arrays, unsigned
word boundaries and large natural numbers. Calling `choose_word(false, 5)`
must return the Lean-selected `Inhabited UInt32` value **37**, not zero.

The [producer](../../../scripts/run-candidate-native-specializations.mjs)
builds each authoring route twice in fresh directories. It checks the receipt,
compiler model, public binding and both archive digests before retaining one
copy of the matching packages. After the author directory is gone, the two
clients run from an install and a relocated deployment. The loader must
resolve the shipped libraries under the deployment directory. A C caller has
2,016 assertions; the C++ caller has 2,011.

A separate compiler check verifies that four concrete names compile from the
installed headers, and that each open generic name fails independently. The
concrete control must compile a second time. A missing or broken header fails
the control; it cannot masquerade as the expected refusal.

To [replay the original uploads](../../../scripts/replay-candidate-native-specializations.mjs)
from the [successful first attempt](https://github.com/seanmorris/lean-bridge/actions/runs/48121417082/job/147672714496), use a clean candidate checkout, its locked
Node dependencies, GCC, G++ and Boost headers. Set `LEAN_BRIDGE_NATIVE_REPLAY_BOOST_INCLUDE`
only if the system Boost headers are outside the compiler's search path.

```sh
node scripts/replay-candidate-native-specializations.mjs "$CANDIDATE_CHECKOUT" 48121417082 147672714496 build/native-specializations-replay.json
```

Replay reads the two route uploads in sequence. It reconstructs the author
inputs from candidate Git blobs, verifies every packaged file and the matching
hosted executions, and repeats the positive and negative header compilations.
The runtime traces belong to the hosted runner, not the local replay. The
[accepted receipt](native-specializations.json) covers 12 cases: three signature
properties, two hosts and two authoring routes.

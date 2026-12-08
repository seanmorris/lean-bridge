# Does Lean return the application's original object?

The [Workshop client](../../../tests/fixtures/javascript-threaded-host-callbacks/object-positions.mjs)
creates two different meters with the same reading. It passes one to Lean and
returns the other from an asynchronous callback, then swaps their roles. A
copied object or a callback that returns its input fails even if the numeric
readings match. The client also checks that a foreign object is rejected, that
the next valid call succeeds, and that no host pins or pending calls remain.

The [candidate producer](../../../scripts/run-candidate-workshop-objects.mjs)
rebuilds both authoring routes twice and runs the original clients after
removing the author directory. The reviewed route uses the
[original reviewed binding](../../../tests/fixtures/candidate-npm-consumers/workshop-callbacks.binding-ir.json)
from the retained component package, not the output of the build under test.
The ordinary and reviewed source trees must match their recorded identities.

The four positions are a host object as an argument, a result, a callback
argument, and a callback result. Node.js and strict TypeScript exercise the
installed archives directly. The page, mounted React component, and worker
exercise those packages in isolated Chromium, Firefox, and WebKit pages. This
does not test a host object inside a record field or an application-owned Lean
resource. The 40 matrix positions require a successful hosted run and
independent replay before they count. After the [hosted producer](https://github.com/seanmorris/lean-bridge/actions/runs/48122003415/job/147674824930)
succeeds, use the clean candidate checkout and its locked TypeScript installation
to [replay the original upload](../../../scripts/replay-candidate-workshop-objects.mjs):

```sh
node scripts/replay-candidate-workshop-objects.mjs "$CANDIDATE_CHECKOUT" 48122003415 build/npm-workshop-objects.json
```

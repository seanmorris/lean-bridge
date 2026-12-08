# Nullable values in installed Python, Ruby and Perl packages

The [original hosted run](https://github.com/seanmorris/lean-bridge/actions/runs/48151408331/job/147779211512)
produced one wheel, one gem, and two CPAN distributions from each authoring route.
Each route's second clean build reproduced its first package set byte for byte.
The reviewed binding came from the pinned fixture, not from the ordinary build.

Each application made 36 checks before and after moving its installation.
For example, an outer null was distinct from an absent option, and an option
containing null survived a round trip. The callers also exercised record
fields, callback arguments and callback results, including invalid values.

| Installed caller | Profiles independently checked |
| --- | --- |
| Python | CPython 3.11.18 and 3.12.16. The imported API came from the selected virtual environment and its original wheel. |
| Ruby | MRI 3.3.12. The loaded method belonged to the relocated gem; its installed file list matched the original archive. |
| Perl | Perl 5.36.3 and 5.38.2, each threaded and unthreaded. Both prebuilt-only and XS-only installation were tested for the component and its runtime dependency. The XS fallback compiled the binding, not Lean or the runtime. |

The matrix counts **30 positions**: five per language on each of the two authoring
routes. Interpreter versions, installation modes and repeated executions do not
multiply that number. The [receipt](scripting-host-null.json) includes the
original upload identities, build comparisons, interpreter identities, loaded
paths and per-install results. To replay it from the verifier checkout, with
Actions read access and the immutable candidate checkout in `$candidate`:

```sh
node scripts/replay-candidate-scripting-host-null.mjs "$candidate" scripting.json
cmp scripting.json docs/evidence/candidate-226b7fe8/scripting-host-null.json
```

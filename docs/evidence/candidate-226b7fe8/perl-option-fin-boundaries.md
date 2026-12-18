# Perl returns success after Lean rejects an optional bounded callback result

The installed CPAN package distinguishes `None` from a valid `Some`, but fails to report an out-of-range `Some` to the application. The value that reaches the scalar Lean example behaves like `None`; no invalid value is used as an index. The bug is **lost failure propagation**, not evidence that Lean accepted a false proof.

For example, a callback that promises an optional digit below five returns five. The enclosing call should fail before invoking the next application callback. Instead, that callback receives 7 (the example's value for `None`) and the application gets a successful result of 15. A callback that throws a Perl exception, by contrast, stops the call before the continuation. A subsequent, valid digit still produces 101.

| Callback case | Required | Observed from the installed package |
| --- | --- | --- |
| At the bound of five, or far above it | Stop at the third callback | Calls the fourth callback and returns 77 |
| Present value at the empty bound of zero | Reject; only absence is valid | Returns 11, the absence result |
| At or just above a bound wider than 64 bits | Reject without truncating | Returns 0, the absence result |
| Another application callback follows the rejection | Do not invoke it | Invoked with 7 |

All **32 installs** produced the same observations: two independent builds × two author routes × four Perl ABIs × two install modes. Each ran in place and after moving. The nine valid assertions and the separate Perl-exception control passed in all 64 executions. All six invalid replies in each execution returned normally.

The [local receipt](perl-option-fin-boundaries.json) separates author package identities, exact installations and public call observations. Its two matrix positions are `perl/fin/ordinary-source/callback-result` and `perl/fin/reviewed-ir/callback-result`. It grants neither. This concerns a callback supplied by the **application**; a returned Lean closure or a direct bounded parameter is not a substitute.

### Where the error is lost

Both component archives contain the same `generated.lean` and `Component.xs`. The generated Lean code compares the actual reply with the bound and calls the rejection hook on failure. The [native component](https://github.com/seanmorris/lean-bridge/blob/226b7fe8db2bfef130b0587bcfabd9b218e1f759/src/build/native-component.mjs#L111-L120) sets a component-specific rejection flag and returns the typed fallback. The [Perl XS wrapper](https://github.com/seanmorris/lean-bridge/blob/226b7fe8db2bfef130b0587bcfabd9b218e1f759/src/backends/perl/generate.mjs#L594-L603) finishes the call through [the runtime's callback cleanup](https://github.com/seanmorris/lean-bridge/blob/226b7fe8db2bfef130b0587bcfabd9b218e1f759/src/backends/perl/Runtime.xs#L94-L101). Neither the packaged component XS nor the runtime XS reads that rejection flag. The [C backend's corresponding observer](https://github.com/seanmorris/lean-bridge/blob/226b7fe8db2bfef130b0587bcfabd9b218e1f759/src/backends/c/native-callables.mjs#L151-L163) handles it separately from an expired callback. A successor must stop later host callbacks, fail the enclosing call and leave the next independent call usable.

### Recheck an exact package

Run these commands from the verifier checkout on x86-64 Linux with glibc 2.38 or newer, the pinned Lean toolchain, Node and the four Perl builds named in the receipt. Use a clean candidate checkout, an existing empty working directory and distinct original archives. The producer uses [scalar-only Lean functions](../../../tests/fixtures/candidate-option-fin-consumers/ScalarReplies.lean) over the same public signatures, disables its cache and builds each route twice. It does not lower the release's libc floor.

```sh
node scripts/build-candidate-perl-fin-replies.mjs "$CANDIDATE_CHECKOUT" "$PERL_ROOT" "$WORK/releases"
sha256sum "$WORK/releases/author.json"
node scripts/check-candidate-perl-fin-replies.mjs "$WORK/releases" \
  "$TRUSTED_AUTHOR_SHA" "$PERL_ROOT" "$WORK/diagnosis.json"
```

Verify the producer digest independently before passing it to the consumer; this run's digest is `0fac757cd5365170876089e9ac1547552ff00a6cfa4f829f6c40f22ebf8132fd`. To check a different producer commit, pass its full SHA as the fourth producer argument and use its own digest. The consumer checks the unchanged [valid calls](../../../tests/fixtures/candidate-option-fin-consumers/valid.pl) and [boundary calls](../../../tests/fixtures/candidate-option-fin-consumers/boundary.pl) before and after moving the application with its install. The detailed per-install payload and XS traces are written beside the diagnosis. Exit 2 means completed observations fail the contract; exit 1 means the verifier could not establish a complete result; exit 0 requires the contract to pass everywhere.

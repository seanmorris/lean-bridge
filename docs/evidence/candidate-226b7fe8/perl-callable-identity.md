# Verify Perl callback and closure identity

The [installed Perl caller](https://github.com/seanmorris/lean-bridge/blob/226b7fe8db2bfef130b0587bcfabd9b218e1f759/tests/fixtures/callable-consumers/perl.pl) passes a callback into Lean and calls a closure returned by Lean. It checks the callback's argument and result, calls back into the closure, closes it, and confirms that the next call fails. The shipped model identifies the callback as borrowed for the call and the returned closure as leased until explicitly closed.

To reproduce the [four-case receipt](direct-callable-identity-perl.json), download original artifact `16166609025` from the [Perl corpus run](https://github.com/seanmorris/lean-bridge/actions/runs/48055812970). From the verification checkout:

```sh
node scripts/replay-candidate-perl-identity.mjs original.zip perl-identity.json
cmp perl-identity.json docs/evidence/candidate-226b7fe8/direct-callable-identity-perl.json
```

The verifier authenticates the ZIP before reading its four models and 32 install traces. Each trace must match the [accepted CPAN package pair and relocated caller](perl-callables.json). Repeated builds, ABI variants and XS install modes strengthen the same four observations; they do not multiply the number of matrix cases. This caller does not test invoking a saved host callback after the enclosing call returns.

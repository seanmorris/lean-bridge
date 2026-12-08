# Reproduce an installed record-field check

The [downstream field jobs](https://github.com/seanmorris/lean-bridge/actions/runs/48075604906) use the Collections package on .NET, Rust, Ruby and Python. Each job builds both ways: from ordinary Lean source and from a reviewed binding interface. It repeats both builds in new directories. Each installed caller inspects a record of 19 scalar fields, changes field values, and shuffles a second record containing arrays of records. The public caller must observe the expected values after relocation.

The first Python job stopped before installation: its offline feed was missing a required typing backport. The [Python-only recovery](https://github.com/seanmorris/lean-bridge/actions/runs/48077780555) stages and checks both pinned wheels before running the same caller. The verifier rejects the original failed job’s upload.

To replay a finished host, point the verifier at a clean checkout of `226b7fe8db2bfef130b0587bcfabd9b218e1f759` and supply a new output filename:

```sh
node scripts/replay-candidate-installed-fields.mjs "$CANDIDATE" dotnet dotnet-collections.json
```

Use `rust`, `ruby` or `python` in place of `dotnet` for another job. The command authenticates the job, upload and terminal comparison digest, then opens one original archive at a time. Set `TMPDIR` to a directory with room for the ZIP and its extraction. If you already have the original ZIP, pass it as the fourth argument; its digest and byte count are still checked against GitHub.

The replay compares the file manifest seen by the installed callers with the contents of the actual wheel, gem, crate or NuGet package. It checks the shipped binding model, public API files, and the exact public caller used for each profile. For Rust it also compares the packaged lockfile with the dependency bundle used by the offline caller. Python has three required environments: CPython 3.11 with each of the minimum and current tested typing backports, and CPython 3.12 without a backport.

Only the [ledger](ledger.json) records accepted checks. Both author routes count separately; a repeated build, a second Python backport or an already-qualified field does not create a new matrix row.

### Composer and Wasmtime

The [component field jobs](https://github.com/seanmorris/lean-bridge/actions/runs/48080552279) run the same Collections example through native PHP and WIT/WASI. PHP installs the Composer ZIP offline and compares the records in both weak and strict callers. The WIT caller uses the headers, component and Wasmtime libraries from the installed package. Both check a record with 19 scalar fields and a record containing arrays of records.

Replay either original with the same command, substituting `php-native` or `wit-wasi` for the host. The verifier matches the candidate caller sources, both package builds, installed manifests and the tool hashes printed by the selected job. It credits only field cases that the earlier Shop example did not already cover.

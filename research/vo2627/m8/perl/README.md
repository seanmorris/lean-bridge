# Installed Perl distribution

**VO #2644 · Linux x86-64 · 30 December 2026**

Each authoring route produced a CPAN source distribution. The installer compiled its XS binding against Perl 5.36.3 and 5.38.2, with and without threads. These are compatibility test targets. The installed client used glibc 2.39. Each combination ran with copies first and Views first. All 16 installations passed 493 checks each.

| Suite | Checks | Expected refusals | Coverage |
| --- | ---: | ---: | --- |
| [Copies](consumer.pl) | 114 | 36 | 26 operations, repeated children, cycles, exact integers, checked rejection and three allocation failures |
| Dictionaries | 110 | 50 | Five operations, 18 distinct keys, duplicate rejection and unselected pairs |
| Views | 260 | 64 | Seven sites, immutable edits, retention, transfer, expiry, nested visits and recovery |
| Isolation | 9 | 1 | 100 collected roots, fork refusal, thread refusal where enabled and a surviving caller |

Separate [shutdown probes](shutdown.pl) left an owner and a borrowed child open until an exit handler ran. That handler closed the session after a normal return and after `exit 9` inside a visit. [The XS adapter](bridge.xs) catches a nonlocal exit until the native visit releases its pin. It propagates the exit afterward. A nested callback that dies returns the original exception object to Perl.

## Use a View

```perl
use strict;
use warnings;
use LeanBridge::Probe;

my $session = LeanBridge::Probe::Session->new;
my $leaf = LeanBridge::Probe::Tree::Leaf->new(n => Math::BigInt->new(17));
my $tree = LeanBridge::Probe::Tree::Children->new(xs => [$leaf]);
my $root = $session->tree($tree);
my $kept = $root->child(0)->retain;
$root->close;
my $result = $kept->snapshot;
$kept->close;
$session->close;
die "unexpected leaf" unless $result->n == 17;
```

Keep the root in scope while using a borrowed child. Closing the root or dropping its last reference expires its borrows. The retained child owns a separate slot within the same session. The detached snapshot survives the session. A forked process or a cloned interpreter cannot use the session. See the [Perl methods](api.pm).

## Build and install

[The generator](generate.mjs) checks the M3 source plan, signatures and value classes before adding the five selected dictionary operations. The fixture uses numeric status 4 for checked refusal. It omits the release adapter's diagnostic string accessor. The experiment leaves the release generator unchanged.

[The installer](archive.py) checks both SDKs against the native records and compares two clean source builds per route. Each distribution includes its source plan and requires that route's separate SDK. After `make install` the script removes the build tree and relocates the installed Perl prefix. It checks the installed Perl module, native link order, process mappings and runtime identity. The loader keeps the extension mapped through shutdown. The shared library dependencies have no embedded build directory. Only the CPAN source archives have a byte-for-byte rebuild claim.

[Ordinary results](evidence/ordinary/results.json) and [reviewed results](evidence/reviewed/results.json) include the observed libc, Perl executable hashes, link order and per-suite observations. Each sibling release record lists the distribution hash and payload.

## Replay

Run from this directory on Linux x86-64. Use Python 3.11, Bash, util-linux and GNU coreutils for `check`. Installation also requires GNU tar, Make, GCC 12.2, readelf, the four pinned interpreters, their headers, ExtUtils::MakeMaker and Math::BigInt. Set `PERL_ROOT` to the directory containing `5.36.3-threaded/bin/perl`, `5.36.3-unthreaded/bin/perl` and the corresponding 5.38.2 paths. It defaults to `/app/.toolchains/perl`.

```bash
bash run.sh check
bash run.sh install
bash run.sh build
```

Set `PERL_GLIBC` to a private directory matching [the glibc 2.39 digests](../python/glibc239.json) for the recorded loader. The installer itself runs with the host libc. Without the override, the script uses the host loader and labels a matching glibc 2.36 client run as diagnostic. The release floor remains glibc 2.38.

The combined ZIP supplies `../native/packages` and `packages` for `install`. To use other locations set `NATIVE_PACKAGES` and `PERL_PACKAGES`. The `build` command requires the full checkout with Node 22.24.0 and the same SDK archives. Use trusted local copies of the records and packages. The experiment makes no registry publication or support claim.

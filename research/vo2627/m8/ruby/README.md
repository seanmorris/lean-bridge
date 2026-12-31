# A Ruby gem for the installed M4 to M6 packages

**VO #2644 · 30 December 2026 · Linux x86-64**

A pure-Ruby gem calls the verified M8 SDK of each authoring route through Fiddle, the library the product's own Ruby gems use. `gem install --local` installs it offline into an empty directory, and every caller runs with only that directory on the gem path. Both routes passed all 26 copied operations, the 5 dictionary operations, and live Views at all 7 sites, in both library load orders, on Ruby 3.3.12 and Ruby 3.1.2. Each run made 2,323 checks, and the two routes agree on everything except their identities.

| M8 cell | Copies | Dictionaries | Live Views |
| --- | --- | --- | --- |
| Ruby gem, Fiddle, ordinary | pass | pass | pass |
| Ruby gem, Fiddle, reviewed | pass | pass | pass |

Two results need a decision outside this directory. [Fiddle cannot pass a View token the way the C interface declares it](#the-binding), so the gem depends on the x86-64 calling convention. And [one process can hold one route](#isolation): the second route's libraries bind to the first route's module and are refused.

## Checks and refusals

| Caller | Checks | Refusals | Refused in Ruby | Refused by the package |
| --- | ---: | ---: | ---: | ---: |
| [`copies.rb`](test/copies.rb), 26 operations | 633 | 92 | 70 | 22 |
| [`dictionaries.rb`](test/dictionaries.rb), 5 operations | 173 | 32 | 14 | 18 |
| [`views.rb`](test/views.rb), 7 sites | 1,091 | 247 | 36 | 211 |
| [`layout.rb`](test/layout.rb) | 369 | 0 | 0 | 0 |
| [`gc.rb`](test/gc.rb) | 25 | 1 | 0 | 1 |
| [`isolation.rb`](test/isolation.rb) | 32 | 12 | 3 | 9 |
| Total | 2,323 | 384 | 123 | 261 |

The harness runs each caller once per load order, copies first and Views first, and requires equal reports. It then repeats everything on the second Ruby from that Ruby's own install of the gem, and requires the same observations. The records are [ordinary](evidence/ordinary.json) and [reviewed](evidence/reviewed.json). They name no Ruby version.

The package files in each record are the ones the [native control](../native/README.md) verified for that route: the offline verifier compares their digests with `native/evidence/ROUTE/release.json`. The deepest accepted values are the lines the C, JavaScript, and PHP callers found: 63 steps for a tree, 62 for pairs, 42 for the outline, and 31 for the nested shape.

## The binding

[`gem/lib/vo_graph.rb`](gem/lib/vo_graph.rb) has no generated code and no compiled part. It reads the four installed C headers, works out each struct layout by the C rules for x86-64, and converts values by the field names of the C types. [`layout.rb`](test/layout.rb) compares the computed size, alignment, and 198 field offsets of all 53 types with `metadata/sizes.txt`, which the package's C compiler measured.

The View functions take a 32-byte token by value. Fiddle 1.1.2 has no struct argument type and answers `TypeError` to one. On x86-64 System V a struct of that size is passed on the stack, so the gem fills the six argument registers and passes the token as four stack words. [`views.rb`](test/views.rb) changes one bit in each of the four words in turn: the package refused all 80 calls with a changed token and went on accepting the true one. The gem raises `NotImplementedError` on any other architecture or system. Entry points that take a pointer to the token, or a compiled shim in the gem, would remove this dependence.

## Value conversions in Ruby

**Exact integers.** Ruby's `Integer` has no upper limit, so a natural number is an `Integer` on both sides, up to 2^1280 here. Nothing else passes for one: `1.0`, `Rational(7, 1)`, `"7"`, `true`, `nil`, and an object with `to_int` are each a `TypeError`. `Float#to_int` would drop a fraction without a word, so the client never calls it.

**Strings.** A `String` must be tagged UTF-8 or US-ASCII. The same letter in ISO-8859-1, in UTF-16, or tagged as binary is refused in Ruby and never converted. The package itself refuses bytes that are not valid UTF-8 with status 1. A returned `String` is UTF-8 and not frozen.

**Dictionaries.** The client takes and returns pairs, `[[key, value], …]`. A Ruby `Hash` keeps a `String` key as it is, so the key `"10"` stays text and all 22 test keys survive `to_h`. Three Ruby habits still change a dictionary:

- A `Hash` holds a key once. Plain pairs with a repeated key lose pairs in `to_h`: 5 pairs became 3.
- A key with an accent is found only as UTF-8. The same bytes tagged as binary are another key.
- `unicode_normalize` merges two of the test keys. The package never normalizes.

Ruby compares strings byte by byte, which for UTF-8 is scalar order, so `keys.sort` gives the package's canonical order.

## Leaving a block

`Views#visit` pins a view while a block runs. Ruby leaves a block by `raise`, `break`, `throw`, and `return` as well as by its end, and each of them is a jump over the package's frame. The view would stay pinned. So the client runs the block in a Fiber, where every such exit is an exception, and catches it there. The package returns and unpins. Then the client raises the same exception again, makes a `break` the value of `visit`, and repeats a `throw`. A `return` cannot be repeated and arrives as a `LocalJumpError`.

[`faults.rb`](test/faults.rb) ends a process or a block in 18 ways with one owner and one borrow open. An exit handler then destroys the context.

| Inside a visit block | The caller of `visit` sees | `vo_destroy` at exit |
| --- | --- | ---: |
| `raise` | the same exception | 0 |
| `break "broken out"` | the value | 0 |
| `throw :out, "thrown"` | the value at its `catch` | 0 |
| `return` | `LocalJumpError` | 0 |
| a stack overflow | `SystemStackError` | 0 |
| `Timeout.timeout` expiring | `Timeout::Error` | 0 |
| `exit(9)` | the process ends with status 9 | 0 |
| `SIGTERM` | the process ends by signal 15 | 0 |
| `raise`, without the Fiber and rescue | the exception | 7 |
| `break`, without the Fiber and rescue | the value | 7 |

Status 7 means a view was still pinned. The last two rows are the control: the same visit through `visit_unguarded`. Outside a block, a return, `exit(7)`, an uncaught exception, an uncaught stack overflow, and `abort` all left the context destroyable with status 0. `exit!` ends the process at once, and no handler runs.

## Garbage collection

A View that is collected before it was closed must still be closed. A finalizer can run on any thread and at any allocation, so it calls nothing in the package. It queues its token, and the owning thread closes the queued tokens at its next call. [`gc.rb`](test/gc.rb) shows that 500 dropped roots are closed that way, that a View closed by hand queues nothing, and that tokens collected from another thread are closed by the owning thread.

A borrowed child holds a reference to the View it was read from. Without it the collector could close a root whose child is still in use. A retained child owns itself, and its source is collected.

The checks also run with `GC.compact`, with automatic compaction, and with `GC.stress`, which collects at every allocation. Ruby scans the machine stack conservatively, so one stale slot can keep one object alive past a collection. The checks that count owners therefore collect again, up to 20 rounds, until the count settles.

## Isolation

[`isolation.rb`](test/isolation.rb) records what the package answers when another user reaches it.

| Caller | Copies | Opening a View context | An open View |
| --- | --- | --- | --- |
| Another thread | status 5 | status 5 | refused in Ruby |
| A forked child | status 5 | status 5 | refused in Ruby |
| Another Ractor | `Ractor::IsolationError`, from Ruby | | |
| A Fiber of the owning thread | works | works | works |

The client refuses a View call from another thread or process in Ruby, because closing queued tokens needs the owning thread. After each refusal the first user still worked, and the forked child changed nothing in the parent.

**One switch for the copies.** `probe_open` is one agreement for the whole process. An open that the package refuses, from any caller, closes the copy operations for every caller until someone opens again. Open Views are unaffected. `Copies#open` restores them.

**One route per process.** Both routes name their libraries alike. Loaded second, the other route's libraries bind to the first route's graph module, and the identity they ask for is not the one loaded. Its copies and its Views are refused with status 5, and the refusal closes the first route's copies until it opens again.

Loading the package leaves Ruby's safety net in place: a Ruby stack overflow is still a `SystemStackError`, and a Ruby signal handler still runs.

## Unloading

The gem never closes a library handle. The Lean runtime keeps a thread, and unmapping its code while the process lives can end the process with signal 11, as the [PHP findings](../php/README.md#unloading-at-process-exit) show. Fiddle does not close a handle unless asked. [`unload.rb`](test/unload.rb) does the same work in two ways, 300 runs each per route, one run of each in turn:

| Script | ordinary | reviewed |
| --- | ---: | ---: |
| The gem as it is | 0 | 0 |
| The control, which closes both handles before it ends | 63 | 49 |

Both scripts destroy their session with status 0 first. The counts for the control are chance and change with machine load. They are in the [Ruby build record](evidence/ordinary-ruby.json), which a replay does not compare.

## Caveats

- Linux x86-64 only, because of the token convention above.
- The gem binds an installed package by its path and carries no native files itself. A published gem would have to ship or locate them.
- Ruby 3.1.2 with Fiddle 1.1.0 and Ruby 3.3.12 with Fiddle 1.1.2 were tried. Both ship Fiddle. The gemspec declares no dependency on it.
- The collection checks show that dropped Views are closed after the collector finds them. Ruby does not promise when that is.
- A Ractor was refused while loading the client. Calling the package from a Ractor that had loaded it was not tried.

## Installed archive replay

The combined ZIP includes one version of the gem built with Ruby 3.3.12 and another built with 3.1.2. The first is the primary experiment. The older interpreter provides a compatibility comparison. The gem source is identical across routes. The installed SDK selects the route.

A replay builds the gem again for each route, removes the staged source directory, and compares the archive with the one in the ZIP before installing it. The verifier requires records for both routes and checks the Ruby-specific archive digests. RubyGems runs on the host. To use the private glibc 2.39 loader for the clients, set `RUBY_GLIBC` to a directory matching [the loader digests](../python/glibc239.json). The ZIP omits the interpreters and glibc. Runs on the glibc 2.36 host are diagnostic. The release guide requires Ruby 3.3 and glibc 2.38 or newer.

In the [archive replays](evidence/archive-replays.json) both clients matched the recorded suites on glibc 2.39. All 60 runs that kept the libraries loaded exited normally. The unloading control ended 23 of 60 runs with a signal.

## Replay

`bash run.sh check` verifies the recorded evidence with Node alone. `bash run.sh replay` installs both SDKs from their archives through the native control, builds and installs the gem offline, runs every caller again, and requires the same records. The two Ruby versions must agree when both are selected.

A replay reads `ARCHIVES` (the directory that holds `ordinary1`, `reviewed1`, and `runtime.tgz`, default `../native/packages`), `RUBY_PACKAGES` (defaults to `packages` if present), `RUBY`, `RUBY_OTHER` (an optional second Ruby that must observe the same), `UNLOAD_RUNS` (default 100), `NODE`, and `WORK`. The two installed SDKs need 510 MB while it runs. The record was made with:

```
RUBY=/app/.toolchains/ruby33/bin/ruby RUBY_OTHER=/usr/bin/ruby UNLOAD_RUNS=300 bash run.sh replay
```

Child processes run with core dumps disabled. No binary is stored here.

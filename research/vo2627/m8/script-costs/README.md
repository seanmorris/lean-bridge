# What the Ruby and Perl callers cost

**VO #2651 · 30 December 2026 · Linux x86-64**

The installed Ruby gem and the installed Perl distribution ran the workload of the [CPython study](../python/times.md) on both authoring routes: a tree of 128 leaves, with three ways to read one leaf and three ways to read them all. Ruby 3.3.12 and 3.1.2 used the gem. Perl 5.36.3 and 5.38.2, each with and without threads, used the XS distribution. 108 fresh processes timed the workload and 36 more measured memory, failures, and cleanup. Every timed case checked its answer.

The tables are in [`times.md`](times.md). What they show:

- **To read one leaf, read a child of an open root.** It was fastest in all 108 processes: 34 to 41 microseconds in Ruby and 25 to 38 in Perl. A copy of the tree took 0.8 to 1.6 milliseconds.
- **To read all 128 leaves, take one snapshot.** It was fastest in all 36 Ruby processes, at 0.36 to 0.46 milliseconds. In Perl it won 65 of 72 and a copy won 7, because turning 128 numbers into `Math::BigInt` objects dominates both: 0.79 to 1.16 milliseconds against 0.90 to 1.38. Reading the children one by one was slowest everywhere.
- **Anonymous memory growth slowed over four measured intervals.** After 100 rounds, the next 1,000 added at most 180 kB, and the fourth thousand added at most 4 kB.
- **A wide tree leaves memory with the process.** After everything was closed, a Ruby process that had held 65,535 leaves kept 86 to 112 MiB, and a Perl process that had held 17,335 kept 81 to 87. The interpreters alone keep 40 to 61 MiB after the same tree. The package's own counters were zero, and a second pass used the same memory again.
- **Perl stops at 17,335 leaves.** The package copies a tree of 65,535, and so does the gem. The Perl adapter refuses the 17,336th leaf.
- **All six failures recover.** After each one the package held what it held before, the next read worked, and the six cases cost what they cost before.

The machine is shared and the processes ran at low priority on two CPUs, so read the times as ranges. An earlier complete run gave medians up to twice as large for identical code.

## The workload

[`timing.rb`](timing.rb) and [`timing.pl`](timing.pl) follow `../python/timing.py` case for case. The tree has 128 leaves numbered 1 to 128.

| Case | What it does | Answer |
| --- | --- | ---: |
| `one_copy` | copies the tree and reads leaf 64 of the copy | 64 |
| `one_fresh` | roots the tree, reads child 64, closes both | 64 |
| `one_existing` | reads child 64 of a root that is already open | 64 |
| `scan_copy` | copies the tree and adds up the copy | 8,256 |
| `scan_snapshot` | takes one snapshot of the open root and adds it up | 8,256 |
| `scan_children` | reads all 128 children of the open root in turn | 8,256 |

A process runs twelve rounds of the six cases and scores the last nine. The order of the cases rotates by one each round and starts at the process's index. After each case the script requires the answer, one owner, one slot, and no live copy allocation. At the end it requires no owner, and every process reported 1,572 snapshots, as the CPython processes did. Nine processes ran for each interpreter and route, alternating which library comes first: the gem loads them in the order asked, and the Perl distribution was built once for each link order.

The session costs are measured the same way in every host, with one difference in what loading means:

| Cost | Ruby | Perl |
| --- | --- | --- |
| Load | `require "vo_graph"`, read the four headers, load both libraries, open the copies | `require LeanBridge::Probe` |
| Open session | `Views.new` | `Session->new` |
| First copy | the first `tree` copy, compared with the input | the same |
| Create root | the first root of the tree | the same |
| Close session | `destroy` after the root is closed | `close` after the root is closed |

Loading took 18 to 25 milliseconds in Ruby and 29 to 46 in Perl. CPython's import took 583 to 597, because it also verifies the libraries.

## Beside CPython

Group medians in microseconds. The CPython column is from `../python/times.md`, measured on another day.

| Read | Way | Ruby gem | Perl distribution | CPython wheel |
| --- | --- | ---: | ---: | ---: |
| One leaf | Child on existing root | 34 to 41 | 25 to 38 | 30 to 36 |
| One leaf | Fresh root | 781 to 1,012 | 231 to 370 | 863 to 1,058 |
| One leaf | Copy | 1,109 to 1,552 | 811 to 1,112 | 1,284 to 1,706 |
| All 128 | One snapshot | 355 to 465 | 787 to 1,157 | 446 to 542 |
| All 128 | Copy | 1,092 to 1,424 | 904 to 1,375 | 1,265 to 1,597 |
| All 128 | Children one by one | 4,529 to 5,606 | 2,503 to 3,659 | 2,968 to 3,853 |

The three hosts agree on the order for one leaf. For all 128 leaves the snapshot's lead is narrow in Perl. The gem is pure Ruby over Fiddle and pays most for the 128 separate child reads.

## Memory

[`lifecycle.rb`](lifecycle.rb) and [`lifecycle.pl`](lifecycle.pl) read `VmRSS`, `VmHWM`, `RssAnon`, and `RssFile` from `/proc/self/status` at eleven stages. The Ruby script runs `GC.start` before each reading. Three processes ran for each interpreter and route. At every stage the scripts also require what the package must hold: no owner before the first root, one owner and one slot while it is open, two while the wide tree is open too, and none after closing.

- **Loading** adds about 21 MiB of resident memory in Ruby and 27 to 31 in Perl. 16 to 17 MiB of that are file-backed library pages, which other processes can share. The rest is anonymous memory: 5 MiB in Ruby and 12 to 14 in Perl.
- **One open root** of 128 leaves adds 0.2 to 0.4 MiB.
- **Rounds.** After 100 rounds of the six cases, the anonymous memory was read, and read again after each further thousand. The first thousand added 0 to 180 kB in Ruby and 0 to 8 kB in Perl. One process for each interpreter went on to 4,000 rounds: its last thousand added nothing in Ruby and at most 4 kB in Perl. Ruby 3.3.12 adds 176 to 180 kB in every process early on and then stops.
- **The widest tree.** Each process copied, rooted, and snapshotted its widest tree twice. The resident memory rose to 86 to 119 MiB in Ruby and 79 to 87 in Perl. After the tree, the root, and the session were closed, it stayed at 86 to 112 and 81 to 87.

That memory is not held by the package: no owner, no slot, and no copy allocation was left. [`control.rb`](control.rb) and [`control.pl`](control.pl) show what the interpreter does alone. Without any package they build the same tree, copy it twice, and drop it, twice over. Ruby then kept 42 MiB on 3.3.12 and 61 on 3.1.2, and Perl kept 40 to 43. The rest stays with the allocator of the process. The second pass used it again: the resident memory with the wide tree open rose by 8 to 14 percent in Ruby and by less than 3 percent in Perl from the first pass to the second.

So a long-lived process should expect its high-water mark to stay. It should not expect that mark to rise with each use.

## The widest tree

The package accepts a tree of 65,535 leaves and refuses 65,536 with status 2. The gem adds nothing to that: [`lifecycle.rb`](lifecycle.rb) checks both.

The Perl distribution refuses earlier. [`widest.pl`](widest.pl) searches for the widest tree it both copies and roots: **17,335 leaves**. At 17,336 the call dies with `Perl copied graph storage limit exceeded`. The message comes from the adapter's own account in `Probe.xs`, which charges the storage of each call against 16 MiB. The line was the same on all four Perls and both routes.

With 65,535 leaves the gem took about 0.98 seconds for a copy, 0.66 for a root, and 0.30 for a snapshot. With 17,335 leaves Perl took 0.19, 0.04, and 0.16.

## Failures

Each lifecycle process provokes six failures. After each one it reads leaf 64 from the open root and requires one owner, one slot, and no live copy allocation.

| Failure | Outcome in Ruby and in Perl |
| --- | --- |
| A checked record with a zero count | status 4 |
| A tree one step deeper than the package accepts | status 2 |
| An allocation failing during a copy, at each point in turn | status 3, 129 times, then the copy succeeds |
| An allocation failing for a new root | status 3 |
| A borrowed child used after its owner closed | status 5 |
| An error raised inside a visit block | the same error reaches the caller |

The copy of 128 leaves makes 129 allocations: one for the array and one for each leaf's number. The script fails the first, then the second, and so on, and each failure left nothing live.

The read after a failure took 40 to 65 microseconds in Ruby and 26 to 83 in Perl, as [`times.md`](times.md) lists by case. The six cases were timed nine times before the failures and nine times after. The medians after, divided by the medians before, are 1.01 to 1.07 in Ruby and 0.96 to 1.00 in Perl.

## Caveats

- One machine, shared with other work. Two CPUs at low priority. No measurement here is a benchmark of the interpreters.
- The Perl client ran on the host's glibc 2.36. The Perl evidence in `../perl` used glibc 2.39.
- Resident memory counts library pages that other processes share. The anonymous part is the fairer measure of growth, and the growth table uses it.
- The control scripts imitate the values the clients return with a deep copy made by the interpreter. They show the interpreter's own habit, not an exact share.
- The timings are of the clients as installed. The gem converts values in Ruby and the distribution in C, so the two columns compare two bindings as much as two languages.

## Replay

`bash run.sh check` verifies the recorded samples, the counters, and the tables with Python alone.

`bash run.sh measure` installs each verified SDK in turn from the shared archives, installs the gem offline for each Ruby, builds the recorded Perl distribution for each Perl and link order, measures again, checks the new records, and prints their tables. Times differ from run to run, so the check is for the same workloads, answers, counters, and refusals. The recorded measurements took about 16 minutes. One full replay through this command took 1,033 seconds and passed that check. In it a child of an open root again read one leaf fastest in all 108 processes, and one snapshot read all 128 fastest in all 36 Ruby processes and in 68 of 72 Perl processes. Both used:

```
RUBIES="/app/.toolchains/ruby33/bin/ruby /usr/bin/ruby" bash run.sh measure
```

It reads `ARCHIVES` (default `/app/build/vo2645/archives`), `PERL_ROOT` (default `/app/.toolchains/perl`), `PERL_PACKAGES` (default `/app/build/vo2644-perl/pack5`, the distribution `../perl` recorded), and `WORK`. One installed SDK at a time needs 260 MB. The verifier refused 34 of 34 changed records.

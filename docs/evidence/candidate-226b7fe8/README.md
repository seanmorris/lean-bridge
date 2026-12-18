# PR #11 exact-archive ledger: `226b7fe8`

The [primitive and collection map](primitive-collection-map.md) links 4,760 required cells to their tests and package identities. It distinguishes accepted receipts from candidate work still to run.

The [C/C++ callback SDK replay](native-callback-sdk-moves.md) identifies a packaging failure shared by 260 open deployment positions. The [Perl callback replay](perl-option-fin-boundaries.md) identifies a different issue: an invalid reply turns into a successful enclosing call.

The ledger records installed behavior for **6,522 of 6,732 cases**. Of the 210 without an installed receipt, 176 need consumer evidence; the other 34 are proof-valued results the compiler refuses to export. The [deployment audit](../../../scripts/candidate-release-gaps.mjs) also records ten failures when C, C++ and WIT applications move and run with their default settings.

Run `npm run --silent candidate:gate` for the full matrix preflight. It emits JSON and exits **2** when evidence blocks acceptance; invalid inputs or a failed evidence check exit **1**. The read-only `candidate:gaps` reports still exit **0** when they generate successfully. The gate accepts neither a profile filter nor a substitute candidate. It does not build, publish, or merge.

The gate lists **1,164 distinct unresolved cases**: 176 missing consumer receipts, 34 compiler refusals requiring a disposition, and 954 cases whose callers have run but lack qualifying default-relocation evidence. That last number counts type positions, not failed launches. The ten failed hosted launches, local Watch observations, and [inventory discrepancies](inventory-diagnosis.md) are reported separately. A [local CMake install test](systems-host-null.md#what-happens-after-cmake---install) also found four cases that first fail at the original install prefix and six that first fail after moving it. For [Shop and Telemetry](native-oracle-deployment.md), eight installed CMake callers failed before relocation and all sixteen installed CMake and pkg-config callers failed after relocation. These launches do not add to the case count. A passing matrix preflight would not by itself authorize publication.

The [C and C++ synchronous iterator test](native-dials-deployment.md) explains four of the missing consumer receipts. All eight builds reproduced their route’s archive. Both languages ran the original iterator checks before moving the SDK, but neither moved application could find the shipped library. The CMake-installed applications also failed at the original prefix, despite passing in the build tree.

**A WIT callback can release its own application handle during a call.** After a typed failure, the caller retried the same registration. During that invocation the callback released the caller’s last handle, called Lean to change the input box from 37 to 73, and returned either that box or its unchanged peer. Both original, relocated packages preserved the two captures until the invocation finished. This is release of an application-owned handle, not an API for revoking the native callback. The [receipt](wit-callback-deployment.json) covers the direct callback parameter on both routes. To repeat it, run `node scripts/replay-candidate-wit-callback.mjs ORIGINAL_WORKSHOP_UPLOAD.zip NEW_REPORT.json` with the [original Workshop upload](https://github.com/seanmorris/lean-bridge/actions/runs/48485748511).

**Four WIT result positions now have qualifying deployment evidence.** The [Meters guest](wit-closure-deployment.json) invoked a returned Lean closure after releasing its input handles, observed the declared error after closing it, and kept another closure alive. The [Workshop guest](wit-uint64-deployment.json) preserved both words of a `UInt64` counter and rejected a same-width signed import. Both ran on the original, relocated ordinary-source and reviewed-IR packages. These witnesses cover results only. [Details and replay commands](wit-returned-values.md).

**WIT unsigned 32-bit arguments and results.** After moving each Workshop installation, the public `update` call preserved zero, the high bit alone, and all 32 bits set. A subsequent read recovered the value after a host error. The launcher rejected signed argument and result declarations separately, even though both use the same 32-bit storage. A caller expecting the wrong value also failed. The [receipt](wit-uint32-deployment.json) covers four positions: the direct parameter and result on both authoring routes. To repeat it, run `node scripts/replay-candidate-wit-u32.mjs ORIGINAL_WORKSHOP_UPLOAD.zip NEW_REPORT.json` with the [original upload](https://github.com/seanmorris/lean-bridge/actions/runs/48485748511/job/148944067951) and wasm-tools 1.245.1.

The [historical citation audit](inventory-diagnosis.md#can-we-point-each-record-at-its-producer-commit) found that none of the 318 affected records can be repaired simply by pointing its whole file list at the producer commit. It separates the historical references from the cases that still need current consumer evidence.

A [Linux package-layout experiment](systems-layout-experiment.md) found a repair for consumers installed in `prefix/bin`: all 16 callers loaded the moved SDK, even when the old prefix was repopulated. A separate [synchronous WIT iterator check](wit-dials-deployment.md) found the same loader defect in four independently built Dials packages. The proposed metadata repair passed all four cursor scenarios after moving; the frozen archives still fail.

**WIT task and stream delivery.** On both authoring routes, the shipped Workshop launcher distinguishes a rejected factory call from a future that settles with a typed error. A stream yields an owned value and then ends; a second stream delivers a typed error carrying the original box. Cancelling a parked read closes its Lean cursor once, before the producer is unblocked. The caller's buffer remains unchanged after unblocking. Omitting cancellation fails with `cannot remove busy stream`.

The [receipt](wit-delivery.json) records local consumer executions against the unmodified packages from [the hosted producer](https://github.com/seanmorris/lean-bridge/actions/runs/48485748511/job/148944067951). To repeat them, run `node scripts/replay-candidate-wit-delivery.mjs ORIGINAL_UPLOAD.zip NEW_REPORT.json` with the pinned `wasm-tools` on PATH. This covers the canonical task, async-iterator, and cancellation signatures. It does not qualify synchronous iteration or the pollable pkg-config route.

**WIT immediate effects.** A downstream caller updates a box, reads it through Lean, and recovers on the same box after a failed read. It distinguishes the IO error `meter disconnected`, the guest's typed member error, the EIO string `host read failed`, and an EIO error carrying the original box. An unexpected provider trap terminates the application instead of returning one of those errors. The [receipt](wit-immediate.json) covers six signature positions: IO, EIO, and declared errors on both authoring routes.

The [hosted producer](https://github.com/seanmorris/lean-bridge/actions/runs/48485748511/job/148944067951) built the archives; the new clients ran locally through their shipped launchers after relocation, without Lean or loader overrides. To reproduce, run `node scripts/replay-candidate-wit-immediate.mjs /path/to/original-wit-exchange.zip /path/to/new-report.json` with wasm-tools 1.245.1 and original upload `16373246056`. The replay verifies the upload and both package receipts before running the clients.

**WIT callback object identity.** Two boxes can hold the same value and still be different objects. A [hosted consumer](https://github.com/seanmorris/lean-bridge/actions/runs/48485748511/job/148944067951) distinguished callbacks returning their input from callbacks returning the other box. Both providers first returned a typed error, then succeeded on the same registration. An [independent replay](wit-exchange.json) reconstructed the two original uploaded archives byte for byte and repeated all twelve executions on a second host. This covers the ordinary and reviewed host-object parameters, results, callback parameters and callback results. [Caller and reproduction instructions](wit-exchange-local.md).

**WIT guest-owned record fields.** Workshop swaps two meter objects in a record. The application checked distinct meters, two references to the same meter, and a meter kept after the record was released. The [Ubuntu job](https://github.com/seanmorris/lean-bridge/actions/runs/48480763100/job/148927493693) built the ordinary package, the reviewed package, and the Gauge companion twice. An [independent replay](wit-meters.json) reconstructed the three uploaded archives byte-for-byte, installed them on Debian, moved the installation, and repeated all six calls using the packaged launchers. Each author route passed alone and with Gauge in either package order. This covers the two record-field cases; the separate pkg-config and CMake failures remain open.

**PHP-Wasm direct resource callbacks.** A PHP callback borrowed a ticket and returned a different one. The [hosted producer](https://github.com/seanmorris/lean-bridge/actions/runs/48475040877/job/148908418723) built both author routes twice. The [independent replay](zend-ticket-replay.md) regenerated all twelve archives byte for byte and matched all 64 installed observations in Node and Chromium. This covers the callback parameter and result in each author route.

**PHP objects in record fields.** The PHP caller passed two meter objects to Lean and received the same objects back in swapped fields. It distinguished two references to the same meter from two distinct meters, rejected an invalid field, and made a valid call afterward. The [hosted job](https://github.com/seanmorris/lean-bridge/actions/runs/48460942014/job/148860865349) built both the ordinary Lean project and the independently reviewed interface twice. The [independent replay](zend-gauge.json) reproduced all 18 package archives and repeated the 16 installed calls in Node and Chromium, with both the embedded and Composer loaders. This covers the two host-object field positions; it does not cover resource callbacks.

**PHP-Wasm recursive fields.** A PHP caller passed an empty tree and a twelve-level tree through `Recursive.envelope`. It checked that the returned nodes were copies, rejected a field of the wrong type, then made a valid call. The application requested only the component: npm installed the shared runtime and PHP interpreter, and Composer installed its arithmetic dependency. The [hosted job](https://github.com/seanmorris/lean-bridge/actions/runs/48467619020/job/148883545524) built each author route twice. The [independent replay](zend-envelope.json) regenerated all twelve uploaded archives byte-for-byte and repeated the 64 calls in Node and Chromium. The [ordinary-source](zend-envelope-install-ordinary-source.json) and [reviewed-IR](zend-envelope-install-reviewed-ir.json) reports record the loader, loading mode, and PHP strictness of each call. This credits the two `Envelope.tree` field positions.

**PHP-Wasm synchronous iterators.** An application requesting just the component obtained the runtime and interpreter automatically. All 64 relocated Node and Chromium configurations passed. The npm component nevertheless changed between clean builds on both author routes: its extension embeds a temporary header path. The [named-install check](zend-pulls-local.md#check-a-proposed-repair) tests a proposed repair without rebuilding or modifying the archives. Both signatures remain open.

**PHP-Wasm record fields.** The installed caller passed a `Tile` with digit 4, rejected 5, then accepted another tile on the same closure. It also checked the digit and count on a tile returned by Lean. The [field receipt](zend-tile-field.json) ties those calls to `Tile.digit : Fin 5` in both author routes and to all twelve Node and Chromium configurations on the [independent runner](https://github.com/seanmorris/lean-bridge/actions/runs/48428519319/job/148748524074). To reproduce the [audit](../../../scripts/replay-candidate-zend-tile-field.mjs), supply the frozen checkout, a directory containing uploads 16342339996, 16344905955 and 16347665233 named `<id>.zip`, and a new output path.

**Perl synchronous iterators.** Installed CPAN callers distinguished a unit value from an exhausted cursor, observed factory and step errors, and used a new cursor after a failure. The [producer](https://github.com/seanmorris/lean-bridge/actions/runs/48444268342/job/148803659754) built both author routes twice. The [independent replay](https://github.com/seanmorris/lean-bridge/actions/runs/48446891892/job/148812771634) repeated all 32 installs without Lean across four Perl configurations and both XS installation modes. The [receipt](perl-immediate.json) covers the two iterator signatures. The separate Perl callback-result `Fin` cases remain open: a local arithmetic-only check returned normally where the contract expected a rejection.

**Perl host objects in record fields.** A CPAN caller passed two meter objects through `Gauge.flip` and checked their identity across packages. It also rejected a foreign owner and made a valid call after the failure. The [producer](https://github.com/seanmorris/lean-bridge/actions/runs/48435582984/job/148773395475) built each author route twice. An [independent runner without Lean](https://github.com/seanmorris/lean-bridge/actions/runs/48439067326/job/148785579103) repeated 32 installs across four Perl configurations using prebuilt and locally compiled XS. The [receipt](perl-pair-fields.json) covers one field case per author route.

**PHP-Wasm callback parameters and results.** The [producer](https://github.com/seanmorris/lean-bridge/actions/runs/48424254401/job/148733475777) built ordinary and reviewed packages twice. A [fresh runner](https://github.com/seanmorris/lean-bridge/actions/runs/48428519319/job/148748524074) reinstalled the four uploaded handoffs and ran the original and boundary callers in Node and Chromium. The [Fin](zend-callback-fin.json) and [Subtype](zend-callback-subtype.json) receipts cover both callback positions on each author route. The [independent verification record](zend-callback-reinstall.json) lists the eight cases.

**Perl recursive fields.** The public CPAN caller passed an empty tree and a nested tree through `Recursive.envelope`, rejected a cycle, then made a valid call. The [producer](https://github.com/seanmorris/lean-bridge/actions/runs/48416861157/job/148707229710) built each author route twice. A [fresh runner](https://github.com/seanmorris/lean-bridge/actions/runs/48420526250/job/148720225081) reopened both pairs of archives and repeated the calls before and after relocation, using prebuilt and locally compiled XS on four Perl ABIs. The [receipt](perl-recursive-envelope.json) covers one field on each author route.

**Rust host-object fields.** A Cargo application passes two distinct host objects to `Gauge.flip` inside a record. It checks their identities on return and rejects a record from a different owner at compile time. The [producer](https://github.com/seanmorris/lean-bridge/actions/runs/48412390619/job/148691215833) built the ordinary and reviewed packages twice. An [independent installation](https://github.com/seanmorris/lean-bridge/actions/runs/48415432625/job/148702108157) checked the original crates, then ran both caller orders after moving the executable alone. The [receipt](rust-pair-fields.json) covers the two Rust field cases.

Native PHP and Ruby callers put two different host objects into a `Station.Panel` and checked their identities after the Lean call. The [producer](https://github.com/seanmorris/lean-bridge/actions/runs/48406038811/job/148668442481) built each author route twice. An [independent runner](https://github.com/seanmorris/lean-bridge/actions/runs/48409875172/job/148682223017) reopened the originals, installed the Composer package and Ruby gem, and reran both applications after moving them. The [receipt](station-fields.json) counts four field cases: one per host and author route.

Perl callers exercised five record fields through both ordinary Lean and reviewed IR: a result, tuple, alias, variant and list. The [producer](https://github.com/seanmorris/lean-bridge/actions/runs/48398134981/job/148640114683) built each package twice. An [independent runner](https://github.com/seanmorris/lean-bridge/actions/runs/48406125757/job/148668753659) checked the original CPAN distributions and repeated the calls on four Perl ABIs, using both prebuilt XS and a local XS build. The [ten-case receipt](perl-packet-fields.json) covers copied values, invalid inputs and a valid call after failure. Install modes and ABIs do not multiply the case count.

The installed NuGet and native Composer packages accepted an empty tree and a 12-level tree in `Envelope.tree`, rejected a cyclic input, and accepted a valid call immediately afterward. The [producer](https://github.com/seanmorris/lean-bridge/actions/runs/48395529271/job/148630762218) built both author routes twice. An [independent runner](https://github.com/seanmorris/lean-bridge/actions/runs/48400590648/job/148648887092) opened both original handoffs and reinstalled the second without Lean. The [receipt](recursive-envelope.json) covers the recursive field on those two hosts only.

**Direct Subtype inputs.** A downstream caller passes a natural number to `StructuralSubtypes.scalar`, whose Lean parameter must be positive. The installed .NET, Ruby, Rust, native PHP and Perl packages returned `2^130 + 7` unchanged, rejected zero through the checked constructor, and accepted one immediately afterward. Both ordinary Lean and reviewed-IR packages passed after relocation. These are ten parameter cases; the result and callback positions do not get credit from this test.

The [four-host producer](https://github.com/seanmorris/lean-bridge/actions/runs/48383912466/job/148589052425) built each author route twice. A [fresh runner](https://github.com/seanmorris/lean-bridge/actions/runs/48389529064/job/148609178403) reopened the NuGet, gem, crate and Composer archives and reran the public clients without Lean. The [native receipt](native-direct-subtype.json) records both builds, the fresh installations and the original and relocated outputs. The [CPAN producer](https://github.com/seanmorris/lean-bridge/actions/runs/48385662783/job/148595323639) and [independent CPAN replay](https://github.com/seanmorris/lean-bridge/actions/runs/48389530432/job/148609182919) tested both component and runtime on threaded and unthreaded Perl 5.36.3 and 5.38.2, using both prebuilt XS and XS-only compilation. The [Perl receipt](perl-direct-subtype.json) records every combination.

The [NuGet iterator run](https://github.com/seanmorris/lean-bridge/actions/runs/48376742217/job/148563413232) built each author route twice. The C# callers distinguished an empty iterator from two unit values, recovered from typed errors, and checked that live cursors closed on process exit. An [independent runner](https://github.com/seanmorris/lean-bridge/actions/runs/48379587038/job/148573614455) authenticated the original assemblies and native libraries, restored each package offline, then removed the feed and project before running both callers with only the .NET runtime. The [receipt](clr-immediate.json) covers two synchronous iterator signatures.

The [Maven recursive-field run](https://github.com/seanmorris/lean-bridge/actions/runs/48374363501/job/148554965193) built both author routes twice. Java and Kotlin callers put a tree inside an envelope, checked that the returned tree was an independent copy, rejected a cycle, and successfully called the package again. A [fresh runner](https://github.com/seanmorris/lean-bridge/actions/runs/48376075565/job/148561031406) authenticated the original JARs and POMs and repeated both callers offline. The [receipt](jvm-recursive-field.json) covers four record-field cases.

The [Maven iterator run](https://github.com/seanmorris/lean-bridge/actions/runs/48369584487/job/148537809517) built both author routes twice. Separate Java and Kotlin callers read items, caught typed pull errors, and verified that shutting down with an open cursor closed it. A [fresh runner](https://github.com/seanmorris/lean-bridge/actions/runs/48370794352/job/148542167122) authenticated all four builds and ran both callers against offline Maven installations without Lean. The [receipt](jvm-immediate.json) covers four synchronous iterator signatures. A tree passed inside a record field is a separate case.

The [native PHP iterator run](https://github.com/seanmorris/lean-bridge/actions/runs/48364745409/job/148520567943) ran a Composer application that stops with a live cursor. Its close handler wrote the expected marker on process exit. A second caller distinguished an empty iterator from two yielded null values and recovered after a typed pull error. A [fresh PHP runner](https://github.com/seanmorris/lean-bridge/actions/runs/48365674587/job/148523851324) checked all four original ZIPs and reproduced both author routes. The [receipt](php-immediate.json) covers the two native PHP iterator signatures.

The [Rust iterator run](https://github.com/seanmorris/lean-bridge/actions/runs/48363231608/job/148515165194) built both author routes twice. Each application declared only `dials`; Cargo resolved the shared runtime. The installed callers distinguished an empty iterator from one yielding two unit values, distinguished open errors from pull errors, and checked cleanup and recovery. A [fresh Cargo runner](https://github.com/seanmorris/lean-bridge/actions/runs/48364272743/job/148518879602) reinstalled both component crates without Lean. The [receipt](rust-immediate.json) adds one synchronous iterator signature per author route.

The [Ruby iterator run](https://github.com/seanmorris/lean-bridge/actions/runs/48358388342/job/148497812847) covers a synchronous iterator on both author routes. The caller distinguished an empty sequence from one that yielded two `Unit` values. It also distinguished a failure to open a cursor from a failure on a later pull, then opened a new cursor successfully. An [independent runner](https://github.com/seanmorris/lean-bridge/actions/runs/48359374591/job/148501354596) inspected all four gems, reinstalled each distinct gem with RubyGems, moved the installation, and repeated both callers without Lean. The [receipt](ruby-immediate.json) counts two signatures.

The [PHP-Wasm Subtype run](https://github.com/seanmorris/lean-bridge/actions/runs/48353212357/job/148479162847) adds four cases. On both author routes, an installed PHP caller passed values to a checked constructor and read Lean's result as its underlying value. It also passed a result larger than 96 bits back to Lean without losing precision. An [independent replay](https://github.com/seanmorris/lean-bridge/actions/runs/48356179360/job/148489919433) checked all four builds and the Node and Chromium observations against the original archives. The [receipt](zend-subtype.json) covers direct parameters and results, not callbacks.

The [managed callback run](https://github.com/seanmorris/lean-bridge/actions/runs/48348670530/job/148462781233) adds [eight cases](managed-option-fin.json). C#, Java, Kotlin and native PHP applications returned optional bounded numbers to Lean on both author routes. A reply outside the bound stopped the continuation; a subsequent valid call succeeded. The [independent replay](https://github.com/seanmorris/lean-bridge/actions/runs/48351993799/job/148474784840) checked both builds of the Maven, NuGet and Composer packages. The [earlier receipt](managed-callback-fin.json) covers the opposite direction, where Lean supplies the closure.

The [owned-field run](https://github.com/seanmorris/lean-bridge/actions/runs/48341166603/job/148435700315) adds [ten cases](portable-owned-fields.json). Python, Ruby and Rust callers checked the identity of the ticket in `Claim.holder`. Ruby and Rust also checked the positive weight in `Grant.weight`; Python already had coverage for that field. The [independent replay](https://github.com/seanmorris/lean-bridge/actions/runs/48349529923/job/148465899213) examined both builds of the wheel, gem and crate on each author route.

The [recursive field run](https://github.com/seanmorris/lean-bridge/actions/runs/48338110099/job/148424672115) adds six cases. Python, Ruby, and Rust callers passed a tree inside a record, changed the input after the call, and checked that the returned tree still had its own contents. They also exercised an empty branch, a twelve-level tree, rejection, and recovery. The [independent replay](https://github.com/seanmorris/lean-bridge/actions/runs/48340886430/job/148434678045) checked the native adapter layout and public interfaces in all four wheel, gem, and crate sets. The [receipt](portable-recursive-field.json) covers only `Envelope.tree` on the two author routes.

The [CPython Rack run](https://github.com/seanmorris/lean-bridge/actions/runs/48335329159/job/148414678503) adds two host-object field cases. A Python caller passed two distinct objects through a Lean record, recovered from invalid inputs and exceptions, and checked object identity after relocation. Both author routes ran twice on Python 3.11 and 3.12. An [independent replay](https://github.com/seanmorris/lean-bridge/actions/runs/48337063985/job/148420940318) checked the original wheel contents, dependency resolution, and caller reports before producing the [compact receipt](python-host-fields.json).

The [Perl Tariff run](https://github.com/seanmorris/lean-bridge/actions/runs/48329192092/job/148392605689) adds 20 cases. A Perl caller stored a callable in a record, invoked a closure from Lean, forwarded a Perl callback, and exchanged distinct Ticket objects. Four applications ran before and after relocation on four Perl ABIs, with both prebuilt XS and the XS-only fallback. The [receipt](perl-tariff.json) covers 32 installations across two builds of each author route. To reproduce the check, run `node scripts/replay-candidate-perl-tariff.mjs <frozen-checkout> <new-receipt.json>`.

The [PHP-Wasm worker job](https://github.com/seanmorris/lean-bridge/actions/runs/48324889526/job/148377163382) adds [20 cases](zend-workers.json). Installing Workshop and Sidekick by name brought in their shared runtime without listing it as an application dependency. The same installed app ran before and after a move in Node (embedded and Composer-loaded PHP) and Chromium. The callers checked that a callback received and returned the original PHP objects, that errors preserved their payloads, and that closing one binding left the other usable. Replay the six original handoffs and their observations with `node scripts/replay-candidate-zend-workers.mjs "$CANDIDATE_CHECKOUT" build/zend-workers-replay.json`. This receipt covers the threaded worker, not a standalone synchronous iterator or a record field.

The [CPAN worker job](https://github.com/seanmorris/lean-bridge/actions/runs/48318305631/job/148353640931) adds [20 Perl cases](perl-workers.json). The installed callers returned the object supplied by a callback, distinguished a returned error from a thrown one, and cancelled one component's work without cancelling its peer. They ran before and after a move across all four Perl ABIs, with both prebuilt XS and the XS-only build. Replay the six original package handoffs and 96 installation traces with `node scripts/replay-candidate-perl-workers.mjs "$CANDIDATE_CHECKOUT" build/perl-workers-replay.json`. The verifier checks the one XS digest the installer writes into each component loader; the frozen generic CPAN tracer does not recognize this host-loader change.

The [Python iterator job](https://github.com/seanmorris/lean-bridge/actions/runs/48320261695/job/148360535790) adds [two synchronous iterator signatures](python-immediate.json), one per author route. On CPython 3.11 and 3.12, installing only `lean-counting` from a local wheel directory brought in the matching runtime. Before and after relocation, the original Python callers distinguished a yielded `None` from exhaustion, caught errors during open and pull, and confirmed that a forked child could not close its parent's cursor. Replay both independent builds per ABI with `node scripts/replay-candidate-python-immediate.mjs "$CANDIDATE_CHECKOUT" build/python-immediate-replay.json`.

The [native PHP worker job](https://github.com/seanmorris/lean-bridge/actions/runs/48312941568/job/148334668406) adds twenty cases. One PHP callback received object A and returned B, the second received that same B, and the Amp future returned the original A. The caller also distinguished a returned error value from a thrown typed error, cancelled a task before its late reply, and released the last reference held by a cursor. Both routes passed all 43 checks in PHP 8.3.6 after offline Composer installation and again after relocation. The [receipt](php-workers.json) covers four object positions and six effect or delivery signatures per route; it does not cover a record field, a synchronous iterator, or PHP-Wasm. Replay the five original uploads with `node scripts/replay-candidate-php-workers.mjs "$CANDIDATE_CHECKOUT" build/php-workers-replay.json`.

The [PHP-Wasm variants retry](https://github.com/seanmorris/lean-bridge/actions/runs/48309775409/job/148323541342) adds four [packet-field cases](zend-packet-variants.json). The PHP caller round-tripped a variant in `Packet.current` and a list of variants in `Packet.events`. The two authoring routes each passed 37,701 assertions per execution mode using the installed Node and Chromium clients before and after relocation. Replay with `node scripts/replay-candidate-zend-packets.mjs "$CANDIDATE_CHECKOUT" variants build/zend-packet-variants-replay.json`.

The [CPAN job](https://github.com/seanmorris/lean-bridge/actions/runs/48303958429/job/148303338891) adds ten Perl signatures. The [defaults caller](cpan-defaults.json) distinguished an omitted argument from explicit `undef` and zero. The [dependent caller](cpan-dependent.json) passed and failed a 130-bit value by changing its bound. The [specialization caller](cpan-specializations.json) checked Lean’s chosen instance and that Perl exposes only concrete calls. Each suite ran on threaded and unthreaded Perl 5.36.3 and 5.38.2, with both prebuilt XS and the XS-only fallback, before and after relocation. Replay a suite with `node scripts/replay-candidate-perl-signatures.mjs "$CANDIDATE_CHECKOUT" defaults build/cpan-defaults-replay.json`; substitute `dependent` or `specializations` and use a new output file for each.

The [C# async-iterator receipt](clr-async-iterator.json) covers the primary enumerator on both author routes in the [installed NuGet runs](https://github.com/seanmorris/lean-bridge/actions/runs/48285054632/job/148237378570). Each caller received the original object, caught a typed pull error, and checked that the next pull returned no item. It also stopped an enumeration early and rejected a pull after disposal. The caller ran before and after relocation with either package loaded first. Replay the original packages with `node scripts/replay-candidate-clr-worker-delivery.mjs "$CANDIDATE_CHECKOUT" build/clr-cursors-replay.json --async-iterator`. The peer’s separate IO enumerator and synchronous iteration are not counted.

The [wasm32 PHP alias job](https://github.com/seanmorris/lean-bridge/actions/runs/48306895716/job/148313525601) supplies two [alias-field cases](zend-packet-aliases.json). Its installed PHP clients passed a packet into Lean and checked that its count increased without changing the original. Both author routes were built twice; the applications ran in Node and Chromium using the shipped npm and Composer packages. Replay with `node scripts/replay-candidate-zend-packets.mjs "$CANDIDATE_CHECKOUT" aliases build/zend-packet-aliases-replay.json`. The variant step in this job failed a verifier check and does not count.

The [Java and Kotlin async-iterator receipt](jvm-async-iterators.json) covers four cases from the [installed Maven runs](https://github.com/seanmorris/lean-bridge/actions/runs/48272087269/job/148192240287). Java requested one item at a time and checked exhaustion and typed pull failures. Kotlin collected the same Lean cursor as a Flow, stopped early, and checked that a closed publisher failed. Both applications ran before and after relocation with either package loaded first. Replay the original releases with `node scripts/replay-candidate-jvm-worker-delivery.mjs "$CANDIDATE_CHECKOUT" build/jvm-cursors-replay.json --async-iterator`. This receipt does not cover synchronous iteration.

The [defaults-only PHP-Wasm job](https://github.com/seanmorris/lean-bridge/actions/runs/48301357971/job/148294196127) added two [optional-parameter cases](zend-defaults.json). The installed callers exercised omitted arguments, explicit None and zero, and integers wider than the machine word. The verifier also matched all seven defaults to the shipped compiler records. Replay this suite with `node scripts/replay-candidate-zend-signatures.mjs "$CANDIDATE_CHECKOUT" defaults build/zend-defaults-replay.json`.

The [wasm32 PHP job](https://github.com/seanmorris/lean-bridge/actions/runs/48297100282/job/148279315688) supplies two [dependent-signature cases](zend-dependent.json) and six [finite specialization cases](zend-specializations.json). Each source route produced two independent releases. PHP 8.4.1 ran the original and boundary callers in Node and Chromium, with strict and weak typing and both startup and lazy loading. The defaults step failed a verifier assertion about npm dependency order; it contributes none of these cases. To replay a successful suite against the original uploads, run `node scripts/replay-candidate-zend-signatures.mjs "$CANDIDATE_CHECKOUT" dependent build/zend-dependent-replay.json` with a fresh output path; use `specializations` for the other suite.

The [Python, Ruby and Rust job](https://github.com/seanmorris/lean-bridge/actions/runs/48294163640/job/148269058009) and the [C# job](https://github.com/seanmorris/lean-bridge/actions/runs/48295316004/job/148273055951) add 24 packet field cases across both authoring routes. Moving the wheel, gem or crate preserved the mutable list's copy and the aliased integer's 32-bit rollover; Rust rejected incorrect assignments at the named fields. The [portable receipt](portable-packet-fields.json) includes CPython 3.11 and 3.12. The [NuGet receipt](nuget-packet-fields.json) records C# reading the returned fields on a runtime with no SDK, as well as the compiler diagnostics from the package installation. To replay the original uploads, use new output paths:

```sh
node scripts/replay-candidate-portable-packets.mjs "$CANDIDATE_CHECKOUT" 589f6671038dbcc7f02097a06bbb576dbb33075a 48294163640 148269058009 build/replayed-portable-packets.json
node scripts/replay-candidate-nuget-packet-fields.mjs "$CANDIDATE_CHECKOUT" build/replayed-nuget-packets.json
```

The [Java and Kotlin packet job](https://github.com/seanmorris/lean-bridge/actions/runs/48290197146/job/148255348498) adds 12 field cases. Each language observed an aliased count change from 41 to 42 and read the variant and list fields of a returned packet. Mutating the caller’s list did not change the copy. Kotlin also called its own public API instead of relying solely on Java interop. The [receipt](jvm-packet-fields.json) ties both clean builds on both authoring routes to their original JARs, POMs, compiler checks and relocated runtime-only launches. Replay it with `node scripts/replay-candidate-jvm-packet-fields.mjs "$CANDIDATE_CHECKOUT" build/replayed-jvm-packets.json` using a new output path.

The [native PHP job](https://github.com/seanmorris/lean-bridge/actions/runs/48282814093/job/148229566310) adds ten signatures across three Composer packages. Omitting an argument could return `Some(9)` where explicitly passing `null` returned none. A 130-bit value failed a dependent bound and passed when the caller raised that bound by one. The specialization package used Lean’s selected instance (`37` rather than `0`) and exposed only concrete calls. Strict and weak PHP callers agreed before and after relocation. The [receipt](composer-signatures.json) covers two clean builds per authoring route; it does not cover PHP-Wasm. Replay it with `node scripts/replay-candidate-composer-signatures.mjs "$CANDIDATE_CHECKOUT" build/replayed-composer-signatures.json` using a new output path.

The [C# delivery job](https://github.com/seanmorris/lean-bridge/actions/runs/48285054632/job/148237378570) adds ten cases without rebuilding Lean. It installed the existing NuGet packages and ran the applications on a runtime without an SDK. A callback cancelled its own pending task and returned a different object. C# observed one cancellation, no late result, and release of the callback’s capture while the binding still worked. The same caller checked synchronous IO ordering, typed failures and task recovery. The [receipt](clr-worker-delivery.json) covers both authoring routes and both clean builds. Replay it with `node scripts/replay-candidate-clr-worker-delivery.mjs "$CANDIDATE_CHECKOUT" build/replayed-clr-delivery.json` with a new output path.

The [CLR worker job](https://github.com/seanmorris/lean-bridge/actions/runs/48280921856/job/148222950994) adds eight C# object-identity cases. The installed caller passed one object into a Lean call and returned a different object from a callback. C# checked the references themselves, in both package load orders, after the client was moved and its project and NuGet cache were removed. Two independent builds produced byte-identical ordinary, peer and reviewed packages. The [receipt](clr-workers.json) links the six packages to the original test output. To verify them, run `node scripts/replay-candidate-clr-workers.mjs "$CANDIDATE_CHECKOUT" build/replayed-clr-workers.json` with a new output path.

The [portable optional-parameter job](https://github.com/seanmorris/lean-bridge/actions/runs/48277193990/job/148209944371) adds six Python, Ruby and Rust signatures. Python and Ruby treated an omitted option differently from an explicit empty option, and rejected null where a number was required. Rust offered a zero-argument macro for each default and a typed function for callers supplying a value. The original invalid Rust calls failed at both expected source lines. The [receipt](portable-defaults.json) links the caller results to the shipped wheel, gem and crate from each clean build. Replay it with `node scripts/replay-candidate-portable-dependent.mjs "$CANDIDATE_CHECKOUT" build/replayed-portable-defaults.json --defaults`, using a new output path.

The [managed optional-parameter job](https://github.com/seanmorris/lean-bridge/actions/runs/48275136953/job/148202820480) adds six signatures across Java, Kotlin and C#. For example, omitting the optional argument to `present` returned `some 9`, while passing an explicit empty option returned none. The original and relocated installations agreed on all seven defaults. Each compiler also rejected two distinct invalid null calls. The [receipt](managed-defaults.json) ties those results to the JAR, POM and NuGet package from both builds of each authoring route. Replay the original uploads with `node scripts/replay-candidate-managed-defaults.mjs "$CANDIDATE_CHECKOUT" build/replayed-managed-defaults.json`, using a new output path.

The [portable dependent-bound job](https://github.com/seanmorris/lean-bridge/actions/runs/48273572278/job/148197383189) adds six signatures across Python, Ruby and Rust. The same 130-bit value was rejected when it equaled the bound and accepted when the caller raised the bound by one. The [receipt](portable-dependent.json) ties the relocated callers to all four original wheel, gem and crate sets. It covers CPython 3.11 and 3.12 and the 14 dependencies in the offline Rust installation. Verify the package sets with `node scripts/replay-candidate-portable-dependent.mjs "$CANDIDATE_CHECKOUT" build/replayed-portable-dependent.json`, using a new output path.

The [JVM delivery job](https://github.com/seanmorris/lean-bridge/actions/runs/48272087269/job/148192240287) adds 20 cases without rebuilding Lean. Java and Kotlin applications installed the [existing Maven packages](jvm-workers.json) and ran before and after relocation on a compiler-free runtime. Both observed the order of IO operations, caught a typed error without confusing it with a returned error value, and checked normal task completion, rejection and cancellation. A late callback could not replace the cancelled result. The application observed one terminal notification and the callback no longer held its captured object, even though the binding stayed open. The [receipt](jvm-worker-delivery.json) covers those five signatures on each authoring route; stream cleanup is separate. Verify it with `node scripts/replay-candidate-jvm-worker-delivery.mjs "$CANDIDATE_CHECKOUT" build/replayed-jvm-delivery.json`, using a new output path.

The [managed dependent-bound job](https://github.com/seanmorris/lean-bridge/actions/runs/48268816464/job/148181034597) adds six signatures. Java, Kotlin and C# callers supplied a 130-bit value: the same value failed when it equaled the bound and succeeded when the caller raised the bound by one. Both clean builds on each authoring route produced identical Maven and NuGet archives; the clients still returned the same results after relocation. The [receipt](managed-dependent.json) records each installation. Replay the four original handoffs and the control upload with `node scripts/replay-candidate-managed-dependent.mjs "$CANDIDATE_CHECKOUT" build/replayed-managed-dependent.json`, using a new output path.

The [Java and Kotlin field job](https://github.com/seanmorris/lean-bridge/actions/runs/48267844555/job/148177717955) adds four host-object field cases. Both callers checked that `Gauge.flip` returned the same two objects in opposite fields, and both compilers rejected a record containing the wrong object type. Maven selected the component JAR, its POM and its dependencies offline. The compiled callers then ran from a second location with only those JARs and a Java runtime, after the test removed its original project and repository. The [receipt](jvm-host-fields.json) covers two independent builds on each authoring route. Replay with `node scripts/replay-candidate-jvm-host-fields.mjs build/replayed-jvm-fields.json`.

The [C# field job](https://github.com/seanmorris/lean-bridge/actions/runs/48265693332/job/148170407564) adds two host-object field cases. On both authoring routes, `Gauge.flip` returned the original C# objects in opposite fields. A caller using the wrong object type failed to compile. Four offline NuGet installs took place after removing the author project; each compiled app moved again and ran without an SDK. The [receipt](clr-host-fields.json) ties the deployed assemblies and native libraries to their package bytes. Verify the five original uploads with `node scripts/replay-candidate-clr-host-fields.mjs build/replayed-clr-fields.json`.

The [Perl Fin job](https://github.com/seanmorris/lean-bridge/actions/runs/48264298767/job/148165677273) adds four cases. On both authoring routes the Perl caller exercises a bounded callback argument and the `Tile.digit` field, including out-of-bounds values. Its [receipt](perl-callback-fin.json) covers all 32 installations. A returned closure produced a bounded value in Lean; that does not demonstrate a bounded callback result supplied by Perl. Use the replay command below with `fin` and a new output filename to verify this suite.

The [Perl Subtype job](https://github.com/seanmorris/lean-bridge/actions/runs/48261845236/job/148157415192) adds six cases: a callback argument, a callback result, and the direct result of `callHost`, each on both authoring routes. Two independent builds produced identical CPAN packages for each route. The [receipt](perl-callback-subtype.json) records 32 installs across four Perl configurations, each using either prebuilt binaries or the XS-only fallback. The same Perl caller ran again after relocation without a compiler. This does not establish direct Subtype arguments or record fields. To verify the original uploads against a clean checkout of the frozen candidate:

```sh
node scripts/replay-candidate-perl-checked-callbacks.mjs "$CANDIDATE_CHECKOUT" subtype build/replayed-perl-subtype.json
```

The [C/C++ callback Subtype run](https://github.com/seanmorris/lean-bridge/actions/runs/48256265884/job/148138640041) exercised callback inputs and results in both languages, on both authoring routes. Its [replayed receipt](native-callback-subtype-observed.json) preserves those observations but adds **zero** to the ledger: the relocation helper relinked the callers with a replacement library search path. The [unmodified package comparison](systems-host-null.md#what-the-linker-recorded) shows why this matters. With the default pkg-config metadata, C, C++ and WIT/WASI callers run at the original location but cannot find the shipped library after a move. Earlier receipts for these profiles establish only the behavior they exercised; do not infer default relocation from a passing caller.

The [WIT/WASI callback Subtype run](https://github.com/seanmorris/lean-bridge/actions/runs/48257993567/job/148144389554) passed 26 checks per observed execution and loaded six libraries from the package. The repeat build matched on each authoring route. Its [receipt](wit-callback-subtype-observed.json) records the caller's linker override and adds no default-relocation credit. To verify all five original uploads against an immutable candidate checkout, run `node scripts/replay-candidate-wit-callback-subtype.mjs "$CANDIDATE_CHECKOUT" build/wit-subtype-replay.json` with an unused output filename.

Run `node scripts/candidate-release-gaps.mjs --deployment-audit` from a verifier checkout containing the original receipt commits. The report shows the ten observed default-linker failures separately from the six successful opt-in controls. For each earlier receipt reviewed, it lists the original source revision and lines, and distinguishes callers that were relinked, given a loader environment override, or built only after installation. An unreviewed witness does not count as a successful move. These are not hundreds of separate observed linker failures: many behavior cases share one installed client.

Of the 42 reviewed systems witness groups, four used shipped WIT executables that ran after the original installation moved: [Meters](wit-meters.json), [Workshop callback exchange](wit-exchange.json), [Workshop immediate effects](wit-immediate.json), and [Workshop task and stream delivery](wit-delivery.json). They cover ten object positions, six effect signatures, and six delivery signatures. Of the other 38 groups, 25 replaced linker flags, nine supplied a library search path at runtime, and four linked the caller after installation. After the supplementary checks below, 340 C, 340 C++, and 284 WIT positions still lack a default deployment witness. The [Watch cursor comparison](wit-cursors-local.md) shows why the difference matters: the shipped canonical launcher moved successfully, while the pollable caller failed until it was relinked.

**Workshop scalar arguments and results.** On both authoring routes, the [relocated launcher](wit-scalar-deployment.json) round-tripped scalar `Nat`, signed `Int`, strings and bytes through the public API. The [caller](../../../tests/fixtures/candidate-wit-exchange/scalars.wat.in) checked every returned byte after overwriting its input. Its cases include zero, integers wider than 192 bits, an embedded NUL, Unicode outside the BMP and non-text binary data. It rejected noncanonical magnitudes, negative zero, invalid UTF-8, and mismatched result types; deliberately wrong content and sign expectations also failed. This qualifies 14 additional deployment positions: the parameter and result for `Nat`, `Int` and strings, plus the byte-array result, on each route. The byte-array parameter retains its earlier Meters witness. No fields or callbacks were inferred.

To reproduce, run `node scripts/replay-candidate-wit-scalars.mjs ORIGINAL_UPLOAD.zip NEW_REPORT.json` with wasm-tools 1.245.1 and [Workshop upload 16373246056](https://github.com/seanmorris/lean-bridge/actions/runs/48485748511/job/148944067951). The producer supplied two independently built packages per route. These new callers ran locally, not on GitHub.

**Meters: byte storage and arbitrary-precision fields.** The [installed callers](wit-pair-deployment.json) overwrite their original buffers after constructing a pair. Lean's `flip` still appends the meter byte and increments the original natural number, including a carry past 64 bits and an input with bit 193 set. The caller checks every byte and limb after releasing the returned record. A second Lean function, `duplicateSample`, retains independent byte values when a caller overwrites one returned copy. The launcher rejects signed bytes for the public byte argument or field getter, rejects a trailing zero limb in the constructor, and accepts the same number canonically in a fresh invocation. This qualifies the byte field, natural-number field, and byte parameter on two routes; it does not qualify a top-level natural-number argument or either scalar result.

To [replay the Meters check](../../../scripts/replay-candidate-wit-pair.mjs), set `LEAN_BRIDGE_WASM_TOOLS` to the recorded wasm-tools 1.245.1 executable and pass the original ZIP (artifact 16370162525 from [the Meters job](https://github.com/seanmorris/lean-bridge/actions/runs/48480763100/job/148927493693)) and an absent output filename. The new seven-case caller suite ran locally against each original shipped launcher; the hosted job built the archives, not these new callers.

**Workshop.choose adds four deployment witnesses, not four new behavioral receipts.** On each authoring route the [original hosted client](wit-exchange.json) passes both Boolean values: false returns the declared error 17; true returns the same box. The [independent local replay](wit-choose-deployment.json) runs the original caller and two differently typed applications through each relocated launcher from that exact upload. Both applications are valid Wasm; the launcher rejects one for asking for an integer instead of a Boolean and the other for asking for a signed instead of unsigned error payload. These checks apply only to the Boolean parameter and the ordinary `Except` result, not to a Boolean result, an `Except` parameter, or thrown errors.

To repeat the [deployment check](../../../scripts/replay-candidate-wit-choose.mjs), set `LEAN_BRIDGE_WASM_TOOLS` to the pinned wasm-tools executable and pass the original ZIP (artifact 16373246056 from [the hosted job](https://github.com/seanmorris/lean-bridge/actions/runs/48485748511/job/148944067951)) and an absent output filename. No producer rebuild or hosted run is needed.

The [Java and Kotlin worker job](https://github.com/seanmorris/lean-bridge/actions/runs/48245180656/job/148101765747)
adds 16 host-object cases. Both clients pass objects that compare equal but are not the
same instance, and check identity on both sides of a direct call and a callback. They
run against ordinary and reviewed Maven packages, loading a separately built peer in
both orders. The [receipt](jvm-workers.json) does not count object-valued fields or
delivery signatures. To replay the three original package uploads and their observations:

```sh
node scripts/replay-candidate-jvm-workers.mjs "$CANDIDATE_CHECKOUT" build/jvm-workers-replay.json
```

The [C/C++ and Composer packet checks](installed-record-fields.md#aliases-variants-and-lists-inside-packets) add 14 field cases. The installed programs inspect specific members of the returned packet, including an incremented alias and a list that remains unchanged when the caller mutates its input.

The [Wasmtime](wit-direct-fin.json) and [PHP-Wasm](zend-direct-fin.json) receipts cover the last eight direct non-npm `Fin` parameter and result cases. See [language Fin evidence](language-fin.md) for the hosted jobs and replay commands.

The [CPAN Fin job](https://github.com/seanmorris/lean-bridge/actions/runs/48232110923/job/148058238606) adds four direct Perl argument and return positions. It installed the component and runtime on threaded and unthreaded Perl 5.36.3 and 5.38.2, using both prebuilt XS and the XS-only fallback. Each installation ran the 2,024-check program and an independent boundary client before and after relocation. The [receipt](perl-direct-fin.json) covers all 32 installations across the two clean builds of both author routes. To check the original archives, generated XS, module documentation, installed file inventories and both modules’ install traces, run `node scripts/replay-candidate-perl-direct-fin.mjs 48232110923 148058238606 build/perl-direct-fin-replay.json` with a new output filename.

The [native PHP Fin job](https://github.com/seanmorris/lean-bridge/actions/runs/48231290083/job/148055492044) adds four direct argument and return positions. Each clean build installed the exact Composer archive in PHP 8.3.6. The original 2,028 checks and the separate boundary program passed with weak and strict types, both before and after relocation. The [receipt](php-direct-fin.json) identifies the shipped function declarations, offline Brick Math dependency and four native libraries shared with C. C also ships a GMP projection; PHP uses Brick Math. To check both original uploads, run `node scripts/replay-candidate-php-direct-fin.mjs 48231290083 148055492044 build/php-direct-fin-replay.json` with a new output filename. PHP-Wasm is a separate profile.

The [managed Fin job](https://github.com/seanmorris/lean-bridge/actions/runs/48229426525/job/148049192263) adds 12 direct argument and return positions. Java and Kotlin compiled separate callers against the installed Maven package's Java facade; C# used the installed NuGet package. Each caller ran before and after moving its installation, on both clean builds of each author route. The [replay receipt](managed-direct-fin.json) also records the seven public signatures read directly from the Java and Kotlin class files and the .NET assembly. To reproduce it, use JDK `javap` and the .NET 8 SDK to run `node scripts/replay-candidate-managed-direct-fin.mjs 48229426525 148049192263 build/managed-direct-fin-replay.json` with a new output filename. The verifier reads assembly metadata without loading the packaged code.

The [portable Fin job](https://github.com/seanmorris/lean-bridge/actions/runs/48228000672/job/148044428201) exercised direct function arguments and returns in Python, Ruby and Rust. Each independent build installed the wheel on CPython 3.11 and 3.12, the gem on MRI 3.3, and the crate with Cargo 1.90, then ran the callers again after relocation. The [receipt](portable-direct-fin.json) counts 12 positions; the two Python interpreters qualify the same four Python positions. To verify the original uploads, run `node scripts/replay-candidate-portable-direct-fin.mjs 48228000672 148044428201 build/portable-direct-fin-replay.json` with a new output filename. The replay checks the distributed interfaces, libraries, Cargo dependency closure and both build records without compiling the clients again.

The [C/C++ Fin job](https://github.com/seanmorris/lean-bridge/actions/runs/48226344389/job/148038881912) built, installed and relocated both copies of each release on both authoring routes. The applications rejected every input to `Fin 0`, enforced bounds up to `2^70`, and successfully called the package again after rejection. The [receipt](direct-fin.json) covers eight positions: a direct parameter and result in each language and route. To check the original package contents and caller records, run `node scripts/replay-candidate-direct-fin.mjs 48226344389 148038881912 build/direct-fin-replay.json` with a new output file. The hosted runner executes the compiled clients; the local replay verifies the archives and observations without running a compiler.

The [Rust worker run](https://github.com/seanmorris/lean-bridge/actions/runs/48223698143/job/148030006311) produced the same four Cargo archives twice: ordinary, reviewed and peer components plus their shared runtime. The [downstream application](../../../tests/fixtures/candidate-rust-workers/main.rs) took a `Box` and returned a distinct `Dial` through a callback, exercised typed failure and recovery, and checked task and stream behavior. Each executable ran without source, registry or compiler and then ran again from a different directory. The [receipt](rust-workers.json) adds 18 direct positions. Its local replay checked the package contents and both original build logs; it did not run a local Rust compiler.

To verify the original Rust upload, run `node scripts/replay-candidate-rust-workers.mjs 48223698143 148030006311 build/rust-workers-replay.json` with a new output file. To compile the downstream program again as well, set `LEAN_BRIDGE_RUSTC` and `LEAN_BRIDGE_CARGO` to the Rust 1.90.0 executables, point `CARGO_HOME` at a cache prepared with the candidate's `node scripts/warm-rust-task-deps.mjs`, and add `--compile-client`.

The [Python worker run](https://github.com/seanmorris/lean-bridge/actions/runs/48221544832/job/148022705019) built identical wheels twice on each of CPython 3.11.18 and 3.12.16. An independent [pip consumer](../../../tests/fixtures/candidate-python-workers/public.py) ran against the original wheels on 3.11.16 and 3.12.14, before and after relocation. The [receipt](python-workers.json) adds 18 positions across the two author routes: four direct host-object positions plus typed failures, declared errors, tasks, asynchronous iteration and cancellation. The caller installs the two component packages; pip resolves their runtime dependency. To replay, set `PY311` and `PY312` to absolute interpreter paths and run `node scripts/replay-candidate-python-workers.mjs 48221544832 148022705019 build/python-workers-replay.json` with a new output path.

The [C/C++](owned-native-pair.json) and [Perl](owned-perl-pair.json) comparisons add 52 installed cases. The [first clean build](https://github.com/seanmorris/lean-bridge/actions/runs/48214588770) and the [independent rebuild](https://github.com/seanmorris/lean-bridge/actions/runs/48218417670) produced identical release archives.

The [Ruby worker run](https://github.com/seanmorris/lean-bridge/actions/runs/48210061491/job/147983697436) rebuilt the ordinary, reviewed and peer Linux gems twice, and installed each pair in a fresh, relocated prefix. A separate [Ruby application](../../../tests/fixtures/candidate-ruby-workers/public.rb) called those same gems with no compiler on its path. It checked typed success at both UInt32 boundaries, failure and recovery, distinct callback objects, cancellation and typed cursor failure. The [receipt](ruby-workers.json) covers four host-object positions and six signatures on each authoring route (20 positions). It does not cover a host-object field or a synchronous iterator.

To reproduce, set `LEAN_BRIDGE_RUBY` to the absolute path to MRI 3.3.12 on a compatible x86-64 Linux host. Run `node scripts/replay-candidate-ruby-workers.mjs build/ruby-original-zips build/ruby-worker-replay.json`. The first directory caches the original GitHub ZIPs; use a new filename for the resulting receipt. Allow 400 MiB on the cache volume and 450 MiB on the temporary volume for the relocated installs (add the budgets if they share a volume).

The [.NET receipt](owned-nuget.json) adds 20 positions. The [hosted job](https://github.com/seanmorris/lean-bridge/actions/runs/48206874662/job/147972868342) produced the same four NuGet packages twice and exercised both installations with their C# callers. Independent replay checked the original DLL metadata, including the proof-free constructors and the difference between full and result-only APIs. Reproduce it with `node scripts/replay-candidate-managed-owned-checks.mjs dotnet 48206874662 147972868342 build/owned-nuget-replay.json`.

The [Java and Kotlin receipt](owned-maven.json) adds 20 positions across ordinary Lean source and reviewed binding IR: a resource-valued field, checked records entering and leaving callbacks, and erased proofs on both sides of a callback. The [hosted job](https://github.com/seanmorris/lean-bridge/actions/runs/48206874813/job/147972868632) rebuilt four Maven packages twice. Independent replay checked the JAR and POM contents, bytecode signatures, and Java and Kotlin callers against both installed trials. Reproduce it with `node scripts/replay-candidate-managed-owned-checks.mjs jvm 48206874813 147972868632 build/owned-maven-replay.json`.

## What is left for #1224?

The [Ruby and Rust subtype replay](portable-checked.md) adds four direct export
results from packages already exercised by the installed callback clients.
Both author routes returned an exact positive integer larger than a machine
word, then returned one after a rejected call. No new CI build was required.

The [four-ABI Perl field replay](perl-option-field.json) adds two more cases.
The installed record's `nested` field is an `Option`: the public caller compared
absent values and both present branches before and after relocation. The inner
`Except` and tuple are not themselves record fields.

```sh
node scripts/replay-candidate-perl-callables.mjs --option-field 48101585950 147602034645 "$CANDIDATE_CHECKOUT" build/perl-option-field.json
```

The [installed Ticket-field receipt](npm-ticket-field.json) adds **10 positions**:
JavaScript, TypeScript, a browser page, React and a dedicated worker on both
author routes. The [field job](https://github.com/seanmorris/lean-bridge/actions/runs/48190010093/job/147915047093)
used the [original npm releases](npm-ticket.json). Swapping two Tickets in a
record preserved their identities. Consumers rejected a lookalike and a
released Ticket, then successfully passed a valid record without leaking a
lease. Chromium, Firefox and WebKit ran all three browser callers. No Lean
rebuild was needed. A Lean-owned Ticket is not a host object; that field
requires separate evidence. Replay from the verifier checkout with a fresh
output path:

```sh
node scripts/replay-candidate-ticket-field.mjs "$CANDIDATE_CHECKOUT" build/ticket-field-replay.json
```

The [Workshop async iterator receipt](npm-workshop-cursor.json) adds **10
positions**. The [installed clients](https://github.com/seanmorris/lean-bridge/actions/runs/48193527128/job/147927230525)
observed lazy delivery, exact object identity, independent cursors, automatic
cleanup on a failing pull and recovery. The [immediate iterator](npm-pulls.json)
and [application-owned meter field](npm-gauge.json) add **20 more positions**.
Both passed in the [same downstream job](https://github.com/seanmorris/lean-bridge/actions/runs/48194443562/job/147930403145)
using distinct uploads and separate replays. All five npm profiles now have
candidate evidence for every required installable position; proof-valued return
positions have expected compiler refusals instead. See the [replay instructions](npm-remaining-interfaces.md).

The [Maven and NuGet specialization receipt](managed-specializations.json)
adds **18 signatures**: finite generics, implicit arguments and Lean-selected
instances in Java, Kotlin and C#, through both authoring routes. The
[original job](https://github.com/seanmorris/lean-bridge/actions/runs/48187109215/job/147904979417)
built each route twice, then installed its packages offline. The clients saw
the selected instance return `37`, rejected a negative natural number and
doubled a value wider than 128 bits before and after relocation. The four
unspecialized functions were absent from the public APIs.
To replay the original uploads one at a time from the verifier checkout, use
`node scripts/replay-candidate-native-specializations.mjs "$CANDIDATE_CHECKOUT" 48187109215 147904979417 build/managed-signature-replay.json managed`
with a new output filename.

The [nested alias callback receipt](portable-alias.json) adds **12 positions**:
callback arguments and results in Python, Ruby and Rust, on both author routes.
The [downstream job](https://github.com/seanmorris/lean-bridge/actions/runs/48185556619/job/147899528085)
reinstalled the original wheels, gems and crates offline without rebuilding Lean.
Python and Ruby rejected a bare record where an optional record was required.
Rust rejected both incorrect callers and compiled the corrected caller. The
installed applications passed before and after relocation. To recheck the two
supplemental uploads against the [original package evidence](portable-recursive.json), run
`node scripts/replay-candidate-portable-alias.mjs "$CANDIDATE_CHECKOUT" build/portable-alias-replay.json`
from the verifier checkout, using a new output filename.

The [portable recursive receipt](portable-recursive.json) covers **24 positions**:
a recursive tree as an argument, result, callback argument and callback result
in Python, Ruby and Rust, on both author routes. The [original job](https://github.com/seanmorris/lean-bridge/actions/runs/48183459269/job/147892225748)
built each route twice. After installation and again after relocation, each
caller received a tree containing zero or a natural number larger than 128
bits and returned a different tree. The original clients also checked
rejections and recovery. This receipt does not count a standalone field or
the separate alias checks. To verify both uploads against the immutable author,
run `node scripts/replay-candidate-portable-nested.mjs "$CANDIDATE_CHECKOUT" 48183459269 147892225748 build/recursive-replay.json --recursive` with a new output filename.

The [portable nested-record receipt](portable-nested-records.json) adds **24
cases**: checked records as arguments, results and fields, plus an erased
proof field in each of Python, Ruby and Rust on both author routes. The
[hosted job](https://github.com/seanmorris/lean-bridge/actions/runs/48180142761/job/147880592764)
built separate full and result-only packages. The callers saw `digit` and
`word`, not the proof field `linked`, before and after relocation. The Rust
compiler accepted the full input API and rejected those imports from the
result-only crate. The six `Fin` fields already had evidence.
To replay all four original uploads one at a time, run
`node scripts/replay-candidate-portable-nested.mjs "$CANDIDATE_CHECKOUT" 48180142761 147880592764 build/nested-replay.json`
with a new output filename.

The [Java and Kotlin alias receipt](jvm-nested-alias.json) covers eight callback
parameter and result positions. It reuses the [original Maven installations](jvm-recursive.json):
the JARs expose distinct callbacks for arrays of optional aliases and arrays
of optional plain records. Both clients ran both callbacks, and both compilers
rejected a callback returning plain records instead of optional records.
This does not establish an alias field. To replay the original uploads, run
`node scripts/replay-candidate-jvm-recursive.mjs "$CANDIDATE_CHECKOUT" build/maven-alias-replay.json --nested-alias`
with a new output filename.

The [C# NuGet receipt](nuget-recursive.json) adds 12 cases. On each author route, the
installed assembly passed recursive trees as function inputs, function outputs,
callback inputs and callback outputs. The separate alias and plain-record callbacks
establish two more positions per route. Neither caller tests a recursive record field.
The [NuGet replay](../../../scripts/replay-candidate-dotnet-recursive.mjs) reconstructs
both Lean authors and checks the installed DLL against the package contents, the
relocated C# programs, and ten rejected C# callers. Run it against the immutable
candidate with a new output filename:

```sh
node scripts/replay-candidate-dotnet-recursive.mjs "$CANDIDATE_CHECKOUT" build/nuget-recursive-replay.json
```

It requires both original uploads from the [targeted run](https://github.com/seanmorris/lean-bridge/actions/runs/48241332170).
Use `--preflight` in place of the output path to check just the author inputs.
Preflight does not qualify an installed package.

The [paired C11/GMP and C++20 receipt](native-recursive.json) adds 24 cases: four recursive
and two nested-alias positions per host on each authoring route. The C program passed
10,207 checks and the C++ program passed 14,073. Both ran after moving their deployment.
The [archive replay](../../../scripts/replay-candidate-native-recursive.mjs)
checks each language's shipped header and shared libraries. It also checks the process
that linked both packages: loading C first and loading C++ first must each initialize
the runtime once. To check the [original paired run](https://github.com/seanmorris/lean-bridge/actions/runs/48242569201)
from its original upload:

```sh
node scripts/replay-candidate-native-recursive.mjs "$CANDIDATE_CHECKOUT" build/native-recursive-replay.json
```

For native PHP, the [Composer replay](../../../scripts/replay-candidate-recursive-composer.mjs)
checks both weak and strict programs, the documented Lean author, the four
libraries loaded by PHP, and the installed files before and after the fault checks.
The [first run](https://github.com/seanmorris/lean-bridge/actions/runs/48243678913/job/148096733811)
stopped after the ordinary installed callers ran. Its isolated fault probe reconstructed
a portable header (2,331 bytes); the package manifest identifies the Linux header (2,627 bytes).
The [retry](https://github.com/seanmorris/lean-bridge/actions/runs/48245858334/job/148104035056)
changes one import in that probe's scratch copy. The package, installed callers, and
header checks are unchanged. The partial upload does not count. The retry's [verified
receipt](php-recursive.json) adds 12 cases. Each PHP mode passed 1,130 checks and
389 rejection cases. Both author routes also passed 65,884 host and 619 native
allocation-fault cases. To replay the original upload:

```sh
node scripts/replay-candidate-recursive-composer.mjs "$CANDIDATE_CHECKOUT" build/php-recursive-replay.json
```

The [recursive Wasmtime run](https://github.com/seanmorris/lean-bridge/actions/runs/48247432973/job/148109279843)
adds 12 cases. Its installed C programs ran after the author and handoff directories
were removed. Each values run made 758 callbacks and checked 540 rejections. The
[receipt](wit-recursive.json) identifies the original packages, consumer binaries,
and six shared libraries. To check both trial reports against the original upload:

```sh
node scripts/replay-candidate-wit-recursive.mjs "$CANDIDATE_CHECKOUT" build/wit-recursive-replay.json
```

The [recursive CPAN run](https://github.com/seanmorris/lean-bridge/actions/runs/48248784361/job/148113739043)
retains each installation's runtime and component receipts. Its replay checks the
installed native payload against the archives and distinguishes a prebuilt XS library
from one compiled from the package's generated XS source. The [verified receipt](perl-recursive.json)
covers 32 installations: both modes on threaded and unthreaded Perl 5.36.3 and
5.38.2, on both author routes in both trials. These qualify 12 recursive and nested
alias positions; additional interpreters do not multiply that count. To replay:

```sh
node scripts/replay-candidate-perl-recursive.mjs "$CANDIDATE_CHECKOUT" build/perl-recursive-replay.json
```

The [recursive PHP-Wasm run](https://github.com/seanmorris/lean-bridge/actions/runs/48249962889/job/148117630959)
uses Node and Chromium to exercise the same installed PHP API. Its replay requires
two independent builds of each author route, opens all three archives per build,
regenerates the Zend adapter from the candidate, and matches the browser requests
to the deployed files. The [verified receipt](zend-recursive.json) adds 12 cases;
each of the 16 arrangements per author ran 1,130 checks, including 388 rejections.
Native PHP or Node alone cannot satisfy this check.

```sh
node scripts/replay-candidate-zend-recursive.mjs "$CANDIDATE_CHECKOUT" build/zend-recursive-replay.json
```

Pass `--preflight` instead of the output filename to reconstruct the author trees
and caller without downloading anything. A passing preflight does not count as installed evidence.

The [managed callback-Fin run](https://github.com/seanmorris/lean-bridge/actions/runs/48253051940/job/148127926872) uses the candidate's Java, Kotlin, C# and
native PHP callers. They test bounds on callback arguments, a bounded return
value from a Lean closure, rejection of invalid inputs, and closure disposal.
This is distinct from passing a bounded integer directly to a function. To
check the author trees and the original test wiring without compiling:

```sh
node scripts/run-candidate-managed-callback-fin.mjs "$CANDIDATE_CHECKOUT" --preflight
```

The hosted run builds both author routes twice and retains a complete Maven,
NuGet and Composer package set for each of the four builds. This lane does not
test a bounded reply *produced by* a host callback. After a successful run,
use its numeric run and job IDs to check the four sets in sequence:

```sh
node scripts/replay-candidate-managed-callback-fin.mjs "$CANDIDATE_CHECKOUT" "$RUN_ID" "$JOB_ID" build/managed-callback-fin-replay.json
```

The [companion subtype run](https://github.com/seanmorris/lean-bridge/actions/runs/48253492183/job/148129395101) checks a callback returning a positive natural number
and a Lean closure receiving one. The callers reject zero, then exercise the
valid path again. For the reviewed route the verifier reads the exact submitted
review from the candidate's Git tree and checks its digest against the
[previously verified callback review](portable-checked.md). The ordinary build's
compiler output is compared with that review; it never becomes the review.
To inspect both author trees without running the builds, append `subtype` to
the managed callback preflight command above. The replay also takes `subtype`
as its last argument; it rejects a Fin run even though it uses the same workflow file.

The [portable specialization receipt](portable-specializations.json) adds **18 signature cases**:
generic functions, implicit arguments and instance selection in Python, Ruby and Rust,
from both ordinary Lean source and a separately supplied binding. The [original job](https://github.com/seanmorris/lean-bridge/actions/runs/48178908106/job/147876255207)
built each route twice. After offline install and again after relocation, the callers
observed the selected UInt32 instance return `37` and doubled a natural number wider
than 128 bits. Rust also rejected all four uninstantiated names between successful
compiles of the concrete API. To independently recheck both original uploads, run
`node scripts/replay-candidate-native-specializations.mjs "$CANDIDATE_CHECKOUT" 48178908106 147876255207 build/portable-signature-replay.json portable`
from the verifier checkout, using a clean checkout of the named candidate and a new output path.

The [scripting nullable-value receipt](scripting-host-null.md) adds **30
positions** across Python, Ruby and Perl. Both releases passed after moving
their installations on both CPython versions, MRI, and all four Perl ABIs.

The [Java, Kotlin and C# nullable-value receipt](managed-host-null.md) adds
30 positions. Each language ran the same checks from both kinds of release
package, before and after moving the installation.

The [systems nullable-value receipt](systems-host-null.md) credits **10 Rust
positions**. The moved C and C++ applications could not locate their packaged
library without an override. The [linkage diagnostic](systems-host-null.md#what-the-linker-recorded)
also reproduced the failure with unchanged WIT/WASI pkg-config flags. A CMake
relative-path build worked for all three; their defaults remain uncredited.

The [Ledger IO and fault receipts](npm-ledger-preflight.md) add 10 immediate
IO cases and 20 typed-error cases. The second run checked the difference
between a recoverable declared error and a guest fault that retires the heap.

The [npm Fin receipt](npm-fin-callbacks.md) covers 40 bounded input, output
and callback positions, independently of the earlier nested field.

The [Workshop delivery receipt](workshop-task-delivery.md) adds 20 task and
cancellation signatures across the five npm hosts. The downstream job reused
the already verified component and runtime archives on both authoring routes.

The [installed Fin clients](language-fin.md) qualify 18 cases in Python, Ruby
and Rust. The first receipt covers 12 callback-argument and record-field
cases. A second receipt supplies the application side for six callback-result
cases: the application can reply with an optional bounded value; it cannot
return a bare bounded value to running Lean.

The [Workshop host-object receipt](npm-workshop-objects.md) adds 40 positions
across the five npm hosts. Both authoring routes preserve the identity of the
object passed into an asynchronous callback and of the different object it returns.

The [Tariff identity receipt](npm-tariff-identity.md) covers 40 installed
positions for borrowed callbacks and leased Lean functions. Its companion
[Ticket receipt](npm-ticket-identity.md) adds 50 distinct positions for
resources and functions passed into callbacks. Both receipts passed independent
replay from the original uploaded packages.

The [application-callback receipt](npm-application-callbacks.md) adds 30 positions
in the other direction of ownership: Lean forwards a function registered by
the host. Those cases are separate from returning a Lean-created closure.

The [finite specialization receipt](npm-specializations.md) adds 30 positions
for polymorphic exports, implicit arguments, and typeclass instances on five
installed npm hosts and both authoring routes. These are distinct from the
[direct dependent signature](npm-direct-dependent.json).
The [native specialization receipt](native-specializations.md) adds 12 more on
C and C++ using four separately authenticated native release archives.

The [four-ABI Perl run](https://github.com/seanmorris/lean-bridge/actions/runs/48101585950/job/147602034645)
and its [replayed receipt](perl-structured-callables.json) add **52 collection
positions**. Both author routes exercised arrays, lists, options, results, tuples,
records and variants as direct arguments and results and in both callback
directions. Aliases count only in the two direct positions; the callback takes
the underlying record. Eight previously verified direct array and record cases
are excluded from the new total. Every ABI ran both the prebuilt and XS-only
installs before and after relocation.

```sh
node scripts/replay-candidate-perl-callables.mjs --structured 48101585950 147602034645 "$CANDIDATE_CHECKOUT" build/perl-structured-replay.json
```

### Reproducing the C/C++ and Perl owned checked-record comparisons

The C/C++ and Perl gates require **two independent workflow dispatches** at the candidate commit. Each dispatch builds all four configurations: ordinary and reviewed, each with a full and a result-only API. The verifier compares the release archives themselves, not the outer Actions ZIPs. For Perl, every prebuilt shared object must match the object installed for that ABI. The XS fallback is compiled locally; each trial records its cold and warm hashes without requiring the two runners’ local linker outputs to be identical.

For each dispatch, collect the original upload with `node scripts/check-native-perl-candidate.mjs LANE COMMIT RUN NEW_DIRECTORY`, where `LANE` is `native` or `perl`. Then run `node scripts/replay-candidate-native-perl-sites.mjs LANE COMMIT DIRECTORY ACCEPTANCE_SHA256 NEW_REPLAY.json` against the accepted bundle. Keep the printed replay digest. To compare the two trials:

```sh
node scripts/compare-candidate-native-perl-sites.mjs "$lane" "$commit" \
  first/acceptance.json first-sites.json "$first_replay_sha256" \
  second/acceptance.json second-sites.json "$second_replay_sha256" comparison.json
```

The native [first](owned-native-pair-first-sites.json) and [second](owned-native-pair-second-sites.json) replays agree on 28 new positions across C and C++. Each full client completed 928 C checks or 197 C++ checks. The Perl [first](owned-perl-pair-first-sites.json) and [second](owned-perl-pair-second-sites.json) replays add 24: the full Perl client completed 202 checks per ABI in each install mode. Both comparisons cover the two authoring routes. A callback taking a record that contains a resource does not count as a callback taking the resource directly.

The [PHP-Wasm job](https://github.com/seanmorris/lean-bridge/actions/runs/48194794341/job/147931636462) built and tested ordinary and reviewed packages in full and result-only modes. Its authenticated upload adds **24 cases**: 10 [checked-record cases](owned-php-wasm.json), 6 resource and 2 subtype [cases](owned-php-wasm-shapes.json), and 6 [proof-erasure cases](owned-php-wasm-proof.json). To reproduce them in a new directory:

```sh
node scripts/check-php-wasm-candidate.mjs --with-shapes 226b7fe8db2bfef130b0587bcfabd9b218e1f759 48194794341 build/checked-php-wasm-48194794341
```

The replay checks Composer and npm archives, both CLI builds, the compiled Lean source, and the installed PHP callers in Node and Chromium. The [position check](../../../scripts/lib/candidate-owned-php-wasm-positions.mjs) binds each receipt to that job and upload. The primary receipt covers checked records in parameters, results, fields and both callback directions.

`--with-shapes` also writes `owned-shapes.json` from those same original bytes. It distinguishes the Ticket returned by `newTicket`, the Ticket passed directly to `serial`, and the Ticket inside `Claim.holder`. The independent component supplies wrong-owner inputs; closing it invalidates its own Tickets without invalidating its peer's. The caller also distinguishes a zero `Grant.weight` from a valid weight that violates the outer grant limit. This checks the subtype field, not a standalone subtype parameter or a Ticket callback.

The same command writes `owned-proof.json` for `Claim.bounded`, Lean's proof that the quota does not exceed the ticket's serial number. The installed caller constructs a claim with just the holder and quota; Lean rejects an excessive quota. The replay checks the original Lean module, the erased-field entry in the packaged binding, and the identical PHP class in the Composer ZIP and npm tarball. The result-only API can return a claim but cannot test an incoming one.

The full API also passes that proof-free claim to a PHP callback. PHP reads the holder and returns a new quota; Lean runs `mkClaim` on the reply and rejects it if the quota is too high. This covers proof erasure on both sides of the callback. It does not export a standalone proof result, and the callback takes a claim, not a bare ticket.

For native PHP, .NET, and the JVM, the [single-host workflow](../../../.github/workflows/candidate-managed-owned-checks.yml) selects exactly one package ecosystem per tag. Each pass builds and installs four independently authored package variants, deletes producer inputs before running the installed clients, and tests the installations again after relocation. A second pass starts with a fresh home, package cache and working directory. The workflow compares the package receipts, archive digests and caller results, retains one copy of each byte-identical handoff, and saves both passes' reports and terminal TAP. Java and Kotlin are separate consumers of the Maven package. As with PHP-Wasm, preflight does not qualify installed behavior.

After the selected job succeeds, replay its four package uploads and its observation upload from the verifier checkout. Use `php`, `jvm` or `dotnet` for the group; the IDs must refer to that group's original first attempt on verifier `627aff6b`. The replay downloads one archive at a time and requires both passes' receipts, consumer outputs and compilation logs to agree with the same four handoffs. It writes a new compact receipt only after all checks pass.

The [native PHP job](https://github.com/seanmorris/lean-bridge/actions/runs/48202729974/job/147958887095) reproduced all four Composer archives. The [receipt](owned-native-php.json) records 180 checks on each full API and four on each result-only API, repeated after relocation. The field and callback checks qualify 20 previously unverified positions across both author routes.

```sh
node scripts/replay-candidate-managed-owned-checks.mjs "$GROUP" "$RUN_ID" "$JOB_ID" "build/checked-$GROUP-$RUN_ID.json"
```

The .NET replay also reads the public properties, constructors and methods from the compiled DLL in each NuGet archive. It checks that the ordinary and reviewed full APIs expose the callback, that neither result-only API exposes it, and that the proof is absent from the public claim payload. The offline [metadata reader](../../../scripts/fixtures/candidate-managed-owned/RecordSurface.cs) uses the .NET 8 SDK; put `dotnet` on PATH or set `LEAN_BRIDGE_DOTNET` to its executable. The reader does not load the candidate assembly.

The JVM replay matches the external POM to the one inside its JAR. It uses `javap` to inspect the Java and Kotlin classes separately: their claim records have the same two fields but refer to **different ticket classes**. The callback must accept and return the claim type from its own language. The replay checks these descriptors against both installed clients’ success, rejection and recovery observations. Put the JDK’s `javap` on PATH. The candidate runs are [NuGet](https://github.com/seanmorris/lean-bridge/actions/runs/48206874662/job/147972868342) and [Maven](https://github.com/seanmorris/lean-bridge/actions/runs/48206874813/job/147972868632).

The [first WIT build](https://github.com/seanmorris/lean-bridge/actions/runs/48199231377/job/147946938077) and the [independent rebuild](https://github.com/seanmorris/lean-bridge/actions/runs/48201821241/job/147955784482) produced [identical package archives and receipts](owned-wit-comparison.json) on all four routes. Both the [first installation](owned-wit-first.json) and the [second installation](owned-wit-second.json) ran 928 checks on each full API and 14 on each result-only API. The outer GitHub ZIPs differ; the released packages inside them match byte for byte.

The [WIT field and callback observations](owned-wit-sites.json) tie those calls to the packaged binding IR, C header and WIT file. The Wasmtime caller reads the ticket serial, rejects a stale handle, distinguishes a zero grant weight from an excessive quota, and recovers after a bad callback reply. Its claim struct has exactly two fields: the holder and quota. Both builds have the same 14 field, callback and resource positions, in addition to the 10 checked-record positions. To reproduce the first build’s observations:

```sh
node scripts/replay-candidate-owned-wit-shapes.mjs build/vo1224-wit-candidate-48199231377 build/wit-sites.json
```

The [inventory diagnosis](inventory-diagnosis.md) separates two release blockers: six missing schema target names, and 99 live files that do not match their cited evidence digests. Neither changes the installed-archive count below.

Run the [gap report](../../../scripts/candidate-release-gaps.mjs) from the verification checkout to see which of the **6,732 required cases** still lack an accepted receipt on this commit:

```sh
node scripts/candidate-release-gaps.mjs --summary
```

To plan the outstanding default deployments, run `node scripts/candidate-release-gaps.mjs --relocation-worklist`. Add a receipt name to see its exact positions, alternative receipts and the original test source. For this candidate, 36 receipt bundles together cover all 954 open deployment positions; each of the 36 has at least one position no other existing receipt covers. These are leads for reusing callers, not 36 CI jobs or 954 confirmed failures. A companion receipt is part of the same witness, not an alternative.

The [Shop and Telemetry deployment replay](native-oracle-deployment.md) tests the largest bundle, covering 164 C/C++ positions. Both projects work from the build tree. Neither integration can find the packaged library after moving the installed application and SDK together.

The [WIT SDK relocation replay](wit-sdk-default-moves.md) tested four bundles covering 178 positions at the time of that run; 176 still rely on those bundles for deployment evidence. Every stock caller failed if its old installation was gone. If the old location held the other author route's SDK, every caller returned the expected result **from the wrong release**. The gate checks selected library paths and hashes as well as answers.

For each family, `withCandidateSlice` counts cases verified through an installed package and `withoutCandidateReceipt` counts the remainder. The proof family has one exception to the host testing queue: its `expectedCompilerRefusals` are 34 proof-valued results (17 profiles × two authoring routes). Lean refuses to export these, so there is no installed function to call. The report keeps the rows in the raw remainder and links each to the **same** [verified compiler control](proof-refusal-control.json); it does not count 34 host executions. Subtract these 34 from the raw remainder when planning installed package tests.

The pinned inventory records 5,888 historical installed passes. Three later reviews identify installed callers for the remaining 844 positions:

| Review | Previously in inventory | Additional positions | What to replay |
| --- | ---: | ---: | --- |
| [#1221: identity](../host-worker-qualification-20261125.md#installed-coverage-after-the-november-26-replays) | 74 | 606 | Resource, host object and function identity; check lifetime separately against the [ownership review](../host-lifetime-acceptance-20261127.md). |
| [#1222: effects](../effect-failure-crosswalk-20261126.md) | 0 | 102 | Immediate IO, typed failures and named errors as observed by each caller. |
| [#1223: delivery](../async-delivery-crosswalk-20261125.md) | 0 | 136 | Tasks, cancellation and synchronous/asynchronous iteration. |

The [native IO workflow](../../../.github/workflows/candidate-native-io.yml) tests the first part of the effects gap. Journal checks file effects, immediate values, returned errors and thrown errors in C, C++, Python and Rust. It builds separate Python extension wheels for CPython 3.11 and 3.12. Workshop and Peer test the stronger C/C++ contract: the thrown payload remains usable after its original binding closes, a recoverable failure permits a new call, and a terminal failure disables both packages. Each suite compares two independent builds on both author routes and retains the actual installed archives. A build or historical control alone does not qualify any signature.

The gap report pins the three reviewed documents to Git blobs and checks their family, profile, route and position definitions. An older local qualification identifies a test to run; it never grants a candidate cell. For each remaining slice:

1. Build the ordinary project and the reviewed interface twice in fresh locations. Compare the two builds **within each route**.
2. Verify the shipped package graph, archive hashes, runtime identity and generated declarations. Reject stale, corrupt and incompatible handoffs.
3. Install in a clean consumer. Exercise the mapped public API at runtime, including rejected and boundary inputs. Downstream compilation is allowed; Lean compilation, lifecycle scripts and manual runtime wiring are not. Check the prepared and XS-only fallback cases for Perl.
4. Preserve the original archives, host/tool versions and results. Match equivalent values, errors and identities across hosts, and join receipts to their exact cells once. A type-check alone does not qualify a runtime call.

The [handoff integrity controls](handoff-integrity.json) check step 2 on the exact npm and NuGet Callables packages. Both authoring routes passed. Both verifiers rejected an archive from the other route and a copy with a single changed byte. The npm verifier rejected an unsupported schema. The package-set verifier rejected mismatched package and profile runtime identities and a stale receipt checksum. These are release integrity checks, not seven additional type positions. To repeat them without any build or network access:

```sh
TMPDIR="$PWD/build" node scripts/replay-candidate-handoff-integrity.mjs \
  "$CANDIDATE_CHECKOUT" "$NPM_CORPUS_ZIP" "$NUGET_CORPUS_ZIP" build/handoff-integrity-replay.json
```

Use the original uploads from [the npm corpus run](https://github.com/seanmorris/lean-bridge/actions/runs/47994394749) and [the NuGet corpus run](https://github.com/seanmorris/lean-bridge/actions/runs/48009053988). The checker verifies both ZIP digests, changes only temporary copies, and rechecks the originals before writing a result.

The [focused C/C++ delivery job](../../../.github/workflows/candidate-native-delivery.yml) tests Pulse tasks, cancellation and asynchronous streams on both routes. The producer and replay use the original candidate tests; the latter runs with a fresh home and only system downstream tools on its path. It retains both copies of each archive, package-set digests, source and consumer inputs, and terminal TAP. The two independently built copies must match within each host and route. This job does **not** exercise a synchronous iterator.

Authenticate the [original Actions upload](https://github.com/seanmorris/lean-bridge/actions/runs/47997759917) and compare all eight archives with their caller and producer records. Use a filesystem with room for the download and extraction; replay requires neither a compiler nor a new package build:

```sh
mkdir -p build
TMPDIR="$PWD/build" node scripts/replay-candidate-native-delivery.mjs \
  3456ff5a8876f2853a178b1deeefad2f848023a2 47997759917 build/native-delivery-47997759917
```

The [Node npm job](https://github.com/seanmorris/lean-bridge/actions/runs/47795643655/job/146548644297) passed on this revision. [VO #1224 receipt 5924](nominal-subtype-npm.json) records the original ZIP digest, component and runtime archive digests, package receipts, runtime, and installed/relocated outcomes. Both author routes reproduce their component and runtime archives from two builds. Each full consumer ran 1,213 checks (283 rejections); each result-only consumer ran 578 checks. Local replay verified the original installed records, not a new compilation.

The [RubyGems receipt](rubygems-corpus.json) covers 220 Ruby positions. Of those, 74 already had a native-oracle receipt; 88 primitive and 58 collection positions are new. Both ordinary and reviewed gems reproduced and the installed callers passed after relocation.

The [direct callable identity receipt](direct-callable-identity.json) covers 40 positions: a host callback passed to Lean and a Lean closure returned to the host, on both routes across ten profiles. The two positions are not interchangeable. Neither qualifies callbacks stored in a field, passed down another callback, or returned by a callback. The replay reuses five original uploads; its strict TypeScript caller also checks disposal and recovery against the original installed tarballs.

The [Python wheel receipt](pypi-corpus.json) adds 146 positions: 88 primitive and 58 collection. Both CPython versions exercised the exact wheels on both routes. The other 74 positions in this batch already had a native-oracle witness.

The [Python identity supplement](direct-callable-identity-python.json) adds four more positions from those same wheels: a borrowed callback parameter and a returned Lean closure on each route. The original Python caller exercised both on CPython 3.11 and 3.12, before and after relocation. To check this supplement against the original upload, run `node scripts/replay-candidate-python-identity.mjs artifact.zip python-identity.json` with the ZIP from [the wheel producer](https://github.com/seanmorris/lean-bridge/actions/runs/48027899165).

The [installed record-field replays](installed-record-fields.md) compare the deployed .NET, Rust, Ruby and Python callers with their original packages; the [ledger](ledger.json) lists the accepted hosts. The [Perl identity supplement](perl-callable-identity.md) checks the borrowed callback argument and returned closure using the existing CPAN upload.

The [direct npm batch](npm-direct-corpus.json) covers 1,130 cells, the [export review](npm-export-positions.json) adds 200, and the [installed field batch](npm-field-corpus.json) adds 70. Together they cover all 950 primitive and 450 collection positions across the five npm profiles. The [first two completed Maven suites](jvm-partial-positions.json) add 300 primitive and 36 collection cells. Their [partial receipt](jvm-partial-corpus.json) retains the third suite's failure. The [focused structured retry](jvm-structured-corpus.json) subsequently passed; its [position review](jvm-structured-positions.json) adds 96 distinct collection cells.

The [Maven record run](https://github.com/seanmorris/lean-bridge/actions/runs/48065594161/job/147474663349) adds **92 positions**. After subtracting 12 previously qualified fields, the [Java and Kotlin copied records](jvm-collections.json) contribute 72. The [ordinary](jvm-nested-ordinary-full.json) and [reviewed](jvm-nested-reviewed-full.json) nested records contribute 20 more; each route has its own [ordinary result-only](jvm-nested-ordinary-result-only.json) or [reviewed result-only](jvm-nested-reviewed-result-only.json) witness. The replay checked the public classes shipped in the JAR, not just a declaration in the Lean source.

The [C/C++ record run](https://github.com/seanmorris/lean-bridge/actions/runs/48062081279/job/147462474719) adds **84 positions**. The [copied-record receipt](native-collections.json) contributes 64 fields after removing 20 already covered by the native oracle. The [ordinary](native-nested-ordinary-full.json) and [reviewed](native-nested-reviewed-full.json) nested packages, paired with their [ordinary result-only](native-nested-ordinary-result-only.json) and [reviewed result-only](native-nested-reviewed-result-only.json) packages, add 20 more: checked records, bounded digits and erased proof fields. Every position is tied to an installed C or C++ caller.

The [npm contract run](https://github.com/seanmorris/lean-bridge/actions/runs/48059749536/job/147454446874) adds **60 positions**. The [nullable-value receipt](npm-host-null.json) covers parameters, results, fields and both sides of a callback (50). The [optional-argument receipt](npm-optional-parameter.json) covers signatures (10). Each covers both authoring routes and five hosts: Node JavaScript, strict TypeScript, browser JavaScript, React and a worker. Browser engines and repeat builds do not multiply these counts.

The [PHP-Wasm run](https://github.com/seanmorris/lean-bridge/actions/runs/48052404255/job/147429202981) adds **228 positions**. Its [primitive](php-wasm-callables.json), [compound](php-wasm-compounds.json) and [structured](php-wasm-structured-callables.json) receipts cover 156 primitive, 68 collection and four callable identities after removing overlap. The [Perl run](https://github.com/seanmorris/lean-bridge/actions/runs/48055812970/job/147440900603) adds **152 primitive positions**: the same [two CPAN archives](perl-callables.json) per route were installed on all four Perl ABIs, both prebuilt and XS-only, then exercised before and after relocation. Neither result broadens the earlier Perl proof receipt.

The [nested Fin field receipt](nested-fin-field.json) adds ten positions: five npm host profiles on each author route. The archive represents `Packet.digit` as a natural number with a `Fin 10` bound. The [strict TypeScript caller](../../../tests/fixtures/candidate-npm-consumers/nested-fin-field.ts) round-trips 0–9, rejects −1 and 10, and makes a valid call after rejection. Replay with `node scripts/replay-candidate-nested-fin-field.mjs build/nested-fin-field.json`; an optional second argument selects the original ZIP. This does not qualify a top-level Fin argument or result.

The [structured record field replay](structured-payload-fields.json) adds 16 primitive fields: Java, Kotlin, C#, and Rust callers each compare a Unicode string and a large natural number inside the installed record, on both authoring routes. The [JVM array-field replay](jvm-array-field.json) adds four collection positions for the same record’s `rows` field in Java and Kotlin. It does not count the field’s nested elements separately.

The [installed npm proof-erasure receipt](direct-proof-npm.json) covers **20 proof positions**. The two erased Lean binders are absent from both the public parameter list and the signature on each authoring route. Node JavaScript, emitted strict TypeScript, browser JavaScript, React and workers called the installed unary function. This does not qualify proof-valued results, fields or callbacks.

The [C/C++ proof-erasure receipt](direct-proof-native.json) adds eight: both hosts, both authoring routes, parameter and signature. Each installed caller passed 1,005 checks before and after relocation. Both compilers rejected an extra proof argument using the installed headers.

The [C# receipt](direct-proof-managed-dotnet.json) adds four: parameter and signature on each route. The SDK 8.0.424 package ships a unary `Keep`. The installed caller passed 1,005 checks before and after relocation, and the compiler rejected an erased named argument (CS1739). The replay matched the installed receipt and file list to the original NuGet package.

The [Java/Kotlin](direct-proof-managed-jvm.json), [WIT/WASI](direct-proof-wit.json) and [native PHP/PHP-Wasm](direct-proof-php.json) receipts add 20 positions. The [archive replay](https://github.com/seanmorris/lean-bridge/actions/runs/48031484750/job/147357322350) matched installed consumer reports to the public signatures in the original JAR, WIT package and Composer packages. Both routes rejected a supplied proof argument.

All **68 direct proof positions** now have installed evidence: 17 hosts × two authoring routes × parameter and signature. Ten of the 102 record-field or callback positions also have installed witnesses from the nested npm packages. The 34 proof-valued result positions concern functions the compiler refuses to export; they are not counted as installed calls. To repeat the three-archive verification without rebuilding the candidate:

```sh
node scripts/replay-candidate-proof-archives.mjs \
  5060522d8670d6a2274dd15cdfe784982de11f83 48031484750 build/proof-archives-replay
```

The [first nested-record job](https://github.com/seanmorris/lean-bridge/actions/runs/48033211866/job/147363275646) ran out of disk before any consumer ran. The [sparse replacement](https://github.com/seanmorris/lean-bridge/actions/runs/48037159276/job/147376759608) built the full and result-only packages twice on each route. Independent replay reproduced all four original verifications and ran strict TypeScript against the offline handoffs. The [receipt](nested-record-npm.json) adds 40 distinct positions: 10 erased proof fields and 30 checked-record arguments, results, and fields. Both full packages rejected a forged proof and three invalid values, then accepted valid input. Neither result-only package exposed an input operation.

```sh
node scripts/replay-candidate-nested-browser.mjs --verifier 0cfd303a8239a9b723e986052be21ccd69437be6 \
  "$CANDIDATE_CHECKOUT" 48037159276 build/nested-browser-replay
```

The [ledger check](../../../scripts/lib/candidate-nested-browser-cells.mjs) distinguishes the erased proof field from the checked record passed to a function, returned by a function, or embedded in another record. It requires the full package to reject a forged proof field and recover on valid input; a result-only package cannot establish input behavior. These are four positions per host and author route, not one position per browser engine or test invocation.

The [Ruby](direct-proof-language-ruby.json) and [Rust](direct-proof-language-rust.json) callers establish another eight proof positions on those same two routes. Ruby 3.3.12 rejected the extra argument at runtime; Rust 1.90 rejected it at compilation. Both installed callers ran after relocation. The Rust replay also matched each locked registry dependency to its vendored checksum.

The [Perl proof replay](direct-proof-perl-partial.json) adds **zero** positions. The [job](https://github.com/seanmorris/lean-bridge/actions/runs/48010228804/job/147299313013) installed four interpreters, but the proof fixture selected only one. On both routes the component and runtime manifests each contain one prebuilt ABI: threaded Perl 5.38. The installed caller passed before and after relocation and rejected an extra proof argument. To qualify Perl, build with all four interpreter paths and test both the prebuilt and XS-only install modes on each. Repeating the original job unchanged will not do that.

The [four-ABI CPAN producer](../../../scripts/run-candidate-perl-proof.mjs) supplies that list to the original candidate test. It retains both authoring routes and exercises 16 clean installs: four ABIs × two install modes × two routes. In each install the runtime and component must report the requested XS operation, keep their native payloads unchanged, and pass the relocated public caller. The [replayed four-ABI upload](perl-proof-four-abi.json) qualifies four positions: parameter and signature on both routes. The 32 runtime/component install traces are evidence for those positions, not additional cells.

The [C# NuGet receipt](nuget-corpus.json) adds **218** positions, 150 primitive and 68 collection. The [installed tests](https://github.com/seanmorris/lean-bridge/actions/runs/48009053988) compiled the original C# callers with SDK 8.0.424 and ran them with runtime 8.0.30. Two clean builds agreed on every route. The receipt distinguishes exported arguments and results, callback arguments and results, and fields. It does not count the ignored Unit callback input, transparent alias callback positions or repeated direct option, tuple and result witnesses twice.

The [Rust Cargo receipt](cargo-corpus.json) adds **220** positions: 152 primitive and 68 collection. Each installed Rust 1.90 caller ran without the producer sources. The independent replay authenticated both builds on both authoring routes, including the crate, binding model, lockfile and vendored dependencies. Unlike the C# caller, the Rust caller compares its Unit callback input.

The [C, C++, Python and Ruby corpus](native-oracle-corpus.json) adds **328** positions: 288 primitive and 40 collection. For each of two libraries, the four installed hosts agreed with the same Lean oracle across both routes. Python 3.11.18 and 3.12.16 agreed; that counts as one Python profile. The receipt records the exact cases and archives. Only direct arguments, results and five explicitly exercised record member types count. See [replay instructions](primitive-collection-map.md#native-oracle).

Native PHP and WIT/WASI add **164 distinct positions**. Both installed hosts agreed with Lean across the shop and telemetry libraries on both authoring routes. The [four original receipts and replay procedure](primitive-collection-map.md#comparing-composer-and-wit-with-the-same-lean-answers) distinguish expected errors from positive results. This does not establish PHP-Wasm behavior.

The [native PHP callback and compound suites](primitive-collection-map.md#native-php-callable-and-compound-packages) add another **150 positions** after subtracting overlap: 88 primitive, 58 collection and four direct callable identities. Both weak and strict PHP callers used the delivered Composer packages, on both authoring routes.

The [installed WIT callback and compound suites](primitive-collection-map.md#wit-callbacks-and-compound-values) likewise add **150 positions**: 88 primitive, 58 collection and four direct callable identities. Compiled callers used the packaged Wasmtime libraries before and after relocation. The first two receipts come from the original job; the third comes from a retry limited to structured callbacks.

The [compiler control](proof-refusal-control.json) and its [terminal TAP](proof-refusal-control.tap) confirm that Lean erased a closed proof argument, retained the theorem reference and refused a dependent proof argument and a proof-valued export. This counts as **zero installed-host positions**. Replaying a package lane requires the original run’s installed caller and exact archives; the control alone cannot qualify any of the 17 hosts.

Replay a finished proof job from [the pinned workflow](https://github.com/seanmorris/lean-bridge/actions/runs/48010228804). Set `CANDIDATE_CHECKOUT` to a clean checkout of the full candidate SHA. Use a new output directory per replay:

```sh
TMPDIR="$PWD/build" node scripts/replay-candidate-proof-erasure.mjs \
  "$CANDIDATE_CHECKOUT" refusal build/proof-refusal-replay
TMPDIR="$PWD/build" node scripts/replay-candidate-proof-erasure.mjs \
  "$CANDIDATE_CHECKOUT" npm build/proof-npm-replay
```

The hosted npm harness executes the JavaScript caller and type-checks its TypeScript example without emitting code. The replay also installs the authenticated archives offline, compiles a strict TypeScript caller, and executes the emitted program. It checks the unary signature, UInt32 boundaries, four rejected inputs and recovery. A historical replay can test the verifier but cannot qualify this candidate.

The original Python job used CPython 3.12.16 for both author routes. Its job title is not evidence for 3.11. To exercise both, run the following on Linux x86-64 with glibc 2.38 or newer, passing absolute paths to the two CPython executables. This reuses the original wheels; no Lean toolchain or new package build is needed.

```sh
node scripts/replay-candidate-proof-erasure.mjs \
  "$CANDIDATE_CHECKOUT" language-python build/python-proof-replay \
  --python-floors "$PYTHON311" "$PYTHON312"
```

Each installation starts from a fresh virtual environment. The replay disables index and dependency lookup, removes the temporary wheel copy after installation, and moves the environment before repeating the caller. Both interpreters must agree on the signature, UInt32 boundaries, rejection of an extra proof argument, and recovery.

The [two-version run](https://github.com/seanmorris/lean-bridge/actions/runs/48023493216) passed. Its [independently verified receipt](direct-proof-language-python.json) qualifies four Python positions: direct proof parameter and signature, on both authoring routes. Python versions are not separate release profiles.

The five nominal-Subtype receipts cover 60: 12 for Node JavaScript and strict TypeScript, 18 for browser JavaScript, React and workers, 6 for Python, 12 for C and C++, and 12 for Java and Kotlin. Each nominal receipt covers primitive-base Subtypes at parameter, result and field positions through ordinary and reviewed authoring; result-only evidence applies only to outputs.

The [native Pulse receipt](native-pulse-delivery.json) adds 12: C and C++ each exercised tasks, cancellation and asynchronous iteration through both author routes. Both builds produced identical archives within each route. The installed callers checked pending and completed work, stale or cancelled operations, demand, typed step failure, exhaustion and cleanup. The common interface and runtime digests matched across hosts. The original ZIP was 411,190,792 bytes; the compact receipt records its GitHub digest and the constituent hashes. Neither synchronous iteration nor immediate effect signatures are included.

```sh
npm run --silent candidate:gaps -- --candidate 226b7fe8
npm run --silent candidate:gaps -- --candidate 226b7fe8 --rows node-typescript
```

To replay the npm receipt from its original GitHub upload, use a new directory. The checker requires the candidate Git object, authenticated GitHub CLI access, and the original Actions archive and job log.

```sh
node scripts/check-nominal-subtype-candidate.mjs \
  226b7fe8db2bfef130b0587bcfabd9b218e1f759 47795643655 build/npm-47795643655-replay
```

### Replaying the original Maven, WIT and PHP proof packages

The [hosted archive checker](https://github.com/seanmorris/lean-bridge/actions/runs/48031484750) reads the original uploads from the [direct proof run](https://github.com/seanmorris/lean-bridge/actions/runs/48010228804). It processes Maven, WIT and PHP in sequence on one runner. It checks the delivered Java method descriptor, the WIT component and its interface, and the generated PHP APIs. It does not rebuild the packages.

After a successful hosted run, verify its compact output with:

```sh
node scripts/replay-candidate-proof-archives.mjs \
  5060522d8670d6a2274dd15cdfe784982de11f83 48031484750 build/proof-archives-replay
```

The local replay keeps only the small output. It authenticates each original compressed upload in temporary storage before moving to the next. An extra erased parameter and the public signature are the two positions at issue here; these replays do not exercise proof-valued results, fields or callbacks.

## Reconciliation against the previous candidate

The [old ledger](../candidate-95fcc027/README.md) remains valid for its own revision. The two candidate trees differ only in `nix/component-engine-source-boundary.json`; the fixture sources and the type inventory blob are unchanged. Hashing each exact Git tree's engine inputs using `identifyBuildEngine` yields 175 files on the old revision and 179 on the new one, with different engine identities.

The [per-receipt comparison](predecessor-reconciliation.json) covers all 12 older receipt files (11 package lanes plus the supplemental npm owned-Subtype receipt). It compares the archive digests named in their 46 routes against the newly accepted npm handoffs. For the older receipts without individual archive hashes, the comparison reads the package-set receipts from the digest-verified original ZIPs and checks their hashes against the old ledger.

The shared npm runtime is byte-identical on four old checked-record routes and two old owned-Subtype routes. None of the 72 prior archive entries match a newly verified **component**. These are different component families: no conclusion about whether rebuilding an old component would reproduce its original bytes follows from this comparison. No old receipt or supported cell transfers merely because the runtime or source tree matches.

## Browser coverage

The [browser job](https://github.com/seanmorris/lean-bridge/actions/runs/47805586712/job/146582599555) passed on Chromium, Firefox and WebKit. [VO #1224 receipt 5926](nominal-subtype-browser.json) records 48 hosted executions across four routes. Each route's component archive, runtime archive and handoff receipt matched the separate Node job byte for byte (SHA-256). The three engines validate the same three browser profiles; they do not multiply the cell count. Node execution inside the browser job earns no additional Node credit.

Replay the browser upload separately:

```sh
node scripts/check-nominal-subtype-candidate.mjs --browser \
  226b7fe8db2bfef130b0587bcfabd9b218e1f759 47805586712 build/browser-47805586712-replay
```

## Python wheel coverage

The Python worker gate checks two independent builds on **each** supported ABI: CPython 3.11 and 3.12. On each build, pip installs the primary and peer package by name from a local wheel directory. Their own metadata pulls in the shared runtime. A separate [consumer](../../../tests/fixtures/candidate-python-workers/public.py) runs before and after relocation with no compiler on its path. It checks object identity at the argument, return and callback boundaries, public errors, recovery, task cancellation, and typed async iteration. It does not exercise a record field or synchronous iterator.

To replay a completed worker run, set `PY311` and `PY312` to absolute paths to those interpreters with pip installed. From the verifier checkout, run `node scripts/replay-candidate-python-workers.mjs RUN_ID JOB_ID build/python-workers.json`. You can append the path of a previously downloaded original ZIP. Replay verifies the receipt sidecars, wheel tags, shared runtime dependency, native binary and source fingerprints before reinstalling. Both ABI floors are required; they do not double the count. Until both are authenticated and pinned in the ledger, the worker gate adds no cases.

The [Python wheel job](https://github.com/seanmorris/lean-bridge/actions/runs/47818393102/job/146626324478) ran each caller on CPython 3.11 and 3.12, first after offline installation and again after moving the installation. [VO #1224 receipt 5928](nominal-subtype-python.json) records all four wheel digests and 16 executions. Each full caller ran 1,225 checks, including 283 rejections; each result-only caller ran 587 checks. Both Python versions exercise the same six cells.

To replay the original upload, point `TMPDIR` at a filesystem with room for the extracted wheels. The checker retains the downloaded ZIP in the new evidence directory and removes its temporary extraction.

```sh
mkdir -p build
TMPDIR="$PWD/build" node scripts/check-nominal-subtype-candidate.mjs --python \
  226b7fe8db2bfef130b0587bcfabd9b218e1f759 47818393102 build/python-47818393102-replay
```

## Native C and C++ coverage

The [C/C++ job](https://github.com/seanmorris/lean-bridge/actions/runs/47834007107/job/146680012910) exercised two separately packaged consumers on Linux x86_64: C11 with GMP and C++20. [VO #1224 receipt 5930](nominal-subtype-native.json) records both archive digests for each of the four author-route/API selections. Each caller ran after offline installation and again after relocation (16 replays total, in addition to eight setup executions). Full and result-only runs overlap at the result position; they do not add a second result cell.

```sh
mkdir -p build
TMPDIR="$PWD/build" node scripts/check-nominal-subtype-candidate.mjs --native \
  226b7fe8db2bfef130b0587bcfabd9b218e1f759 47834007107 build/native-47834007107-replay
```

## Java and Kotlin Maven coverage

The [synchronous iterator gate](../../../.github/workflows/candidate-jvm-immediate.yml) builds the Dials Maven release twice per authoring route. A Java application and a separate Kotlin application compile against the offline-installed JAR. After relocation each runs in its own JVM with no build tools on its path. The observations distinguish a delivered item from exhaustion, a typed step failure from a factory failure, and explicit close from process shutdown. A passing preflight or producer run alone adds no installed positions.

The [JVM job](https://github.com/seanmorris/lean-bridge/actions/runs/47842789995/job/146710558219) checked Java and Kotlin callers after offline installation, relocation and removal of the consumer sources. [VO #1224 receipt 5932](nominal-subtype-jvm.json) records the verified Maven JAR and POM for each of four selections (24 executions total). Java 22.0.2 and Kotlin 2.2.0 compiler and interpreter measurements are bound to the authenticated job log. Each language earns six nominal-Subtype cells; result-only evidence applies only to output.

```sh
mkdir -p build
TMPDIR="$PWD/build" node scripts/check-nominal-subtype-candidate.mjs --jvm \
  226b7fe8db2bfef130b0587bcfabd9b218e1f759 47842789995 build/jvm-47842789995-replay
```

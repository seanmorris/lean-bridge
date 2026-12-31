/**
 * Check the recorded PHP evidence against the claims the report makes. No
 * package, PHP or toolchain is used.
 *
 * The first argument is the evidence directory, which defaults to the one
 * beside this file. A second directory, if given, holds the records a replay
 * wrote. Those must equal the recorded ones.
 *
 * @file
 */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";

const root = resolve(process.argv[2] ?? join(import.meta.dirname, "evidence"));
const replay = process.argv[3] === undefined ? null : resolve(process.argv[3]);
const names = ["ordinary", "reviewed"];
const text = (directory, name) => readFileSync(join(directory, name), "utf8");
const routes = names.map(route => ({
	route
	, record: JSON.parse(text(join(root, "ffi"), `${route}.json`))
	, builds: JSON.parse(text(join(root, "ffi"), `${route}-php.json`))
}));

// What a suite must have counted, per route and per typing mode.
const counted = (checks, php, native) => ({ checks, rejected: php + native, refusedBy: { php, native } });
const expected = {
	copies: counted(624, 73, 17)
	, dictionaries: counted(180, 13, 16)
	, views: counted(1025, 26, 206)
};
// The deepest accepted value of each shape, in steps. M7 measured the same
// lines from C and JavaScript.
const depth = {
	tree: 63
	, box: 63
	, entries: 62
	, outline: 42
	, nested: 31
	, nat_chain: 63
	, text_chain: 63
	, both: 63
	, inherited: 63
};
// How each hurried exit ends: exit status, the fatal error PHP names, and
// the status of destroying the context in the shutdown function.
const jumped = "Throwing from FFI callbacks is not allowed";
const faults = {
	"return": [0, null, 0]
	, "exit": [7, null, 0]
	, "uncaught": [255, "RuntimeException", 0]
	, "fatal": [255, "Error", 0]
	, "memory": [255, "Allowed memory size", 0]
	, "throw-in-callback": [0, null, 0]
	, "error-in-callback": [255, "Error", 0]
	, "exit-in-callback": [9, null, 0]
	, "memory-in-callback": [255, "Allowed memory size", 0]
	, "uncaught-in-callback": [255, "DomainException", 0]
	, "nested-exit": [11, null, 0]
	, "direct-exit": [255, jumped, 7]
	, "direct-memory": [255, "Allowed memory size", 7]
	, "direct-throw": [255, jumped, 7]
};
// Installed files the two routes share, and files that carry a route's identity.
const shared = [
	"include/probe-graph-types.h"
	, "include/probe-graph.h"
	, "metadata/api.binding-ir.v5.json"
	, "metadata/dictionary.json"
	, "metadata/layout.json"
	, "metadata/sizes.txt"
	, "lib/libleanshared.so"
	, "lib/libvo_copies.so"
];
const own = [
	"include/probe.h"
	, "include/views.h"
	, "metadata/component.json"
	, "metadata/request.json"
	, "lib/libvo_graph.so"
	, "lib/libvo_views.so"
];

for(const { route, record, builds } of routes)
{
	assert.equal(record.route, route);
	assert.equal(builds.route, route);
	assert.deepEqual(Object.keys(record), ["route", "identities", "package", "orders", "client", "layout", "suites", "faults"]);
	assert.deepEqual(record.orders, ["copies,views", "views,copies"]);
	assert.equal(record.client, createHash("sha256").update(readFileSync(join(import.meta.dirname, "ffi/Vo.php"))).digest("hex"));

	// The package: fourteen files, each with a digest. The View identity the
	// header declares is the digest of the component record that ships with it.
	assert.deepEqual(Object.keys(record.package).sort(), [...shared, ...own].sort());
	for(const digest of Object.values(record.package)) assert.match(digest, /^[0-9a-f]{64}$/);
	assert.equal(record.identities.VO_COMPONENT, record.package["metadata/component.json"]);
	assert.match(record.identities.PROBE_ID, /^[0-9a-f]{64}$/);

	// The layout FFI computed from the headers is the one the C compiler measured.
	const { layout } = record;
	assert.deepEqual([layout.types, layout.fields, layout.functions], [53, 198, 63]);
	assert.equal(layout.checks, 2 * layout.types + layout.fields + 1);
	assert.equal(layout.rejected, 0);

	assert.deepEqual(Object.keys(record.suites), Object.keys(expected));
	for(const [suite, counts] of Object.entries(expected))
	{
		const { strict, weak } = record.suites[suite];
		// Strict and weak callers see the same package. Only the caller's own
		// typed function differs: it refuses an int for a string, or converts it.
		assert.equal(strict.typedCallerWithInt, "refused");
		assert.equal(weak.typedCallerWithInt, "coerced");
		assert.deepEqual({ ...weak, typedCallerWithInt: "refused" }, strict);
		assert.equal(strict.host, "php-ffi");
		assert.equal(strict.suite, suite);
		assert.equal(strict.intSize, 8);
		assert.deepEqual({ checks: strict.checks, rejected: strict.rejected, refusedBy: strict.refusedBy }, counts);
		assert.equal(strict.refusedBy.php + strict.refusedBy.native, strict.rejected);
		// Nothing is left in the package when a suite ends.
		assert.equal(strict.live, 0);
	}
	const { copies, dictionaries, views } = record.suites;
	assert.equal(copies.strict.operations, 26);
	assert.deepEqual(copies.strict.depth, depth);
	assert.equal(copies.strict.allocations, 3);
	assert.deepEqual([dictionaries.strict.keys, dictionaries.strict.keysPhpMadeInt], [22, 5]);
	assert.deepEqual([views.strict.sites, views.strict.owners, views.strict.destroyWithLiveOwner], [7, 0, 0]);

	// A hurried exit. The shutdown function always ran, found the one owner and
	// its borrow still held, and could still use the context. The context could
	// then be destroyed unless PHP had jumped out of a callback.
	assert.deepEqual(Object.keys(record.faults), Object.keys(faults));
	for(const [scenario, [exit, fatal, destroy]] of Object.entries(faults))
	{
		const seen = record.faults[scenario];
		assert.deepEqual([seen.exit, seen.fatal, seen.destroy], [exit, fatal, destroy], scenario);
		assert.deepEqual([seen.shutdown, seen.ownersHeld, seen.slotsHeld, seen.usable], [true, 1, 2, true], scenario);
	}
	const thrown = record.faults["throw-in-callback"];
	assert.deepEqual([thrown.caught, thrown.readableAfter], [true, true]);

	// The PHP builds. The package works on the main stack and in a Fiber of
	// 128 KiB or more, and a value 5,000 levels deep is refused in PHP.
	assert.equal(builds.intSize, 8);
	const { stack } = builds;
	const worked = { copied: true, excessStatus: 2, snapshot: true, visited: 1, live: 0, owners: 0 };
	assert.deepEqual(stack.main, { exit: 0, mode: "main", ...worked });
	assert.deepEqual(stack.far, { exit: 0, mode: "far", result: "ValueError", nativeCalls: 0, live: 0 });
	for(const size of ["2M", "512K", "256K", "128K"]) assert.deepEqual(stack.fiber[size], { exit: 0, mode: "fiber", ...worked });
}

// The two authoring routes give the same observations and differ in identity.
const [ordinary, reviewed] = routes.map(({ record }) => record);
for(const part of ["layout", "suites", "faults"]) assert.deepEqual(ordinary[part], reviewed[part]);
for(const file of shared) assert.equal(ordinary.package[file], reviewed.package[file], file);
for(const file of own) assert.notEqual(ordinary.package[file], reviewed.package[file], file);
for(const name of ["PROBE_ID", "VO_COMPONENT"]) assert.notEqual(ordinary.identities[name], reviewed.identities[name]);
assert.deepEqual(routes[0].builds.stack, routes[1].builds.stack);

// The Zend extension, built against the same two packages.
const zend = names.map(route => ({
	route
	, record: JSON.parse(text(join(root, "zend"), `${route}.json`))
	, builds: JSON.parse(text(join(root, "zend"), `${route}-php.json`))
}));
const needed = ["libvo_copies.so", "libvo_views.so", "libc.so.6"];
const seven = "value {\"item\":7,\"count\":1}";
// How each hurried exit ends with the extension: exit status and fatal error.
const zendFaults = {
	"return": [0, null]
	, "exit": [7, null]
	, "uncaught": [255, "RuntimeException"]
	, "fatal": [255, "Error"]
	, "memory": [255, "Allowed memory size"]
	, "throw-in-callback": [0, null]
	, "error-in-callback": [255, "Error"]
	, "exit-in-callback": [9, null]
	, "memory-in-callback": [255, "Allowed memory size"]
	, "memory-in-result": [255, "Allowed memory size"]
};
// The unload variants that must never end with a signal.
const safe = [
	"extension, nodelete, no call"
	, "extension, nodelete, session destroyed"
	, "FFI client, session destroyed"
];
let unloads = 0;
for(const [index, { route, record, builds }] of zend.entries())
{
	assert.equal(record.route, route);
	assert.equal(builds.route, route);
	// The same package the FFI callers ran against.
	assert.deepEqual(record.identities, routes[index].record.identities);
	assert.deepEqual(record.package, routes[index].record.package);

	// Three builds of one source, all linked against the two libraries. Only
	// the unload control may be unloaded.
	const { guarded, unguarded, unloadable } = record.modules;
	for(const module of [guarded, unguarded, unloadable]) assert.deepEqual(module.needed, needed);
	assert.deepEqual([guarded.nodelete, unguarded.nodelete, unloadable.nodelete], [true, true, false]);

	const { strict, weak } = record.checks;
	for(const [mode, report] of [[true, strict], [false, weak]])
	{
		assert.equal(report.host, "php-zend");
		assert.equal(report.strictCaller, mode);
		assert.equal(report.intSize, 8);
		assert.deepEqual([report.checks, report.rejected, report.refusedBy], [262, 49, { zend: 24, native: 25 }]);
		assert.deepEqual(report.identity, record.identities);
		assert.deepEqual([report.rows, report.rowsThatDiffer, report.live], [47, 19, 0]);
		const { stats } = report;
		assert.equal(stats.contextsOpened, stats.contextsDestroyed + stats.contextsFreed);
		assert.deepEqual([stats.outputsDropped, stats.jumpsCarried], [0, 0]);
	}
	// Declared parameter types. Where the two modes differ, the strict caller
	// got a TypeError and the weak caller got a converted argument.
	const labels = Object.keys(strict.typed);
	assert.deepEqual(Object.keys(weak.typed), labels);
	assert.equal(labels.length, 47);
	const differing = labels.filter(label => strict.typed[label] !== weak.typed[label]);
	assert.equal(differing.length, 19);
	for(const label of differing) assert.equal(strict.typed[label], "TypeError", label);
	// A number declared int|string: PHP hands a weak caller's 7.5 over as 7.
	assert.equal(weak.typed["checked(7.5, 1)"], `${seven} with Deprecated`);
	// Declared mixed and checked by the extension, it is refused in both modes.
	assert.equal(weak.typed["checked_exact(7.5, 1)"], "TypeError");
	// A key declared string: a weak caller's int 10 finds the key "10".
	assert.equal(weak.typed["lookup(10)"], weak.typed["lookup(\"10\")"]);
	assert.match(weak.typed["lookup(null)"], / with Deprecated$/);
	// Nothing inside an array is converted, and no extra argument is accepted.
	for(const label of labels.filter(name => /^(checked_exact|tree|pairs)/.test(name))) assert.equal(strict.typed[label], weak.typed[label], label);
	assert.equal(weak.typed["lookup(\"a\", \"extra\")"], "ArgumentCountError");
	assert.equal(weak.typed["a PHP function with an extra argument"], "value \"a\"");

	// A hurried exit. The module's own report, written after the last PHP code
	// ran, shows the one context destroyed by its free handler every time.
	assert.deepEqual(Object.keys(record.faults), Object.keys(zendFaults));
	for(const [scenario, [exit, fatal]] of Object.entries(zendFaults))
	{
		const seen = record.faults[scenario];
		assert.deepEqual([seen.exit, seen.fatal], [exit, fatal], scenario);
		assert.deepEqual([seen.shutdown, seen.ownersHeld, seen.slotsHeld, seen.usable], [true, 1, 2, true], scenario);
		const { module } = seen;
		assert.deepEqual([module.contextsOpened, module.contextsDestroyed, module.contextsFreed], [1, 0, 1], scenario);
		assert.deepEqual([module.contextsLeftBusy, module.copiesLive], [0, 0], scenario);
		assert.equal(module.jumpsCarried, scenario === "memory-in-callback" ? 1 : 0, scenario);
		assert.equal(module.outputsDropped, scenario === "memory-in-result" ? 1 : 0, scenario);
		assert.equal(module.calls, scenario === "memory-in-result" ? 1 : 0, scenario);
	}
	// The direct FFI control loses the exit status and leaves a native pin.
	const ffi = routes[index].record.faults;
	assert.deepEqual([ffi["direct-exit"].exit, ffi["direct-exit"].destroy], [255, 7]);
	assert.equal(ffi["direct-memory"].destroy, 7);
	// The control without the guards. An exception or exit needs no guard. A
	// memory limit does: the context stays busy, or the result stays live.
	for(const scenario of ["throw-in-callback", "exit-in-callback"]) assert.deepEqual(record.unguarded[scenario], record.faults[scenario]);
	const pinned = record.unguarded["memory-in-callback"].module;
	assert.deepEqual([pinned.contextsFreed, pinned.contextsLeftBusy, pinned.jumpsCarried], [0, 1, 0]);
	const leaked = record.unguarded["memory-in-result"].module;
	assert.deepEqual([leaked.calls, leaked.outputsDropped], [1, 0]);
	assert.ok(leaked.copiesLive > 60000);

	// Unloading. A module linked nodelete and the FFI client never ended with
	// a signal. The other counts are chance and are only reported.
	assert.equal(builds.intSize, 8);
	const { runsEach, endedWithASignal } = builds.unload;
	assert.ok(runsEach > 0);
	for(const variant of safe) assert.equal(endedWithASignal[variant], 0, variant);
	assert.equal(Object.keys(endedWithASignal).length, 6);
	for(const [variant, count] of Object.entries(endedWithASignal)) if(!safe.includes(variant)) unloads += count;
}
// The two authoring routes agree here too, apart from the identity.
const comparable = ({ record }) => JSON.parse(JSON.stringify([record.modules, record.checks, record.faults, record.unguarded], (key, value) => key === "identity" ? undefined : value));
assert.deepEqual(comparable(zend[0]), comparable(zend[1]));

const total = key => Object.values(expected).reduce((sum, counts) => sum + counts[key], 0);
let report = `FFI ${total("checks")} checks and ${total("rejected")} refusals, Zend 262 and 49, per route and typing mode`;
report += `; ${unloads} recorded runs ended with a signal when PHP unloaded the package`;

if(replay !== null)
{
	// A replay must reproduce each version-free record byte for byte. A replay
	// directory holds the FFI records, the Zend records, or both.
	const same = (kept, again, what) => {
		if(again === kept) return;
		const [before, after] = [JSON.parse(kept), JSON.parse(again)];
		const parts = Object.keys(before).filter(key => JSON.stringify(before[key]) !== JSON.stringify(after[key]));
		assert.fail(`The ${what} replay differs in: ${parts.join(", ")}`);
	};
	let compared = 0;
	for(const { route, builds } of routes)
	{
		if(!existsSync(join(replay, `${route}.json`))) continue;
		same(text(join(root, "ffi"), `${route}.json`), text(replay, `${route}.json`), `${route} FFI`);
		// The PHP record is compared only when the replay used the same PHP
		// version. The second PHP is optional and may be another patch release.
		// It already had to observe what the first one did.
		const { sameOn: second, ...replayed } = JSON.parse(text(replay, `${route}-php.json`));
		const { sameOn: recordedSecond, ...recorded } = builds;
		if(replayed.php === recorded.php) assert.deepEqual(replayed, recorded);
		else report += `; ${route} replayed on PHP ${replayed.php}, recorded on ${recorded.php}`;
		if(second !== recordedSecond) report += `; ${route} second PHP ${second ?? "none"}, recorded ${recordedSecond ?? "none"}`;
		compared++;
	}
	for(const { route } of zend)
	{
		if(!existsSync(join(replay, `${route}-zend.json`))) continue;
		same(text(join(root, "zend"), `${route}.json`), text(replay, `${route}-zend.json`), `${route} Zend`);
		// The unload counts are chance. The ones that must be zero must be zero.
		const { unload } = JSON.parse(text(replay, `${route}-zend-php.json`));
		for(const variant of safe) assert.equal(unload.endedWithASignal[variant], 0, variant);
		const others = Object.entries(unload.endedWithASignal).filter(([variant]) => !safe.includes(variant));
		report += `; ${route} Zend replay: ${others.reduce((sum, [, count]) => sum + count, 0)} of ${others.length * unload.runsEach} unloading runs ended with a signal`;
		compared++;
	}
	assert.ok(compared > 0, "The replay directory holds no record");
	report += "; replay matches";
}
const digest = createHash("sha256");
for(const { route } of routes) digest.update(text(join(root, "ffi"), `${route}.json`));
for(const { route } of zend) digest.update(text(join(root, "zend"), `${route}.json`));
console.log(`Verified PHP evidence: ${report} (${digest.digest("hex").slice(0, 16)})`);

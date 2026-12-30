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
import { readFileSync } from "node:fs";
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
	, views: counted(1025, 24, 208)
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
	, "exit-in-callback": [255, jumped, 7]
	, "memory-in-callback": [255, "Allowed memory size", 7]
	, "unguarded-throw": [255, jumped, 7]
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
	assert.deepEqual(Object.keys(record), ["route", "identities", "package", "layout", "suites", "faults"]);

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

const total = key => Object.values(expected).reduce((sum, counts) => sum + counts[key], 0);
let report = `${total("checks")} checks and ${total("rejected")} refusals per route and typing mode`;

if(replay !== null)
{
	// A replay must reproduce the version-free record byte for byte. Its PHP
	// record is compared only when it used the same PHP version.
	for(const { route, builds } of routes)
	{
		const recorded = text(join(root, "ffi"), `${route}.json`);
		const again = text(replay, `${route}.json`);
		if(again !== recorded)
		{
			const [before, after] = [JSON.parse(recorded), JSON.parse(again)];
			const parts = Object.keys(before).filter(key => JSON.stringify(before[key]) !== JSON.stringify(after[key]));
			assert.fail(`The ${route} replay differs in: ${parts.join(", ")}`);
		}
		const replayed = JSON.parse(text(replay, `${route}-php.json`));
		// run.php requires the optional second interpreter to reproduce every suite
		// and shutdown outcome. Only the primary interpreter runs the stack probes.
		const { sameOn: second, ...primary } = replayed;
		const { sameOn: recordedSecond, ...recordedPrimary } = builds;
		if(second !== recordedSecond)
			report += `; ${route} second PHP ${second ?? "omitted"}, recorded ${recordedSecond ?? "omitted"}`;
		if(replayed.php === builds.php) assert.deepEqual(primary, recordedPrimary);
		else report += `; ${route} replayed on PHP ${replayed.php}, recorded on ${builds.php}`;
	}
	report += "; replay matches";
}
const digest = createHash("sha256");
for(const { route } of routes) digest.update(text(join(root, "ffi"), `${route}.json`));
console.log(`Verified PHP FFI evidence: ${report} (${digest.digest("hex").slice(0, 16)})`);

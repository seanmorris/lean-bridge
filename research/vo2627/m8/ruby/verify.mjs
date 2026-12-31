/**
 * Check the recorded Ruby evidence against the claims the report makes. No
 * package, Ruby or toolchain is used.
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

const here = import.meta.dirname;
const root = resolve(process.argv[2] ?? join(here, "evidence"));
const replay = process.argv[3] === undefined ? null : resolve(process.argv[3]);
const names = ["ordinary", "reviewed"];
const text = (directory, name) => readFileSync(join(directory, name), "utf8");
const sha256 = path => createHash("sha256").update(readFileSync(path)).digest("hex");
const routes = names.map(route => ({
	route
	, record: JSON.parse(text(root, `${route}.json`))
	, builds: JSON.parse(text(root, `${route}-ruby.json`))
	, release: JSON.parse(text(join(here, "../native/evidence", route), "release.json"))
}));

// What each suite must have counted, in either load order.
const counted = (checks, ruby, native) => ({ checks, rejected: ruby + native, refusedBy: { ruby, native } });
const expected = {
	layout: counted(369, 0, 0)
	, copies: counted(633, 70, 22)
	, dictionaries: counted(173, 14, 18)
	, views: counted(1091, 36, 211)
	, gc: counted(25, 0, 1)
	, isolation: counted(32, 3, 9)
};
// The deepest accepted value of each shape, in steps. M7 measured the same
// lines from C and JavaScript, and the PHP caller found them too.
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
// How each abrupt exit ends: exit status, signal, the uncaught error Ruby
// names, and what the caller of visit saw.
const guarded = {
	"return": [0, null, null, {}]
	, "exit": [7, null, null, {}]
	, "uncaught": [1, null, "RuntimeError", {}]
	, "stack": [1, null, "SystemStackError", {}]
	, "abort": [1, null, null, {}]
	, "raise-in-block": [0, null, null, { raised: "ArgumentError", readableAfter: true }]
	, "error-in-block": [1, null, "NameError", {}]
	, "exit-in-block": [9, null, null, {}]
	, "throw-in-block": [0, null, null, { value: "thrown", readableAfter: true }]
	, "break-in-block": [0, null, null, { value: "broken out", readableAfter: true }]
	, "return-in-block": [0, null, null, { raised: "LocalJumpError", readableAfter: true }]
	, "stack-in-block": [0, null, null, { raised: "SystemStackError", readableAfter: true }]
	, "timeout-in-block": [0, null, null, { raised: "Timeout::Error", readableAfter: true }]
	, "signal-in-block": [null, 15, null, {}]
};
// exit! ends the process at once, so no exit handler runs.
const immediate = { "exit-bang": 11, "exit-bang-in-block": 12 };
// The same visit without the client's Fiber and rescue.
const unguarded = {
	"unguarded-raise": { raised: "ArgumentError" }
	, "unguarded-break": { value: "broken out" }
};
// Installed files the two routes share, and files that carry a route's identity.
const shared = [
	"include/probe-graph-types.h"
	, "include/probe-graph.h"
	, "metadata/sizes.txt"
	, "lib/libleanshared.so"
	, "lib/libvo_copies.so"
];
const own = [
	"include/probe.h"
	, "include/views.h"
	, "lib/libvo_graph.so"
	, "lib/libvo_views.so"
];
const sources = ["lib/vo_graph.rb", "vo_graph.gemspec"];
let unloaded = 0;

for(const { route, record, builds, release } of routes)
{
	assert.equal(record.route, route);
	assert.equal(builds.route, route);
	assert.deepEqual(Object.keys(record), ["route", "identities", "package", "gem", "suites", "faults"]);

	// The package is the SDK the native control verified for this route, with
	// the Lean runtime its release record names.
	assert.equal(release.route, route);
	assert.deepEqual(Object.keys(record.package).sort(), [...shared, ...own].sort());
	for(const [file, digest] of Object.entries(record.package))
	{
		const recorded = file === "lib/libleanshared.so" ? release.anchors.runtime : release.files[file];
		assert.equal(digest, recorded, file);
	}
	assert.deepEqual(record.identities, { PROBE_ID: release.anchors.base, VO_COMPONENT: release.anchors.views });

	// The gem that ran was installed from the sources beside this file.
	assert.equal(record.gem.loadedFrom, "gems/vo_graph-0.1.0/lib/vo_graph.rb");
	assert.deepEqual(Object.keys(record.gem.sources), sources);
	for(const file of sources) assert.equal(record.gem.sources[file], sha256(join(here, "gem", file)), file);

	assert.deepEqual(Object.keys(record.suites), Object.keys(expected));
	for(const [suite, counts] of Object.entries(expected))
	{
		const report = record.suites[suite];
		assert.equal(report.host, "ruby-fiddle");
		assert.equal(report.suite, suite);
		// Both load orders ran, and the harness required equal reports.
		assert.deepEqual(report.orders, ["copies,views", "views,copies"]);
		assert.deepEqual({ checks: report.checks, rejected: report.rejected, refusedBy: report.refusedBy }, counts, suite);
		assert.equal(report.refusedBy.ruby + report.refusedBy.native, report.rejected);
		if(suite !== "layout") assert.equal(report.live, 0, suite);
	}
	const { layout, copies, dictionaries, views, gc, isolation } = record.suites;
	// The layout the client computes is the one the C compiler measured.
	assert.deepEqual([layout.types, layout.fields, layout.operations], [53, 198, 31]);
	assert.equal(Object.values(layout.kinds).reduce((sum, count) => sum + count, 0), 53);
	assert.equal(copies.operations, 26);
	assert.deepEqual(copies.depth, depth);
	assert.equal(copies.allocations, 3);
	assert.equal(dictionaries.keys, 22);
	assert.deepEqual([views.sites, views.owners, views.destroyWithLiveOwner], [7, 0, 0]);
	assert.equal(gc.compaction, true);
	// The other route cannot open in a process that holds this one.
	assert.equal(isolation.otherRouteViews, "status 5");

	// Abrupt exits. With the client's guard nothing stays pinned: the exit
	// handler found the one owner and its borrow, could still use the context,
	// and destroyed it with status 0.
	const scenarios = [...Object.keys(guarded), ...Object.keys(immediate), ...Object.keys(unguarded)];
	assert.deepEqual(Object.keys(record.faults).sort(), scenarios.sort());
	const held = { shutdown: true, ownersHeld: 1, slotsHeld: 2, usable: true };
	for(const [scenario, [exit, signal, error, seen]] of Object.entries(guarded))
		assert.deepEqual(record.faults[scenario], { exit, signal, error, ...seen, ...held, destroy: 0 }, scenario);
	for(const [scenario, exit] of Object.entries(immediate))
		assert.deepEqual(record.faults[scenario], { exit, signal: null, error: null, shutdown: false }, scenario);
	// Without the guard, Ruby jumped over the package's frame and the view stayed pinned.
	for(const [scenario, seen] of Object.entries(unguarded))
		assert.deepEqual(record.faults[scenario], { exit: 0, signal: null, error: null, ...seen, ...held, destroy: 7 }, scenario);

	// Unloading. The client never closes a library handle and never ended
	// with a signal. The count for the closing control is chance.
	const { runsEach, endedWithASignal } = builds.unload;
	assert.ok(runsEach > 0);
	assert.deepEqual(Object.keys(endedWithASignal), ["client", "closing"]);
	assert.equal(endedWithASignal.client, 0);
	unloaded += endedWithASignal.closing;
}

// The two authoring routes give the same observations and differ in identity.
const [ordinary, reviewed] = routes.map(({ record }) => record);
for(const part of ["gem", "suites", "faults"]) assert.deepEqual(ordinary[part], reviewed[part]);
for(const file of shared) assert.equal(ordinary.package[file], reviewed.package[file], file);
for(const file of own) assert.notEqual(ordinary.package[file], reviewed.package[file], file);
for(const name of ["PROBE_ID", "VO_COMPONENT"]) assert.notEqual(ordinary.identities[name], reviewed.identities[name]);

const total = Object.values(expected).reduce((sum, counts) => sum + counts.checks, 0);
let report = `${total} checks per route and load order`;
report += `; ${unloaded} recorded control runs ended with a signal after closing the libraries`;

if(replay !== null)
{
	// A replay must reproduce the version-free record byte for byte.
	let compared = 0;
	for(const { route, builds } of routes)
	{
		assert.ok(existsSync(join(replay, `${route}.json`)), route);
		const kept = text(root, `${route}.json`);
		const again = text(replay, `${route}.json`);
		if(again !== kept)
		{
			const [before, after] = [JSON.parse(kept), JSON.parse(again)];
			const parts = Object.keys(before).filter(key => JSON.stringify(before[key]) !== JSON.stringify(after[key]));
			assert.fail(`The ${route} replay differs in: ${parts.join(", ")}`);
		}
		// The Ruby record names versions and chance counts. Only the count that
		// must be zero is required.
		const replayed = JSON.parse(text(replay, `${route}-ruby.json`));
		assert.equal(replayed.unload.endedWithASignal.client, 0);
		assert.ok(replayed.unload.runsEach > 0);
		const hashes = new Map([[builds.ruby, builds.gemArchive], [builds.sameOn, builds.otherGemArchive]]);
		assert.equal(replayed.gemArchive, hashes.get(replayed.ruby));
		if(replayed.sameOn) assert.equal(replayed.otherGemArchive, hashes.get(replayed.sameOn));
		const { closing } = replayed.unload.endedWithASignal;
		report += `; ${route} replayed on Ruby ${replayed.ruby}`;
		if(replayed.sameOn !== undefined) report += ` and ${replayed.sameOn}`;
		if(replayed.ruby !== builds.ruby) report += ` (recorded on ${builds.ruby})`;
		report += `, ${closing} of ${replayed.unload.runsEach} closing runs ended with a signal`;
		compared++;
	}
	assert.equal(compared, routes.length, "Incomplete replay");
	report += "; replay matches";
}
const digest = createHash("sha256");
for(const { route } of routes) digest.update(text(root, `${route}.json`));
console.log(`Verified Ruby evidence: ${report} (${digest.digest("hex").slice(0, 16)})`);

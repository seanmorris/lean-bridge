/**
 * Check the recorded .NET evidence against the claims the report makes. No
 * package, SDK or toolchain is used.
 *
 * The first argument is the evidence directory, which defaults to the one
 * beside this file. A second directory, if given, holds the records a replay
 * wrote. Those must equal the recorded ones.
 *
 * @file
 */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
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
	, builds: JSON.parse(text(root, `${route}-dotnet.json`))
	, release: JSON.parse(text(join(here, "../native/evidence", route), "release.json"))
}));

// What each suite must have counted, in either load order.
const counted = (checks, dotnet, native) => ({ checks, rejected: dotnet + native, refusedBy: { dotnet, native } });
const expected = {
	layout: counted(369, 0, 0)
	, copies: counted(645, 76, 17)
	, dictionaries: counted(166, 15, 16)
	, views: counted(1003, 16, 209)
	, disposal: counted(32, 0, 3)
	, isolation: counted(24, 3, 11)
	, dedicated: counted(8, 1, 2)
};
// The deepest accepted value of each shape, in steps. The C, JavaScript, PHP
// and Ruby callers found the same lines.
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
// A handler on the owning thread found the one owner and its borrow, could
// still use the context, and destroyed it with this status.
const held = { onOwningThread: true, ownersHeld: 1, slotsHeld: 2, usable: true };
// ProcessExit runs on another thread, which the package would refuse.
const elsewhere = { shutdown: "ProcessExit", onOwningThread: false };
const ended = (exit, signal, announced) => ({ exit, signal, announced });
const crash = "Unhandled exception";
const faults = {
	"return": { ...ended(0, null, null), ...elsewhere }
	, "disposed": { ...ended(0, null, null), ownersAfterDispose: 0, destroyBeforeExit: 0, ...elsewhere }
	, "exit": { ...ended(7, null, null), ...elsewhere }
	, "uncaught": { ...ended(null, 6, crash), shutdown: "UnhandledException", ...held, destroy: 0 }
	, "stack": { ...ended(null, 6, "Stack overflow"), shutdown: null }
	, "failfast": { ...ended(null, 6, "Process terminated"), shutdown: null }
	, "throw-in-block": { ...ended(0, null, null), raised: "ArgumentException", readableAfter: true, ...elsewhere }
	, "error-in-block": { ...ended(null, 6, crash), shutdown: "UnhandledException", ...held, destroy: 0 }
	, "exit-in-block": { ...ended(9, null, null), ...elsewhere }
	, "stack-in-block": { ...ended(null, 6, "Stack overflow"), shutdown: null }
	, "signal-in-block": { ...ended(143, null, null), ...elsewhere }
	// Without the client's catch the exception stops the process inside the
	// package's frame, with the view still pinned.
	, "unguarded-throw": { ...ended(null, 6, crash), shutdown: "UnhandledException", ...held, destroy: 7 }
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
const libraries = ["libleanshared.so", "libvo_copies.so", "libvo_graph.so", "libvo_views.so"];
const sources = ["package", "caller"].flatMap(directory => readdirSync(join(here, directory)).sort().map(file => `${directory}/${file}`));
let freed = 0;

for(const { route, record, builds, release } of routes)
{
	assert.equal(record.route, route);
	assert.equal(builds.route, route);
	assert.deepEqual(Object.keys(record), ["route", "identities", "package", "client", "suites", "faults"]);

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

	// The client that ran was restored from the package cache, and it was
	// built from the sources beside this file.
	assert.equal(record.client.restoredFrom, "packages/vograph/0.1.0/lib/net8.0/VoGraph.dll");
	assert.deepEqual(Object.keys(record.client.sources).sort(), [...sources].sort());
	for(const file of sources) assert.equal(record.client.sources[file], sha256(join(here, file)), file);

	assert.deepEqual(Object.keys(record.suites), Object.keys(expected));
	for(const [suite, counts] of Object.entries(expected))
	{
		const report = record.suites[suite];
		assert.equal(report.host, "dotnet-pinvoke");
		assert.equal(report.suite, suite);
		// Both load orders ran, and the harness required equal reports.
		assert.deepEqual(report.orders, ["copies,views", "views,copies"]);
		assert.deepEqual({ checks: report.checks, rejected: report.rejected, refusedBy: report.refusedBy }, counts, suite);
		assert.equal(report.refusedBy.dotnet + report.refusedBy.native, report.rejected);
		if(suite !== "layout") assert.equal(report.live, 0, suite);
	}
	const { layout, copies, dictionaries, views, isolation } = record.suites;
	// The layout the client computes is the one the C compiler measured.
	assert.deepEqual([layout.types, layout.fields, layout.operations], [53, 198, 31]);
	assert.equal(Object.values(layout.kinds).reduce((sum, count) => sum + count, 0), 53);
	assert.equal(copies.operations, 26);
	assert.deepEqual(copies.depth, depth);
	assert.equal(copies.allocations, 3);
	assert.equal(dictionaries.keys, 22);
	assert.deepEqual([views.sites, views.owners, views.destroyWithLiveOwner], [7, 0, 0]);
	// The other route cannot open in a process that holds this one.
	assert.equal(isolation.otherRouteViews, "status 5");

	// Abrupt exits, exactly as recorded.
	assert.deepEqual(Object.keys(record.faults), Object.keys(faults));
	for(const [scenario, seen] of Object.entries(faults)) assert.deepEqual(record.faults[scenario], seen, scenario);

	// Unloading. The client never frees a library, keeps all four mapped and
	// never ended with a signal. The control unmapped all four. Whether it
	// then ends with a signal is chance.
	const { runsEach, endedWithASignal, stillMappedAtExit } = builds.unload;
	assert.ok(runsEach > 0);
	assert.deepEqual(Object.keys(endedWithASignal), ["client", "freeing"]);
	assert.equal(endedWithASignal.client, 0);
	assert.deepEqual(stillMappedAtExit, { client: libraries, freeing: [] });
	assert.match(builds.assembly, /^[0-9a-f]{64}$/);
	freed += endedWithASignal.freeing;
}

// The two authoring routes give the same observations and differ in identity.
const [ordinary, reviewed] = routes.map(({ record }) => record);
for(const part of ["client", "suites", "faults"]) assert.deepEqual(ordinary[part], reviewed[part]);
for(const file of shared) assert.equal(ordinary.package[file], reviewed.package[file], file);
for(const file of own) assert.notEqual(ordinary.package[file], reviewed.package[file], file);
for(const name of ["PROBE_ID", "VO_COMPONENT"]) assert.notEqual(ordinary.identities[name], reviewed.identities[name]);
assert.equal(routes[0].builds.assembly, routes[1].builds.assembly);

const total = Object.values(expected).reduce((sum, counts) => sum + counts.checks, 0);
let report = `${total} checks per route and load order`;
report += `; ${freed} recorded control runs ended with a signal after freeing the libraries`;

if(replay !== null)
{
	// A replay must reproduce the version-free record byte for byte.
	let compared = 0;
	for(const { route, builds } of routes)
	{
		if(!existsSync(join(replay, `${route}.json`))) continue;
		const kept = text(root, `${route}.json`);
		const again = text(replay, `${route}.json`);
		if(again !== kept)
		{
			const [before, after] = [JSON.parse(kept), JSON.parse(again)];
			const parts = Object.keys(before).filter(key => JSON.stringify(before[key]) !== JSON.stringify(after[key]));
			assert.fail(`The ${route} replay differs in: ${parts.join(", ")}`);
		}
		// The .NET record names versions and chance counts. Only what must
		// hold on any run is required.
		const replayed = JSON.parse(text(replay, `${route}-dotnet.json`));
		assert.equal(replayed.unload.endedWithASignal.client, 0);
		assert.deepEqual(replayed.unload.stillMappedAtExit, { client: libraries, freeing: [] });
		report += `; ${route} replayed on .NET ${replayed.runtime}`;
		if(replayed.runtime !== builds.runtime) report += ` (recorded on ${builds.runtime})`;
		if(replayed.assembly !== builds.assembly) report += ", another assembly";
		report += `, ${replayed.unload.endedWithASignal.freeing} of ${replayed.unload.runsEach} freeing runs ended with a signal`;
		compared++;
	}
	assert.ok(compared > 0, "The replay directory holds no record");
	report += "; replay matches";
}
const digest = createHash("sha256");
for(const { route } of routes) digest.update(text(root, `${route}.json`));
console.log(`Verified .NET evidence: ${report} (${digest.digest("hex").slice(0, 16)})`);

/**
 * Check the recorded PHP-Wasm evidence against the claims the report makes.
 * No package, PHP or toolchain is used.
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
import { canonical, digest } from "../../m3/common.mjs";
import { derive, differences } from "./suites.mjs";

const here = import.meta.dirname;
const root = resolve(process.argv[2] ?? join(here, "evidence"));
const replay = process.argv[3] === undefined ? null : resolve(process.argv[3]);
const names = ["ordinary", "reviewed"];
const text = (directory, name) => readFileSync(join(directory, name), "utf8");
const json = (directory, name) => JSON.parse(text(directory, name));
const sha256 = bytes => createHash("sha256").update(bytes).digest("hex");
const without = (object, keys) => Object.fromEntries(Object.entries(object).filter(([key]) => !keys.includes(key)));
const routes = names.map(route => ({
	route
	, record: json(root, `${route}.json`)
	, host: json(root, `${route}-host.json`)
	, release: json(join(root, route), "release.json")
	, native: json(join(here, "../native/evidence", route), "release.json")
	, ffi: json(join(here, "../php/evidence/ffi"), `${route}.json`)
}));

// What each caller must have counted, in every loading mode and typing mode.
const counted = (checks, php, native) => ({ checks, rejected: php + native, refusedBy: { php, native } });
const expected = {
	copies: counted(624, 73, 17)
	, dictionaries: counted(180, 13, 16)
	, integers: counted(319, 11, 0)
	, views: counted(1025, 24, 208)
	, layout: counted(254, 7, 0)
};
const four = ["startup strict", "startup weak", "lazy strict", "lazy weak"];
const typed = { strict: "refused", weak: "coerced" };
// The deepest accepted value of each shape, in steps: the lines every other
// caller found on 64 bits.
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
const sizes = {
	probe_scalar_nat_t: 16
	, probe_checked_nat_t: 40
	, probe_tree_t: 28
	, probe_nested_tree_t: 36
	, probe_tree_entries_t: 24
};
// How many places each derived file differs from its FFI original.
const derivedFrom = { "Check.php": 2, "copies.php": 9, "dictionaries.php": 3, "views.php": 2 };

// One half of the package, with the other half not registered.
const alone = [["copies", "startup", 3], ["copies", "lazy", 3], ["views", "startup", 4], ["views", "lazy", 4]].map(([present, mode, checks]) => ({
	mode
	, host: "php-wasm"
	, suite: "alone"
	, intSize: 4
	, ...counted(checks, 0, 0)
	, present
	, arrived: mode === "startup" ? "startup" : "dl"
}));
// Both halves: what php.ini names, what dl() may load, the order of first
// use, and the order in which PHP-Wasm then asked for the two extensions.
const both = [
	[["copies", "views"], [], "copies,views", "copies,views"]
	, [["views", "copies"], [], "views,copies", "views,copies"]
	, [[], ["copies", "views"], "copies,views", "copies,views"]
	, [[], ["copies", "views"], "views,copies", "views,copies"]
	, [["copies"], ["views"], "copies,views", "copies,views"]
	, [["copies"], ["views"], "views,copies", "copies,views"]
	, [["views"], ["copies"], "copies,views", "views,copies"]
	, [["views"], ["copies"], "views,copies", "views,copies"]
].map(([startup, lazy, order, requested]) => ({
	startup
	, lazy
	, order: order.split(",")
	, requested: requested.split(",").map(role => `php8.4-vo_${role}.so`)
	, host: "php-wasm"
	, suite: "loading"
	, intSize: 4
	, ...counted(29, 0, 2)
	// vo_open refused both wrong component identities as invalid.
	, refusedContext: [1, 1]
	, live: 0
}));

// Abrupt ends. `held` is what the next run found through the context's
// holder. `gone` is what the client's destructor reported once PHP had
// destroyed the Views object. A new context worked in every case that
// left PHP running.
const opened = { owners: 1, slots: 2 };
const inside = { inside: true, destroyWhileVisiting: 7 };
const works = { worksAfter: true, newContextDestroy: 0 };
const held = destroy => ({ viewsPresent: true, destructorRan: false, contextKept: true, owners: 1, slots: 2, destroy, ...works });
const gone = { viewsPresent: true, destructorRan: true, destructor: { owners: 0, destroy: 0 }, ...works };
const fault = (scenario, said, ended, rest) => ({ scenario, views: "startup", opened, said, exit: 0, crash: null, announced: null, ...ended, ...rest });
const redeclared = "Cannot redeclare function vo_declared_twice";
const terminated = "ExitStatus: Program terminated with exit(1)";
const faults = [
	fault("return", [{ finished: true }], {}, { nextRun: held(0), afterRefresh: gone })
	, fault("return", [{ finished: true }], {}, { afterRefresh: gone })
	, fault("closed", [{ destroy: 0 }, { finished: true }], {}, {
		nextRun: { viewsPresent: true, destructorRan: false, contextKept: false, ...works }
		, afterRefresh: gone
	})
	, fault("throw-in-block", [inside, { caught: "thrown inside a visit", readableAfter: true }, { finished: true }], {}, {
		nextRun: held(0)
		, afterRefresh: gone
	})
	// The exception surfaced after the package had returned and unpinned.
	, fault("uncaught-in-block", [inside], { exit: 2, announced: "Uncaught DomainException" }, { nextRun: held(0), afterRefresh: gone })
	// After exit PHP runs nothing more in this instance until a refresh.
	// exit unwinds like an exception, so the package unpins without the guard.
	, fault("exit-in-block", [inside], {}, { nextRun: null, afterRefresh: gone })
	, fault("exit-in-block-unguarded", [inside], {}, { nextRun: null, afterRefresh: gone })
	// A refresh removes an extension that dl() loaded. Loading it again works.
	, {
		...fault("exit-in-block", [inside], {}, { nextRun: null, afterRefresh: { ...gone, viewsPresent: false, loadedAgain: true } })
		, views: "dl"
	}
	// A fatal error is a jump. The guard stops it at the callback's edge, and
	// the context can be destroyed afterwards. PHP runs no destructor then.
	, fault("fatal-in-block", [inside], { exit: 1, announced: redeclared }, {
		nextRun: held(0)
		, afterRefresh: { viewsPresent: true, destructorRan: false, contextKept: false, ...works }
	})
	// Without the guard the jump skips the package's frame. The visit never
	// ends, and the context refuses to be destroyed for good.
	, fault("fatal-in-block-unguarded", [inside], { exit: 1, announced: redeclared }, { nextRun: held(7), afterRefresh: held(7) })
	// dl() suspends PHP-Wasm to load a module. It cannot resume through the
	// package's frame, and the instance is lost.
	, fault("load-in-block", [inside], { exit: null, crash: "RuntimeError: unreachable" }, { nextRun: { lost: true }, afterRefresh: { lost: true } })
	// Endless recursion uses up the memory and PHP-Wasm terminates.
	, fault("recursion-in-block", [inside], { exit: null, crash: terminated }, { nextRun: { crash: terminated }, afterRefresh: { crash: terminated } })
];

// What this PHP is. The second half is the same instance after a refresh.
const php = { php: "8.4.1", intSize: 4, intMax: 2147483647, threadSafe: false, sapi: "embed" };
const extensions = { ffi: false, gmp: false, bcmath: true, mbstring: false, fibers: true, dl: true, enableDl: "1", stderrConstant: false };
const facts = {
	before: {
		...php
		, ...extensions
		, blocks: 2
		, viewsLoaded: true
		, viewsBlocks: 1
		, freed2000Levels: true
		// The limit was set and then not enforced.
		, memoryLimitNow: "8M"
		, allocatedPastLimit: 33554432
	}
	// The startup extension and both extensions' C state are still there.
	// The PHP functions of the one dl() loaded are not, until dl() runs again.
	, afterRefresh: { ...php, ...extensions, copiesPresent: true, blocks: 2, viewsPresent: false, viewsLoadedAgain: true, viewsBlocks: 1 }
};

const shared = ["include/probe-graph-types.h", "include/probe-graph.h", "lib/php8.4-vo_copies.so"];
const own = ["include/probe.h", "include/views.h", "lib/libvo_graph.so", "lib/php8.4-vo_views.so"];
const sources = [
	"client/Vo.php"
	, ...["integers", "layout", "loading", "alone", "faults", "after", "facts"].map(name => `callers/${name}.php`)
	, "suites.mjs"
	, "vowasm.c"
	, "generate.mjs"
	, "lower32.mjs"
	, "build.sh"
];

for(const { route, record, host, release, native, ffi } of routes)
{
	assert.equal(record.route, route);
	assert.deepEqual(Object.keys(record), ["route", "wordBits", "identities", "widerIdentities", "package", "sources", "derived", "php", "suites", "alone", "loading", "faults"]);
	assert.equal(record.wordBits, 32);

	// The release: the same fixture as the verified native package of this
	// route, lowered to 32 bits by the product generator.
	assert.deepEqual([release.route, release.wordBits, release.target], [route, 32, "wasm32-unknown-emscripten"]);
	assert.equal(release.compiler, "3.1.68 (ceee49d2ecdab36a3feb85a684f8e5a453dde910)");
	assert.equal(release.runtime.pins.leanCommit, "6be762c4573d467cf3159beda61a8e74cc269a36");
	assert.equal(release.runtime.pins.phpVersion, "8.4.1");
	assert.equal(Object.keys(release.std).length, 8);
	assert.ok("Std.Data.HashMap.Basic.o" in release.std);
	assert.equal(release.identities.PROBE_ID.from, native.anchors.base);
	assert.equal(release.identities.VO_COMPONENT.from, native.anchors.views);
	assert.equal(release.fixture["request.json"], native.anchors.request);
	// The two graph headers are the native ones. Only the transport differs.
	for(const name of ["include/probe-graph-types.h", "include/probe-graph.h"]) assert.equal(release.files[name], native.files[name], name);
	// A 32-bit identity is the 64-bit one, the width and the 32-bit transport.
	const adapter = release.lowering["native.c"];
	for(const { from, to } of Object.values(release.identities))
	{
		assert.equal(to, digest(canonical({ base: from, wordBits: 32, adapter })));
		assert.notEqual(to, from);
	}
	assert.deepEqual(record.identities, { PROBE_ID: release.identities.PROBE_ID.to, VO_COMPONENT: release.identities.VO_COMPONENT.to });
	assert.deepEqual(record.widerIdentities, { PROBE_ID: native.anchors.base, VO_COMPONENT: native.anchors.views });

	// The installed files are the released ones, with the shared runtime.
	const runtime = `lib/${release.runtime.library.split("/").pop()}`;
	assert.deepEqual(Object.keys(record.package).sort(), [...shared, ...own, runtime].sort());
	for(const [file, hash] of Object.entries(record.package)) assert.equal(hash, release.files[file] ?? release.runtimeFiles[file], file);

	// The client and the callers are the files beside this one, and the
	// derived suites are the FFI suites with the recorded differences.
	assert.deepEqual(Object.keys(record.sources), sources);
	for(const file of sources) assert.equal(record.sources[file], sha256(readFileSync(join(here, file))), file);
	assert.deepEqual(Object.keys(record.derived), Object.keys(derivedFrom));
	for(const [file, count] of Object.entries(derivedFrom))
	{
		assert.equal(differences[file].length, count, file);
		assert.deepEqual(record.derived[file], { differences: count, sha256: sha256(derive(file)) }, file);
	}

	assert.deepEqual(Object.keys(record.suites), Object.keys(expected));
	for(const [suite, counts] of Object.entries(expected))
	{
		const report = record.suites[suite];
		assert.deepEqual([report.host, report.suite, report.intSize], ["php-wasm", suite, 4]);
		assert.deepEqual({ checks: report.checks, rejected: report.rejected, refusedBy: report.refusedBy }, counts, suite);
		// Every run gave this one report: the harness required it.
		assert.deepEqual(report.runs, suite === "layout" ? ["startup", "lazy"] : four);
		if(suite !== "layout") assert.equal(report.live, 0, suite);
	}
	const { copies, dictionaries, integers, views, layout } = record.suites;
	for(const suite of [copies, dictionaries, views]) assert.deepEqual(suite.typedCallerWithInt, typed);
	assert.deepEqual([copies.operations, copies.allocations], [26, 3]);
	assert.deepEqual(copies.depth, depth);
	assert.deepEqual([dictionaries.keys, dictionaries.keysPhpMadeInt], [22, 5]);
	assert.equal(integers.numbers, 63);
	assert.deepEqual([views.sites, views.owners, views.destroyWithLiveOwner], [7, 0, 0]);
	assert.deepEqual([layout.types, layout.fields, layout.functions], [53, 198, 63]);
	assert.deepEqual(layout.sizes, sizes);

	// The three installed suites count what the same suites counted through
	// FFI on 64-bit PHP: every field of that report but the host and its width.
	for(const suite of ["copies", "dictionaries", "views"])
	{
		for(const typing of ["strict", "weak"])
		{
			const theirs = ffi.suites[suite][typing], mine = record.suites[suite];
			assert.deepEqual([theirs.host, theirs.intSize], ["php-ffi", 8]);
			const apart = ["host", "intSize", "typedCallerWithInt"];
			if(suite === "views")
			{
				assert.deepEqual(theirs.refusedBy, { php: 26, native: 206 });
				assert.deepEqual(mine.refusedBy, { php: 24, native: 208 });
				apart.push("refusedBy");
			}
			assert.deepEqual(without(mine, [...apart, "runs"]), without(theirs, apart), `${suite} ${typing}`);
			assert.equal(mine.typedCallerWithInt[typing], theirs.typedCallerWithInt);
		}
	}

	assert.deepEqual(record.alone, alone);
	assert.deepEqual(record.loading, both);
	assert.deepEqual(record.faults, faults);
	assert.deepEqual(record.php, facts);

	// The host record of the recorded run. A nested array PHP cannot free
	// is a limit of the JavaScript engine, so it is kept apart.
	assert.equal(host.route, route);
	assert.match(host.node, /^v\d+\.\d+\.\d+$/u);
	assert.equal(host.phpWasm, "php-wasm 0.1.0");
	assert.equal(host.php, "8.4.1");
	assert.match(host.phpBinary.sha256, /^[0-9a-f]{64}$/u);
	assert.equal(host.freeingNestedArrays["2000"], "freed");
	assert.equal(host.freeingNestedArrays["20000"], "RangeError: Maximum call stack size exceeded");
}

// The two authoring routes give the same observations and differ in identity.
const [ordinary, reviewed] = routes.map(({ record }) => record);
for(const part of ["sources", "derived", "php", "suites", "alone", "loading", "faults"]) assert.deepEqual(ordinary[part], reviewed[part], part);
for(const file of shared) assert.equal(ordinary.package[file], reviewed.package[file], file);
for(const file of own) assert.notEqual(ordinary.package[file], reviewed.package[file], file);
for(const name of ["PROBE_ID", "VO_COMPONENT"]) assert.notEqual(ordinary.identities[name], reviewed.identities[name]);
assert.equal(routes[0].release.archives["runtime.tgz"], routes[1].release.archives["runtime.tgz"]);
assert.notEqual(routes[0].release.archives["sdk.tgz"], routes[1].release.archives["sdk.tgz"]);
assert.deepEqual(routes[0].host.phpBinary, routes[1].host.phpBinary);

const total = Object.values(expected).reduce((sum, counts) => sum + counts.checks, 0);
let report = `${total} checks per route, at startup and through dl()`;
report += `; ${both.length} loading arrangements; ${faults.length} abrupt ends`;

if(replay !== null)
{
	// A replay must reproduce the record byte for byte.
	let compared = 0;
	for(const { route, host } of routes)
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
		const replayed = json(replay, `${route}-host.json`);
		report += `; ${route} replayed on Node ${replayed.node} in ${replayed.seconds} s`;
		if(replayed.phpBinary.sha256 !== host.phpBinary.sha256) report += ", another PHP binary";
		if(JSON.stringify(replayed.freeingNestedArrays) !== JSON.stringify(host.freeingNestedArrays)) report += `, nested arrays: ${JSON.stringify(replayed.freeingNestedArrays)}`;
		compared++;
	}
	assert.ok(compared > 0, "The replay directory holds no record");
	report += "; replay matches";
}
const fingerprint = createHash("sha256");
for(const { route } of routes) fingerprint.update(text(root, `${route}.json`));
console.log(`Verified PHP-Wasm evidence: ${report} (${fingerprint.digest("hex").slice(0, 16)})`);

/** @file Inventory installed results before comparing them with release builds. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { isDeepStrictEqual } from "node:util";
import { sha256 } from "../../../src/capsule/node.mjs";
import { checkedRecordPerlConfigurations } from "../../../tests/helpers/checked-record-perl-install.mjs";
import { workerSource } from "./worker-source.mjs";

export const families = {
	npm: ["node-javascript", "node-typescript", "browser-javascript", "browser-react", "browser-worker"]
	, php: ["php-native", "php-wasm"]
	, jvm: ["java", "kotlin"]
	, rust: ["rust"]
	, c: ["c"]
	, cpp: ["cpp"]
	, dotnet: ["dotnet"]
	, python: ["python"]
	, ruby: ["ruby"]
	, perl: ["perl"]
	, wit: ["wit-wasi"]
};
const browsers = {
	"browser-javascript": "browser"
	, "browser-react": "react"
	, "browser-worker": "worker"
};
const coordinates = {
	intervals: "intervals", callbacksubtypes: "callbacksubtypes"
	, borrow: "@owned/borrow", transfer: "@owned/transfer"
};
const digest = value => assert.match(value, /^[a-f0-9]{64}$/u);
const same = (actual, expected, label) => {
	if(!isDeepStrictEqual(actual, expected)) throw new Error(label);
};

const select = (rows, predicate) => {
	const matches = rows.filter(predicate);
	assert.equal(matches.length, 1, "Expected one observation, got " + matches.length);
	return matches[0];
};
const routes = ["ordinary", "reviewed"];
const engines = ["chromium", "firefox", "webkit"];
const rejection = {
	intervals: "interval.reversed"
	, callbacksubtypes: "validation.callback.recovery"
	, borrow: 1, transfer: "TypeError"
};
const browserSources = { browser: "web-calls.mjs", react: "react.mjs", worker: "worker-page.mjs" };
const sourceHash = file => sha256(readFileSync(new URL(file, import.meta.url)));

const checkBrowser = (client, engine, profile, name) => {
	const react = profile === "browser-react";
	const owned = coordinates[name].startsWith("@owned/");
	assert.equal(client.rejection, react ? String(rejection[name]) : rejection[name], engine + ": incorrect rejection");
	if(react)
	{
		assert.equal(client.cleanups, 6, engine + ": missed React cleanup");
		assert.equal(client.canceled, 2, engine + ": wrong canceled effect count");
		assert.equal(client.released, owned ? 6 : 0, engine + ": incorrect released owner count");
	}
	if(profile === "browser-worker")
	{
		assert.equal(client.workerSha256, sha256(workerSource(coordinates[name])), engine + ": stale worker source");
		assert.equal(client.workers, 2, engine + ": expected two workers");
		assert.equal(client.workerModules, 2, engine + ": expected runtime and component Wasm");
		assert.equal(client.foreignToken, "rejected", engine + ": foreign token was not rejected");
		if(owned) assert.ok(["uncloneable", "rejected"].includes(client.ticket), engine + ": ticket crossed worker boundary");
		else assert.equal(client.ticket, null, engine + ": unexpected ticket");
	}
};

const npmClient = (read, profile, route, name) => {
	const node = read("node", profile, "npm");
	const matches = row => row.route === route && row.coordinate === coordinates[name];
	const row = select(node.evidence, matches);
	for(const hash of [node.runtimeSha256, row.componentSha256, row.checkedSha256, row.bindingIrSha256, row.receiptSha256])
		digest(hash);
	assert.equal(row.checkSha256, sourceHash(name + ".mjs"), "Stale JavaScript example");
	if(profile === "node-javascript")
	{
		if(name === "intervals")
		{
			assert.equal(new Set(row.claims).size, 4);
			row.claims.forEach(digest);
		}
	}
	else if(profile === "node-typescript")
	{
		assert.equal(row.typescriptSha256, sourceHash(name + ".mts"), "Stale TypeScript example");
		const js = read("node", "node-javascript", "npm");
		assert.equal(node.runtimeSha256, js.runtimeSha256, "Different runtime from Node");
		const original = select(js.evidence, matches);
		same(row, { ...original, typescriptSha256: row.typescriptSha256 }, "TypeScript used a different Node installation");
		same(node.compiler, { modes: ["NodeNext", "Bundler"], strict: true, skipLibCheck: false, types: [] }, "Unexpected TypeScript options");
	}
	else
	{
		const browser = read(browsers[profile], profile, "npm");
		assert.equal(browser.checksSha256, sourceHash(browserSources[browsers[profile]]), "Stale browser example");
		assert.equal(browser.runtimeSha256, node.runtimeSha256, "Different runtime from Node");
		assert.equal(browser.runs.length, engines.length);
		for(const engine of engines)
		{
			const run = select(browser.runs, entry => entry.engine === engine);
			assert.equal(run.clients.length, 8);
			const client = select(run.clients, matches);
			if(row.gate || client.gate) same(client.gate, row.gate, engine + ": different release candidate from Node");
			assert.equal(client.componentSha256, row.componentSha256, engine + ": different component from Node");
			checkBrowser(client, engine, profile, name);
		}
	}
	assert.equal(node.evidence.length, 8);
	return {
		component: row.componentSha256, runtime: node.runtimeSha256
		, binding: row.bindingIrSha256, receipt: row.receiptSha256
		, ...row.gate && { gate: row.gate, checkedSha256: row.checkedSha256 }
		, receiptKind: name === "borrow" || name === "transfer" ? "set" : "component"
	};
};

const phpContexts = ["node", "chromium"].flatMap(engine =>
	[engine === "node" ? "embedded" : "bundled", "composer"].flatMap(mode =>
		["startup", "lazy"].flatMap(loading =>
			["weak", "strict"].map(strict => [engine, mode, loading, strict].join("/")))));

const phpClient = (row, profile, name) => {
	const native = profile === "php-native";
	if(native) same(row.calls.map(call => call.strict).sort(), [0, 1], "Missing strict or weak caller");
	else same(row.calls.toSorted(), phpContexts.toSorted(), "Expected all sixteen Wasm contexts");
	for(const call of native ? row.calls : [row.observation])
	{
		if(name === "intervals")
		{
			assert.equal(call.issue.code, "interval.reversed");
			same(call.issue.path, [1, 2, "hi"], "Unexpected endpoint path");
			assert.equal(call.width, "7");
		}
		else if(name === "callbacksubtypes")
			same(call.issues.map(issue => issue.code), [
				"validation.callback.recovery", "validation.callback.result"
				, "validation.closure.argument", "validation.closure.argument"
			], "Unexpected PHP callback results");
		else assert.equal(call.serial, "42");
	}
};

/**
 * Match a client to its report, including examples sharing one file.
 *
 * @param family - Generator family.
 * @param profile - Installed language or runtime.
 * @param name - Example under test.
 */
export const sourceFor = (family, profile, name) => {
	if(family === "php") return (profile === "php-native" ? "php-" : "php-wasm-") + name;
	if(["rust", "wit", "perl"].includes(family)) return family + "-" + name;
	if(family === "ruby" && name === "intervals") return "ruby-copies";
	if(name === "callbacksubtypes") return family + "-callbacks";
	if(name === "intervals") return family + "-intervals";
	return family + (family === "jvm" ? "-ownership" : "-owned");
};

// Check the result of each installed example. The client runners check the
// individual assertions, including the cases behind the two WIT counts.
const savedWidth = "Saved width: 7\nCurrent width: 17";
const owner = "Owner checks passed";
const retained = "rejected=1 expired=4 retained=42";
const outputs = {
	intervals: {
		c: 'interval.reversed [1,2,"hi"] widths=7,0,2'
		, cpp: savedWidth, dotnet: savedWidth, wit: 86
		, rust: "interval.reversed [1, 2, hi] recovered=7,0,2"
		, jvm: "interval.reversed [hi]\n".repeat(2)
			+ "interval.reversed [1, 2, hi]\n".repeat(2) + "width=7 snapshot=7"
		, python: [savedWidth, "interval.reversed (0, 0, 'hi')"]
		, ruby: ["[[7]]\n[[17]]", '["interval.reversed", [1, 0, "hi"]]']
		, perl: ["7\n17", "interval.reversed: rows.1.0.hi"]
	}
	, borrow: {
		c: owner, cpp: "42", wit: owner, jvm: retained
		, rust: "rejected=borrow,ancestor expired=true retained=42 closure=42"
		, dotnet: "A borrowed ticket can't be transferred.\n42"
		, python: "A borrowed ticket cannot be transferred.\n42"
		, ruby: "A view cannot transfer its owner.\n42"
		, perl: ["Cannot transfer a view.\nView expired.\n42"]
	}
	, transfer: {
		c: owner, cpp: "transferred", wit: owner, jvm: retained, dotnet: "transferred"
		, rust: "rejected=duplicate expired=true retained=42 callbacks=1"
		, python: "42\ntransferred", ruby: "42\n42\ntrue", perl: ["42\nclosed\n42"]
	}
	, callbacksubtypes: {
		c: "Callback checks passed", cpp: "Callback checks passed", wit: 63
		, dotnet: "validation.callback.result\nvalidation.closure.argument\n3"
		, jvm: "fallback=0 replies=1 path=[1, value] recovered=1 closed=true"
		, rust: "fallback=0 replies=2 path=[1, value] recovered=1 closed=true"
		, python: ["validation.callback.recovery ('recovery',)\n2", "validation.closure.argument 0\n3"]
		, perl: ["validation.callback.recovery\n2", "validation.closure.argument: 0.1.value"]
		, ruby: ['["validation.callback.recovery", ["recovery"]]\n2', '["validation.closure.argument", [1, "value"]]\nnil']
	}
};

const installed = (read, family, profile, route, name) => {
	if(family === "npm") return npmClient(read, profile, route, name);
	const source = sourceFor(family, profile, name);
	const records = read(source, profile, family);
	const combined = /-(?:owned|ownership|copies)$/u.test(source);
	const selected = records.filter(row => row.route === route && (!combined || row.name === name)
		&& (family !== "jvm" || row.language === profile));
	if(family === "perl")
		same(selected.map(r => r.configuration).sort(), checkedRecordPerlConfigurations.toSorted(), "Missing Perl ABI");
	else assert.equal(selected.length, 1, "Expected one installed result, got " + selected.length);
	const [first] = selected;
	for(const row of selected)
	{
		if(family === "php") phpClient(row, profile, name);
		else assert.deepEqual(row.output ?? row.checks, outputs[name][family]);
		if(family === "perl")
		{
			digest(row.tapSha256);
			same(row.archives, first.archives, "Perl configurations installed different archives");
			assert.equal(row.receiptSha256, first.receiptSha256, "Different receipt across Perl builds");
			assert.equal(row.bindingIrSha256, first.bindingIrSha256, "Different bindings across Perl builds");
		}
	}
	const archives = first.archives ?? [first.archive];
	const count = profile === "php-wasm" ? 3 : family === "jvm" || family === "perl" ? 2 : 1;
	assert.equal(archives.length, count);
	assert.equal(new Set(archives.map(a => a.path)).size, count);
	for(const artifact of archives)
	{
		assert.ok(Number.isSafeInteger(artifact.bytes) && artifact.bytes > 0);
		digest(artifact.sha256);
	}
	// These historical reports omitted both fields. A partially recorded or
	// corrupt identity is never an archive-only observation.
	if(!Object.hasOwn(first, "receiptSha256") && !Object.hasOwn(first, "bindingIrSha256")
		&& (family === "perl" || family === "wit" && ["intervals", "callbacksubtypes"].includes(name)))
		return { archives, receiptKind: "archives-only" };
	const native = profile === "php-native";
	if(native)
	{
		assert.equal(first.profiles.length, 1);
		digest(first.profiles[0].runtimeIdentity);
	}
	const binding = native ? first.profiles[0].bindingIrSha256 : first.bindingIrSha256;
	digest(first.receiptSha256);
	digest(binding);
	return { archives, binding, receiptKind: "set", receipt: first.receiptSha256
		, ...native && { compiled: first.profiles[0] } };
};

/**
 * Collect all missing, duplicated, and inconsistent observations in one pass.
 * This is a behavior inventory, not a claim that two builds reproduced.
 *
 * @param read - Load one named client's JSON report.
 * @param options - Allow archive-only identities only for the bundled historical reports.
 */
export function inventoryInstalled(read, options = {})
{
	return collectInstalled(read, families, options.historical === true);
}

/**
 * Check all five npm profiles before the other ten families have reported.
 *
 * @param read - Load one named npm client report.
 */
export function inventoryNpm(read)
{
	return collectInstalled(read, { npm: families.npm });
}

/**
 * Check just the clients installed by a single non-npm package job.
 *
 * @param read - Read the current job's named observations.
 * @param family - Generator family.
 * @param target - Package target; PHP has separate native and Wasm jobs.
 */
export function inventoryTarget(read, family, target)
{
	const profiles = family === "php" ? [target] : families[family];
	assert.ok(profiles?.length && profiles.every(profile => families[family].includes(profile)));
	return collectInstalled(read, { [family]: profiles });
}

/**
 * Collect evidence for the requested reporting scope.
 *
 * @param read - Read a named client report.
 * @param groups - Families and their required profiles.
 * @param historical - Replay the original archive-only Perl and WIT reports.
 */
function collectInstalled(read, groups, historical = false)
{
	const reports = [], dedicated = [], issues = [], archiveOnly = [];
	for(const [family, profiles] of Object.entries(groups))
	{
		const rows = [];
		for(const profile of profiles)
		{
			const checks = [];
			for(const route of routes)
			{
				for(const name of Object.keys(coordinates))
				{
					const label = [profile, route, name].join("/");
					try
					{
						const identity = installed(read, family, profile, route, name);
						if(identity.receiptKind === "archives-only")
						{
							archiveOnly.push(label);
							assert.ok(historical, "Fresh clients must record receiptSha256 and bindingIrSha256");
						}
						if(profile === "kotlin")
						{
							const java = rows.find(row => row.profile === "java" && row.route === route && row.name === name);
							if(java) same(identity, java.identity, "Kotlin did not use Java’s Maven package");
						}
						rows.push({ profile, route, name, identity });
						checks.push(label);
					}
					catch(error)
					{ issues.push({ label, message: error.message }); }
				}
			}
			if(families[family].length > 1) dedicated.push({ profile, checks });
		}
		reports.push({ family, rows });
	}
	return { reports, dedicated, issues, archiveOnly };
}

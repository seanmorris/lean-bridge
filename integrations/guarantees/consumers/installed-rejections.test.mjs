/** @file Reconcile positive installed clients and rejection controls without loading SDKs. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { checkedRecordPerlConfigurations } from "../../../tests/helpers/checked-record-perl-install.mjs";
import { phpControls } from "./php-controls.mjs";
import { runtimeInventory } from "./rejection-inventory.mjs";

const read = name => JSON.parse(readFileSync(new URL(name + "-evidence.json", import.meta.url)));
const routes = ["ordinary", "reviewed"];
const examples = ["intervals", "borrow", "transfer", "callbacksubtypes"];
const engines = ["chromium", "firefox", "webkit"];
const packages = ["intervals", "@owned/borrow", "@owned/transfer", "callbacksubtypes"];
const digest = /^[a-f0-9]{64}$/u;
const labels = (rows, names) => {
	assert.deepEqual(rows.map(r => r.label).sort(), names.toSorted());
	for(const row of rows) assert.deepEqual(row.issues, [], row.label);
};
const positions = (row, count) => {
	const keys = row.observed.map(item => Array.isArray(item) ? item[0] : item.position);
	assert.equal(keys.length, count, row.label);
	assert.equal(new Set(keys).size, count, row.label);
	for(const key of keys) assert.ok(key, row.label);
	return keys.sort();
};
const priorName = (family, example) => {
	const intervals = example === "intervals";
	if(family === "jvm") return intervals ? example : example === "callbacksubtypes" ? "callbacks" : "ownership";
	if(["rust", "wit", "php", "php-wasm"].includes(family)) return example;
	if(family === "ruby" && intervals) return "copies";
	return intervals ? example : "owned";
};

// Numbers are controls per installed caller, not numbers of test suites.
// PHP-Wasm has one shared observation per control after all 16 contexts agree.
const matrix = {
	c: [2, 3, 3], cpp: [2, 1, 1], "wit-wasi": [2, 3, 3]
	, dotnet: [5, 4, 4], python: [5, 4, 4], ruby: [8, 8, 8]
	, java: [3, 2, 2, 2], kotlin: [5, 4, 4, 4], rust: [4, 3, 4, 4]
	, "php-native": [12, 14, 12, 16], "php-wasm": [6, 7, 6, 8]
};
for(const [profile, counts] of Object.entries(matrix))
{
	test(profile + ": installed calls and rejection positions", () => {
		const family = { java: "jvm", kotlin: "jvm", "wit-wasi": "wit" }[profile] ?? profile;
		const source = family === "php-native" ? "php" : family;
		const all = read(family + "-rejections");
		const rows = family === "jvm" ? all.filter(r => r.label.startsWith(profile + "/")) : all;
		if(family === "jvm") assert.equal(all.length, 16);
		const names = examples.slice(0, counts.length);
		labels(rows, routes.flatMap(route => names.map(name => [profile, route, name].join("/"))));
		for(const [index, name] of names.entries())
		{
			const key = priorName(source, name);
			const prior = read(source + "-" + key);
			const sites = routes.map(route => {
				const row = rows.find(r => r.label === [profile, route, name].join("/"));
				const matches = prior.filter(r => r.route === route
					&& (family !== "jvm" || r.language === profile)
					&& (!["owned", "ownership", "copies"].includes(key) || r.name === name));
				assert.equal(matches.length, 1, row.label);
				const [installed] = matches;
				const record = row.report ?? row;
				assert.match(record.receiptSha256, digest);
				if(profile === "wit-wasi" && name === "intervals")
				{
					assert.deepEqual(record.archive, installed.archive);
					assert.equal(record.clientSha256, installed.consumerSha256);
				}
				else assert.equal(record.receiptSha256, installed.receiptSha256, row.label);
				// The JVM runner keeps the non-interval package name in the label.
				if(row.report)
				{
					const replay = family === "jvm" && name !== "intervals" ? { name, ...record } : record;
					assert.deepEqual(replay, installed);
				}
				if(record.apiSha256) assert.equal(record.apiSha256, installed.apiSha256);
				if(record.parameter)
					assert.equal(record.parameter, installed.parameter ?? installed.args?.width[0] ?? installed.name);
				if(profile === "php-wasm") assert.deepEqual(record.contexts, installed.calls);
				if(source.startsWith("php"))
				{
					const modes = profile === "php-wasm" ? ["all-contexts"] : ["weak", "strict"];
					const controls = Object.entries(phpControls(name, route === "reviewed"));
					const expected = Object.fromEntries(modes.flatMap(mode =>
						controls.map(([site, value]) => [mode + "/" + site, value])));
					assert.deepEqual(runtimeInventory(expected, row.observed).issues, []);
				}
				return positions(row, counts[index]);
			});
			assert.deepEqual(sites[0], sites[1], name);
		}
	});
}

test("a PHP replay reports missing constraints, renamed parameters, and foreign handles together", () => {
	const rows = read("php-wasm-rejections");
	const errors = [];
	for(const name of ["intervals", "borrow"])
	{
		const row = rows.find(r => r.label === "php-wasm/reviewed/" + name);
		const expected = phpControls(name, true);
		const calls = row.observed.map(([key, value]) => [key.split("/")[1], value]);
		assert.deepEqual(runtimeInventory(expected, calls).issues, []);
		const changes = { parameter: "arg0", "ticket.identity": false, "width.reversed": "accepted" };
		const edited = calls.filter(([key]) => key !== "width.checked").map(([key, value]) =>
			[key, changes[key] ?? value]);
		errors.push(...runtimeInventory(expected, edited).issues);
	}
	assert.equal(errors.length, 5);
	assert.equal(errors.filter(e => e.startsWith("parameter:")).length, 2);
	for(const site of ["width.checked", "width.reversed", "ticket.identity"])
		assert.ok(errors.some(e => e.includes(site)));
});

test("perl: installed help, ABI, and exact TAP transcript", () => {
	const rows = read("perl-rejections");
	labels(rows, examples.flatMap(name => routes.flatMap(route =>
		checkedRecordPerlConfigurations.map(abi => [name, route, abi].join("/")))));
	for(const row of rows)
	{
		const [name, route, configuration] = row.label.split("/");
		const prior = read("perl-" + name).find(r => r.route === route && r.configuration === configuration);
		for(const key of ["podSha256", "tapSha256", "callerSha256"]) assert.equal(row[key], prior[key]);
		assert.deepEqual(row.slots, prior.slots ?? [prior.slot]);
		assert.match(row.receiptSha256, digest);
		positions(row, name === "intervals" ? 6 : 7);
		for(const [, count] of row.observed) assert.ok(Number.isInteger(count) && count > 0);
	}
});

test("node-typescript: independent calls, modes, and worker platform", () => {
	const rows = read("typescript-rejections");
	labels(rows, routes.flatMap(route => ["node-typescript/" + route + "/NodeNext"
		, "node-typescript/" + route + "/Bundler"
		, "browser-worker/" + route + "/Bundler"]));
	for(const row of rows)
	{
		const worker = row.label.startsWith("browser-worker/");
		assert.equal(row.typescript, read("node").typescript);
		for(const [index, name] of examples.entries())
		{
			const observed = row.observed.filter(d => d.name === name);
			positions({ ...row, observed }, worker ? 2 : [5, 2, 1, 1][index]);
			for(const d of observed) assert.match(d.sourceSha256, digest);
		}
		assert.equal(row.observed.length, worker ? 8 : 9);
	}
});

const browserProfiles = ["browser-javascript", "browser-react", "browser-worker"];
const clients = routes.flatMap(route => packages.map(name => route + "/" + name));
test("node-javascript: runtime failures match browser calls", () => {
	const rows = read("npm-rejections");
	labels(rows, [...clients.map(key => "node-javascript/" + key), ...browserProfiles]);
	const installed = read("node").evidence;
	const browser = Object.fromEntries(rows.find(r => r.label === "browser-javascript").observed);
	for(const key of clients)
	{
		const row = rows.find(r => r.label === "node-javascript/" + key);
		assert.equal(row.componentSha256, installed.find(r => r.route + "/" + r.coordinate === key).componentSha256);
		assert.deepEqual(row.observed, [["rejection", browser["chromium/" + key].rejection]]);
	}
});
for(const profile of browserProfiles)
{
	test(profile + ": exact clients across all engines", () => {
		const row = read("npm-rejections").find(r => r.label === profile);
		const name = profile === "browser-javascript" ? "browser" : profile.split("-")[1];
		const prior = read(name).runs;
		const sites = positions(row, 24);
		assert.deepEqual(sites, engines.flatMap(engine => clients.map(key => engine + "/" + key)).sort());
		for(const [key, result] of row.observed)
		{
			const [engine, ...rest] = key.split("/");
			const entries = prior.find(r => r.engine === engine).clients;
			const item = entries.find(c => c.route + "/" + c.coordinate === rest.join("/"));
			assert.ok(Object.hasOwn(result, "rejection"));
			for(const [field, value] of Object.entries(result)) assert.equal(value, item[field], key);
		}
	});
}

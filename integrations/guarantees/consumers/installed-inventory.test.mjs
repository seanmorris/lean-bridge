/** @file Reconcile installed client behavior independently of snapshot promotion. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { inspectLeanProject } from "../../../src/analyze/lean-project.mjs";
import { verifyPackageSetReceipt } from "../../../src/release/package-set-receipt.mjs";
import { createPackageSetHandoff } from "../../../tests/helpers/package-set.mjs";
import { checkClientSets, checkProjectSources } from "./check-client-sets.mjs";
import { checkHandoffControls } from "./handoff-controls.mjs";
import { families, inventoryInstalled, inventoryNpm } from "./installed-inventory.mjs";

const read = name => JSON.parse(readFileSync(new URL(name + "-evidence.json", import.meta.url)));
const inventory = (edits = {}) => {
	const records = new Map();
	return inventoryInstalled(name => {
		if(!records.has(name))
		{
			const data = read(name);
			edits[name]?.(data);
			records.set(name, data);
		}
		return records.get(name);
	}, { historical: true });
};

test("fresh reports require receipt identities and historical replay rejects partial ones", () => {
	const fresh = inventoryInstalled(read);
	assert.equal(fresh.issues.length, 12);
	assert.deepEqual(fresh.issues.map(item => item.label), fresh.archiveOnly);
	for(const issue of fresh.issues) assert.match(issue.message, /Fresh clients/u);
	const partial = inventory({
		"wit-intervals": rows => { rows[0].bindingIrSha256 = "a".repeat(64); }
		, "perl-transfer": rows => { for(const row of rows) row.receiptSha256 = ""; }
	});
	assert.deepEqual(partial.issues.map(item => item.label), [
		"perl/ordinary/transfer"
		, "perl/reviewed/transfer"
		, "wit-wasi/ordinary/intervals"
	]);
});

test("all eleven families account for seventeen profiles and both routes", () => {
	const { reports, dedicated, issues, archiveOnly } = inventory();
	assert.deepEqual(issues, []);
	assert.equal(reports.length, 11);
	const rows = reports.flatMap(report => report.rows);
	const surface = readFileSync(new URL("../../../docs/type-surface.v1.json", import.meta.url));
	const profiles = JSON.parse(surface).profiles.map(p => p.id);
	assert.deepEqual(Object.values(families).flat().sort(), profiles.sort());
	const labels = profiles.flatMap(profile => ["ordinary", "reviewed"].flatMap(route =>
		["intervals", "borrow", "transfer", "callbacksubtypes"].map(example => [profile, route, example].join("/"))));
	assert.deepEqual(rows.map(r => [r.profile, r.route, r.name].join("/")).sort(), labels.sort());
	assert.deepEqual(dedicated.map(item => item.profile).sort(), [
		"browser-javascript", "browser-react", "browser-worker"
		, "java", "kotlin", "node-javascript", "node-typescript"
		, "php-native", "php-wasm"
	]);
	for(const item of dedicated) assert.equal(item.checks.length, 8);
	// Only older primary client records lack receipt identities. Never
	// relabel them as fully bound just because their archive names match.
	assert.equal(archiveOnly.length, 12);
	assert.ok(archiveOnly.every(label => /^(?:perl|wit-wasi)\//u.test(label)));
});

test("the npm inventory distinguishes stale browser and TypeScript reports from working JavaScript", () => {
	const reports = new Map();
	const collect = (name, profile) => {
		const key = name === "node" ? profile === "node-typescript" ? "ts" : "js" : name;
		if(!reports.has(key)) reports.set(key, read(name));
		return reports.get(key);
	};
	const good = inventoryNpm(collect);
	assert.deepEqual(good.issues, []);
	assert.equal(good.reports[0].rows.length, 40);
	assert.equal(good.dedicated.length, 5);
	const stale = reports.get("ts").evidence[0];
	stale.typescriptSha256 = "b".repeat(64);
	const browser = reports.get("browser").runs[0].clients[0];
	browser.gate = { candidateId: "b".repeat(64) };
	const result = inventoryNpm(collect);
	assert.deepEqual(result.issues.map(item => item.label), [
		"node-typescript/" + stale.route + "/" + stale.coordinate.split("/").at(-1)
		, "browser-javascript/" + browser.route + "/" + browser.coordinate.split("/").at(-1)
	]);
	assert.equal(result.reports[0].rows.length, 38);
});

test("TypeScript must use the same installation as JavaScript, including candidate and checked declarations", () => {
	const js = read("node"), ts = structuredClone(js);
	const collect = (name, profile) => name !== "node" ? read(name) : profile === "node-typescript" ? ts : js;
	ts.evidence[0].checkedSha256 = "e".repeat(64);
	ts.evidence[1].gate = { candidateId: "f".repeat(64) };
	ts.evidence[2].receiptSha256 = "a".repeat(64);
	const result = inventoryNpm(collect);
	const labels = ts.evidence.slice(0, 3).map(row => "node-typescript/" + row.route + "/" + row.coordinate.split("/").at(-1));
	assert.deepEqual(result.issues.map(issue => issue.label).sort(), labels.sort());
	assert.equal(result.reports[0].rows.length, 37);
});

test("the common inventory detects mismatched browser and JavaScript sources", () => {
	const { issues } = inventory({
		node: report => { report.evidence[0].checkSha256 = "e".repeat(64); }
		, react: report => { report.checksSha256 = "a".repeat(64); }
	});
	assert.equal(issues.length, 12);
	assert.equal(issues.filter(i => i.message.includes("Stale JavaScript example")).length, 5);
	assert.equal(issues.filter(i => i.message.includes("Stale browser example")).length, 7);
});

test("browser inventory checks the actual worker, isolation, React cleanup, and rejection types", () => {
	const { issues, reports } = inventory({
		worker: ({ runs: [chromium, firefox, webkit] }) => {
			chromium.clients[0].workerSha256 = "1".repeat(64);
			firefox.clients[1].workerModules = 1;
			webkit.clients[2].ticket = "accepted";
			chromium.clients[3].foreignToken = "accepted";
			firefox.clients[4].workers = 1;
			// Both refused cloning and rejection in the worker keep the ticket local.
			webkit.clients[6].ticket = "uncloneable";
		}
		, react: ({ runs }) => {
			runs[0].clients[0].cleanups = 5;
			runs[1].clients[1].canceled = 0;
			runs[2].clients[6].released = 0;
		}
		, browser: ({ runs }) => { runs[0].clients[6].rejection = "1"; }
	});
	assert.deepEqual(issues.map(issue => issue.label), [
		"browser-javascript/reviewed/borrow"
		, "browser-react/ordinary/intervals"
		, "browser-react/ordinary/callbacksubtypes"
		, "browser-react/reviewed/borrow"
		, "browser-worker/ordinary/intervals"
		, "browser-worker/ordinary/callbacksubtypes"
		, "browser-worker/ordinary/borrow"
		, "browser-worker/ordinary/transfer"
		, "browser-worker/reviewed/intervals"
	]);
	assert.equal(reports.flatMap(report => report.rows).length, 127);
});

test("report unrelated failures together and keep the unaffected checks", () => {
	const { issues, reports } = inventory({
		"c-intervals": rows => rows.shift()
		, "jvm-callbacks": rows => {
			rows.find(row => row.language === "kotlin" && row.route === "reviewed").receiptSha256 = "a".repeat(64);
		}
		, "php-wasm-transfer": rows => rows[0].calls.pop()
		, "ruby-owned": rows => { rows[0].output = "wrong ticket: 142"; }
		, "perl-borrow": rows => rows.pop()
		, "wit-callbacksubtypes": rows => { rows[1].checks = 62; }
		, "rust-borrow": rows => rows.push(rows[0])
		, worker: report => { report.runs[2].clients[0].componentSha256 = "0".repeat(64); }
	});
	assert.deepEqual(issues.map(i => i.label).sort(), [
		"browser-worker/ordinary/intervals", "c/ordinary/intervals"
		, "kotlin/reviewed/callbacksubtypes", "perl/reviewed/borrow"
		, "php-wasm/ordinary/transfer", "ruby/ordinary/borrow"
		, "rust/ordinary/borrow", "wit-wasi/reviewed/callbacksubtypes"
	]);
	assert.equal(reports.flatMap(report => report.rows).length, 128);
});

test("archive controls cover shared clients once and leave the original set intact", async t => {
	const { root, receipt, receiptPath } = await createPackageSetHandoff(t);
	const original = await verifyPackageSetReceipt({ receiptPath });
	const compiled = receipt.profiles.find(p => p.id === "native-library-v1");
	const row = (profile, target) => ({
		profile, route: "ordinary", name: "intervals"
		, identity: {
			receiptKind: "set"
			, binding: compiled.bindingIrSha256
			, receipt: original.receiptSha256
			, archives: receipt.packages.filter(p => p.target === target).flatMap(p => p.artifacts)
		}
	});
	const php = row("php-native", "php-native");
	php.identity.compiled = { ...compiled, runtimeIdentity: "0".repeat(64) };
	const data = { issues: []
	, reports: [
		{ family: "php", rows: [php] }
		, { family: "jvm", rows: [row("java", "maven"), row("kotlin", "maven")] }
	] };
	const result = await checkClientSets(data, () => root);
	assert.equal(result.matches.length, 2);
	const controls = await checkHandoffControls(data, result, () => root);
	assert.equal(result.issues.length, 1);
	assert.match(result.issues[0].message, /Native PHP profile/u);
	assert.deepEqual(controls, [{
		id: "maven/ordinary/intervals", stale: "binding", missingReceipt: true
		, changedArchives: receipt.packages.flatMap(pkg => pkg.artifacts.map(a => a.path))
	}]);
	assert.deepEqual(await verifyPackageSetReceipt({ receiptPath }), original);
});

test("npm release replay checks the installed declaration, candidate, and exact set receipt independently", async t => {
	const { receipt, root, receiptPath } = await createPackageSetHandoff(t);
	const { receiptSha256 } = await verifyPackageSetReceipt({ receiptPath });
	const gate = { revision: "a".repeat(40), candidateId: "b".repeat(64), reportSha256: "c".repeat(64) };
	const checkedSha256 = "d".repeat(64);
	const archive = role => receipt.packages.find(p => p.target === "npm" && p.role === role).artifacts[0].sha256;
	const rows = families.npm.map(profile => ({
		profile, route: "ordinary", name: "borrow"
		, identity: {
			component: archive("component"), runtime: archive("runtime")
			, receiptKind: "set"
			, binding: receipt.profiles.find(p => p.id === "component-scalars-v1").bindingIrSha256
			, receipt: receiptSha256, checkedSha256, gate
		}
	}));
	const data = { issues: [], reports: [{ family: "npm", rows }] };
	const check = hash => checkClientSets(data, () => root, () => ({ ...gate, checkedSha256, receiptSha256: hash }));
	const good = await check(receiptSha256);
	assert.deepEqual(good.issues, []);
	assert.deepEqual(good.matches.map(m => m.candidate), rows.map(() => gate));
	const stale = await check("0".repeat(64));
	assert.equal(stale.issues.length, 5);
	assert.ok(stale.issues.every(issue => /Different package set/u.test(issue.message)));
	delete rows[0].identity.gate;
	rows[1].identity.gate = { ...gate, candidateId: "f".repeat(64) };
	rows[2].identity.checkedSha256 = "a".repeat(64);
	const bad = await check(receiptSha256);
	assert.equal(bad.matches.length, 2);
	assert.deepEqual(bad.issues.map(issue => issue.label), rows.slice(0, 3).map(r => r.profile + "/ordinary/borrow"));
	assert.match(bad.issues[2].message, /Stale checked declarations/u);
});

test("compare shared sources once per package and report each affected client", async () => {
	const project = fileURLToPath(new URL("../intervals/", import.meta.url));
	const { sourceTreeSha256 } = await inspectLeanProject(project);
	const row = (profile, name, sourceTree = sourceTreeSha256) => ({
		label: profile + "/ordinary/" + name, target: "maven", sourceTree
	});
	const matches = ["java", "kotlin"].flatMap(profile => [
		row(profile, "intervals")
		, row(profile, "borrow", "0".repeat(64))
		, row(profile, "transfer")
	]);
	matches.push(...["node-javascript", "node-typescript"].map(profile => ({ ...row(profile, "intervals"), target: "npm" })));
	const checked = { matches, issues: [] };
	const count = await checkProjectSources(checked, id => id === "maven/ordinary/transfer" ? undefined : project);
	assert.equal(count, 1);
	assert.equal(checked.matches.length, 8);
	const headings = checked.issues.map(({ label, message }) => ({ label, message: message.split("\n")[0] }));
	assert.deepEqual(headings, ["java", "kotlin"].flatMap(profile => [
		{ label: profile + "/ordinary/intervals", message: "Missing export target for maven/ordinary/intervals" }
		, { label: profile + "/ordinary/borrow", message: "Different packaged source for maven/ordinary/borrow" }
		, { label: profile + "/ordinary/transfer", message: "Missing Lean project for maven/ordinary/transfer" }
	]));
});

test("missing handoffs remain visible alongside unrelated client failures", async () => {
	const data = inventory({ "rust-borrow": rows => rows.pop() });
	const checked = await checkClientSets(data, () => undefined);
	assert.deepEqual(checked.matches, []);
	assert.equal(new Set(checked.issues.map(issue => issue.label)).size, 136);
	assert.equal(checked.issues.filter(issue => issue.message === "Missing package handoff").length, 135);
	assert.match(checked.issues.find(issue => issue.label === "rust/reviewed/borrow").message, /got 0/u);
});

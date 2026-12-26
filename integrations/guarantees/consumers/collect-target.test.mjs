/** @file A failed client must not hide unrelated examples on the same package target. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { verifyPackageSetReceipt } from "../../../src/release/package-set-receipt.mjs";
import { createDeterministicTarGzFromFiles } from "../../../src/release/deterministic-archive.mjs";
import { sha256 } from "../../../src/capsule/node.mjs";
import { copyPackageSetHandoff, createPackageSetHandoff } from "../../../tests/helpers/package-set.mjs";
import { collectTarget } from "./collect-target.mjs";
import { cpanXsMode } from "./cpan-xs.mjs";
import { reconcileCollections, targets } from "./check-client-sets.mjs";
import { families, inventoryInstalled, sourceFor } from "./installed-inventory.mjs";
import { saveInventory } from "./save-inventory.mjs";

test("CPAN clients compile source-only XS without letting prebuilt packages fall back", async t => {
	const root = await mkdtemp(join(tmpdir(), "cpan-clients-"));
	t.after(() => rm(root, { recursive: true, force: true }));
	const pack = async (name, prebuilt, files = { "Component.xs": sha256("xs") }) => {
		const path = join(root, name + ".tar.gz");
		const bytes = Buffer.from(JSON.stringify({ schemaVersion: 1, ecosystem: "cpan", prebuilt, xs: "Component.xs", files }));
		await writeFile(path, createDeterministicTarGzFromFiles({
			files: [{ path: name + "/lean-bridge-package.json", mode: 0o644, bytes }]
			, sourceDateEpoch: 1
		}));
		return path;
	};
	const source = await pack("source", []);
	const prepared = await pack("prepared", [{ abiKey: "different-perl" }]);
	assert.equal(cpanXsMode([source, source]), "build-xs");
	assert.equal(cpanXsMode([prepared, prepared]), "prebuilt-only");
	assert.throws(() => cpanXsMode([prepared, source]), /disagree/u);
	const noFiles = await pack("empty", [], {});
	assert.throws(() => cpanXsMode([source, noFiles]), assert.AssertionError);
	const unknown = await pack("unknown", undefined);
	assert.throws(() => cpanXsMode([source, unknown]), assert.AssertionError);
});

test("collect both JVM clients, isolate errors, and never overwrite another job", async t => {
	const root = await mkdtemp(join(tmpdir(), "collect-clients-"));
	t.after(() => rm(root, { recursive: true, force: true }));
	const out = join(root, "results");
	const fixture = await createPackageSetHandoff(t);
	const verified = await verifyPackageSetReceipt({ receiptPath: fixture.receiptPath });
	const { receipt } = fixture;
	const archive = receipt.packages.find(p => p.target === "maven");
	const binding = receipt.profiles.find(p => p.id === archive.profile);
	for(const route of ["ordinary", "reviewed"])
		for(const name of ["intervals", "borrow", "transfer", "callbacksubtypes"])
			await copyPackageSetHandoff(fixture.root, join(root, route, name, "release"));
	const calls = [];
	const run = async (script, release, route, language, name) => {
		assert.equal(script, "jvm");
		assert.equal(release, join(root, route, name, "release"));
		const label = [language, route, name].join("/");
		calls.push(label);
		if(label === "java/ordinary/intervals") throw new Error("Java compilation failed");
		const file = sourceFor("jvm", language, name) + "-evidence.json";
		const records = JSON.parse(await readFile(new URL(file, import.meta.url)));
		const row = records.find(r => r.language === language && r.route === route && (r.name ?? "intervals") === name);
		if(label === "kotlin/reviewed/borrow") row.name = "transfer";
		return {
			...row, receiptSha256: verified.receiptSha256
			, archives: archive.artifacts, bindingIrSha256: binding.bindingIrSha256
		};
	};
	const report = await collectTarget("maven", root, out, { run });
	assert.equal(new Set(calls).size, 16);
	assert.deepEqual(report.issues, [
		{ label: "java/ordinary/intervals", message: "Java compilation failed" }
		, { label: "kotlin/reviewed/borrow", message: "Wrong client example" }
	]);
	assert.equal(report.matches.length, 14);
	assert.deepEqual(report.dedicated.map(item => item.checks.length), [7, 7]);
	assert.deepEqual(JSON.parse(await readFile(join(out, "checks.json"))), report);
	assert.equal(JSON.parse(await readFile(join(out, "jvm-ownership-evidence.json"))).length, 7);
	await assert.rejects(collectTarget("maven", root, out, { run }), { code: "EEXIST" });
	assert.equal(calls.length, 16);
});

test("collected job failures and missing or stale summaries survive a complete row inventory", () => {
	const read = name => JSON.parse(readFileSync(new URL(name + "-evidence.json", import.meta.url)));
	const data = inventoryInstalled(read, { historical: true });
	const jobs = new Map(), matches = [];
	for(const { family, rows } of data.reports)
	{
		if(family === "npm") continue;
		for(const { profile, route, name, identity } of rows)
		{
			const target = family === "php" ? profile : targets[family];
			if(!jobs.has(target))
				jobs.set(target, { family, target, issues: [], matches: [], handoffs: 8, dedicated: [] });
			const job = jobs.get(target);
			const entry = { target, label: [profile, route, name].join("/"), binding: identity.binding };
			matches.push(entry);
			job.matches.push({ ...entry });
			const dedicated = data.dedicated.find(item => item.profile === profile);
			if(dedicated && !job.dedicated.includes(dedicated)) job.dedicated.push(dedicated);
		}
	}
	const checked = { matches, issues: [] };
	const check = () => reconcileCollections(data, checked, target => {
		if(!jobs.has(target)) throw new Error("Missing summary");
		return jobs.get(target);
	});
	check();
	assert.deepEqual(checked.issues, []);
	jobs.get("maven").dedicated.pop();
	jobs.get("php-native").matches[0].binding = "stale";
	jobs.get("php-wasm").issues.push({ label: "php-wasm/ordinary/borrow", message: "Client failed" });
	jobs.delete("cargo");
	check();
	assert.deepEqual(checked.issues.map(issue => issue.label), [
		"php-native/checks"
		, "php-wasm/ordinary/borrow"
		, "maven/checks"
		, "cargo/checks"
	]);
	assert.match(checked.issues[1].message, /Client failed/u);
});

test("the review index requires all families, shared profiles, and handoff controls", async t => {
	const root = await mkdtemp(join(tmpdir(), "inventory-reports-"));
	t.after(() => rm(root, { recursive: true, force: true }));
	const read = name => JSON.parse(readFileSync(new URL(name + "-evidence.json", import.meta.url)));
	const report = inventoryInstalled(read, { historical: true });
	const matches = [], controls = new Map();
	for(const { family, rows } of report.reports)
		for(const { profile, name, route, identity } of rows)
		{
			const target = family === "php" ? profile : targets[family];
			const id = [target, route, name].join("/");
			matches.push({ label: [profile, route, name].join("/"), target });
			const stale = identity.receiptKind === "archives-only" ? "archive" : "binding";
			controls.set(id, { id, stale, missingReceipt: true, changedArchives: ["test"] });
		}
	report.checked = { matches, controls: [...controls.values()] };
	const out = join(root, "reports");
	await assert.rejects(saveInventory(out, report, false));
	const missing = report.checked.controls.pop();
	await assert.rejects(saveInventory(out, report, true));
	report.checked.controls.push(missing);
	const profile = report.dedicated.pop();
	await assert.rejects(saveInventory(out, report, true));
	report.dedicated.push(profile);
	report.checked.sourceProjectsMatched = 95;
	await assert.rejects(saveInventory(out, report, true), /Incomplete source checks/u);
	report.checked.sourceProjectsMatched = 96;
	await saveInventory(out, report, true);
	const index = JSON.parse(await readFile(join(out, "index.json")));
	assert.equal(index.files.length, 20);
	assert.equal(index.archiveOnly.length, 12);
	assert.equal(index.independentBuildsVerified, false);
	assert.equal(index.sourceProjectsMatched, 96);
	assert.equal(index.scope, "historical-replay");
});

test("a two-build index requires the same revision and candidate across every shared profile", async t => {
	const root = await mkdtemp(join(tmpdir(), "gated-review-"));
	t.after(() => rm(root, { recursive: true, force: true }));
	const revision = "a".repeat(40), controls = new Map(), matches = [];
	// Synthetic identities exercise only the report writer. No build or installation is claimed.
	const report = { issues: [], archiveOnly: [], reports: [], dedicated: [] };
	for(const [family, profiles] of Object.entries(families))
	{
		const rows = [];
		for(const profile of profiles)
		{
			const checks = [];
			for(const route of ["ordinary", "reviewed"])
				for(const name of ["intervals", "callbacksubtypes", "borrow", "transfer"])
				{
					rows.push({ profile, route, name, identity: { receiptKind: "set" } });
					checks.push([profile, route, name].join("/"));
				}
			if(profiles.length > 1) report.dedicated.push({ profile, checks });
		}
		report.reports.push({ family, rows });
	}
	for(const { family, rows } of report.reports)
		for(const { profile, route, name } of rows)
		{
			const target = family === "php" ? profile : targets[family];
			const id = [target, route, name].join("/");
			controls.set(id, { id, missingReceipt: true, stale: "binding", changedArchives: ["fixture"] });
			const candidate = { revision, candidateId: sha256(id), reportSha256: sha256("report/" + id) };
			matches.push({ label: [profile, route, name].join("/"), target, candidate });
		}
	report.checked = { matches, controls: [...controls.values()], revision, sourceProjectsMatched: 96 };
	const out = join(root, "results");
	await assert.rejects(saveInventory(out, report, true), /Historical results/u);
	const changed = matches.find(item => item.label === "kotlin/ordinary/borrow");
	const candidate = changed.candidate;
	delete changed.candidate;
	await assert.rejects(saveInventory(out, report, false), /Different bridge revision/u);
	changed.candidate = { ...candidate, revision: "d".repeat(40) };
	await assert.rejects(saveInventory(out, report, false), /Different bridge revision/u);
	changed.candidate = { ...candidate, candidateId: "e".repeat(64) };
	await assert.rejects(saveInventory(out, report, false), /Different candidates/u);
	changed.candidate = candidate;
	await saveInventory(out, report, false);
	const index = JSON.parse(await readFile(join(out, "index.json")));
	assert.equal(index.scope, "two-build-replay");
	assert.equal(index.revision, revision);
	assert.equal(index.twoBuildReportsMatched, 96);
	assert.equal(index.observations, 136);
	assert.equal(index.files.length, 20);
});

/** @file A failed client must not hide unrelated examples on the same package target. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { verifyPackageSetReceipt } from "../../../src/release/package-set-receipt.mjs";
import { copyPackageSetHandoff, createPackageSetHandoff } from "../../../tests/helpers/package-set.mjs";
import { collectTarget } from "./collect-target.mjs";
import { targets } from "./check-client-sets.mjs";
import { inventoryInstalled, sourceFor } from "./installed-inventory.mjs";
import { saveInventory } from "./save-inventory.mjs";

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
	const report = await collectTarget("maven", root, out, run);
	assert.equal(new Set(calls).size, 16);
	assert.deepEqual(report.issues, [
		{ label: "java/ordinary/intervals", message: "Java compilation failed" }
		, { label: "kotlin/reviewed/borrow", message: "Wrong client example" }
	]);
	assert.equal(report.matches.length, 14);
	assert.deepEqual(report.dedicated.map(item => item.checks.length), [7, 7]);
	assert.deepEqual(JSON.parse(await readFile(join(out, "checks.json"))), report);
	assert.equal(JSON.parse(await readFile(join(out, "jvm-ownership-evidence.json"))).length, 7);
	await assert.rejects(collectTarget("maven", root, out, run), { code: "EEXIST" });
	assert.equal(calls.length, 16);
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
	await saveInventory(out, report, true);
	const index = JSON.parse(await readFile(join(out, "index.json")));
	assert.equal(index.files.length, 20);
	assert.equal(index.archiveOnly.length, 12);
	assert.equal(index.independentBuildsVerified, false);
	assert.equal(index.scope, "historical-replay");
});

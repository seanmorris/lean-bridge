/** @file Exercise receipt, client, archive and process substitution controls. */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { sha256 } from "../../src/capsule/node.mjs";
import { checkAttribution, checkClients } from "../../scripts/lib/installed-reference.mjs";
import { installedType } from "../../scripts/lib/installed-reference-types.mjs";

test("installed references require both the recorded client and the original archive identity", () => {
	const client = Buffer.from("installed client"), archive = sha256("release");
	const report = Buffer.from(JSON.stringify({
		hosted: { upload: 42, digest: "sha256:" + archive }, caller: sha256(client)
	}));
	const files = new Map([["client", client], ["report", report]]);
	const suite = { reports: ["report"], clients: { client: "report" }, uploads: { 42: archive } };
	checkClients(suite, files);
	assert.throws(() => checkClients({ ...suite, uploads: { 41: archive } }, files));
	assert.throws(() => checkClients({ ...suite, uploads: { 42: sha256("other") } }, files));
	assert.throws(() => checkClients({ ...suite, clients: {} }, files));
	files.set("client", Buffer.from("different caller"));
	assert.throws(() => checkClients(suite, files));
});

test("an equal-size route substitution cannot cover a missing reference position", async () => {
	const record = JSON.parse(await readFile("docs/evidence/installed-reference-f3376a0.json"));
	const cases = {};
	for(const [id, group] of Object.entries(record.positions)) (cases[group] ??= []).push(id);
	checkAttribution(record, { cases });
	const ids = Object.values(cases)[0];
	ids[0] = ids[1];
	assert.throws(() => checkAttribution(record, { cases }));
});

test("registered callbacks, returned leases and stored resources retain their own host types", () => {
	assert.notEqual(installedType("java", "callback", "field").type, installedType("java", "callback", "result").type);
	assert.notEqual(installedType("c", "resource", "field").type, installedType("c", "resource", "callback-result").type);
	assert.throws(() => installedType("php-wasm", "resource", "callback-result"));
});

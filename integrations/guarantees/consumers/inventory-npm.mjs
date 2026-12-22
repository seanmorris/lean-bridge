/** @file Reconcile live npm client reports with the source, release, and installed archives. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { sha256 } from "../../../src/capsule/node.mjs";
import { checkClientSets } from "./check-client-sets.mjs";
import { bridgeRevision } from "./fixture-source.mjs";
import { inventoryNpm } from "./installed-inventory.mjs";
import { verifyNpmGate } from "./npm-gate.mjs";

const clients = resolve(process.argv[2]), root = resolve(process.argv[3]);
const revision = bridgeRevision();
const browser = { browser: "javascript", react: "react", worker: "worker" };
const sources = { browser: "web-calls.mjs", react: "react.mjs", worker: "worker-page.mjs" };
const digest = file => sha256(readFileSync(new URL(file, import.meta.url)));
const read = (key, profile) => {
	const file = key === "node" ? profile === "node-typescript" ? profile : "node-javascript" : "browser-" + browser[key];
	const report = JSON.parse(readFileSync(join(clients, file + ".json"), "utf8"));
	if(key !== "node") assert.equal(report.checksSha256, digest(sources[key]), "Stale " + file + " client");
	return report;
};
const data = inventoryNpm(read);
const checked = await checkClientSets(data, (_, route, name) => join(root, route, name, "release/packages/npm"));
const gates = new Map(), candidates = [];
for(const { profile, route, name } of data.reports[0].rows)
{
	const key = route + "/" + name;
	try
	{
		if(!gates.has(key)) gates.set(key, verifyNpmGate({ root, route, name, revision }));
		const { identity, artifacts } = await gates.get(key);
		const item = read("node", profile).evidence.find(row => row.route === route && row.coordinate.split("/").at(-1) === name);
		assert.deepEqual(item.gate, identity, "Installed client names a different release candidate");
		assert.equal(item.checkedSha256, artifacts.get("packages/npm/component/package/checked.d.ts"), "Stale checked declarations");
		assert.equal(item.checkSha256, digest(name + ".mjs"), "Stale JavaScript example");
		if(profile === "node-typescript") assert.equal(item.typescriptSha256, digest(name + ".mts"), "Stale TypeScript example");
		candidates.push({ profile, route, name, ...identity });
	}
	catch(error)
	{
		checked.issues.push({ label: profile + "/" + key, message: error.message });
	}
}
console.log(JSON.stringify({
	kind: "npm-installed-release-inventory", schemaVersion: 1, revision
	, ...checked, candidates, dedicated: data.dedicated
}, null, 2));
if(checked.issues.length) process.exitCode = 1;

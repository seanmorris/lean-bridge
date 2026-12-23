/** @file Reconcile live npm client reports with the source, release, and installed archives. */
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { checkClientSets } from "./check-client-sets.mjs";
import { bridgeRevision } from "./fixture-source.mjs";
import { inventoryNpm } from "./installed-inventory.mjs";
import { clientGates, gateHandoff } from "./client-gates.mjs";

const clients = resolve(process.argv[2]), root = resolve(process.argv[3]);
const revision = bridgeRevision();
const browser = { browser: "javascript", react: "react", worker: "worker" };
const read = (key, profile) => {
	const file = key === "node" ? profile === "node-typescript" ? profile : "node-javascript" : "browser-" + browser[key];
	return JSON.parse(readFileSync(join(clients, file + ".json"), "utf8"));
};
const data = inventoryNpm(read);
const checked = await checkClientSets(data, (...key) => gateHandoff(root, ...key), clientGates(() => root, revision));
const candidates = checked.matches.map(({ label, candidate }) => {
	const [profile, route, name] = label.split("/");
	return { profile, route, name, ...candidate };
});
console.log(JSON.stringify({
	kind: "npm-installed-release-inventory", schemaVersion: 1, revision
	, ...checked, candidates, dedicated: data.dedicated
}, null, 2));
if(checked.issues.length) process.exitCode = 1;

/** @file Reproduce the npm reference excerpts from retained, authenticated Actions downloads. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {readVerifiedPackageSetReceipt} from "../src/release/package-set-receipt.mjs";
import {readClosedPackageTarGz} from "../tests/helpers/closed-package-tar.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";

const directory = process.argv[2];
assert.ok(directory, "Pass a directory of original Actions ZIPs named by upload ID");
const read = async name => JSON.parse(await readFile(new URL(
	"../docs/evidence/package-repair-f3376a0/" + name + ".json", import.meta.url)));
const cursor = await read("async-cursor");
const declarations = {}, packages = {};
const sources = {
	cursor: {provenance: cursor.provenance, builds: cursor.independent.builds}
	, ...(await read("npm-exchanges")).suites
	, ...(await read("npm-sync-gaps")).suites
	, workshop: await read("npm-workshop-objects-hosted")
};
for(const [name, source] of Object.entries(sources))
{
	const {upload, bytes, digest} = source.provenance ?? source.hosted;
	await withBoundedCandidateArchive({size_in_bytes: bytes, digest}, join(directory, upload + ".zip"), 128, async root => {
		for(const row of source.builds?.rows ?? source.rows)
		{
			const key = [name, row.module, row.route].filter(Boolean).join("/");
			for(const build of ["first", "second"])
			{
				const set = join(root, row.module ?? "", row.route, build, row.module ? "" : "handoff");
				const {receipt, result} = await readVerifiedPackageSetReceipt({receiptPath: join(set, "package-set-receipt.json")});
				assert.equal(result.receiptSha256, row.receipt, key);
				const component = receipt.packages.find(p => p.role === "component").artifacts[0];
				assert.equal(component.sha256, row.component.sha256 ?? row.component, key);
				const archive = await readFile(join(set, component.path));
				assert.equal(sha256(archive), component.sha256);
				const files = readClosedPackageTarGz(archive, {root: "package", maxInput: 24 << 20, maxBytes: 80 << 20});
				const types = files.get("index.d.ts");
				assert.equal(sha256(types), row.declarations, key);
				declarations[row.declarations] = types.toString();
				const record = {upload, component: component.sha256, receipt: row.receipt, declarations: row.declarations};
				if(build === "second") assert.deepEqual(packages[key], record);
				else packages[key] = record;
			}
		}
	});
}
const settlements = await read("workshop-settlements-hosted");
const {upload, bytes, digest} = settlements.hosted;
await withBoundedCandidateArchive({size_in_bytes: bytes, digest}, join(directory, upload + ".zip"), 128,
	async root => assert.deepEqual(JSON.parse(await readFile(join(root, "delivery.json"))), settlements.report));
process.stdout.write(canonicalJson({packages, declarations}));

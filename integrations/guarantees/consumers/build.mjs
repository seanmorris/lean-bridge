/** @file Build fresh npm components from both author routes. Run from the repository root. */
import { copyFile, cp, mkdir, readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { buildCanonicalProject } from "../../../src/build/canonical-build.mjs";
import { canonicalJson } from "../../../src/capsule/node.mjs";
import { saveLakeFile } from "../../../tests/helpers/lake-workspace.mjs";
import {
	callbackSubtypeFixture, callbackSubtypeConfiguration, callbackSubtypeReviewedIr
} from "../../../tests/helpers/callback-subtype-fixture.mjs";
import {
	ownedRustBorrowConfiguration, ownedRustBorrowReviewedIr, ownedRustBorrowSource
} from "../../../tests/helpers/owned-rust-borrow-fixture.mjs";
import {
	ownedRustTransferConfiguration, ownedRustTransferReviewedIr, ownedRustTransferSource
} from "../../../tests/helpers/owned-rust-transfer-fixture.mjs";

const root = resolve(process.argv[2]);
await mkdir(root);
const owned = {
	borrow: [ownedRustBorrowSource, ownedRustBorrowConfiguration, ownedRustBorrowReviewedIr]
	, transfer: [ownedRustTransferSource, ownedRustTransferConfiguration, ownedRustTransferReviewedIr]
};
const read = async path => JSON.parse(await readFile(path, "utf8"));
for(const route of ["ordinary", "reviewed"])
{
	for(const name of ["intervals", "callbacksubtypes", ...Object.keys(owned)])
	{
		const reviewed = route === "reviewed", base = join(root, route, name);
		const projectRoot = join(base, "project"), outputRoot = join(base, "release");
		const configPath = "lean-bridge.exports.json";
		let config, review;
		if(name === "intervals")
		{
			await cp("integrations/guarantees/intervals", projectRoot, { recursive: true });
			if(reviewed)
			{
				const { schemaVersion, modules, targets } = await read(join(projectRoot, configPath));
				config = { schemaVersion, modules, targets };
				await copyFile(new URL("intervals.binding-ir.json", import.meta.url), join(projectRoot, "api.binding-ir.json"));
			}
		}
		else if(name === "callbacksubtypes")
		{
			await cp(callbackSubtypeFixture, projectRoot, { recursive: true });
			config = callbackSubtypeConfiguration(route);
			if(reviewed) review = callbackSubtypeReviewedIr(await read(
				join(root, "ordinary", name, "release/bundle/binding/binding-ir.json")
			));
		}
		else
		{
			const [source, configuration, contract] = owned[name];
			await cp("tests/fixtures/onboarding/owned-aggregates", projectRoot, { recursive: true });
			const original = await readFile(join(projectRoot, "Owned.lean"), "utf8");
			await saveLakeFile(projectRoot, "Owned.lean", original + source);
			config = reviewed ? { schemaVersion: 1, modules: ["Owned"] } : await configuration();
			config.targets = { npm: { name: "@owned/" + name, version: "1.0.1" } };
			if(reviewed) review = contract();
		}
		if(config) await saveLakeFile(projectRoot, configPath, JSON.stringify(config));
		if(review) await saveLakeFile(projectRoot, owned[name] ? "reviewed.binding-ir.json" : "api.binding-ir.json", canonicalJson(review));
		console.log("Building", route, name);
		await buildCanonicalProject({ projectRoot, outputRoot, targets: ["npm"] });
	}
}

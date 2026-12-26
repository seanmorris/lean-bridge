/** @file Replay both kinds of npm gate and corrupt only private copies. */
import assert from "node:assert/strict";
import { appendFile, cp, mkdtemp, readFile, rename, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import test from "node:test";
import { canonicalJson, sha256 } from "../../../src/capsule/node.mjs";
import { writeComponentPublication } from "../../../src/release/component-publication.mjs";
import { bridgeRevision, withFixtureSource } from "./fixture-source.mjs";
import { verifyNpmGate } from "./npm-gate.mjs";

const revision = bridgeRevision();
const gates = resolve(process.argv[2]);

// Exercise an internally consistent dry run with stale outputs, not just
// a report whose digest no longer matches the authorization beside it.
const restage = async ({ root, route, name }, change) => {
	const gateRoot = join(root, route, name);
	const path = join(gateRoot, "evidence/reproducibility.json");
	const report = JSON.parse(await readFile(path));
	if(change === "engine")
		for(const build of report.builds) build.engineIdentitySha256 = "0".repeat(64);
	else
	{
		const projectRoot = join(root, "inputs", route, name);
		await appendFile(join(projectRoot, "lakefile.toml"), "\n# edited after compilation\n");
		const options = { projectRoot, route, name, target: "npm", revision };
		report.source = await withFixtureSource(options, (_, identity) => identity);
		const { source, component } = report;
		report.candidate.id = sha256(canonicalJson({ source, component, inventorySha256: report.candidate.inventorySha256 }));
	}
	await writeFile(path, canonicalJson(report));
	for(const file of ["release-authorization.json", "evidence/reproducibility.intoto.json", "publish-manifest.json", "publish-manifest.sha256"])
		await rename(join(gateRoot, file), join(root, file.split("/").at(-1) + ".prior"));
	await writeComponentPublication({ gateRoot, requestedTargets: ["npm"] });
};

for(const route of ["ordinary", "reviewed"])
{
	for(const name of ["intervals", "callbacksubtypes", "borrow", "transfer"])
	{
		test(route + "/" + name + ": both builds match the generated source and the release", async () => {
			await verifyNpmGate({ root: gates, route, name, revision });
		});
	}
}

for(const name of ["intervals", "borrow"])
{
	const route = "ordinary";
	for(const change of ["revision", "input", "authorization", "archive", "engine", "stale-output"])
	{
		test(name + ": rejects changed " + change, async t => {
			const root = await mkdtemp(join(tmpdir(), "check-npm-gate-"));
			t.after(() => rm(root, { recursive: true, force: true }));
			const project = join("inputs", route, name), gate = join(route, name);
			for(const path of [project, gate])
				await cp(join(gates, path), join(root, path), { recursive: true });
			const options = { root, route, name, revision };
			const { artifacts } = await verifyNpmGate(options);
			if(change === "engine" || change === "stale-output")
			{
				// The owned release has its own engine record. Publication
				// refuses this mismatch before a candidate can be restaged.
				if(change === "engine" && name === "borrow")
				{
					await assert.rejects(restage(options, change), /Owned build evidence differs from its compiler engine/u);
					return;
				}
				await restage(options, change);
				await assert.rejects(verifyNpmGate(options),
					change === "engine" ? /Different build engine/u : /Different packaged source/u);
				return;
			}
			if(change === "revision") options.revision = "0".repeat(40);
			if(change === "input") await appendFile(join(root, project, "lakefile.toml"), "\n# stale input\n");
			if(change === "authorization")
			{
				const path = join(root, gate, "release-authorization.json");
				await rename(path, path + ".missing");
			}
			if(change === "archive")
			{
				const archives = [...artifacts.keys()].filter(path => path.endsWith(".tgz") && !path.includes("lean-bridge-runtime"));
				assert.equal(archives.length, 1);
				await appendFile(join(root, gate, "release", archives[0]), "changed");
			}
			const reason = change === "revision" || change === "input"
				? /Fixture, route, or bridge revision/u : /Component publication evidence is invalid/u;
			await assert.rejects(verifyNpmGate(options), reason);
		});
	}
}

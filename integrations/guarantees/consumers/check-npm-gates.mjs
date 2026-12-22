/** @file Replay both kinds of npm gate and corrupt only private copies. */
import assert from "node:assert/strict";
import { appendFile, cp, mkdtemp, rename, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import test from "node:test";
import { bridgeRevision } from "./fixture-source.mjs";
import { verifyNpmGate } from "./npm-gate.mjs";

const revision = bridgeRevision();
const gates = resolve(process.argv[2]);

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
	for(const change of ["revision", "input", "authorization", "archive"])
	{
		test(name + ": rejects changed " + change, async t => {
			const root = await mkdtemp(join(tmpdir(), "check-npm-gate-"));
			t.after(() => rm(root, { recursive: true, force: true }));
			const project = join("inputs", route, name), gate = join(route, name);
			for(const path of [project, gate])
				await cp(join(gates, path), join(root, path), { recursive: true });
			const options = { root, route, name, revision };
			const { artifacts } = await verifyNpmGate(options);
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

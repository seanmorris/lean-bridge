/** @file Check the original npm installations and corrupt only private copies. */
import assert from "node:assert/strict";
import { appendFile, cp, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import test from "node:test";
import { sha256 } from "../../../src/capsule/node.mjs";
import { inspectHandler } from "../../../src/cli/inspect.mjs";
import { packageSetReceiptName as filename } from "../../../src/release/package-set-receipt.mjs";
import { copyPackageSetHandoff } from "../../../tests/helpers/package-set.mjs";

const root = resolve(process.argv[2]);
const examples = {
	intervals: ["intervals", "width"]
	, callbacksubtypes: ["callbacksubtypes", "callHost"]
	, borrow: ["@owned/borrow", "retainTicket"]
	, transfer: ["@owned/transfer", "retainTicket"]
};
const rejected = async (inspection, reason) => {
	const result = await inspectHandler({ inspection });
	assert.equal(result.status, "failed");
	assert.equal(result.result, null);
	assert.match(result.diagnostics[0].message, reason);
};

for(const route of ["ordinary", "reviewed"])
{
	for(const [name, [coordinate, symbol]] of Object.entries(examples))
	{
		const base = join(root, route, name);
		const handoff = join(base, "handoff");
		const receiptPath = join(handoff, filename);
		const packagePath = join(base, "client/node_modules", coordinate);
		const input = { packagePath, receiptPath, symbol };
		const label = route + "/" + name;
		test(label + ": installation matches the handed-off archives", async () => {
			const live = await inspectHandler({ inspection: input });
			assert.equal(live.status, "ok", JSON.stringify(live.diagnostics));
			assert.equal(live.result.package, coordinate);
			assert.equal(live.result.integrity.authenticated, false);
			assert.equal(live.result.integrity.receiptSha256, sha256(await readFile(receiptPath)));
			const offline = await inspectHandler({ inspection: { packagePath: handoff, symbol } });
			assert.deepEqual(offline, live);
		});
		test(label + ": missing receipt never falls back to metadata", async () => {
			await rejected({ ...input, receiptPath: receiptPath + ".missing" }, /ENOENT/u);
		});
		for(const target of [coordinate, "@lean-bridge/runtime"])
		{
			test(label + ": changed files in " + target, async t => {
				const temp = await mkdtemp(join(tmpdir(), "inspect-npm-"));
				t.after(() => rm(temp, { recursive: true, force: true }));
				const modules = join(temp, "node_modules");
				for(const pkg of [coordinate, "@lean-bridge/runtime"])
					await cp(join(base, "client/node_modules", pkg), join(modules, pkg), { recursive: true });
				await appendFile(join(modules, target, "index.mjs"), "\nthrow Error('must never run');\n");
				await rejected({ ...input, packagePath: join(modules, coordinate) }, /Installed files differ/u);
			});
		}
		for(const field of ["bindingIrSha256", "runtimeIdentity"])
		{
			test(label + ": stale " + field + " with a valid sidecar", async t => {
				const temp = await mkdtemp(join(tmpdir(), "inspect-npm-"));
				t.after(() => rm(temp, { recursive: true, force: true }));
				await copyPackageSetHandoff(handoff, temp);
				const path = join(temp, filename);
				const receipt = JSON.parse(await readFile(path, "utf8"));
				const profile = receipt.profiles.find(p => p.id === receipt.packages[0].profile);
				profile[field] = sha256("different build");
				if(field === "runtimeIdentity")
					for(const pkg of receipt.packages) pkg.runtimeIdentity = profile.runtimeIdentity;
				const text = JSON.stringify(receipt, null, 2) + "\n";
				await writeFile(path, text);
				await writeFile(path + ".sha256", sha256(text) + "  " + filename + "\n");
				await rejected({ ...input, receiptPath: path }, field === "runtimeIdentity"
					? /Runtime identity differs/u : /Binding metadata differs/u);
			});
		}
	}
}

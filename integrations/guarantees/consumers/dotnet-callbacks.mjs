/** @file Compile the C# callback guide and test both sides of the installed boundary. */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { sha256 } from "../../../src/capsule/node.mjs";
import { exerciseNuget } from "./nuget.mjs";

const text = path => readFile(path, "utf8");
const guide = await text(new URL("../../../docs/consume/dotnet.md", import.meta.url));
const section = guide.split("### Find out why a callback failed\n")[1].split("\n### ")[0];
const [callback, closure] = section.split("```csharp\n").slice(1).map(part => part.split("```")[0]);
const snippet = callback + "\n" + closure;
const probes = await text(new URL("CallbackChecks.cs", import.meta.url));
const original = await text(new URL("../../../tests/fixtures/callback-subtype-consumers/dotnet.cs", import.meta.url));
const reports = [];
for(const route of process.argv[3] ? [process.argv[3]] : ["ordinary", "reviewed"])
{
	assert.ok(["ordinary", "reviewed"].includes(route));
	const release = resolve(process.argv[2], route, "callbacksubtypes/release");
	reports.push(await exerciseNuget(release, "callbacksubtypes", async ({ sdk, receipt, pkg, result, build }) => {
		const xml = await text(join(sdk, "lib/net8.0/LeanBridge.Callbacksubtypes.xml"));
		const param = route === "ordinary" ? "callback" : "handler";
		assert.ok(xml.includes('<param name="' + param + '">Supply a synchronous callback'));
		assert.ok(xml.includes("Dispose it when you finish."));
		assert.ok(xml.includes("Checked.MakeClosureInput.TryCreate"));
		const baseline = await build(original);
		assert.equal(baseline, "callback-subtype-remaining-ok:14");
		const output = await build(snippet);
		assert.equal(output, "validation.callback.result\nvalidation.closure.argument\n3");
		assert.equal(await build(callback.replace("number - 1", "number + 1")), "2");
		assert.equal(await build(callback.replace("Recovery: 1", "Recovery: 0")), "validation.callback.recovery");
		const checks = probes.replace("CallHostInput.Create(good)", "CallHostInput.Create(" + param + ": good)");
		assert.equal(await build(checks), "");
		await build("using LeanBridge.Callbacksubtypes.Checked; CallHostInput.Create(x => x);", /CS1660/u);
		return {
			route, param, receiptSha256: result.receiptSha256, archives: pkg.artifacts
			, bindingIrSha256: receipt.profiles[0].bindingIrSha256
			, xmlSha256: sha256(xml), guideExampleSha256: sha256(snippet)
			, originalSha256: sha256(original), baseline
			, clientSha256: sha256(checks), output
		};
	}));
}
console.log(JSON.stringify(reports, null, 2));

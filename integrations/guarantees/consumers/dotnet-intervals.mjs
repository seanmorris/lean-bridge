/** @file Test the installed XML documentation and compile the C# guide on both routes. */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { sha256 } from "../../../src/capsule/node.mjs";
import { exerciseNuget } from "./nuget.mjs";

const text = path => readFile(path, "utf8");
const guide = await text(new URL("../../../docs/consume/dotnet.md", import.meta.url));
const snippet = guide.split("### Check an interval before using it\n")[1].split("```csharp\n")[1].split("```")[0];
const probes = await text(new URL("Intervals.cs", import.meta.url));
const reports = [];
for(const route of process.argv[3] ? [process.argv[3]] : ["ordinary", "reviewed"])
{
	assert.ok(["ordinary", "reviewed"].includes(route));
	const release = resolve(process.argv[2], route, "intervals/release");
	reports.push(await exerciseNuget(release, "intervals", async ({ sdk, receipt, pkg, result, build }) => {
		const xml = await text(join(sdk, "lib/net8.0/LeanBridge.Intervals.xml"));
		const name = route === "ordinary" ? "value" : "interval";
		assert.ok(xml.includes('<param name="' + name + '">'));
		for(const theorem of ["ordered", "accepts", "keeps"])
			assert.ok(xml.includes("Building " + name + " with Intervals.make — Intervals." + theorem));
		assert.ok(xml.includes("Calling width — Intervals.distance"));
		assert.ok(xml.includes("Checked.WidthsInput.TryCreate"));
		const output = await build(snippet);
		assert.equal(output, "Saved width: 7\nCurrent width: 17");
		assert.equal(await build(snippet.replace("(3, 10)", "(10, 3)")), "interval.reversed");
		const checks = probes.replaceAll("(good)", "(" + name + ": good)");
		assert.equal(await build(checks), "");
		await build("using LeanBridge.Intervals.Checked; new WidthInput();", /CS1729/u);
		await build("using LeanBridge.Intervals.Checked; WidthInput.Create(null);", /CS8625/u);
		return {
			route, name, receiptSha256: result.receiptSha256, archives: pkg.artifacts
			, bindingIrSha256: receipt.profiles[0].bindingIrSha256
			, xmlSha256: sha256(xml)
			, clientSha256: sha256(checks), guideExampleSha256: sha256(snippet), output
		};
	}));
}
console.log(JSON.stringify(reports, null, 2));

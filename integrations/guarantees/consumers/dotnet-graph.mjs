/** @file Exercise installed recursive C# signatures, copies and failure paths. */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { sha256 } from "../../../src/capsule/node.mjs";
import { exerciseNuget } from "./nuget.mjs";

const text = path => readFile(new URL("../../../" + path, import.meta.url), "utf8");
const guide = await text("docs/consume/dotnet.md");
const example = title => guide.split("### " + title + "\n")[1].split("```csharp\n")[1].split("```")[0];
const spine = example("Recursive values"), cycle = example("Find a cycle in a tree");
const template = await text("tests/fixtures/structured-types/recursive-dotnet-installed.cs");
const client = template.replace("WIDE_ARGUMENTS", Array.from({ length: 255 }, (_, i) => i).join(", "));
const checks = await text("integrations/guarantees/consumers/TreeChecks.cs");
const reports = [];
for(const route of process.argv[3] ? [process.argv[3]] : ["ordinary", "reviewed"])
{
	assert.ok(["ordinary", "reviewed"].includes(route));
	const release = resolve(process.argv[2], route, "recursive/release");
	reports.push(await exerciseNuget(release, "recursive", async ({ sdk, receipt, pkg, result, build }) => {
		const xml = await readFile(join(sdk, "lib/net8.0/LeanBridge.Recursive.xml"), "utf8");
		const param = route === "ordinary" ? "value" : "value0";
		const method = xml.split('name="M:LeanBridge.Recursive.Api.Tree(')[1].split("</member>")[0];
		assert.ok(method.includes('<param name="' + param + '">Copied into Lean'));
		assert.ok(method.includes("An independent copy of the result."));
		assert.ok(xml.includes("Checked.TreeInput.TryCreate"));
		assert.equal(xml.split('name="M:LeanBridge.Recursive.Api.').length - 1, 18);
		const baseline = await build(client);
		assert.match(baseline, /^recursive-dotnet-installed:\d+:256$/u);
		assert.ok(Number(baseline.split(":")[1]) > 128);
		assert.equal(await build(spine), "True\nFalse\nTrue\nTrue\n3");
		const output = await build(cycle);
		assert.equal(output, "Conversion: Children → 0\n0");
		const program = checks.replaceAll("root: ", param + ": ");
		assert.equal(await build(program), "");
		await build("using LeanBridge.Recursive.Checked; new TreeInput();", /CS1729|CS0122/u);
		return {
			route, param, receiptSha256: result.receiptSha256, archives: pkg.artifacts
			, bindingIrSha256: receipt.profiles[0].bindingIrSha256
			, xmlSha256: sha256(xml), guideExampleSha256: sha256(spine + cycle)
			, originalSha256: sha256(client)
			, baseline
			, clientSha256: sha256(program)
			, output
		};
	}));
}
console.log(JSON.stringify(reports, null, 2));

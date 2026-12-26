/** @file Test synchronous cursor and task delivery examples from installed NuGet packages. */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { sha256 } from "../../../src/capsule/node.mjs";
import { exerciseNuget } from "./nuget.mjs";

const text = path => readFile(new URL(path, import.meta.url), "utf8");
const guide = await text("../../../docs/consume/dotnet.md");
const reports = [];
for(const route of process.argv[3] ? [process.argv[3]] : ["ordinary", "reviewed"])
{
	assert.ok(["ordinary", "reviewed"].includes(route));
	for(const name of ["dials", "pulse"])
	{
		const direct = name === "dials";
		const assembly = direct ? "Dials" : "Pulse";
		const section = direct ? "Pull items synchronously" : "Await tasks and pull streams";
		const example = guide.split("### " + section + "\n")[1].split("```csharp\n")[1].split("```")[0];
		const probes = await text(assembly + "Checks.cs");
		const release = resolve(process.argv[2], route, name, "release");
		reports.push(await exerciseNuget(release, name, async ({ sdk, receipt, pkg, result, build }) => {
			const xml = await readFile(join(sdk, "lib/net8.0/LeanBridge." + assembly + ".xml"), "utf8");
			const ir = JSON.parse(await readFile(join(sdk, "lean-bridge/binding-ir.json"), "utf8"));
			const operation = ir.declarations.find(d => d.name === (direct ? "sequence" : "series"));
			const summary = operation.documentation.summary;
			const member = xml.split('name="M:LeanBridge.' + assembly + ".Api." + (direct ? "Sequence(" : "Series("))[1].split("</member>")[0];
			assert.ok(member.includes("<summary>" + summary + "</summary>"));
			assert.ok(member.includes(direct ? "single-use cursor" : "first pull opens the stream"));
			assert.ok(member.includes(direct ? "process main thread" : "await foreach inside LeanRuntime.Run"));
			for(const p of operation.parameters) assert.ok(member.includes('<param name="' + p.name + '">'));
			if(direct) assert.ok(member.includes("Use a value from 0 through 4294967295."));
			else
			{
				assert.ok(member.includes('<param name="paused">Lean receives this when you request the first item.'));
				assert.ok(xml.includes('<param name="cancellationToken">Cancel delivery'));
			}
			const output = await build(example);
			assert.equal(output, direct ? "0\n1" : "3\nfirst\n73");
			assert.equal(await build(probes), "");
			return {
				route, name, summary, receiptSha256: result.receiptSha256
				, archives: pkg.artifacts
				, bindingIrSha256: receipt.profiles[0].bindingIrSha256
				, xmlSha256: sha256(xml), guideExampleSha256: sha256(example)
				, clientSha256: sha256(probes), output
			};
		}));
	}
}
console.log(JSON.stringify(reports, null, 2));

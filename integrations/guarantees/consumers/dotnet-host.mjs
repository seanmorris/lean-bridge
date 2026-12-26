/** @file Run the C# application-object guide from three isolated NuGet packages. */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { sha256 } from "../../../src/capsule/node.mjs";
import { exerciseNuget } from "./nuget.mjs";

const text = path => readFile(new URL("../../../" + path, import.meta.url), "utf8");
const guide = await text("docs/consume/dotnet.md");
const section = guide.split("### Let Lean call your C# class\n")[1].split("\n### ")[0];
const snippets = section.split("```csharp\n").slice(1).map(part => part.split("```")[0]);
assert.equal(snippets.length, 5);
const [meter, update, flip, remember, relay] = snippets;
const program = body => "using System;\n" + body + "\n" + meter;
const closure = await text("tests/fixtures/dotnet-host-closures/Program.cs");
const records = await text("tests/fixtures/dotnet-host-record/Program.cs");
const workers = await text("tests/fixtures/dotnet-host-closures/WorkerChecks.cs");
const box = closure.slice(closure.indexOf("public sealed class Box"), closure.indexOf("internal static class Client"));
const workerClient = workers + "\n" + box + `
static class Program
{
    static void Main() => A.LeanRuntime.Run(async () =>
    {
        using var binding = A.Api.BindHosts<Box>();
        var meter = binding.Make(7);
        if (!ReferenceEquals(await binding.EchoBox(meter), meter))
            throw new Exception("Lost object identity");
        await WorkerChecks.Exercise(binding, meter);
    });
}
`;
const clients = {
	workshop: [closure, "CLR functions:", [[update, "42"], [remember, "True"]]]
	, gauge: [records, "CLR pair:", [[flip, "42\n7"]]]
	, workers: [workerClient, "CLR returned functions in callbacks:", [[relay, "True\n8"]]]
};

const selection = process.argv.length > 3 ? process.argv.slice(3) : Object.keys(clients);
const reports = [];
for(const route of ["ordinary", "reviewed"])
{
	for(const name of selection)
	{
		assert.ok(Object.hasOwn(clients, name));
		const release = resolve(process.argv[2], route, name, "release");
		const [client, prefix, examples] = clients[name];
		reports.push(await exerciseNuget(release, name, async ({ sdk, receipt, pkg, result, build }) => {
			const xml = await readFile(join(sdk, "lib/net8.0/LeanBridge.Workshop.xml"), "utf8");
			const readme = await readFile(join(sdk, "README.md"), "utf8");
			const ir = JSON.parse(await readFile(join(sdk, "lean-bridge/binding-ir.json"), "utf8"));
			assert.ok(readme.includes("uint Box.Read()"));
			assert.ok(xml.includes('Your implementation of Box.'));
			assert.ok(xml.includes("This does not dispose your C# objects."));
			assert.ok(xml.includes("A function tied to this binding."));
			if(name === "gauge")
			{
				assert.ok(xml.includes("A fresh copy. Editing it does not change the record."));
				assert.ok(xml.includes("A live record. Keep it open until the call returns."));
			}
			else
			{
				const summary = ir.declarations.find(d => d.name === "remember").documentation.summary;
				assert.ok(xml.includes(route === "reviewed" ? summary : "Call Closures.remember on the process main thread."));
				if(route === "reviewed") assert.ok(summary.startsWith("Remember this object."));
				if(name === "workers") assert.ok(xml.includes("Start the call on the owner thread"));
			}
			const output = await build(client);
			assert.ok(output.startsWith(prefix), output);
			const programs = [];
			for(const [source, expected] of examples)
			{
				const code = program(source);
				assert.equal(await build(code), expected);
				programs.push({ sha256: sha256(code), output: expected });
			}
			if(name === "workshop")
			{
				await build(program("using var hosts = LeanBridge.Workshop.Api.BindHosts<int>();"), /CS0452/u);
				await build(program(remember.replace("remember.Invoke(second)", "remember.Invoke(null)")), /CS8625/u);
			}
			return {
				route, name, receiptSha256: result.receiptSha256
				, archives: pkg.artifacts
				, bindingIrSha256: receipt.profiles[0].bindingIrSha256
				, xmlSha256: sha256(xml), clientSha256: sha256(client), output
				, programs
			};
		}));
	}
}
console.log(JSON.stringify(reports, null, 2));

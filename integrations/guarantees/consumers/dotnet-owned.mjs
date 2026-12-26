/** @file Restore the ticket packages and exercise their ownership and callback contracts. */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { sha256 } from "../../../src/capsule/node.mjs";
import { exerciseNuget } from "./nuget.mjs";

const text = path => readFile(path, "utf8");
const guide = await text(new URL("../../../docs/consume/dotnet.md", import.meta.url));
const probes = await text(new URL("Tickets.cs", import.meta.url));
const reports = [];
for(const route of process.argv[3] ? [process.argv[3]] : ["ordinary", "reviewed"])
{
	assert.ok(["ordinary", "reviewed"].includes(route));
	for(const name of process.argv[4] ? [process.argv[4]] : ["borrow", "transfer"])
	{
		assert.ok(["borrow", "transfer"].includes(name));
		const release = resolve(process.argv[2], route, name, "release");
		const borrow = name === "borrow";
		const parameter = route === "ordinary" ? "ticket" : borrow ? "owner0" : "arg0";
		const [original, , extra] = guide.split("```csharp file=dotnet/owned-" + name + "s.cs\n")[1].split("```");
		const before = borrow ? "original.Dispose();" : "using var received";
		assert.ok(original.includes(before) && extra.includes("InputChecks."));
		const snippet = original.replace(before, extra.slice("csharp\n".length) + before);
		reports.push(await exerciseNuget(release, name, async ({ sdk, receipt, result, pkg, build }) => {
			const xml = await text(join(sdk, "lib/net8.0/LeanBridge.OwnedAggregates.xml"));
			const count = xml.split('<member name="M:LeanBridge.OwnedAggregates.InputChecks.').length - 1;
			assert.equal(count, borrow ? 26 : 25);
			assert.ok(xml.includes("Lean: Owned.retainTicket (Owned.lean:"));
			assert.ok(xml.includes('<param name="' + parameter + '">' + (borrow ? "Keep this owner" : "Transfers ownership")));
			assert.ok(xml.includes("The operation checks again."));
			const output = await build(snippet);
			assert.equal(output, borrow ? "A borrowed ticket can't be transferred.\n42" : "transferred");
			const client = (borrow ? "#define BORROW\n" : "") + probes.replaceAll(
				"InputChecks.RetainTicket(original)", "InputChecks.RetainTicket(" + parameter + ": original)");
			assert.equal(await build(client), "");
			await build(`using LeanBridge.OwnedAggregates;
using var ticket = Api.NewTicket(42, "task");
InputChecks.RetainTicket(${borrow ? "ticket.Get()" : "42"});`, /CS1503/u);
			return {
				route, name, parameter, count, receiptSha256: result.receiptSha256
				, archives: pkg.artifacts
				, bindingIrSha256: receipt.profiles[0].bindingIrSha256
				, xmlSha256: sha256(xml), guideExampleSha256: sha256(snippet)
				, clientSha256: sha256(client), output
			};
		}));
	}
}
console.log(JSON.stringify(reports, null, 2));

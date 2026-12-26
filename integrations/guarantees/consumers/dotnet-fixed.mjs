/** @file Exercise fixed-width named calls and nested subtype checks from installed .NET 8 packages. */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { sha256 } from "../../../src/capsule/node.mjs";
import { exerciseNuget } from "./nuget.mjs";

const guide = await readFile(new URL("../../../docs/consume/dotnet.md", import.meta.url), "utf8");
const example = label => guide.split("### " + label + "\n")[1].split("```csharp\n")[1].split("```")[0];
const reports = [];
for(const route of process.argv[3] ? [process.argv[3]] : ["ordinary", "reviewed"])
{
	assert.ok(["ordinary", "reviewed"].includes(route));
	const reviewed = route === "reviewed";
	for(const name of ["capacity", "parties"])
	{
		const reserve = name === "capacity";
		const assembly = reserve ? "Capacity" : "Parties";
		const snippet = example(reserve ? "Reserve seats" : "Check a table of groups");
		const param = reviewed ? reserve ? "requestedSeats" : "headCount" : "groupSize";
		const release = resolve(process.argv[2], route, name, "release");
		reports.push(await exerciseNuget(release, name, async ({ sdk, receipt, result, pkg, build }) => {
			const xml = await readFile(join(sdk, "lib/net8.0/LeanBridge." + assembly + ".xml"), "utf8");
			assert.ok(xml.includes('<param name="' + param + '">'));
			const output = await build(snippet);
			const probe = reserve ? `using LeanBridge.Capacity;
uint seats = Api.Reserve(${reviewed ? "availableSeats" : "seatsLeft"}: 1, ${param}: uint.MaxValue);
if (seats != 1 || Api.Reserve(0, 1) != 0) throw new System.Exception();
` : `using System;
using LeanBridge.Parties;
using LeanBridge.Parties.Checked;

if (GuestsInput.Create(${param}: 4).Call() != 3) throw new Exception();
if (GuestsInput.TryCreate(0, out _, out var issue)
    || issue is not { Kind: IssueKind.Rejected, Code: "validation.rejected", Path: [] }) throw new Exception();
uint[][] sizes = [[4, 1], [3, 0]];
if (RowsInput.TryCreate(sizes, out _, out issue)
    || issue is not { Argument: 0, Path: [1, 1] }) throw new Exception();
sizes[1][1] = 8;
var saved = RowsInput.Create(${reviewed ? "groups" : "bookings"}: sizes);
sizes[1][1] = 0;
if (saved.Call()[1][1] != 7 || Api.Guests(1) != 0) throw new Exception();
`;
			assert.equal(await build(probe), "");
			if(reserve)
			{
				assert.equal(output, "Seats reserved: 8");
				assert.ok(xml.includes("Calling reserve — Capacity.fits"));
				assert.ok(xml.includes("Read the number of seats in an empty van."));
				assert.ok(!xml.includes("ReserveInput"));
				await build("using LeanBridge.Capacity; Api.Reserve(-1, 1);", /CS1503/u);
			}
			else
			{
				assert.equal(output, "Guests in the last group: 7");
				assert.ok(xml.includes("accepted by Parties.check"));
				assert.equal(await build(snippet.replace("[3, 8]", "[3, 0]")), "Check row 2, column 2.");
				await build("using LeanBridge.Parties.Checked; GuestsInput input = RowsInput.Create([]);", /CS0029/u);
			}
			return {
				route, name, param, receiptSha256: result.receiptSha256
				, archives: pkg.artifacts
				, bindingIrSha256: receipt.profiles[0].bindingIrSha256
				, xmlSha256: sha256(xml), guideExampleSha256: sha256(snippet)
				, clientSha256: sha256(probe), output
			};
		}));
	}
}
console.log(JSON.stringify(reports, null, 2));

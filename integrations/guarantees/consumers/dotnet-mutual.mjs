/** @file Run the C# nested-rule example against each verified installation. */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { sha256 } from "../../../src/capsule/node.mjs";
import { parseMutualCheckedRecordDotnetResult } from "../../../tests/helpers/mutual-checked-record-dotnet-fixture.mjs";
import { exerciseNuget } from "./nuget.mjs";

const text = path => readFile(new URL("../../../" + path, import.meta.url), "utf8");
const guide = await text("docs/consume/dotnet.md");
const example = guide.split("### Check a rule inside a nested record\n")[1].split("```csharp\n")[1].split("```")[0];
const original = await text("tests/fixtures/mutual-checked-record-consumers/dotnet.cs");
const probes = example + `
if (FirstInput.TryCreate(outer, out _, out var error)
    || error.Kind != IssueKind.Rejected || error.Argument != 0
    || error.Path is not ["next", "value", "more", "packet", "mode"]
    || error.Code != "validation.fin" || error.Bound != "3")
    throw new Exception("Lost the nested bound");

var bad = new Envelope(100, 1, Option<Step>.None);
Option<Envelope>[] list = [Option<Envelope>.None, Option<Envelope>.Some(bad)];
if (GroupsInput.TryCreate(list, out _, out var group)
    || group.Code != "validation.rejected" || group.Bound != null
    || group.Path is not [1, "value", "value"])
    throw new Exception("Expected the second envelope to fail");

var edge = new Envelope(90, 1, Option<Step>.None);
var saved = FirstInput.Create(edge);
if (SecondInput.TryCreate(edge, out _, out var different)
    || different.Code != "validation.rejected" || different.Path is not ["value"])
    throw new Exception("Wrong constructor");
if (saved.Call() != 91 || saved.Call() != 91) throw new Exception("Normalized twice");
if (FirstInput.TryCreate(new Envelope(0, 2, Option<Step>.None), out _, out var invalid)
    || invalid.Code != "validation.rejected" || invalid.Path is not [])
    throw new Exception("Missing record rejection");
if (FirstInput.TryCreate(inner with { Mode = -1 }, out _, out var conversion)
    || conversion.Kind != IssueKind.Conversion || conversion.Path is not ["Mode"])
    throw new Exception("A negative mode must not reach Lean");
if (error.Bound != "3" || error.Path[^1] is not "mode") throw new Exception("Stale path");
`;
const reports = [];
for(const route of process.argv[3] ? [process.argv[3]] : ["ordinary", "reviewed"])
{
	assert.ok(["ordinary", "reviewed"].includes(route));
	const release = resolve(process.argv[2], route, "mutualcheckedrecords/release");
	reports.push(await exerciseNuget(release, "mutualcheckedrecords", async ({ sdk, receipt, pkg, result, build }) => {
		const xml = await readFile(join(sdk, "lib/net8.0/LeanBridge.Mutualcheckedrecords.xml"), "utf8");
		assert.ok(xml.includes("Checked.FirstInput.TryCreate"));
		const baseline = parseMutualCheckedRecordDotnetResult(await build(original));
		const output = await build(example);
		assert.equal(output, "validation.fin: mode must be below 3\n41\n42");
		assert.equal(await build(probes), output);
		return {
			route, receiptSha256: result.receiptSha256, archives: pkg.artifacts
			, bindingIrSha256: receipt.profiles[0].bindingIrSha256
			, xmlSha256: sha256(xml), guideExampleSha256: sha256(example)
			, originalSha256: sha256(original), checks: baseline.checks
			, clientSha256: sha256(probes), output
		};
	}));
}
console.log(JSON.stringify(reports, null, 2));

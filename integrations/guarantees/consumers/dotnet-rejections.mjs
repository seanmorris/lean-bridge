/** @file Exercise the installed C# surface with and without the compiler's help. */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { sha256 } from "../../../src/capsule/node.mjs";
import { exerciseNuget } from "./nuget.mjs";
import { collectChecks, rejectionInventory } from "./rejection-inventory.mjs";

const contracts = (name, parameter, previous) => name === "intervals" ? [
	["width.constructor", "CS1729", "new WidthInput();"]
	, ["width.null", "CS8625", "WidthInput.Create(null);"]
	, ["width.type", "CS1503", "WidthInput.Create(7);"]
	, ["width.name", "CS1739", "WidthInput.Create(" + previous + ": good);"]
	, ["widths.element", "CS1503", "WidthsInput.Create(new Interval[] { good });"]
] : [
	["retainTicket.owner", "CS1503", "InputChecks.RetainTicket(" + parameter + ": 42);"]
	, ["retainTicket.name", "CS1739", "InputChecks.RetainTicket(" + previous + ": after);"]
	, ["retainTicket.null", "CS8625", "InputChecks.RetainTicket(null);"]
	, ["retainTicket.resource", "CS1503", "InputChecks.RetainTicket(new Payload(1, []));"]
];

const targets = [];
for(const route of ["ordinary", "reviewed"])
	for(const name of ["intervals", "borrow", "transfer"])
	{
		const intervals = name === "intervals", borrow = name === "borrow";
		const slots = intervals ? ["value", "interval"] : ["ticket", borrow ? "owner0" : "arg0"];
		const [parameter, previous] = route === "ordinary" ? slots : slots.reverse();
		targets.push(["dotnet/" + route + "/" + name, async () => {
			const release = resolve(process.argv[intervals ? 2 : 3], route, name, "release");
			const file = intervals ? "Intervals.cs" : "Tickets.cs";
			const probe = await readFile(new URL(file, import.meta.url), "utf8");
			const program = intervals ? probe.replaceAll("(good)", "(" + parameter + ": good)")
				: (borrow ? "#define BORROW\n" : "") + probe.replaceAll("InputChecks.RetainTicket(original)",
					"InputChecks.RetainTicket(" + parameter + ": original)");
			const tests = contracts(name, parameter, previous);
			const lines = program.split("\n");
			const controls = tests.map(([position, code, source]) => ({
				position, code, source, line: lines.push(source)
			}));
			return exerciseNuget(release, name, async ({ pkg, result, build, diagnose }) => {
				const issues = [];
				// The positive program must compile, load its package and pass
				// runtime predicate, isolation, and recovery assertions.
				try
				{
					assert.equal(await build(program), "");
				}
				catch(error)
				{
					issues.push("Valid client or runtime controls: " + error.message);
				}
				const { status, log, path } = await diagnose(lines.join("\n"));
				const diagnostics = [];
				for(const line of log.split(/\r?\n/u))
				{
					if(!/\b(?:error|warning) /iu.test(line)) continue;
					const local = line.startsWith(path + "(") ? "Program.cs" + line.slice(path.length) : line;
					const match = /^Program\.cs\((\d+),(\d+)\): error (CS\d+):/u.exec(local);
					if(!match) issues.push("Unrecognized compiler failure: " + line);
					else diagnostics.push({ file: "Program.cs", line: +match[1], column: +match[2], code: match[3] });
				}
				const inventory = rejectionInventory({ file: "Program.cs", controls, diagnostics, status });
				const record = intervals ? "dotnet-intervals-evidence.json" : "dotnet-owned-evidence.json";
				const prior = JSON.parse(await readFile(new URL(record, import.meta.url), "utf8"))
					.find(row => row.route === route && (intervals || row.name === name));
				if(result.receiptSha256 !== prior?.receiptSha256 || pkg.artifacts[0].sha256 !== prior?.archives[0].sha256)
					issues.push("Not the verified " + route + " " + name + " archive");
				if(sha256(program) !== prior?.clientSha256) issues.push("Runtime probe changed");
				return {
					issues: issues.concat(inventory.issues)
					, archive: pkg.artifacts[0]
					, receiptSha256: result.receiptSha256
					, clientSha256: sha256(program)
					, parameter
					, observed: inventory.observed
				};
			});
		}]);
	}
const report = await collectChecks(targets);
if(report.issues.length)
{
	console.error(report.issues.join("\n"));
	process.exitCode = 1;
}
else console.log(JSON.stringify(report.results, null, 2));

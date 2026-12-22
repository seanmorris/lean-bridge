/** @file Compare strict mypy errors and runtime checks against the same installed wheel. */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { sha256 } from "../../../src/capsule/node.mjs";
import { exerciseWheel } from "./pypi.mjs";
import { collectChecks, rejectionInventory } from "./rejection-inventory.mjs";

const text = name => readFile(new URL(name, import.meta.url), "utf8");
const contracts = (intervals, other) => intervals ? [
	"from lean_intervals import checked, width, Interval"
	, ["width.name", "call-arg", "width(" + other + "=Interval(3, 10))"]
	, ["width.constructor", "call-arg", "checked.WidthInput()"]
	, ["width.type", "arg-type", "checked.WidthInput.create('not an interval')"]
	, ["width.snapshot", "arg-type", "checked.WidthInput.call(checked.WidthsInput.create([[Interval(1, 2)]]))"]
	, ["widths.rows", "arg-type", "checked.WidthsInput.create(Interval(1, 2))"]
] : [
	"from lean_owned_aggregates import input_checks, new_ticket, Payload"
	, ["retainTicket.name", "call-arg", "input_checks.retain_ticket(" + other + "=new_ticket(1, 'bad'))"]
	, ["retainTicket.type", "arg-type", "input_checks.retain_ticket(42)"]
	, ["retainTicket.null", "arg-type", "input_checks.retain_ticket(None)"]
	, ["retainTicket.resource", "arg-type", "input_checks.retain_ticket(Payload(1, b''))"]
];

const targets = [];
for(const route of ["ordinary", "reviewed"])
	for(const name of ["intervals", "borrow", "transfer"])
	{
		const intervals = name === "intervals", borrow = name === "borrow";
		const slots = intervals ? ["value", "interval"] : ["ticket", borrow ? "owner0" : "arg0"];
		const [parameter, other] = route === "ordinary" ? slots : slots.reverse();
		targets.push(["python/" + route + "/" + name, async () => {
			const release = resolve(process.argv[intervals ? 2 : 3], route, name, "release");
			const prior = JSON.parse(await text(intervals ? "python-intervals-evidence.json" : "python-owned-evidence.json"))
				.find(row => row.route === route && (intervals || row.name === name));
			const program = intervals ? (await text("intervals.py")).replaceAll("INTERVAL_KEYWORD", parameter)
				: (await text("tickets.py")).replaceAll("TICKET_KEYWORD", parameter).replace("BORROW_MODE", borrow ? "True" : "False");
			const [header, ...calls] = contracts(intervals, other);
			const lines = [header];
			const controls = calls.map(([position, code, source]) => ({
				position, code, source, line: lines.push(source)
			}));
			const issues = [];
			const result = await exerciseWheel(release, name, async ({ test, diagnose }) => {
				try
				{
					assert.equal(await test(program, intervals), intervals ? "" : "ok");
					if(intervals)
					{
						const forged = await text("intervals-forged.py");
						assert.equal(sha256(forged), prior.forgedSha256);
						assert.equal(await test(forged, false), "");
					}
					else
					{
						const valid = "from lean_owned_aggregates import input_checks, new_ticket\n"
							+ "with new_ticket(42, 'test') as owner:\n    input_checks.retain_ticket(" + parameter + "=owner)";
						assert.equal(await test(valid), "");
					}
				}
				catch(error)
				{
					issues.push("Valid client or runtime controls: " + error.message);
				}
				const probe = await diagnose(lines.join("\n"));
				const inventory = rejectionInventory({ controls, ...probe });
				issues.push(...inventory.issues);
				return { parameter, clientSha256: sha256(program), observed: inventory.observed };
			}, intervals ? "lean_intervals" : "lean_owned_aggregates");
			for(const key of ["receiptSha256", "sourceSha256", "stubSha256", "clientSha256", "bindingIrSha256"])
				if(result[key] !== prior[key]) issues.push("Changed " + key);
			return { issues, ...result };
		}]);
	}
const report = await collectChecks(targets);
if(report.issues.length)
{
	console.error(report.issues.join("\n"));
	process.exitCode = 1;
}
else console.log(JSON.stringify(report.results, null, 2));

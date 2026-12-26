/** @file Check Ruby API names, RBS declarations, and runtime refusals in installed gems. */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { sha256 } from "../../../src/capsule/node.mjs";
import { exerciseGem } from "./rubygems.mjs";
import { collectChecks, runtimeInventory } from "./rejection-inventory.mjs";

const text = name => readFile(new URL(name, import.meta.url), "utf8");
const probe = await text("rejections.rb");
const cases = (intervals, parameter) => intervals ? {
	"width.parameter": parameter
	, "width.ordinary": 7
	, "width.order": "RangeError"
	, "width.equal": 0
	, "width.boolean": "conversion"
	, "widths.endpoint": ["interval.reversed", 0, [1, 0, "hi"]]
	, "width.forged": "TypeError"
	, "width.recovery": 7
} : {
	"retain_ticket.parameter": parameter
	, "retain_ticket.type": "TypeError"
	, "retain_ticket.check": null
	, "transfer.alias": ["LeanBridgeError", 1]
	, "transfer.recovery": 42
	, "transfer.moved": 42
	, "retain_ticket.expired": ["LeanBridgeError", 4]
	, "retain_ticket.copy": 42
};

const targets = [];
for(const route of ["ordinary", "reviewed"])
	for(const [index, name] of ["intervals", "borrow", "transfer"].entries())
	{
		const intervals = name === "intervals", borrow = name === "borrow";
		const names = intervals ? ["value", "interval"] : ["ticket", borrow ? "owner0" : "arg0"];
		const parameter = names[Number(route === "reviewed")];
		targets.push(["ruby/" + route + "/" + name, async () => {
			const release = resolve(process.argv[index + 2], route, name, "release");
			const prior = JSON.parse(await text(intervals ? "ruby-copies-evidence.json" : "ruby-owned-evidence.json"))
				.find(row => row.name === name && row.route === route);
			const program = await text(intervals ? "intervals.rb" : "tickets.rb");
			const client = probe.replace("INTERVAL_MODE", String(intervals));
			const issues = [];
			const result = await exerciseGem(release, name, async ({ test, rbs }) => {
				const type = intervals ? "Interval" : borrow ? "Value[Ticket]" : "Ticket";
				const method = intervals ? "width" : "retain_ticket";
				const signature = "def self." + method + ": (" + type + " " + parameter + ") -> ";
				if(!rbs.includes(signature + (intervals ? "::Integer" : type))) issues.push("Wrong method in RBS");
				if(!intervals && !rbs.includes(signature + "nil")) issues.push("Wrong ownership check in RBS");
				try
				{
					assert.equal(await test(program), "ok");
				}
				catch(error)
				{
					issues.push("Runtime client: " + error.message);
				}
				const observations = JSON.parse(await test(client));
				const inventory = runtimeInventory(cases(intervals, parameter), observations);
				issues.push(...inventory.issues);
				return { parameter, clientSha256: sha256(program), probeSha256: sha256(client), observed: inventory.observed };
			});
			for(const key of ["receiptSha256", "sourceSha256", "rbsSha256", "clientSha256", "bindingIrSha256"])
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

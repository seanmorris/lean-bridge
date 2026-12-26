/** @file Reconcile Perl help and installed TAP controls for each route and ABI. */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { checkedRecordPerlConfigurations } from "../../../tests/helpers/checked-record-perl-install.mjs";
import { collectChecks, runtimeInventory } from "./rejection-inventory.mjs";

// The callers check actual values, error codes, paths, and identity. Name
// the relevant TAP assertions without relying on their ordinal positions.
const controls = {
	intervals: {
		"width.argument": ["wrong representation is not a business rejection", 2]
		, "widths.predicate": ["author reason"]
		, "width.path": ["named argument"]
		, "widths.path": ["ordered path"]
		, "width.token": ["wrong function or invalid token", 5]
		, "width.recovery": ["equal endpoints after rejection"]
	}
	, borrow: {
		"retain_ticket.identity": ["view refers to the original"]
		, "transfer_ticket.borrow": ["can't move a view"]
		, "transfer_ticket.call": ["ordinary call can't move it either"]
		, "mixed_ticket.alias": ["can't borrow and move the same ticket", 3]
		, "retain_ticket.expired": ["expired view rejected"]
		, "serial.retained": ["retained view survives"]
		, cleanup: ["no leases left"]
	}
	, transfer: {
		"retain_ticket.argument": ["forged wrapper rejected"]
		, "bundle.alias": ["cannot transfer the same owner twice"]
		, "bundle.call": ["ordinary call rejects duplicate owner"]
		, "retain_ticket.expired": ["preflight rejects an expired owner"]
		, "serial.retained": ["independent retain"]
		, "callback_record.exception": ["original callback exception"]
		, cleanup: ["released all leases"]
	}
	, callbacksubtypes: {
		"call_host.argument": ["binding error is not a failed predicate", 3]
		, "call_host.fallback": ["bad recovery"]
		, "call_host.before": ["preflight never calls the user"]
		, "call_host.reply": ["bad reply after reentry"]
		, "call_host.after": ["no retry"]
		, "call_host.recovery": ["good reply after failure"]
		, "call_checked.nested": ["nested path"]
	}
};

const roots = process.argv.slice(2);
assert.equal(roots.length, Object.keys(controls).length, "Pass intervals, borrow, transfer, and callbacksubtypes outputs");
const runner = fileURLToPath(new URL("cpan.mjs", import.meta.url));
const checks = [];
for(const [index, name] of Object.keys(controls).entries())
{
	for(const route of ["ordinary", "reviewed"])
	{
		for(const configuration of checkedRecordPerlConfigurations)
		{
			checks.push([[name, route, configuration].join("/"), async () => {
				const task = spawnSync(process.execPath, [runner, roots[index], route, name, configuration]
					, { encoding: "utf8", timeout: 120_000 });
				if(task.error) throw task.error;
				assert.equal(task.status, 0, task.stderr);
				const rows = JSON.parse(task.stdout);
				assert.equal(rows.length, 1);
				const [{ audit, ...row }] = rows;
				const url = new URL("perl-" + name + "-evidence.json", import.meta.url);
				const prior = JSON.parse(await readFile(url, "utf8"));
				assert.deepEqual(row, prior.find(r => r.route === route && r.configuration === configuration));
				const passed = [...audit.tap.matchAll(/^ok \d+ - (.+)$/gmu)].map(m => m[1]);
				const expected = {}, observed = [];
				for(const [position, [title, count = 1]] of Object.entries(controls[name]))
				{
					expected[position] = count;
					observed.push([position, passed.filter(test => test === title).length]);
				}
				return {
					...runtimeInventory(expected, observed)
					, slots: row.slots ?? [row.slot]
					, receiptSha256: audit.receiptSha256
					, podSha256: row.podSha256
					, callerSha256: row.callerSha256
					, tapSha256: row.tapSha256
				};
			}]);
		}
	}
}
const inventory = await collectChecks(checks);
if(inventory.issues.length)
{
	console.error(inventory.issues.join("\n"));
	process.exitCode = 1;
}
else console.log(JSON.stringify(inventory.results, null, 2));

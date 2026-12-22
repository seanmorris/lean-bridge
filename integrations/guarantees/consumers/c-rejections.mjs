/** @file Compare installed C, C++, and Wasmtime clients with strict GCC diagnostics. */
import assert from "node:assert/strict";
import { readFile, symlink } from "node:fs/promises";
import { resolve } from "node:path";
import { sha256 } from "../../../src/capsule/node.mjs";
import { exerciseSdk } from "./c-sdk.mjs";
import { collectChecks, rejectionInventory } from "./rejection-inventory.mjs";

const text = name => readFile(new URL(name, import.meta.url), "utf8");
const contracts = (language, name) => {
	const wit = language === "wit-wasi", cpp = language === "cpp", borrow = name === "borrow";
	if(cpp && name === "intervals") return [
		"#include <intervals.hpp>\nusing Width = lean_bridge::intervals::checked::width_input;"
		, ["width.copy", "deleted", "Width copy(const Width& a) { return a; }"]
		, ["width.default", "constructor", "Width empty() { return Width(); }"]
	];
	if(cpp) return [
		'#include <owned_aggregates.hpp>\nnamespace api = lean_bridge::owned_aggregates;'
		, ["retainTicket.owner", "reference", "void bad(api::Ticket& t) { (void)api::retain_ticket(t); }"]
	];
	if(name === "intervals")
	{
		const p = wit ? "intervals_wasmtime" : "intervals";
		const args = wit ? "NULL, x, NULL" : "x, NULL, NULL";
		const bad = "void bad(" + p + "_widths_input x) { (void)" + p + "_width_";
		return [
			"#include <" + p + ".h>"
			, ["width.call", "incompatible", bad + "call(" + args + "); }"]
			, ["width.drop", "pointer", bad.replace("bad(", "bad_drop(") + "drop(" + (wit ? "NULL, " : "") + "&x); }"]
		];
	}
	const p = "owned_aggregates" + (wit ? "_wasmtime" : "");
	return [
		"#include <" + p + ".h>\nvoid bad(" + p + "_session *s, " + p + "_ticket_t t, " + p + "_result *a, " + p + "_result *b) {"
		, ["retainTicket.owner", "pointer", "    (void)" + p + "_retain_ticket_check(s, t, &a);"]
		, ["retainTicket.session", "pointer", "    (void)" + p + "_retain_ticket_check(s, t, s);"]
		, ["retainTicket.transfer", "pointer", "    (void)" + p + "_retain_ticket(s, t, " + (borrow ? "&a" : "a") + ", &t, &b); }"]
	];
};

const reason = error => {
	if(error.kind !== "error") return error.kind;
	if(/incompatible.pointer.types/u.test(error.option ?? "")) return "pointer";
	if(/incompatible type for argument/u.test(error.message)) return "incompatible";
	if(/use of deleted function/u.test(error.message)) return "deleted";
	if(/no matching function for call to .*width_input::width_input\(\)/u.test(error.message)) return "constructor";
	if(/invalid initialization of reference|cannot bind rvalue reference/u.test(error.message)) return "reference";
	return error.message;
};

const [language, ...roots] = process.argv.slice(2);
assert.ok(["c", "cpp", "wit-wasi"].includes(language) && roots.length === 3);
const wit = language === "wit-wasi", cpp = language === "cpp";
const targets = [];
for(const route of ["ordinary", "reviewed"])
	for(const [index, name] of ["intervals", "borrow", "transfer"].entries())
	{
		const intervals = name === "intervals", borrow = name === "borrow";
		const coordinate = wit && borrow ? "ticket-borrow" : name;
		const libraries = wit ? ["lib" + (intervals ? name : "owned_aggregates") + "_wasmtime.so"]
			: !intervals ? ["libowned_aggregates.so"] : cpp ? ["libintervals.so"] : ["libintervals_gmp.so", "libintervals.so"];
		targets.push([language + "/" + route + "/" + name, async () => {
			const release = resolve(roots[index], route, name, "release");
			const record = (wit ? "wit-" + name : language + "-" + (intervals ? name : "owned")) + "-evidence.json";
			const prior = JSON.parse(await text(record)).find(row => row.route === route && (wit || intervals || row.name === name));
			const file = (intervals ? "intervals" + (wit ? "-wit" : "") : "tickets") + (cpp ? ".cpp" : ".c");
			let program = await text(file);
			if(wit && !intervals) program = program.replaceAll("owned_aggregates", "owned_aggregates_wasmtime")
				.replaceAll("OWNED_AGGREGATES", "OWNED_AGGREGATES_WASMTIME");
			return exerciseSdk(release, coordinate, libraries, async ({ sdk, pkg, result, build, diagnose }) => {
				const issues = [];
				const sameReceipt = !prior.receiptSha256 || prior.receiptSha256 === result.receiptSha256;
				const archive = prior.archive ?? prior.archives[0];
				if(!sameReceipt || archive.sha256 !== pkg.artifacts[0].sha256) issues.push("Not the previously verified archive");
				if((prior.clientSha256 ?? prior.consumerSha256) !== sha256(program)) issues.push("Runtime probe changed");
				// The direct component test opens the binary by its published relative path.
				if(wit && intervals) await symlink(sdk, resolve(sdk, "../intervals-" + pkg.version + "-wit-wasi"));
				try
				{
					const output = await build("runtime", program, 0, borrow ? ["-DBORROW"] : []);
					assert.equal(output, cpp ? "" : wit && intervals ? "intervals-wit:86" : prior.output);
				}
				catch(error)
				{
					issues.push("Runtime client: " + error.message);
				}
				const [header, ...calls] = contracts(language, name);
				const lines = header.split("\n");
				const controls = calls.map(([position, code, source]) => ({
					position, code, source, line: lines.push(source)
				}));
				const probe = await diagnose(lines.join("\n"));
				// GCC also points to the deleted constructor in the header.
				// A note is never an error and cannot satisfy a control.
				const diagnostics = probe.errors.filter(error => error.kind !== "note").map(error => {
					const { file, line, column } = error.locations[0]?.caret ?? {};
					return { file, line, column, code: reason(error) };
				});
				const inventory = rejectionInventory({ file: probe.file, controls, diagnostics, status: probe.status });
				return {
					issues: issues.concat(inventory.issues)
					, archive: pkg.artifacts[0]
					, receiptSha256: result.receiptSha256
					, clientSha256: sha256(program)
					, observed: inventory.observed
				};
			}, language);
		}]);
	}
const report = await collectChecks(targets);
if(report.issues.length)
{
	console.error(report.issues.join("\n"));
	process.exitCode = 1;
}
else console.log(JSON.stringify(report.results, null, 2));

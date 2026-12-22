/** @file Check extracted C++20 clients against relocated owned SDKs and the guide. */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { sha256 } from "../../../src/capsule/node.mjs";
import { exerciseSdk } from "./c-sdk.mjs";
import { generateOwnedCppPackage } from "../../../src/backends/cpp/owned-package.mjs";

const text = path => readFile(path, "utf8");
const probe = await text(new URL("tickets.cpp", import.meta.url));
const guide = await text(new URL("../../../docs/consume/cpp.md", import.meta.url));
const example = borrow => {
	const label = borrow ? "borrows" : "transfers";
	const [source, , exercise] = guide.split("```cpp file=cpp/owned-" + label + ".cpp\n")[1].split("```");
	const extra = exercise.slice("cpp\n".length);
	const marker = borrow ? "    owner.close();\n" : "    auto output";
	assert.ok(source.includes(marker) && extra.includes("check_retain_ticket"));
	return source.replace(marker, borrow ? extra : extra + marker);
};
const reports = [];
for(const route of process.argv[3] ? [process.argv[3]] : ["ordinary", "reviewed"])
{
	assert.ok(["ordinary", "reviewed"].includes(route));
	for(const name of process.argv[4] ? [process.argv[4]] : ["borrow", "transfer"])
	{
		assert.ok(["borrow", "transfer"].includes(name));
		const release = resolve(process.argv[2], route, name, "release");
		const borrow = name === "borrow";
		reports.push(await exerciseSdk(release, name, ["libowned_aggregates.so"], async ({ sdk, ir, manifest, pkg, result, build, reject }) => {
			const generated = generateOwnedCppPackage(ir, { transferredInputs: true, anchoredResults: borrow });
			const header = await text(join(sdk, "include/owned_aggregates.hpp"));
			assert.equal(header, generated.header);
			assert.equal(sha256(header), manifest.cppValues.headerSha256);
			const parameter = route === "ordinary" ? "ticket" : borrow ? "owner0" : "arg0";
			const type = borrow ? "Value<Ticket>" : "Ticket";
			const checks = header.split("\n").filter(line => line.startsWith("[[nodiscard]] inline owned_aggregates_status check_"));
			assert.equal(checks.length, borrow ? 26 : 25);
			for(const token of [
				"Lean: Owned.retainTicket (Owned.lean:", "The operation checks again."
				, "check_retain_ticket(const " + type + "& " + parameter + ") noexcept"
				, "retain_ticket(" + (borrow ? "const Value<Ticket>& " : "Ticket&& ") + parameter + ")"
				, "@param " + parameter + (borrow ? " Keep this owner alive" : " Transfers ownership")
			]) assert.ok(header.includes(token), token);
			const code = example(borrow);
			const output = await build("guide", code);
			assert.equal(output, borrow ? "42" : "transferred");
			assert.equal(await build("exercises", probe, 0, borrow ? ["-DBORROW"] : []), "");
			await reject(`#include "owned_aggregates.hpp"
namespace api = lean_bridge::owned_aggregates;
void bad(api::Ticket& ticket) { (void)api::retain_ticket(ticket); }
`, /invalid initialization|cannot bind/u);
			return {
				route, name, parameter, checks: checks.length
				, receiptSha256: result.receiptSha256
				, archives: pkg.artifacts, bindingIrSha256: manifest.bindingIrSha256
				, headerSha256: sha256(header), guideExampleSha256: sha256(code)
				, clientSha256: sha256(probe), output
			};
		}, "cpp"));
	}
}
console.log(JSON.stringify(reports, null, 2));

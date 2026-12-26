/** @file Exercise ownership checks in independent, relocated C11 clients. */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { sha256 } from "../../../src/capsule/node.mjs";
import { exerciseSdk } from "./c-sdk.mjs";

const text = path => readFile(path, "utf8");
const client = await text(new URL("tickets.c", import.meta.url));
const guide = await text(new URL("../../../docs/consume/c.md", import.meta.url));
const example = label => guide.split(label + "\n")[1].split("```c\n")[1].split("```")[0];
const reports = [];
for(const route of process.argv[3] ? [process.argv[3]] : ["ordinary", "reviewed"])
for(const name of process.argv[4] ? [process.argv[4]] : ["transfer", "borrow"])
{
	assert.ok(["ordinary", "reviewed"].includes(route) && ["transfer", "borrow"].includes(name));
	const release = resolve(process.argv[2], route, name, "release");
	const borrow = name === "borrow";
	reports.push(await exerciseSdk(release, name, ["libowned_aggregates.so"], async ({ sdk, ir, manifest, pkg, result, build, reject }) => {
		const parameter = route === "ordinary" ? "ticket" : borrow ? "owner0" : "arg0";
		const declaration = ir.declarations.find(d => d.name === "retainTicket");
		assert.deepEqual(declaration.source.extensions["lean-lang.org/parameter-names"], [parameter]);
		const header = await text(join(sdk, "include/owned_aggregates.h"));
		assert.equal(sha256(header), manifest.ownedValues.headerSha256);
		const signature = "owned_aggregates_session *session, owned_aggregates_ticket_t " + parameter + ", owned_aggregates_result *";
		const checks = header.split("\n").filter(line => line.startsWith("owned_aggregates_status ") && line.includes("_check("));
		assert.equal(checks.length, borrow ? 26 : 25);
		for(const token of [
			"Lean: Owned.retainTicket (Owned.lean:", "The operation checks again."
			, "retain_ticket_check(" + signature + parameter + "_owner);"
			, "retain_ticket(" + signature + (borrow ? "" : "*") + parameter + "_owner,"
			, borrow ? "The result borrows from " + parameter + "." : "Once Lean receives " + parameter + ", its owner slot is cleared"
		]) assert.ok(header.includes(token), token);
		const output = await build("tickets", client, 0, borrow ? ["-DBORROW"] : []);
		assert.equal(output, "Owner checks passed");
		const snippet = example(borrow ? "argument, save `borrow.c`:" : "### Transferred inputs");
		if(borrow) assert.equal(await build("guide", snippet), "42");
		else
		{
			const program = client.replace("    int calls = 0;", `
    {
        owned_aggregates_bundle_t input = {0}, output = {0};
        Owner *input_owner = NULL, *output_owner = NULL;
        ok(owned_aggregates_bundle_t_copy(session, &copy, &input, &input_owner));
        ${snippet}
        ok(status);
        assert(!input_owner);
        serial(session, output.primary, 42);
        release(&output_owner);
    }
    int calls = 0;`);
			assert.ok(program.includes(snippet));
			assert.equal(await build("guide", program), output);
		}
		const wrong = [
			"owned_aggregates_retain_ticket_check(s, t, &a)"
			, "owned_aggregates_retain_ticket_check(s, t, s)"
			, "owned_aggregates_retain_ticket(s, t, " + (borrow ? "&a" : "a") + ", &t, &b)"
		];
		for(const call of wrong)
			await reject(`#include <owned_aggregates.h>
void bad(owned_aggregates_session *s, owned_aggregates_ticket_t t,
        owned_aggregates_result *a, owned_aggregates_result *b) {
    (void)a; (void)b; (void)${call};
}
`);
		return {
			route
			, name
			, parameter
			, receiptSha256: result.receiptSha256
			, archives: pkg.artifacts
			, bindingIrSha256: manifest.bindingIrSha256
			, headerSha256: sha256(header)
			, checks: checks.length
			, clientSha256: sha256(client)
			, guideExampleSha256: sha256(snippet)
			, rejected: wrong
			, output
		};
	}));
}
console.log(JSON.stringify(reports, null, 2));

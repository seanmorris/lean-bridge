/** @file Check ticket ownership before calls through the installed Wasmtime host. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { sha256 } from "../../../src/capsule/node.mjs";
import { exerciseSdk } from "./c-sdk.mjs";

const text = file => readFile(file, "utf8");
const name = process.argv[3], borrow = name === "borrow";
assert.ok(borrow || name === "transfer");
const coordinate = borrow ? "ticket-borrow" : name;
const tool = resolve(process.env.LEAN_BRIDGE_WASM_TOOLS ?? ".toolchains/wasm-tools/bin/wasm-tools");
const prefix = "owned_aggregates_wasmtime";
const guide = await text(new URL("../../../docs/consume/wit-wasi.md", import.meta.url));
const snippet = guide.split("### Check a ticket before handing it over")[1].split("```c\n")[1].split("```")[0];
const client = (await text(new URL("tickets.c", import.meta.url)))
	.replaceAll("owned_aggregates", prefix).replaceAll("OWNED_AGGREGATES", prefix.toUpperCase());
const reports = [];
for(const route of process.argv[4] ? [process.argv[4]] : ["ordinary", "reviewed"])
{
	assert.ok(["ordinary", "reviewed"].includes(route));
	const release = resolve(process.argv[2], route, name, "release");
	reports.push(await exerciseSdk(release, coordinate, ["lib" + prefix + ".so"], async ({ sdk, ir, manifest, pkg, result, build, reject }) => {
		const parameter = route === "ordinary" ? "ticket" : borrow ? "owner0" : "arg0";
		const d = ir.declarations.find(item => item.name === "retainTicket");
		assert.deepEqual(d.source.extensions["lean-lang.org/parameter-names"], [parameter]);
		const header = await text(join(sdk, "include", prefix + ".h"));
		assert.equal(sha256(header), manifest.ownedValues.headerSha256);
		const checks = header.split("\n").filter(line => line.startsWith(prefix + "_status ") && line.includes("_check("));
		assert.equal(checks.length, borrow ? 26 : 25);
		const signature = prefix + "_session *session, " + prefix + "_ticket_t " + parameter + ", " + prefix + "_result *";
		for(const token of [
			"Lean: Owned.retainTicket (Owned.lean:", "The operation checks again."
			, "retain_ticket_check(" + signature + parameter + "_owner);"
			, "retain_ticket(" + signature + (borrow ? "" : "*") + parameter + "_owner,"
		]) assert.ok(header.includes(token), token);
		const wit = await text(join(sdk, "wit", coordinate + ".wit"));
		const binary = join(sdk, "component", coordinate + ".wasm");
		assert.equal(sha256(await readFile(binary)), manifest.componentSha256);
		const decoded = execFileSync(tool, ["component", "wit", binary], { encoding: "utf8" });
		const arg = borrow ? "borrow<identity-ticket>" : "own<identity-ticket>";
		const line = "retain-ticket: func(" + parameter + ": " + arg + ") -> own<identity-ticket>;";
		assert.ok(wit.split("interface api {")[1].includes(line), line);
		assert.ok(decoded.split("interface api {")[1].includes(line.replaceAll("own<identity-ticket>", "identity-ticket")), line);
		assert.ok(wit.includes(borrow ? "Keep the owner of " + parameter + " alive" : "Once Lean receives " + parameter));
		const output = await build("tickets", client, 0, borrow ? ["-DBORROW"] : []);
		assert.equal(output, "Owner checks passed");
		const example = borrow ? snippet.replace("&ticket_owner", "ticket_owner") : snippet;
		const program = client.replace("    release(&independent);", `
    {
        Owner *ticket_owner = independent;
        Ticket ticket = retained;
        ${example}
        ok(status);
        assert(${borrow ? "ticket_owner == independent" : "!ticket_owner"});
        serial(session, moved, 42);
        release(&moved_owner);
        ${borrow ? "release(&ticket_owner);" : ""}
    }`);
		assert.ok(program.includes(example));
		assert.equal(await build("guide", program, 0, borrow ? ["-DBORROW"] : []), output);
		const wrong = [
			prefix + "_retain_ticket_check(s, t, &a)"
			, prefix + "_retain_ticket_check(s, t, s)"
			, prefix + "_retain_ticket(s, t, " + (borrow ? "&a" : "a") + ", &t, &b)"
		];
		for(const call of wrong)
			await reject(`#include <${prefix}.h>
void bad(${prefix}_session *s, ${prefix}_ticket_t t, ${prefix}_result *a, ${prefix}_result *b) {
    (void)a; (void)b; (void)${call};
}
`);
		return {
			route
			, name
			, parameter
			, archive: pkg.artifacts[0]
			, receiptSha256: result.receiptSha256
			, componentSha256: manifest.componentSha256
			, bindingIrSha256: manifest.bindingIrSha256
			, headerSha256: sha256(header)
			, witSha256: sha256(wit)
			, clientSha256: sha256(client)
			, guideExampleSha256: sha256(example)
			, checks: checks.length, rejected: wrong, output
		};
	}, "wit-wasi"));
}
console.log(JSON.stringify(reports, null, 2));

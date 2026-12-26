/** @file Check fallback, reply and closure rejections in installed C packages. */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { sha256 } from "../../../src/capsule/node.mjs";
import { exerciseSdk } from "./c-sdk.mjs";

const client = await readFile(new URL("callbacks.c", import.meta.url), "utf8");
const guide = await readFile(new URL("../../../docs/consume/c.md", import.meta.url), "utf8");
const snippet = guide.split("### Find out why a callback failed\n")[1].split("```c\n")[1].split("```")[0];
const example = client.replace("    assert(calls == 3);", `
    assert(calls == 3);
    {
        ${snippet}
        assert(!status && calls == 4 && mpz_cmp_ui(out, 2) == 0);
    }`);
assert.ok(example.includes(snippet));
const reports = [];
for(const route of process.argv[3] ? [process.argv[3]] : ["ordinary", "reviewed"])
{
	assert.ok(["ordinary", "reviewed"].includes(route));
	const release = resolve(process.argv[2], route, "callbacksubtypes/release");
	const libraries = ["libcallbacksubtypes.so", "libcallbacksubtypes_gmp.so"];
	reports.push(await exerciseSdk(release, "callbacksubtypes", libraries, async ({ sdk, ir, manifest, pkg, result, build, reject }) => {
		const header = await readFile(join(sdk, "include/callbacksubtypes.h"), "utf8");
		const parameter = route === "ordinary" ? "callback" : "handler";
		const fn = ir.declarations.find(d => d.name === "callHost");
		assert.deepEqual(fn.source.extensions["lean-lang.org/parameter-names"], [parameter]);
		for(const token of [
			"Lean: CallbackSubtypes.callHost (CallbackSubtypes.lean:"
			, "Lean checks it before the callback runs."
			, " *" + parameter + ", callbacksubtypes_issue *issue"
			, "callbacksubtypes_call_host_argument0_t;"
			, "callbacksubtypes_make_container_closure_result_call_checked("
		]) assert.ok(header.includes(token), token);
		const output = await build("callbacks", example);
		assert.equal(output, "Callback checks passed");
		const wrong = [
			"callbacksubtypes_call_host_check(&host, &error, &issue)"
			, "callbacksubtypes_make_closure_result_dispose(&mixed)"
		];
		for(const call of wrong)
			await reject(`#include <callbacksubtypes.h>
void bad(callbacksubtypes_call_host_argument0_t host,
        callbacksubtypes_make_mixed_closure_result_t *mixed) {
    callbacksubtypes_issue issue = {0};
    callbacksubtypes_error error = {0};
    (void)host; (void)mixed; (void)issue; (void)error;
    (void)${call};
}
`);
		return {
			route, parameter, receiptSha256: result.receiptSha256
			, archives: pkg.artifacts, bindingIrSha256: manifest.bindingIrSha256
			, headerSha256: sha256(header), clientSha256: sha256(client)
			, guideExampleSha256: sha256(snippet), rejected: wrong, output
		};
	}));
}
console.log(JSON.stringify(reports, null, 2));

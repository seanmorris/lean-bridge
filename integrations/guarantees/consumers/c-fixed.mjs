/** @file Check a relocated fixed-width C package without the exact-integer adapter. */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { sha256 } from "../../../src/capsule/node.mjs";
import { generateCBindingPackage } from "../../../src/backends/c/generate.mjs";
import { fixedWidthHelp } from "../../../src/backends/c/editor.mjs";
import { exerciseSdk } from "./c-sdk.mjs";

const guide = await readFile(new URL("../../../docs/consume/c.md", import.meta.url), "utf8");
const snippet = guide.split("## Reserve seats with fixed-width integers\n")[1].split("```c\n")[1].split("```")[0];
const probe = `#include <capacity.h>
#include <assert.h>
#include <string.h>
int main(void) {
    capacity_error error = {0};
    uint32_t result = 0;
    assert(capacity_reserve(4, 8, NULL, &error) == CAPACITY_STATUS_INVALID_ARGUMENT);
    assert(error.code == CAPACITY_ERROR_INVALID_ARGUMENT);
    const char expected[] = "a required C argument is null";
    assert(error.message_length == sizeof expected - 1);
    assert(!memcmp(error.message, expected, error.message_length));
    assert(capacity_reserve(4, 8, &result, &error) == CAPACITY_STATUS_OK && result == 4);
    assert(capacity_reserve(UINT32_MAX, 0, &result, NULL) == CAPACITY_STATUS_OK && result == 0);
    assert(capacity_reserve(UINT32_MAX, UINT32_MAX, &result, NULL) == CAPACITY_STATUS_OK && result == UINT32_MAX);
    return 0;
}
`;
const reports = [];
for(const route of ["ordinary", "reviewed"])
{
	const release = resolve(process.argv[2], route, "capacity/release");
	reports.push(await exerciseSdk(release, "capacity", ["libcapacity.so"], async ({ sdk, ir, manifest, pkg, result, build, reject }) => {
		assert.ok(!Object.keys(manifest.files).some(path => path.includes("gmp")));
		const header = await readFile(join(sdk, "include/capacity.h"), "utf8");
		assert.equal(header, generateCBindingPackage(ir, fixedWidthHelp)["include/capacity.h"]);
		assert.match(header, /Read the number of seats in an empty van\./u);
		assert.match(header, /Lean: Capacity\.reserve \(Capacity\.lean:3\)\./u);
		assert.match(header, /Calling reserve — Capacity\.fits/u);
		const reserve = ir.declarations.find(d => d.name === "reserve");
		const names = route === "ordinary" ? ["group_size", "seats_left"] : ["requested_seats", "available_seats"];
		assert.equal(reserve.documentation.summary.startsWith("Return the smaller"), route === "reviewed");
		assert.ok(header.includes(reserve.documentation.summary.trim()));
		assert.ok(header.includes("capacity_reserve(uint32_t " + names[0] + ", uint32_t " + names[1] + ", uint32_t *out, capacity_error *error)"));
		const output = await build("guide", snippet);
		assert.equal(output, "Seats reserved: 8");
		assert.equal(await build("probe", probe), "");
		await reject(`#include <capacity.h>
void wrong(capacity_error *error) {
    (void)capacity_reserve(4, 8, error, error);
}
`);
		return {
			route, names, receiptSha256: result.receiptSha256
			, archives: pkg.artifacts, bindingIrSha256: manifest.bindingIrSha256
			, headerSha256: sha256(header), clientSha256: sha256(probe)
			, guideExampleSha256: sha256(snippet), output
		};
	}));
}
console.log(JSON.stringify(reports, null, 2));

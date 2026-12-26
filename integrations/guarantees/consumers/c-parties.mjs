/** @file Exercise checked C inputs in ordinary and reviewed packages without GMP. */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { sha256 } from "../../../src/capsule/node.mjs";
import { exerciseSdk } from "./c-sdk.mjs";

const guide = await readFile(new URL("../../../docs/consume/c.md", import.meta.url), "utf8");
const example = guide.split("## Check group sizes before booking\n")[1].split("```c\n")[1].split("```")[0];
const probe = await readFile(new URL("parties.c", import.meta.url), "utf8");
const reports = [];
for(const route of process.argv[3] ? [process.argv[3]] : ["ordinary", "reviewed"])
{
	assert.ok(["ordinary", "reviewed"].includes(route));
	const release = resolve(process.argv[2], route, "parties/release");
	reports.push(await exerciseSdk(release, "parties", ["libparties.so"], async ({ sdk, ir, manifest, pkg, result, build, reject }) => {
		const header = await readFile(join(sdk, "include/parties.h"), "utf8");
		assert.ok(!Object.keys(manifest.files).some(path => path.includes("gmp")));
		const [group, table] = route === "ordinary" ? ["group_size", "bookings"] : ["head_count", "groups"];
		assert.equal(ir.declarations.length, 2);
		assert.ok(header.includes("parties_guests_try_new(uint32_t " + group + ","));
		assert.ok(header.includes("parties_rows_try_new(parties_array_array_uint32_span const* " + table + ","));
		assert.ok(header.includes(group + " must be accepted by Parties.check."));
		assert.ok(header.includes(table + " must be accepted by Parties.check."));
		const output = await build("guide", example);
		assert.equal(output, "Guests besides the leader: 3");
		assert.equal(await build("probe", probe), "");
		await reject(`#include <parties.h>
void wrong(parties_guests_input group, parties_array_array_uint32_span *out) {
    (void)parties_rows_call(group, out, NULL);
}
`);
		return {
			route, group, table, receiptSha256: result.receiptSha256
			, archives: pkg.artifacts, bindingIrSha256: manifest.bindingIrSha256
			, headerSha256: sha256(header), clientSha256: sha256(probe)
			, guideExampleSha256: sha256(example), output
		};
	}));
}
console.log(JSON.stringify(reports, null, 2));

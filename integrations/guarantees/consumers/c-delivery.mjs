/** @file Read installed C signatures and exercise synchronous cursors, tasks, and streams. */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { sha256 } from "../../../src/capsule/node.mjs";
import { exerciseSdk } from "./c-sdk.mjs";

const file = path => readFile(new URL("../../../" + path, import.meta.url), "utf8");
const guide = await file("docs/consume/c.md");
const snippet = guide.split("### Read a synchronous iterator\n")[1].split("```c\n")[1].split("```")[0];
const reports = [];
for(const route of ["ordinary", "reviewed"])
{
	for(const name of ["dials", "pulse"])
	{
		const release = resolve(process.argv[2], route, name, "release");
		const sync = name === "dials", prefix = "lbc_" + name;
		const client = await file("tests/fixtures/" + (sync ? "native-immediate-cursor" : "c-lean-tasks") + "/consumer.c");
		reports.push(await exerciseSdk(release, name, ["lib" + prefix + ".so"], async ({ sdk, ir, manifest, pkg, result, build, reject }) => {
			assert.equal(pkg.profile, sync ? "native-c-io-v1" : "native-c-task-v1");
			const header = await readFile(join(sdk, "include", prefix + ".h"), "utf8");
			assert.equal(header.split("Call on the main thread.").length - 1, ir.declarations.length);
			const summary = sync ? "Count from zero up to, but not including, the limit."
				: "Read the label first. The next pull returns 73 or reports a stream error.";
			assert.equal(header.includes(summary), route === "reviewed");
			if(sync)
			{
				assert.ok(header.includes("lbc_dials_sequence_open(uint32_t limit, lbc_dials_sequence_handle *out)"));
				assert.ok(header.includes("Call _next to read one item."));
				assert.ok(header.includes("This call finishes before returning."));
				assert.equal(await build("guide", snippet + "\nint main(void) { uint32_t n = 9; return !first_dial(&n) || n != 0; }"), "");
				await reject("#include <lbc_dials.h>\nvoid bad(lbc_dials_units_handle *h) { (void)lbc_dials_sequence_open(3, h); }");
			}
			else
			{
				assert.ok(header.includes("lbc_pulse_late_start(bool cooperate, int64_t v, lbc_pulse_late_handle *out)"));
				assert.ok(header.includes("lbc_pulse_series_start(bool fail, bool paused, lbc_pulse_view label,"));
				assert.ok(header.includes("Call _pull once per item."));
				assert.ok(header.includes("Check _poll for readiness"));
				await reject("#include <lbc_pulse.h>\nvoid bad(lbc_pulse_series_handle *h) { (void)lbc_pulse_late_start(false, 3, h); }");
			}
			const output = await build("consumer", client);
			assert.equal(output, sync ? "" : "installed C tasks and demand-driven streams: ok");
			return {
				route, name, receiptSha256: result.receiptSha256, archives: pkg.artifacts
				, bindingIrSha256: manifest.bindingIrSha256
				, declarations: ir.declarations.length
				, headerSha256: sha256(header), clientSha256: sha256(client)
				, ...sync ? { guideExampleSha256: sha256(snippet) } : {}, outcome: "passed"
			};
		}));
	}
}
console.log(JSON.stringify(reports, null, 2));

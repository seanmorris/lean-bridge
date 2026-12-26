/** @file Exercise the actual installed C headers and libraries in an offline C11 application. */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { sha256 } from "../../../src/capsule/node.mjs";
import { exerciseSdk } from "./c-sdk.mjs";

const text = file => readFile(file, "utf8");
const guide = await text(new URL("../../../docs/consume/c.md", import.meta.url));
const snippet = guide.split("## Check an interval before calculating its width\n")[1]
	.split("```c\n")[1].split("```")[0];
const client = await text(new URL("intervals.c", import.meta.url));
const reports = [];
const routes = process.argv[3] ? [process.argv[3]] : ["ordinary", "reviewed"];
for(const route of routes)
{
	assert.ok(["ordinary", "reviewed"].includes(route));
	const release = resolve(process.argv[2], route, "intervals/release");
	const libraries = ["libintervals_gmp.so", "libintervals.so"];
	reports.push(await exerciseSdk(release, "intervals", libraries, async ({ sdk, ir, manifest, pkg, result, build, reject }) => {
		const parameter = route === "ordinary" ? "value" : "interval";
		const width = ir.declarations.find(d => d.name === "width");
		assert.deepEqual(width.source.extensions["lean-lang.org/parameter-names"], [parameter]);
		const header = await text(join(sdk, "include/intervals.h"));
		for(const token of [
			"Return the distance between the endpoints.", "Intervals.lean:"
			, ...["ordered", "accepts", "keeps"].map(name =>
				"Building " + parameter + " with Intervals.make — Intervals." + name)
			, "Calling width — Intervals.distance"
			, "intervals_width(intervals_interval const* " + parameter + ","
			, "intervals_width_try_new(intervals_interval const* " + parameter + ","
			, "intervals_widths_try_new(intervals_array_array_lean_intervals_interval_span const* rows,"
		]) assert.ok(header.includes(token), token);
		assert.equal(await build("example", snippet), "Width: 7");
		const reversed = snippet.replace("range.lo, 3", "range.lo, 10").replace("range.hi, 10", "range.hi, 3");
		assert.equal(await build("reversed", reversed, 1), 'interval.reversed at ["hi"]');
		const output = await build("client", client);
		assert.equal(output, 'interval.reversed [1,2,"hi"] widths=7,0,2');
		const wrong = [
			"intervals_width_call(table, NULL, NULL)"
			, "intervals_width_try_new(NULL, &table, NULL, NULL)"
			, "intervals_width_drop(&table)"
		];
		for(const expression of wrong)
		{
			const source = '#include <intervals.h>\nvoid bad(intervals_widths_input table) { (void)' + expression + '; }\n';
			await reject(source);
		}
		return {
			route, parameter, receiptSha256: result.receiptSha256
			, archives: pkg.artifacts, bindingIrSha256: manifest.bindingIrSha256
			, headerSha256: sha256(header), clientSha256: sha256(client)
			, guideExampleSha256: sha256(snippet), rejected: wrong, output
		};
	}));
}
console.log(JSON.stringify(reports, null, 2));

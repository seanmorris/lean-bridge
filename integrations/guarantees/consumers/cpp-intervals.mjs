/** @file Verify the C++20 header and compile the guide from a relocated SDK. */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { sha256 } from "../../../src/capsule/node.mjs";
import { exerciseSdk } from "./c-sdk.mjs";
import { generateCppBindingPackage } from "../../../src/backends/cpp/generate.mjs";

const text = path => readFile(path, "utf8");
const guide = await text(new URL("../../../docs/consume/cpp.md", import.meta.url));
const snippet = guide.split("## Check an interval before using it\n")[1].split("```cpp\n")[1].split("```")[0];
const probes = await text(new URL("intervals.cpp", import.meta.url));
const reports = [];
for(const route of process.argv[3] ? [process.argv[3]] : ["ordinary", "reviewed"])
{
	assert.ok(["ordinary", "reviewed"].includes(route));
	const release = resolve(process.argv[2], route, "intervals/release");
	reports.push(await exerciseSdk(release, "intervals", ["libintervals.so"], async ({ sdk, ir, manifest, pkg, result, build, reject }) => {
		const header = await text(join(sdk, "include/intervals.hpp"));
		assert.equal(header, generateCppBindingPackage(ir)["include/intervals.hpp"]);
		const name = route === "ordinary" ? "value" : "interval";
		assert.ok(header.includes("width(Interval const& " + name + ")"));
		assert.ok(header.includes("@param " + name + " Checked by Intervals.make before the operation runs."));
		for(const theorem of ["ordered", "accepts", "keeps"])
			assert.ok(header.includes("Building " + name + " with Intervals.make — Intervals." + theorem));
		assert.ok(header.includes("Calling width — Intervals.distance"));
		assert.ok(Object.hasOwn(manifest.files, "include/boost/multiprecision/cpp_int.hpp"));
		const output = await build("guide", snippet);
		assert.equal(output, "Saved width: 7\nCurrent width: 17");
		assert.equal(await build("checks", probes), "");
		await reject(`#include <intervals.hpp>
using Width = lean_bridge::intervals::checked::width_input;
Width copy(const Width& input) { return input; }
`, /deleted function/u);
		return {
			route, name, receiptSha256: result.receiptSha256
			, archives: pkg.artifacts, bindingIrSha256: manifest.bindingIrSha256
			, headerSha256: sha256(header), clientSha256: sha256(probes)
			, guideExampleSha256: sha256(snippet), output
		};
	}, "cpp"));
}
console.log(JSON.stringify(reports, null, 2));

/** @file C++20 signatures and checked input behavior without Boost or GMP adapters. */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { sha256 } from "../../../src/capsule/node.mjs";
import { exerciseSdk } from "./c-sdk.mjs";
import { generateCppBindingPackage } from "../../../src/backends/cpp/generate.mjs";

const text = path => readFile(path, "utf8");
const guide = await text(new URL("../../../docs/consume/cpp.md", import.meta.url));
const example = label => guide.split("### " + label + "\n")[1].split("```cpp\n")[1].split("```")[0];
const capacity = example("Reserve seats");
const parties = example("Check a table of groups");
const probe = `#include <parties.hpp>
#include <cassert>
namespace api = lean_bridge::parties;
namespace checked = api::checked;
int main() {
    auto guests = checked::guests_input::make(4);
    assert(guests.call() == 3);
    auto rejected = std::get<checked::Issue>(checked::guests_input::try_new(0));
    assert(rejected.kind == checked::Kind::rejected && rejected.code == "validation.rejected");
    assert(rejected.path.empty());
    std::vector<std::vector<uint32_t>> rows{{4, 1}, {3, 0}};
    auto issue = std::get<checked::Issue>(checked::rows_input::try_new(rows));
    assert(issue.kind == checked::Kind::rejected && issue.path.size() == 2);
    assert(std::get<size_t>(issue.path[0]) == 1 && std::get<size_t>(issue.path[1]) == 1);
    rows[1][1] = 8;
    auto saved = checked::rows_input::make(rows);
    rows[1].resize(2 * 1024 * 1024, 1);
    auto limit = std::get<checked::Issue>(checked::rows_input::try_new(rows));
    assert(limit.kind == checked::Kind::budget && limit.code.empty());
    rows.clear();
    assert(saved.call()[1][1] == 7);
    assert(api::guests(1) == 0);
}
`;
const reports = [];
for(const route of process.argv[3] ? [process.argv[3]] : ["ordinary", "reviewed"])
{
	assert.ok(["ordinary", "reviewed"].includes(route));
	for(const name of ["capacity", "parties"])
	{
		const release = resolve(process.argv[2], route, name, "release");
		const reserve = name === "capacity", reviewed = route === "reviewed";
		const param = reserve ? reviewed ? "requested_seats" : "group_size" : reviewed ? "head_count" : "group_size";
		reports.push(await exerciseSdk(release, name, ["lib" + name + ".so"], async ({ sdk, ir, manifest, pkg, result, build, reject }) => {
			const key = "include/" + name + ".hpp";
			const header = await text(join(sdk, key));
			assert.equal(header, generateCppBindingPackage(ir)[key]);
			assert.ok(!Object.keys(manifest.files).some(path => /boost|gmp/u.test(path)));
			assert.ok(header.includes("@param " + param + " "));
			const snippet = reserve ? capacity : parties;
			const output = await build("guide", snippet);
			if(reserve)
			{
				assert.equal(output, "Seats reserved: 8");
				assert.ok(header.includes("Calling reserve — Capacity.fits"));
				assert.ok(header.includes("Read the number of seats in an empty van."));
				assert.ok(!header.includes("namespace checked"));
			}
			else
			{
				assert.equal(output, "Guests in the last group: 7");
				assert.ok(header.includes("Checked by Parties.check"));
				assert.equal(await build("probe", probe), "");
				await reject(`#include <parties.hpp>
namespace api = lean_bridge::parties::checked;
api::guests_input wrong(api::rows_input table) { return table; }
`, /could not convert|conversion from/u);
			}
			return {
				route, name, param, receiptSha256: result.receiptSha256
				, archives: pkg.artifacts, bindingIrSha256: manifest.bindingIrSha256
				, headerSha256: sha256(header), guideExampleSha256: sha256(snippet)
				, ...reserve ? {} : { clientSha256: sha256(probe) }, output
			};
		}, "cpp"));
	}
}
console.log(JSON.stringify(reports, null, 2));

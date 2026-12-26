/** @file Match the installed callback clients' observations to their published C++20 headers. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { sha256 } from "../../../src/capsule/node.mjs";
import { readVerifiedPackageSetReceipt } from "../../../src/release/package-set-receipt.mjs";

const [retained, budget, results] = process.argv.slice(2);
const json = async path => JSON.parse(await readFile(path, "utf8"));
const check = async (set, report, name) => {
	const { receipt, result } = await readVerifiedPackageSetReceipt({ receiptPath: join(set, "package-set-receipt.json") });
	assert.equal(result.receiptSha256, report.receiptSha256);
	const [pkg] = receipt.packages;
	assert.deepEqual([pkg.name, pkg.target], [name, "cpp"]);
	assert.deepEqual(pkg.artifacts, [report.archive]);
	assert.equal(receipt.profiles[0].bindingIrSha256, report.bindingIrSha256);
	const archive = join(set, report.archive.path), entry = "*/include/lbc_" + name.replace("-", "_");
	const read = ext => execFileSync("tar", ["-xzOf", archive, "--wildcards", entry + ext], { encoding: "utf8" });
	const header = read(".hpp"), abi = read(".h");
	assert.ok(header.includes("Call on the main thread."));
	assert.ok(header.includes("Await the task to receive errors from startup or the callback."));
	report.headerSha256 = sha256(header);
	report.nativeHeaderSha256 = sha256(abi);
	return header;
};

const callbacks = await json(join(retained, "acceptance.json")), limits = [];
assert.deepEqual(callbacks.routes.map(r => r.route), ["ordinary", "reviewed"]);
for(const report of callbacks.routes)
{
	const { route } = report;
	const name = route === "ordinary" ? "cpp-retained" : "cpp-peer";
	const header = await check(join(retained, route, "handoff"), report, name);
	assert.ok(header.includes("factory(RetainedCallback<std::uint32_t(std::uint32_t)> f, bool reject)"));
	assert.ok(header.includes("@param f The task keeps this callback until it finishes or closes."));
	assert.ok(!header.includes("at most once"));
	const limit = await json(join(results, "cpp", route + ".json"));
	assert.equal(limit.route, route);
	assert.match(limit.observation, /16 worker races; .*zero leases$/u);
	const limited = await check(join(budget, "cpp", route), limit, "cpp-budget");
	assert.ok(limited.includes("@param f The task may call this function at most once, even if it throws."));
	assert.ok(limited.includes("@param g The task keeps this callback until it finishes or closes."));
	limits.push(limit);
}
console.log(JSON.stringify({ callbacks, limits }, null, 2));

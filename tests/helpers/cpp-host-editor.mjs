/** @file Check C++ host signatures against installed metadata and compile examples from the guide. */
import assert from "node:assert/strict";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { join } from "node:path";
import { canonicalJson, sha256 } from "../../src/capsule/node.mjs";
import { prepareSdkBin } from "./sdk-consumer-bin.mjs";
import { runNativeTool as run } from "./native-effect-consumers.mjs";

const checkDeclaration = (header, d) => {
	const tag = "Lean: " + d.source.declaration + ".";
	const start = header.indexOf(tag);
	assert.ok(start > 0, tag);
	const end = header.indexOf("*/", start);
	const comment = header.slice(start, end);
	assert.ok(comment.includes("Call on the main thread."), tag);
	const signature = header.slice(end + 2, header.indexOf(") const {", end)).trim();
	assert.match(signature, new RegExp(" " + d.name + "_?\\("), tag + " " + signature);
	const slots = Array.from(comment.matchAll(/@param (\w+) /gu), m => m[1]);
	assert.equal(slots.length, d.parameters.length, tag);
	const args = signature.slice(signature.indexOf("(") + 1);
	for(const [i, {name}] of d.parameters.entries())
	{
		const slot = slots[i];
		assert.ok(slot === name || slot === name + "_", tag + " " + slot + " for " + name);
		assert.match(args, new RegExp(" " + slot + "(?:,|$)"), signature);
	}
	if(d.resultMode === "promise") assert.ok(comment.includes("Use get() or co_await"), tag);
	if(d.resultMode === "async-iterator") assert.ok(comment.includes("Await one next() at a time"), tag);
};

/**
 * Run a clean client with only its relocated Workshop package.
 *
 * @param options - Verified release, route, test directory, and compiler environment.
 */
export const inspectCppHost = async options => {
	const {sdk, scenario, route, receipt, output, client, env} = options;
	const header = await readFile(join(sdk, "include/workshop.hpp"), "utf8");
	const api = JSON.parse(await readFile(join(sdk, "share/lean-bridge/binding-ir.json"), "utf8"));
	assert.ok(api.declarations.length > 0);
	for(const d of api.declarations) checkDeclaration(header, d);
	if(scenario === "records")
	{
		assert.match(header, /explicit Pair\(.* lead, .* sample, .* sequence, .* spare\)/u);
		assert.equal(header.includes("Original meter retained by the C++ owner."), route === "reviewed");
	}
	if(scenario === "closures") assert.ok(header.includes("Keep the binding open until the last call."));
	if(scenario === "workers") assert.ok(header.includes("Await the task to receive a callback exception."));
	const guide = (await readFile("docs/consume/cpp.md", "utf8")).split("## Pass application objects to Lean\n")[1];
	const [read, closure, record, worker] = guide.split("```cpp\n").slice(1, 5).map(part => part.split("```")[0]);
	const example = {
		sync: read + "workshop.close(); assert(same->read() == 41);"
		, closures: "lean_bridge::workshop::Binding<Meter> api;\n" + closure + "assert(answer == 42);"
		, records: record + "api.close(); assert(flipped.lead() == right);"
		, workers: worker
	}[scenario];
	const source = `#include <workshop.hpp>
#include <cassert>
struct Meter : std::enable_shared_from_this<Meter> {
    uint32_t level;
    explicit Meter(uint32_t n) : level(n) {}
    uint32_t read() const { return level; }
    uint32_t getLevel() const { return level; }
    void setLevel(uint32_t n) { level = n; }
    std::shared_ptr<Meter> identity() { return shared_from_this(); }
    std::string echoText(std::string x) { return x; }
    std::vector<uint8_t> echoBytes(std::vector<uint8_t> x) { return x; }
    template<class I> I shift(I n) { return n-5; }
};
using M = Meter;
struct Dial { uint32_t read() const { return 97; } };
int main() {
    ${example}
}
`;
	const dir = join(client, "guide-" + route);
	await mkdir(dir);
	const exe = join(await prepareSdkBin(join(dir, "demo"), sdk), "example");
	const pc = { ...env, PKG_CONFIG_LIBDIR: join(sdk, "lib/pkgconfig"), PKG_CONFIG_PATH: "", LD_LIBRARY_PATH: "" };
	const flags = (await run("pkg-config", ["--cflags", "--libs", "workshop"], dir, pc)).trim().split(/\s+/u);
	await writeFile(join(dir, "example.cpp"), source);
	await run("c++", ["-std=c++20", "-Werror", "-Wall", "-Wextra", "example.cpp", ...flags, "-o", exe], dir, pc);
	await run(exe, [], dir, { PATH: "/without-tools", LEAN_NUM_THREADS: "1" });
	await mkdir(output, {recursive: true});
	await writeFile(join(output, route + ".json"), canonicalJson({
		route, scenario, receipt, declarations: api.declarations.length
		, headerSha256: sha256(header), guideClientSha256: sha256(source)
	}));
};

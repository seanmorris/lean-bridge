/** @file Read installed C++20 signatures and exercise synchronous cursors, tasks, and streams. */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { sha256 } from "../../../src/capsule/node.mjs";
import { exerciseSdk } from "./c-sdk.mjs";

const file = path => readFile(new URL("../../../" + path, import.meta.url), "utf8");
const guide = await file("docs/consume/cpp.md");
const example = title => guide.split(title + "\n")[1].split("```cpp\n")[1].split("```")[0];
const cursor = example("### Iterate without a dispatcher");
const task = example("## Await a task or pull a stream");
const reports = [];
for(const route of ["ordinary", "reviewed"])
{
	for(const name of ["dials", "pulse"])
	{
		const release = resolve(process.argv[2], route, name, "release");
		const sync = name === "dials", prefix = "lbc_" + name;
		const client = await file("tests/fixtures/" + (sync ? "native-immediate-cursor" : "cpp-lean-tasks") + "/consumer.cpp");
		reports.push(await exerciseSdk(release, name, ["lib" + prefix + ".so"], async ({ sdk, ir, manifest, pkg, result, build, reject }) => {
			assert.equal(pkg.profile, sync ? "native-cpp-io-v1" : "native-cpp-task-v1");
			const header = await readFile(join(sdk, "include", prefix + ".hpp"), "utf8");
			assert.equal(header.split("Call on the main thread.").length - 1, ir.declarations.length);
			const summary = sync ? "Count from zero up to, but not including, the limit."
				: "Read the label first. The next pull returns 73 or reports a stream error.";
			assert.equal(header.includes(summary), route === "reviewed");
			const snippet = sync ? cursor : task;
			if(sync)
			{
				assert.ok(header.includes("sequence(std::uint32_t limit)"));
				assert.ok(header.includes("Read one item with next()"));
				assert.ok(header.includes("@throws DeclaredError"));
				assert.ok(header.includes("A failed next() raises DeclaredError."));
				assert.ok(header.includes("A failed next() raises IOError."));
				assert.ok(header.includes("This call finishes before returning."));
				assert.equal(await build("guide", "#include <lbc_dials.hpp>\nint main() {\n" + cursor + "\n}"), "");
				await reject("#include <lbc_dials.hpp>\nvoid bad() { auto x = lean_bridge::lbc_dials::sequence(2); auto y = x; }", /deleted/u);
			}
			else
			{
				assert.ok(header.includes("late(bool cooperate, std::int64_t v)"));
				assert.ok(header.includes("series(bool fail, bool paused, std::string_view label)"));
				assert.ok(header.includes("Finish each next()"));
				assert.ok(header.includes("@throws StartError"));
				assert.ok(header.includes("A failed next() raises StepError."));
				assert.ok(header.includes("Use co_await or get()"));
				assert.equal(await build("guide", task), "");
				await reject("#include <lbc_pulse.hpp>\nvoid bad() { auto x = lean_bridge::lbc_pulse::late(false, 3); auto y = x; }", /deleted/u);
			}
			const output = await build("consumer", client);
			assert.equal(output, sync ? "" : "installed C++20 tasks, coroutines and pull streams: ok");
			return {
				route, name, receiptSha256: result.receiptSha256, archives: pkg.artifacts
				, bindingIrSha256: manifest.bindingIrSha256
				, declarations: ir.declarations.length
				, headerSha256: sha256(header), clientSha256: sha256(client)
				, guideExampleSha256: sha256(snippet), outcome: "passed"
			};
		}, "cpp"));
	}
}
console.log(JSON.stringify(reports, null, 2));

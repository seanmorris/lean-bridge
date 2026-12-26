/** @file Check typed recovery, exception propagation, and closure input paths in installed C++20 packages. */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { sha256 } from "../../../src/capsule/node.mjs";
import { generateCallableCppGraphPackage } from "../../../src/backends/cpp/callable-graph-package.mjs";
import { exerciseSdk } from "./c-sdk.mjs";

const client = await readFile(new URL("callbacks.cpp", import.meta.url), "utf8");
const guide = await readFile(new URL("../../../docs/consume/cpp.md", import.meta.url), "utf8");
const snippet = guide.split("### Find out why a callback failed\n")[1].split("```cpp\n")[1].split("```")[0];
const reports = [];
for(const route of process.argv[3] ? [process.argv[3]] : ["ordinary", "reviewed"])
{
	assert.ok(["ordinary", "reviewed"].includes(route));
	const release = resolve(process.argv[2], route, "callbacksubtypes", "release");
	reports.push(await exerciseSdk(release, "callbacksubtypes", ["libcallbacksubtypes.so"], async ({ sdk, ir, manifest, pkg, result, build, reject }) => {
		const path = "include/callbacksubtypes.hpp";
		const header = await readFile(join(sdk, path), "utf8");
		assert.equal(header, generateCallableCppGraphPackage(ir).files[path]);
		const parameter = route === "ordinary" ? "callback" : "handler";
		for(const token of [
			"Lean: CallbackSubtypes.callHost (CallbackSubtypes.lean:"
			, "@param " + parameter + " Pass with_recovery"
			, "check_call_host(Function0&& " + parameter + ")"
			, "call_host(Function0&& " + parameter + ")"
			, "LeanClosure<std::optional<Nat>(std::vector<std::optional<Nat>>)> make_container_closure(const Nat& seed)"
		]) assert.ok(header.includes(token), token);
		const output = await build("callbacks", client);
		assert.equal(output, "Callback checks passed");
		assert.equal(await build("guide", snippet), "validation.callback.result");
		assert.equal(await build("success", snippet.replace("return api::Nat(0)", "return api::Nat(2)")), "2");
		assert.equal(await build("fallback", snippet.replace("api::Nat(1)", "api::Nat(0)"), 1), "validation.callback.recovery");
		await reject(`#include <callbacksubtypes.hpp>
namespace api = lean_bridge::callbacksubtypes;
auto bad = api::checked::check_call_host([](api::Nat n) { return n; });
`, /no matching function|constraints not satisfied/u);
		await reject(`#include <callbacksubtypes.hpp>
auto source = lean_bridge::callbacksubtypes::make_closure(1);
auto bad = source;
`, /deleted/u);
		return {
			route, parameter, receiptSha256: result.receiptSha256
			, archives: pkg.artifacts, bindingIrSha256: manifest.bindingIrSha256
			, headerSha256: sha256(header), clientSha256: sha256(client)
			, guideExampleSha256: sha256(snippet), output
		};
	}, "cpp"));
}
console.log(JSON.stringify(reports, null, 2));

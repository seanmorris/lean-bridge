/** @file Compile the ordinary and checked callback calls together and replay without the producer. */
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { sha256 } from "../../../src/capsule/node.mjs";
import { readVerifiedPackageSetReceipt } from "../../../src/release/package-set-receipt.mjs";
import { closeCallbackSubtypeWit } from "../../../tests/helpers/callback-subtype-wit-install.mjs";
import { installCopiedConsumer, runCopied } from "../../../tests/helpers/copied-fixture-install.mjs";
import { copyPackageSetHandoff } from "../../../tests/helpers/package-set.mjs";

const profile = "wit-wasi", example = "callbacksubtypes";
const wasmTools = resolve(process.env.LEAN_BRIDGE_WASM_TOOLS ?? ".toolchains/wasm-tools/bin/wasm-tools");
const client = await readFile("tests/fixtures/callback-subtype-consumers/wit-wasi.c", "utf8");
const extra = await readFile(new URL("wit-callbacks.c", import.meta.url), "utf8");
const guide = await readFile("docs/consume/wit-wasi.md", "utf8");
const report = guide.match(/static int report\(wasmtime_error_t \*error\)\n\{[\s\S]*?\n\}/u)[0];
const snippet = guide.split("### Tell a bad fallback from a bad reply")[1].split("```c\n")[1].split("```")[0];
const application = report + "\nstatic void use_host(callbacksubtypes_wasmtime *session, function_t host) {\n" + snippet + "}\n";
const source = client.replace("int main(void) {", application + extra + "\nint main(void) {")
	.replace("  callbacksubtypes_wasmtime_close(session);", "  checked_callbacks(session);\n  callbacksubtypes_wasmtime_close(session);");
const expectedChecks = 26 + 37;
const rows = [];
for(const route of process.argv[3] ? [process.argv[3]] : ["ordinary", "reviewed"])
{
	assert.ok(["ordinary", "reviewed"].includes(route));
	const root = await mkdtemp(join(tmpdir(), "wit-callback-"));
	try
	{
		const handoff = join(root, "handoff"), consumer = join(root, "client");
		await copyPackageSetHandoff(resolve(process.argv[2], route, example, "release"), handoff);
		const { receipt, result } = await readVerifiedPackageSetReceipt({ receiptPath: join(handoff, "package-set-receipt.json") });
		const packages = receipt.packages.filter(p => p.target === profile);
		assert.equal(packages.length, 1);
		const slot = route === "reviewed" ? "handler" : "callback";
		const signatures = [
			new RegExp("call-host: func\\(" + slot + ": borrow<function-", "u")
			, /make-closure: func\(seed: bridge-value-0\) -> (?:own<)?function-/u
		];
		const installed = await installCopiedConsumer({
			profile
			, consumer
			, handoff
			, packages
			, environment: { LEAN_BRIDGE_WASM_TOOLS: wasmTools }
			, fixture: {
				source: () => source
				, success: "callback-subtype-remaining-ok"
				, expectedChecks
				, wit: signatures
				, parseResult: JSON.parse
			}
		});
		const folder = join(consumer, profile), sdk = join(folder, example + "-1.0.0-wit-wasi");
		const wit = await readFile(join(sdk, "wit", example + ".wit"), "utf8");
		const binary = join(sdk, "component", example + ".wasm");
		const decoded = (await runCopied(wasmTools, ["component", "wit", binary], folder)).stdout;
		for(const contract of [wit, decoded])
			for(const signature of signatures) assert.match(contract.split("interface api {")[1], signature);
		assert.ok(wit.includes("/// Borrow " + slot + " for this call only."));
		assert.ok(wit.includes("/// Drop the returned resource when you finish using it."));
		assert.ok(wit.includes("/// Lean: CallbackSubtypes.callHost (CallbackSubtypes.lean:8)."));
		const header = await readFile(join(sdk, "include/callbacksubtypes_wasmtime.h"), "utf8");
		assert.ok(header.includes("_check tests the fallback without calling your callback"));
		const manifest = JSON.parse(await readFile(join(sdk, "binding-manifest.json"), "utf8"));
		const { bindingIrSha256 } = receipt.profiles.find(p => p.id === packages[0].profile);
		assert.equal(manifest.bindingIrSha256, bindingIrSha256);
		const values = manifest.cHost.values;
		const call = values.find(v => v.helper.endsWith("_value_call_host"));
		assert.equal(call.check, call.helper + "_check");
		assert.equal(call.checked, call.helper + "_checked");
		assert.ok(header.includes(call.check + "(callbacksubtypes_wasmtime *session, callbacksubtypes_wasmtime_function " + slot + ","));
		assert.equal(values.find(v => v.helper.endsWith("_value_make_closure")).invokeChecked,
			"callbacksubtypes_wasmtime_make_closure_call_checked");
		const componentSha256 = sha256(await readFile(binary));
		const deployment = await closeCallbackSubtypeWit({
			consumer
			, handoff
			, pkg: packages[0]
			, relocated: join(root, "wit-relocated")
			, expectedChecks
		});
		rows.push({
			route
			, slot
			, archive: packages[0].artifacts[0]
			, receiptSha256: result.receiptSha256, bindingIrSha256
			, componentSha256
			, witSha256: sha256(wit)
			, headerSha256: sha256(header)
			, consumerSha256: installed.consumerSha256
			, checks: installed.checks
			, deployment
		});
	}
	finally
	{
		await rm(root, { recursive: true, force: true });
	}
}
console.log(JSON.stringify(rows, null, 2));

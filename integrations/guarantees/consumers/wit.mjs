/** @file Exercise a relocated Wasmtime client against both installed WIT archives. */
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { sha256 } from "../../../src/capsule/node.mjs";
import { readVerifiedPackageSetReceipt } from "../../../src/release/package-set-receipt.mjs";
import { installCopiedConsumer, runCopied } from "../../../tests/helpers/copied-fixture-install.mjs";
import { moveCopiedClient } from "../../../tests/helpers/copied-native-loader.mjs";
import { copyPackageSetHandoff } from "../../../tests/helpers/package-set.mjs";

const profile = "wit-wasi";
const wasmTools = resolve(process.env.LEAN_BRIDGE_WASM_TOOLS ?? ".toolchains/wasm-tools/bin/wasm-tools");
const source = await readFile(new URL("intervals-wit.c", import.meta.url), "utf8");
const rows = [];
for(const route of ["ordinary", "reviewed"])
{
	const root = await mkdtemp(join(tmpdir(), "wit-consumer-"));
	try
	{
		const handoff = join(root, "handoff"), consumer = join(root, "client");
		await copyPackageSetHandoff(resolve(process.argv[2], route, "intervals/release"), handoff);
		const { receipt } = await readVerifiedPackageSetReceipt({ receiptPath: join(handoff, "package-set-receipt.json") });
		const packages = receipt.packages.filter(p => p.target === profile);
		assert.equal(packages.length, 1);
		const slot = route === "ordinary" ? "value" : "interval";
		const signatures = [
			new RegExp("width: func\\(" + slot + ": interval\\) -> bridge-value-0;", "u")
			, /widths: func\(rows: bridge-value-3\) -> bridge-value-5;/u
			, new RegExp("try-width: func\\(" + slot + ": interval\\) -> result<(?:own<width-input>|width-input), validation-issue>;", "u")
			, /try-widths: func\(rows: bridge-value-3\) -> result<(?:own<widths-input>|widths-input), validation-issue>;/u
			, /call-width: func\(input: borrow<width-input>\) -> bridge-value-0;/u
			, /call-widths: func\(input: borrow<widths-input>\) -> bridge-value-5;/u
		];
		const installed = await installCopiedConsumer({
			profile
			, consumer
			, handoff
			, packages
			, environment: { LEAN_BRIDGE_WASM_TOOLS: wasmTools }
			, fixture: { source: () => source, success: "intervals-wit", expectedChecks: 86, wit: signatures }
		});
		const folder = join(consumer, profile), name = "intervals-1.0.0-wit-wasi";
		const sdk = join(folder, name);
		const wit = await readFile(join(sdk, "wit/intervals.wit"), "utf8");
		const api = wit.split("interface api {")[1];
		const binary = join(sdk, "component/intervals.wasm");
		const decoded = (await runCopied(wasmTools, ["component", "wit", binary], folder)).stdout;
		for(const pattern of signatures)
		{
			assert.match(api, pattern);
			assert.match(decoded.split("interface api {")[1], pattern);
		}
		assert.ok(api.includes("/// Return the distance between the endpoints."));
		assert.ok(api.includes("/// Lean: Intervals.width (Intervals.lean:15)."));
		assert.ok(api.includes("each item in the inner arrays of rows must be accepted by Intervals.make."));
		for(const theorem of ["ordered", "accepts", "keeps"])
			assert.ok(api.includes("Building " + slot + " with Intervals.make — Intervals." + theorem));
		assert.ok(api.includes("Calling width — Intervals.distance"));
		const header = await readFile(join(sdk, "include/intervals_wasmtime.h"), "utf8");
		assert.ok(header.includes("intervals_wasmtime_width_try_new(intervals_wasmtime *session, const wasmtime_component_val_t *" + slot + ","));
		assert.ok(header.includes("Borrow the saved arguments."));
		const metadata = JSON.parse(await readFile(join(sdk, "share/lean-bridge/component/binding-ir.json"), "utf8"));
		const width = metadata.declarations.find(d => d.name === "width");
		const claims = width.source.extensions["lean-lang.org/checked-claims"];
		assert.deepEqual(claims.map(c => c.theorem).sort(), [
			"Intervals.accepts"
			, "Intervals.distance"
			, "Intervals.keeps"
			, "Intervals.ordered"
		]);
		const componentSha256 = sha256(await readFile(binary));
		const deployment = await moveCopiedClient(folder, join(consumer, "relocated"), name, "intervals-wit:86\n");
		rows.push({
			route, slot, archive: packages[0].artifacts[0], componentSha256
			, witSha256: sha256(wit), consumerSha256: installed.consumerSha256
			, checks: installed.checks, deployment
		});
	}
	finally
	{
		await rm(root, { recursive: true, force: true });
	}
}
console.log(JSON.stringify(rows, null, 2));

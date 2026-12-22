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
const example = process.argv[3] ?? "intervals";
const checks = { intervals: 86, bounds: 97, parties: 24 };
assert.ok(Object.hasOwn(checks, example), "Select intervals, bounds, or parties");
const source = await readFile(new URL(example + "-wit.c", import.meta.url), "utf8");

const nat = "bridge-value-0";
const shape = (name, params, result) => {
	const args = Object.entries(params).map(([key, type]) => key + ": " + type).join(", ");
	return [
		new RegExp("\\n +" + name + ": func\\(" + args + "\\) -> " + result + ";", "u")
		, new RegExp("try-" + name + ": func\\(" + args + "\\) -> result<(?:own<" + name + "-input>|" + name + "-input), validation-issue>;", "u")
		, new RegExp("call-" + name + ": func\\(input: borrow<" + name + "-input>\\) -> " + result + ";", "u")
	];
};

/**
 * Match the named parameters and restrictions on each installed route.
 *
 * @param reviewed - Whether to expect the reviewed parameter overrides.
 */
function contracts(reviewed)
{
	if(example === "bounds")
	{
		const day = reviewed ? "day-index" : "weekday";
		const count = reviewed ? "seat-count" : "seats", index = reviewed ? "seat-index" : "index";
		const row = reviewed ? "row-size" : "seats", position = reviewed ? "position" : "offset";
		const start = reviewed ? "first-seat" : "start";
		return {
			slot: index
			, signatures: [
				...shape("day", { [day]: nat }, nat)
				, ...shape("seat", { [count]: nat, [index]: nat }, nat)
				, ...shape("ticket", { [start]: nat, [row]: nat, [position]: nat }, nat)
			]
			, hints: [day + " is below 7.", index + " is below " + count + ".", position + " is below " + row + ".", "Lean: Bounds.ticket (Bounds.lean:9)."]
		};
	}
	if(example === "parties")
	{
		const slot = reviewed ? "head-count" : "group-size", groups = reviewed ? "groups" : "bookings";
		const total = reviewed ? "visitors" : "guests";
		return {
			slot
			, signatures: [
				...shape("guests", { [slot]: "u32" }, "u32")
				, ...shape("rows", { [groups]: "bridge-value-2" }, "bridge-value-2")
				, ...shape("total", { [total]: "u32" }, "u32")
			]
			, hints: [slot + " must be accepted by Parties.check.", "each item in the inner arrays of " + groups + " must be accepted by Parties.check.", total + " must be accepted by Parties.withGuide."]
		};
	}
	const slot = reviewed ? "interval" : "value";
	return {
		slot
		, signatures: [...shape("width", { [slot]: "interval" }, nat), ...shape("widths", { rows: "bridge-value-3" }, "bridge-value-5")]
		, hints: ["Return the distance between the endpoints.", "Lean: Intervals.width (Intervals.lean:15)."]
	};
}

const rows = [];
for(const route of process.argv[4] ? [process.argv[4]] : ["ordinary", "reviewed"])
{
	assert.ok(["ordinary", "reviewed"].includes(route));
	const root = await mkdtemp(join(tmpdir(), "wit-consumer-"));
	try
	{
		const handoff = join(root, "handoff"), consumer = join(root, "client");
		await copyPackageSetHandoff(resolve(process.argv[2], route, example, "release"), handoff);
		const { receipt, result } = await readVerifiedPackageSetReceipt({ receiptPath: join(handoff, "package-set-receipt.json") });
		const packages = receipt.packages.filter(p => p.target === profile);
		assert.equal(packages.length, 1);
		const { slot, signatures, hints } = contracts(route === "reviewed");
		const expectedChecks = checks[example], success = example + "-wit";
		const installed = await installCopiedConsumer({
			profile
			, consumer
			, handoff
			, packages
			, environment: { LEAN_BRIDGE_WASM_TOOLS: wasmTools }
			, fixture: { source: () => source, success, expectedChecks, wit: signatures }
		});
		const folder = join(consumer, profile), name = example + "-1.0.0-wit-wasi";
		const sdk = join(folder, name);
		const wit = await readFile(join(sdk, "wit", example + ".wit"), "utf8");
		const api = wit.split("interface api {")[1];
		const binary = join(sdk, "component", example + ".wasm");
		const decoded = (await runCopied(wasmTools, ["component", "wit", binary], folder)).stdout;
		for(const pattern of signatures)
		{
			assert.match(api, pattern);
			assert.match(decoded.split("interface api {")[1], pattern);
		}
		for(const hint of hints) assert.ok(api.includes("/// " + hint), hint);
		if(example === "intervals")
		{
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
		}
		const componentSha256 = sha256(await readFile(binary));
		const manifest = JSON.parse(await readFile(join(sdk, "binding-manifest.json"), "utf8"));
		const { bindingIrSha256 } = receipt.profiles.find(p => p.id === packages[0].profile);
		assert.equal(manifest.bindingIrSha256, bindingIrSha256);
		const deployment = await moveCopiedClient(folder, join(consumer, "relocated"), name, success + ":" + expectedChecks + "\n");
		rows.push({
			route, slot, archive: packages[0].artifacts[0], componentSha256
			, receiptSha256: result.receiptSha256, bindingIrSha256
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

/**
 * Exercise source-plan admission, host projections and saved receipts.
 *
 * @file
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { compileCopiedCGraphLayout } from "../../../src/backends/c/copied-graph-layout.mjs";
import { cIdentifier } from "../../../src/backends/c/generate.mjs";
import { canonical } from "./common.mjs";
import { encode, parseClosed } from "./contract.mjs";
import { checkPackage, planPackage } from "./gate.mjs";
import { hosts, runGenerator } from "./generators.mjs";
import { independentReview } from "./review.mjs";
import { sourceSurface } from "./surface.mjs";

const read = file => readFileSync(new URL(file, import.meta.url), "utf8");
const compiler = { bytes: read("../m2/evidence/compiler.json"), inputs: JSON.parse(read("../m2/evidence/inputs.json")) };
const policy = { overrides: JSON.parse(read("echoBox.json")) };
const ordinary = { route: "ordinary", profile: "c" };
const review = encode(independentReview());
const reviewed = { profile: "c", route: "reviewed", review };

test("gate denies missing evidence, downgrade, mixed route, spoofed metadata and nesting", () => {
	for(const request of [
		{ ...ordinary, review }
		, { ...ordinary, route: "reviewed" }
		, { ...ordinary, route: "v3" }
		, { ...ordinary, runtime: "owned" }
		, { ...ordinary, profile: "wasm" }
		, { ...reviewed, review: read("../m1/v1/ordinary/c/binding.v3.json") }
		, { ...reviewed, review: encode(independentReview(), policy.overrides) }
		, { ...reviewed, review: review.replace("Probe.accept", "Probe.forged") }
	])
		assert.throws(() => planPackage(compiler, request), e => !!e.code && !!e.path);
	assert.throws(() => planPackage(compiler, reviewed, policy), { code: "drift" });
	assert.throws(() => planPackage(compiler, ordinary, { exports: ["Cases.hiddenChecked"] }), { code: "nested-checked" });
});

test("real Rust rejects box, both routes accept the pinned echoBox spelling", async () => {
	const profile = "rust";
	const surface = sourceSurface(parseClosed(review));
	await assert.rejects(runGenerator(profile, surface), /reserved or duplicated: box$/u);
	for(const request of [ordinary, reviewed])
	{
		assert.throws(() => planPackage(compiler, { ...request, profile }),
			e => e.code === "keyword" && e.path === "Probe.box" && e.otherPath.includes("box"));
		const selected = request === ordinary ? { ...ordinary, profile }
			: { ...reviewed, profile, review: encode(independentReview(), policy.overrides) };
		const accepted = planPackage(compiler, selected, policy);
		const { source } = await runGenerator(profile, accepted.surface);
		assert.match(source, /pub struct TreeBox/u);
		const layout = compileCopiedCGraphLayout(accepted.surface);
		const symbol = accepted.symbols.find(s => s.site === "Probe.box").symbol;
		assert.equal(symbol, "echo_box");
		assert.ok(layout.roots.some(r => r.name === layout.prefix + "_" + symbol));
	}
});

test("C normalization reports both origins before the generator's own refusal", async () => {
	assert.equal(cIdentifier("readUrl"), cIdentifier("read_url"));
	const functions = parseClosed(review).bindings.functions;
	const overrides = ["readUrl", "read_url"].map((name, i) => ({
		id: functions[i].id, expected: functions[i].signature, name
	}));
	const bytes = encode(independentReview(), overrides);
	for(const request of [ordinary, { ...reviewed, review: bytes }])
		assert.throws(() => planPackage(compiler, request, { overrides }), e => {
			assert.equal(e.code, "normalization-collision");
			assert.deepEqual([e.path, e.otherPath].sort(), functions.slice(0, 2).map(d => d.site).sort());
			return true;
		});
	await assert.rejects(runGenerator("c", sourceSurface(parseClosed(bytes))), /C identifier collision: probe_read_url/u);
});

test("the WIT generator and checker name each public type and function alike", async () => {
	const profile = "wit-wasi";
	const { surface, symbols } = planPackage(compiler, { ...reviewed, profile });
	const { wit } = await runGenerator(profile, surface);
	assert.equal(symbols.length, 53);
	for(const { kind, symbol } of symbols)
		assert.ok(wit.includes(kind === "type" ? "type " + symbol + " =" : "  " + symbol + ": func("), symbol);
	assert.ok(wit.includes("nat-chain: func(arg0: alias-nat-chain) -> alias-nat-chain;"));
});

test("receipts bind the route, host, toolchain, surface and every generated source string", async () => {
	assert.equal(new Set(hosts).size, 17);
	const bytes = await checkPackage(compiler, reviewed);
	assert.equal(bytes, await checkPackage(compiler, reviewed, {}, bytes));
	const change = transform => {
		const receipt = JSON.parse(bytes);
		transform(receipt);
		return checkPackage(compiler, reviewed, {}, canonical(receipt));
	};
	for(const field of ["ir", "schema", "compiler", "review", "bindings", "symbols", "surface"])
		await assert.rejects(change(r => { r.plan[field] = "0".repeat(64); }), { code: "drift" });
	for(const mutate of [
		r => { r.plan.generator.id = "cpp"; }
		, r => { r.plan.generator.wordBits = 32; }
		, r => { r.plan.generator.sha256 = "fake"; }
		, r => { r.plan.irVersion = 3; }
		, r => { r.plan.route = "ordinary"; }
		, r => { r.plan.runtime = "owned"; }
		, r => { r.outputs.extra = "fake"; }
		, r => { delete r.outputs[Object.keys(r.outputs)[0]]; }
		, r => { r.outputs[Object.keys(r.outputs)[0]] = "changed"; }
	])
		await assert.rejects(change(mutate), e => !!e.path);
	await assert.rejects(checkPackage(compiler, reviewed, {}, bytes + " "), { code: "receipt" });
	await assert.rejects(checkPackage(compiler, ordinary, {}, bytes), { code: "drift" });
});

test("Perl cannot silently ignore a public function rename", async () => {
	const profile = "perl";
	const alternate = encode(independentReview(), policy.overrides);
	const expected = { code: "unsupported-override", path: "Probe.box", otherPath: "rule:perl:declaration" };
	assert.throws(() => planPackage(compiler, { ...ordinary, profile }, policy), expected);
	assert.throws(() => planPackage(compiler, { ...reviewed, profile, review: alternate }, policy), expected);
	const { symbols } = planPackage(compiler, { ...ordinary, profile });
	symbols.find(s => s.site === "Probe.box").symbol = "echo_box";
	await assert.rejects(runGenerator(profile, sourceSurface(parseClosed(alternate)), symbols),
		{ code: "generator-name", path: "Probe.box" });
});

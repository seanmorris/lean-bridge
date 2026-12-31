/** @file Authenticate dictionary and View selections against the compiled adapter interfaces. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import test from "node:test";
import { createMetadataRequest, identifyLeanInterface } from "../../src/analyze/elaborated-metadata.mjs";
import { createElaboratedSemanticModel } from "../../src/analyze/semantic-model.mjs";
import { canonicalizeBindingIr, canonicalizeJsonValue, hashBindingIr } from "../../src/binding-ir/canonical.mjs";
import { deriveBindingCompanions, requireBindingCompanions } from "../../src/binding-ir/companions.mjs";
import { validateBindingIr, validateOwnedAggregateBindingIr } from "../../src/binding-ir/contract.mjs";
import { canonicalJson, sha256 } from "../../src/capsule/node.mjs";

const work = process.env.LEAN_PATH;
const lean = join(execFileSync("lean", ["--print-prefix"], { encoding: "utf8" }).trim(), "bin/lean");
const compiler = resolve("../../src/analyze/NativeExports.lean");
const facts = execFileSync(lean, ["Evidence.lean"], { encoding: "utf8" }).trimEnd().split("\n");
const request = createMetadataRequest({
	profile: "native-library-v1"
	, modules: ["Generated"]
	, exportModules: ["Generated"]
	, exports: ["Fixture.updateWire", "Reviewed.updateWire", "Reviewed.ordinary"
		, "Fixture.preserveWire", "Fixture.treeWire"]
	, resources: [], arities: []
}, {
	toolchain: readFileSync("../../lean-toolchain", "utf8").trim()
	, modules: [{ name: "Generated", sourcePath: "Generated.lean"
		, sourceSha256: sha256(readFileSync("Generated.lean"))
		, interfaceSha256: (await identifyLeanInterface(join(work, "Generated.olean"))).interfaceSha256 }]
	, extractorSha256: sha256(readFileSync(compiler))
	, leanCompilerSha256: sha256(readFileSync(lean))
});
const path = join(work, "request.json");
writeFileSync(path, canonicalJson(request));
const report = execFileSync(lean, ["--run", compiler, "--metadata", path], { encoding: "utf8" });
const { document, semanticSha256 } = createElaboratedSemanticModel({
	metadata: JSON.parse(report), request
	, component: { id: "fixture@1.0.0", name: "fixture", version: "1.0.0" }
	, elaborationSha256: sha256(report)
});
const source = canonicalizeBindingIr(document);
const views = ["Fixture.updateWire", "Reviewed.ordinary", "Fixture.preserveWire"];
const selected = deriveBindingCompanions(source, facts, views);
const receipt = { version: 1, sha256: selected.sha256, views: true, dictionaries: true };

test("compiler companion contracts preserve the original IR and exclude unselected pair arrays", () => {
	const contract = JSON.parse(selected.bytes);
	assert.equal(contract.bindingIrSha256, semanticSha256);
	assert.equal(sha256(selected.bytes), selected.sha256);
	assert.deepEqual(contract.dictionaries.map(item => item.adapter), ["Fixture.preserveWire", "Fixture.updateWire", "Reviewed.updateWire"]);
	assert.deepEqual(contract.views.map(item => item.declaration), ["lean:Fixture.preserveWire", "lean:Fixture.updateWire", "lean:Reviewed.ordinary"]);
	assert.deepEqual(deriveBindingCompanions(source, facts.toReversed(), views.toReversed(), selected.bytes), selected);
	assert.equal(hashBindingIr(document), semanticSha256);
	assert.throws(() => validateBindingIr(contract), /schemaVersion/);
});

test("recursive payloads use a finite graph and unsupported nested wrappers cannot gain Views", () => {
	const payload = document.types.find(type => type.id === "lean:Fixture.Payload");
	assert.equal(payload.kind, "variant");
	assert.ok(payload.cases.some(item => item.fields.some(field => field.type.arguments?.[0].id === payload.id)));
	assert.throws(() => deriveBindingCompanions(source, facts, ["Fixture.treeWire"]), /unique pure copied/);
	const clash = facts[2].replace("Fixture.Payload", "Fixture.Tree");
	assert.throws(() => deriveBindingCompanions(source, [clash], views), /dictionary/);
});

test("v4 keeps its own authority and cannot borrow a v3 approval", () => {
	const upgraded = { ...document, schemaVersion: 4
		, types: document.types.map(type => ({ ...type, aggregate: null }))
		, aggregatePolicy: { ownership: "lease", disposal: "required", fallback: "none", cycles: "reject" } };
	const bytes = canonicalizeJsonValue(validateOwnedAggregateBindingIr(upgraded));
	const current = deriveBindingCompanions(bytes, facts, views);
	assert.notEqual(current.sha256, selected.sha256);
	assert.throws(() => deriveBindingCompanions(bytes, facts, views, selected.bytes), /differs/);
	assert.throws(() => validateBindingIr(upgraded), /schemaVersion/);
});

test("review cannot grant a capability or change the canonical transport", () => {
	const derive = (items, names = views) => deriveBindingCompanions(source, items, names);
	assert.throws(() => derive([facts[0], facts[0]]), /Duplicate/);
	assert.throws(() => derive(facts, [views[0], views[0]]), /Duplicate/);
	assert.throws(() => derive(facts, ["unknown"]), /unique pure copied/);
	for(const [from, to] of [["Nat", "Int"], ["Fixture.updateWire", "Reviewed.ordinary"], ["String", "UInt64"], ["reject", "overwrite"]])
		assert.throws(() => derive([facts[0].replace(from, to)]), /dictionary/);
	assert.throws(() => deriveBindingCompanions(source, [], views, selected.bytes), /differs/);
	assert.throws(() => deriveBindingCompanions(source, facts, [], selected.bytes), /differs/);
	assert.throws(() => deriveBindingCompanions(source, facts, views, selected.bytes + "\n"), /differs/);
});

test("legacy copies keep working and explicit selections require the measured identity and all capabilities", () => {
	assert.equal(requireBindingCompanions(null, null), false);
	assert.equal(requireBindingCompanions(null, receipt), false);
	assert.equal(requireBindingCompanions(selected, receipt), true);
	const failures = [
		null
		, { ...receipt, version: 2 }
		, { ...receipt, sha256: "0".repeat(64) }
		, { ...receipt, dictionaries: false }
		, { ...receipt, views: false }
	];
	for(const unsupported of failures)
		assert.throws(() => requireBindingCompanions(selected, unsupported), /companion/);
	assert.throws(() => requireBindingCompanions({ ...selected, bytes: selected.bytes + " " }, receipt), /identity/);
});

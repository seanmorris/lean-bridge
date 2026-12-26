/**
 * Reviewed v4 admission and independent C execution against freshly compiled Lean.
 * Synthetic projections exercise rejection only, never count as execution evidence.
 *
 * @file
 */
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import test from "node:test";
import { canonicalJson, sha256 } from "../src/capsule/node.mjs";
import { canonicalizeJsonValue, parseBindingIr } from "../src/binding-ir/canonical.mjs";
import { checkedRefinementSelection } from "../src/analyze/checked-refinement-selection.mjs";
import { validateExportConfiguration } from "../src/analyze/export-configuration.mjs";
import { validateReviewedSource, assertReviewedSourceConfiguration } from "../src/analyze/reviewed-source.mjs";
import { validateReviewedOwnedSource, reviewedOwnedSourceSelection, readReviewedOwnedSource
	, verifyReviewedOwnedSourceInputs, reconcileReviewedOwnedSource } from "../src/analyze/reviewed-owned-source.mjs";
import { generateOwnedAggregateCarriers } from "../src/build/owned-aggregate-carriers.mjs";
import { generateOwnedCPackage } from "../src/backends/c/owned-package.mjs";
import { leasedClosureFieldReviewedIr, ownedAggregateReviewedIr, ownedSubtypeReviewedIr } from "./helpers/owned-aggregate-fixture.mjs";
import { compileOwnedAggregateFixture } from "./helpers/owned-aggregate-native.mjs";
import { saveLakeFile } from "./helpers/lake-workspace.mjs";

const capture = document => {
	const source = canonicalJson(document);
	return { schemaVersion: 1, path: "api.binding-ir.json", source
		, sourceSha256: sha256(source)
		, semanticSha256: sha256(canonicalizeJsonValue(document)) };
};
const annotated = () => {
	const document = structuredClone(ownedAggregateReviewedIr());
	document.documentation = { summary: "Reviewed resource API.", details: "Explicit result owners." };
	document.declarations.find(item => item.name === "echoRecord").parameters[0].name = "bundle";
	document.types.find(item => item.kind === "callback").callable.parameters[0].name = "incoming";
	document.types.find(item => item.name === "Bundle").fields[0].documentation = { summary: "Main ticket.", details: "" };
	const choice = document.types.find(item => item.name === "Choice");
	choice.cases[1].documentation = { summary: "A single retained ticket.", details: "" };
	choice.cases[1].fields[0].documentation = { summary: "Ticket owned by the result.", details: "" };
	document.errors[0].documentation = { summary: "Host callback failure after cleanup.", details: "" };
	return document;
};
// Deliberately synthetic. Fresh compilation and independently written C checks
// run in the enabled test below; these objects only exercise reconciliation.
const fixture = () => {
	const document = annotated(), review = capture(document), compiled = structuredClone(document);
	compiled.producers = [{ id: "compiler", adapter: "compiler-test"
		, adapterVersion: 1, tool: "Synthetic admission test", toolVersion: "1"
		, extensions: { "example.org/identity": "fresh-test" } }];
	for(const item of [...compiled.types, ...compiled.declarations])
	{
		item.source.producer = "compiler";
		item.source.extensions = { "lean-lang.org/theorem-references": ["Owned.primary_bundle"] };
		item.documentation = { summary: "Compiler annotation.", details: "" };
	}
	compiled.declarations.forEach(item => { item.effects.sort(); item.parameters.forEach((parameter, index) => { parameter.name = `arg${index}`; }); });
	const config = { schemaVersion: 1, modules: ["Owned"] };
	const sourceIdentity = { reviewedBindingIr: review
		, exportConfigurationSource: canonicalJson(config)
		, exportConfigurationSha256: sha256(canonicalJson(config))
		, request: { exportModules: ["Owned"], ...reviewedOwnedSourceSelection(review) } };
	return { document, review, compiled, sourceIdentity };
};

test("a reviewed API pins a selection, never an authored theorem statement", () => {
	const document = annotated();
	const fn = document.declarations.find(d => d.name === "echoRecord");
	const claim = { theorem: "Owned.echoes", specification: "Owned.Keeps", evidenceSha256: "a".repeat(64) };
	fn.source.extensions["lean-lang.org/claim-selection"] = [claim];
	const selection = reviewedOwnedSourceSelection(capture(document));
	assert.deepEqual(selection.contracts[fn.source.declaration].claims, [claim]);
	delete claim.evidenceSha256;
	assert.throws(() => reviewedOwnedSourceSelection(capture(document)), /require evidenceSha256/u);
	fn.source.extensions["lean-lang.org/checked-claims"] = [{ statement: "True" }];
	assert.throws(() => reviewedOwnedSourceSelection(capture(document)), { code: "reviewed-ir-build-unsupported" });
});

test("reviewed theorem selections reject missing or modified compiler evidence", () => {
	const { document, compiled, sourceIdentity } = fixture();
	const fn = document.declarations.find(d => d.name === "echoRecord");
	const selected = { theorem: "Owned.echoes", specification: "Owned.Keeps" };
	const claim = { ...selected, export: fn.source.declaration
		, parameter: null, statement: "Synthetic reconciliation fixture" };
	const evidenceSha256 = sha256(canonicalJson(claim));
	fn.source.extensions["lean-lang.org/claim-selection"] = [{ ...selected, evidenceSha256 }];
	const review = capture(document);
	sourceIdentity.reviewedBindingIr = review;
	Object.assign(sourceIdentity.request, reviewedOwnedSourceSelection(review));
	const reconcile = () => reconcileReviewedOwnedSource(review, compiled, sourceIdentity);
	const mismatch = { code: "reviewed-ir-source-mismatch" };
	assert.throws(reconcile, mismatch);
	const record = { ...claim, evidenceSha256 };
	compiled.declarations.find(d => d.id === fn.id).source.extensions["lean-lang.org/checked-claims"] = [record];
	assert.doesNotThrow(reconcile);
	record.statement = "Different statement";
	assert.throws(reconcile, mismatch);
});

test("reviewed closure fields select the real projection and preserve possible callback failure on record inputs", () => {
	const document = leasedClosureFieldReviewedIr(), review = capture(document);
	validateReviewedOwnedSource(review);
	const selection = reviewedOwnedSourceSelection(review);
	assert.deepEqual(selection.ownedAggregates.closureFields, ["Owned.Tariff.quote"]);
	assert.deepEqual(selection.arities, [["Owned.unpackQuote", 1]]);
	const apply = document.declarations.find(decl => decl.name === "applyTariff");
	apply.effects = ["reads-resource"]; apply.failure = { mode: "none", errors: [], unexpected: "poison-runtime" };
	assert.throws(() => validateReviewedOwnedSource(capture(document)), { code: "reviewed-ir-build-unsupported" });
});

test("a callback exchanging function-bearing records borrows its input and leases its reply", () => {
	const document = leasedClosureFieldReviewedIr({ exchange: true });
	validateReviewedOwnedSource(capture(document));
	const change = document.declarations.find(decl => decl.name === "exchangeTariff");
	const transform = document.types.find(type => type.id === change.parameters[0].type.id).callable;
	assert.deepEqual(transform.parameters[0].type, transform.result.type);
	assert.equal(transform.result.type.id, "lean:Owned.Tariff");
	assert.equal(transform.parameters[0].ownership, "borrow");
	assert.deepEqual(transform.parameters[0].lifetime, { scope: "call", anchor: null });
	assert.equal(transform.result.ownership, "lease");
	assert.deepEqual(transform.result.lifetime, { scope: "explicit", anchor: null });
	transform.result.ownership = "copy"; transform.result.lifetime = null;
	assert.throws(() => validateReviewedOwnedSource(capture(document)), { code: "aggregate-ownership" });
});

test("a closure passed directly to a host callback is borrowed, not a leased callback result", () => {
	const document = leasedClosureFieldReviewedIr({ staged: true, incoming: true });
	validateReviewedOwnedSource(capture(document));
	const typeOf = site => document.types.find(type => type.id === site.type.id);
	const decl = name => document.declarations.find(item => item.name === name);
	const site = typeOf(decl("visitQuote").parameters[1]).callable.parameters[0];
	const returned = typeOf(decl("stagedQuote").parameters[0]).callable.result;
	assert.deepEqual(site.type, returned.type);
	assert.equal(site.ownership, "borrow"); assert.equal(returned.ownership, "lease");
	assert.deepEqual(site.lifetime, { scope: "call", anchor: null });
	site.ownership = returned.ownership; site.lifetime = returned.lifetime;
	assert.throws(() => validateReviewedOwnedSource(capture(document)), { code: "reviewed-ir-build-unsupported" });
});

test("reviewed higher-order results preserve their call boundary without splitting flat siblings", async () => {
	const document = leasedClosureFieldReviewedIr({ exchange: true, staged: true });
	const expected = JSON.parse(await readFile("tests/fixtures/structured-types/tariff-staged-contract.json"));
	for(const reverse of [false, true])
	{
		if(reverse) document.declarations.reverse();
		const selection = reviewedOwnedSourceSelection(capture(document));
		assert.deepEqual(selection.contracts, { "Owned.stagedQuote": expected });
		assert.deepEqual(selection.arities, [["Owned.unpackQuote", 1]]);
	}
	for(const boundary of [[], undefined])
	{
		const contract = structuredClone(expected);
		if(boundary) contract.parameters[0].callable.parameters = boundary;
		else delete contract.parameters[0].callable.parameters;
		assert.throws(() => validateExportConfiguration({ schemaVersion: 1
			, modules: ["Owned"], exports: ["Owned.stagedQuote"]
			, ownedAggregates: document.aggregatePolicy
			, contracts: { "Owned.stagedQuote": contract } }), /nonempty outer parameter list/);
	}
});

test("owned review owns resource selection and policy without admitting v4 to v3", () => {
	const document = annotated(), review = capture(document);
	assert.deepEqual(validateReviewedOwnedSource(review), document);
	assert.deepEqual(reviewedOwnedSourceSelection(review), {
		exports: document.declarations.map(item => item.source.declaration).sort()
		, resources: ["Owned.Ticket"]
		, arities: [["Owned.makeRecord", 1], ["Owned.makeRecursive", 1]]
		, ownedAggregates: document.aggregatePolicy
	});
	assert.throws(() => validateReviewedSource(review), { code: "consumer-upgrade-required" });
	assert.throws(() => parseBindingIr(review.source), { code: "consumer-upgrade-required" });
	assert.throws(() => assertReviewedSourceConfiguration({ schemaVersion: 1, ownedAggregates: document.aggregatePolicy }), { code: "export-configuration-reviewed-ir" });
});

test("owned review exports exact Subtype decisions for compiler reconciliation", () => {
	const document = ownedSubtypeReviewedIr(), review = capture(document);
	assert.deepEqual(validateReviewedOwnedSource(review), document);
	const selection = reviewedOwnedSourceSelection(review);
	const declaration = document.declarations.find(item => item.name === "echoRecord");
	assert.deepEqual(selection.contracts["Owned.echoRecord"].parameters[0].refinement
		, checkedRefinementSelection(declaration.source.extensions["lean-lang.org/refinements"].parameters[0]));
	assert.equal(Object.hasOwn(selection.contracts["Owned.echoRecord"], "result"), false);
	assert.equal(selection.contracts["Owned.echoRecord"].parameters[0].ownership, "borrow");
	const resultConstructor = structuredClone(document);
	resultConstructor.declarations.find(item => item.name === "echoRecord")
		.source.extensions["lean-lang.org/refinements"].result
		.fields[4].refinement.fields[0].refinement.constructor = "Owned.checkedCount";
	assert.throws(() => validateReviewedOwnedSource(capture(resultConstructor)), { code: "reviewed-ir-build-unsupported" });
});

test("owned reconciliation preserves nested annotations and compiled provenance", () => {
	const { document, review, compiled, sourceIdentity } = fixture();
	const before = structuredClone({ document, review, compiled, sourceIdentity });
	const actual = reconcileReviewedOwnedSource(review, compiled, sourceIdentity);
	assert.deepEqual(actual.producers, compiled.producers);
	assert.deepEqual(actual.documentation, document.documentation);
	for(const collection of ["declarations", "types"])
		for(const item of actual[collection])
		{
			assert.deepEqual(item.source, compiled[collection].find(value => value.id === item.id).source);
			assert.deepEqual(item.documentation, document[collection].find(value => value.id === item.id).documentation);
		}
	assert.equal(actual.declarations.find(item => item.name === "echoRecord").parameters[0].name, "bundle");
	assert.deepEqual(actual.types.find(item => item.name === "Choice").cases, document.types.find(item => item.name === "Choice").cases);
	assert.equal(actual.types.find(item => item.kind === "callback").callable.parameters[0].name, "incoming");
	assert.deepEqual(actual.errors, document.errors);
	assert.deepEqual({ document, review, compiled, sourceIdentity }, before);
});

test("a reviewed public name replaces the Lean binder in the host signature", () => {
	const { review, compiled, sourceIdentity } = fixture();
	const key = "lean-lang.org/parameter-names";
	const fn = compiled.declarations.find(item => item.name === "echoRecord");
	fn.source.extensions[key] = ["input"];
	const actual = reconcileReviewedOwnedSource(review, compiled, sourceIdentity);
	assert.deepEqual(actual.declarations.find(item => item.name === "echoRecord").source.extensions[key], ["bundle"]);
	assert.deepEqual(fn.source.extensions[key], ["input"]);
});

test("owned review preserves exact direct proof erasure without adding a payload field", () => {
	const { document, compiled, sourceIdentity } = fixture();
	const declaration = document.declarations[0];
	const proof = { sourceIndex: declaration.parameters.length, name: "_proof"
		, proposition: "True", witness: "True.intro" };
	declaration.source.extensions["lean-lang.org/erased-proofs"]
		= { parameters: [proof] };
	compiled.declarations[0].source.extensions["lean-lang.org/erased-proofs"]
		= { parameters: [structuredClone(proof)] };
	const review = capture(document);
	sourceIdentity.reviewedBindingIr = review;
	assert.deepEqual(reconcileReviewedOwnedSource(review, compiled, sourceIdentity)
		.declarations[0].parameters, compiled.declarations[0].parameters);
	const changed = structuredClone(document);
	changed.declarations[0].source.extensions["lean-lang.org/erased-proofs"]
		.parameters[0].proposition = "False";
	assert.throws(() => reconcileReviewedOwnedSource(
		capture(changed), compiled, { ...sourceIdentity, reviewedBindingIr: capture(changed) }
	), { code: "reviewed-ir-source-mismatch" });
});

for(const [label, mutate] of Object.entries({
	"record field order": ir => { ir.types.find(item => item.name === "Bundle").fields.reverse(); }
	, "variant branch order": ir => { ir.types.find(item => item.name === "Choice").cases.reverse(); }
	, "nominal field name": ir => { ir.types.find(item => item.name === "Bundle").fields[0].name = "other"; }
	, "nominal ownership policy": ir => { ir.types.find(item => item.name === "Bundle").aggregate.fallback = "none"; }
	, "resource disposal fallback": ir => { ir.types.find(item => item.name === "Ticket").resource.fallback = "none"; }
	, "resource cycles policy": ir => { ir.types.find(item => item.name === "Ticket").resource.cycles = "no-back-edges"; }
	, "alias target": ir => { ir.types.find(item => item.name === "BundleAlias").target = { kind: "named", id: "lean:Owned.Tree" }; }
	, "host export name": ir => { ir.declarations[0].name = "renamed"; }
	, "primitive width": ir => { ir.declarations[0].parameters[0].type.name = "uint64"; }
})) test(`owned review rejects ${label} drift without discarding it`, () => {
	const { document, compiled, sourceIdentity } = fixture(); mutate(document);
	const review = capture(document); sourceIdentity.reviewedBindingIr = review;
	assert.throws(() => reconcileReviewedOwnedSource(review, compiled, sourceIdentity), { code: "reviewed-ir-source-mismatch" });
});

for(const [label, mutate] of Object.entries({
	"claimed theorem": ir => { ir.declarations[0].source.extensions["lean-lang.org/theorem-references"] = ["Forged.proof"]; }
	, "claimed layout": ir => { ir.types[0].source.extensions["example.org/layout"] = { tag: 17 }; }
	, "producer evidence": ir => { ir.producers[0].extensions["example.org/compiler"] = true; }
	, "optional parameter": ir => { ir.declarations[0].parameters[0].optional = true; ir.declarations[0].parameters[0].default = { kind: "integer", value: "1" }; }
	, "host callback parameter transfer": ir => { ir.types.find(item => item.kind === "callback").callable.parameters[0].ownership = "transfer"; }
	, "promise": ir => { ir.declarations[0].resultMode = "promise"; ir.declarations[0].effects.push("async"); }
	, "silenced callback failure": ir => { ir.types.find(item => item.kind === "callback").callable.failure = { mode: "none", errors: [], unexpected: "poison-runtime" }; }
})) test(`owned review rejects unsupported ${label} before compilation`, () => {
	const document = annotated(); mutate(document);
	assert.throws(() => validateReviewedOwnedSource(capture(document)));
});

test("owned review binds raw bytes, inventory, module authorization and exact selection", async t => {
	const { document, review, compiled, sourceIdentity } = fixture();
	const input = { path: review.path, bytes: Buffer.byteLength(review.source), sha256: review.sourceSha256 };
	verifyReviewedOwnedSourceInputs(sourceIdentity, [input]);
	for(const mutate of [
		value => { value.source += " "; }
		, value => { value.semanticSha256 = "a".repeat(64); }
		, value => { value.path = "../api.binding-ir.json"; }
		, value => { value.claimedVerified = true; }
	]) {
		const changed = structuredClone(review); mutate(changed);
		assert.throws(() => validateReviewedOwnedSource(changed), { code: "reviewed-ir-source-mismatch" });
	}
	for(const inputs of [[], [input, input], [{ ...input, bytes: input.bytes + 1 }], [{ ...input, sha256: "a".repeat(64) }]])
		assert.throws(() => verifyReviewedOwnedSourceInputs(sourceIdentity, inputs), { code: "reviewed-ir-source-mismatch" });
	assert.throws(() => verifyReviewedOwnedSourceInputs({}, [input]), { code: "reviewed-ir-source-mismatch" });
	for(const mutate of [
		value => { value.request.exportModules = ["Other"]; }
		, value => { value.request.resources = []; }
		, value => { value.request.exports.pop(); }
		, value => { value.request.arities = []; }
		, value => { value.request.ownedAggregates.fallback = "none"; }
		, value => { value.request.contracts = {}; }
		, value => { value.request.specializations = []; }
		, value => { value.exportConfigurationSha256 = "a".repeat(64); }
		, value => { value.reviewedBindingIr.source += " "; }
	]) {
		const changed = structuredClone(sourceIdentity); mutate(changed);
		assert.throws(() => reconcileReviewedOwnedSource(review, compiled, changed), { code: "reviewed-ir-source-mismatch" });
	}
	const directory = await mkdtemp(join(tmpdir(), "lean-bridge-owned-review-capture-"));
	t.after(() => rm(directory, { recursive: true, force: true }));
	await saveLakeFile(directory, review.path, review.source);
	const inventory = { inputs: [input], configurationRecord: { configuration: { schemaVersion: 1, modules: ["Owned"] } } };
	assert.deepEqual(await readReviewedOwnedSource(directory, inventory), review);
	await assert.rejects(() => readReviewedOwnedSource(directory, { ...inventory, inputs: [input, input] }), { code: "reviewed-ir-build-unsupported" });
	await assert.rejects(() => readReviewedOwnedSource(directory, inventory, AbortSignal.abort()), { name: "AbortError" });
	for(const field of ["exports", "resources", "arities", "contracts", "ownedAggregates"])
	{
		const configuration = { ...inventory.configurationRecord.configuration, [field]: field === "ownedAggregates" ? document.aggregatePolicy
			: ["exports", "resources"].includes(field) ? ["Owned.Ticket"] : {} };
		await assert.rejects(() => readReviewedOwnedSource(directory, { ...inventory, configurationRecord: { configuration } }), { code: "export-configuration-reviewed-ir" });
	}
	await saveLakeFile(directory, review.path, review.source + " ");
	await assert.rejects(() => readReviewedOwnedSource(directory, inventory), { code: "reviewed-ir-source-mismatch" });
});

test("fresh Lean verifies independently reviewed ownership before public C execution", {
	skip: process.env.LEAN_BRIDGE_OWNED_NATIVE_TEST !== "1", timeout: 600000
}, async t => {
	const review = annotated(), compiled = await compileOwnedAggregateFixture(t, { reviewedIr: review });
	const generated = generateOwnedCPackage({ metadata: compiled.metadata, sourceIdentity: compiled.sourceIdentity, component: review.component });
	assert.equal(generated.layout.model.bindingIr.documentation.summary, review.documentation.summary);
	assert.ok(generated.layout.model.bindingIr.declarations.find(item => item.name === "bundle")
		.source.extensions["lean-lang.org/theorem-references"].includes("Owned.primary_bundle"));
	assert.notDeepEqual(generated.layout.model.bindingIr.producers, review.producers);
	assert.notEqual(generated.layout.model.bindingIrSha256, compiled.sourceIdentity.reviewedBindingIr.semanticSha256);
	for(const type of review.types.filter(item => item.callable))
		assert.deepEqual(generated.layout.model.bindingIr.types.find(item => item.id === type.id).callable.parameters.map(item => item.name)
			, type.callable.parameters.map(item => item.name));
	const instrumentation = `#include <stddef.h>
extern void *owned_test_allocate(size_t);
extern void owned_test_free(void *);
#define LB_OWNED_ALLOC owned_test_allocate
#define LB_OWNED_FREE owned_test_free
`;
	for(const [path, source] of Object.entries(generated.files))
		await saveLakeFile(compiled.directory, path.startsWith("src/") ? "public-api.c" : path.split("/").at(-1), path.startsWith("src/")
			? instrumentation + source + `
size_t owned_test_identities(void) {
  lean_bridge_native_snapshot snapshot; lean_bridge_native_snapshot_read(&snapshot);
  return snapshot.live_identities;
}
void owned_test_retire(void) { lean_bridge_native_runtime_retire(); }
` : source);
	const source = await readFile("tests/fixtures/structured-types/owned-public-values.c", "utf8");
	const run = await compiled.compile("reviewed-public-values", source, false, ["public-api.c", "-lgmp"]);
	const result = await run(); assert.equal(result.stderr, "");
	const checks = JSON.parse(result.stdout);
	assert.ok(checks.checks >= 2000); assert.ok(checks.failures >= 40);
	assert.equal(checks.live, 0); assert.equal(checks.identities, 0);
	const sanitized = await compiled.compile("reviewed-public-values-sanitized", source, true, ["public-api.c", "-lgmp"]);
	const environment = { LSAN_OPTIONS: "exitcode=0" };
	const cold = await sanitized([], { ...environment, LEAN_BRIDGE_OWNED_COLD_ONLY: "1" });
	const exercised = await sanitized([], environment);
	const normalize = value => value.replace(/==\d+==/gu, "==PID==").replace(/0x[0-9a-f]+/gu, "ADDRESS");
	assert.deepEqual(JSON.parse(exercised.stdout), checks);
	assert.equal(normalize(exercised.stderr), normalize(cold.stderr));
	assert.doesNotMatch(exercised.stderr, /ERROR: AddressSanitizer|runtime error:/u);
	const stale = structuredClone(compiled.sourceIdentity); stale.reviewedBindingIr.source += " ";
	assert.throws(() => generateOwnedAggregateCarriers({ metadata: compiled.metadata, sourceIdentity: stale, component: review.component }), { code: "invalid-native-elaboration" });
	// Run the real extractor again with the changed review's own request identity.
	// This must reject shape drift, rather than an obsolete invocation digest.
	const changed = annotated(); changed.types.find(item => item.name === "Choice").cases.reverse();
	const changedInput = await compiled.extractReviewed(changed);
	assert.throws(() => generateOwnedAggregateCarriers(changedInput), { code: "reviewed-ir-source-mismatch" });
	await saveLakeFile(resolve("build/owned-aggregate-native"), "reviewed-shape-negative-inputs.json", canonicalJson(changedInput));
	const report = { checks
		, bindingIrSha256: generated.layout.model.bindingIrSha256
		, reviewedSourceSha256: compiled.sourceIdentity.reviewedBindingIr.sourceSha256
		, reviewedSemanticSha256: compiled.sourceIdentity.reviewedBindingIr.semanticSha256
		, sourceIdentitySha256: compiled.sourceIdentitySha256
		, headerSha256: sha256(generated.publicHeader)
		, adapterSha256: sha256(generated.source), probeSha256: sha256(source)
		, staleReviewRejected: true, orderedShapeDriftRejected: true
		, startupLeakBaseline: normalize(cold.stderr).replaceAll(compiled.directory, "<probe>") };
	await saveLakeFile(resolve("build/owned-aggregate-native"), "reviewed-public-c.json", canonicalJson(report));
	t.diagnostic(JSON.stringify(report));
});

/**
 * Check shared lowering using synthetic reports, without claiming execution.
 *
 * @file
 */
import assert from "node:assert/strict";
import test from "node:test";
import { nativeMetadataFixture } from "./helpers/native-metadata.mjs";
import { createMetadataRequest } from "../src/analyze/elaborated-metadata.mjs";
import {
	createElaboratedSemanticModel, createOwnedElaboratedSemanticModel, elaboratedComponent, sourceApiIdentity
} from "../src/analyze/semantic-model.mjs";
import { createNativeModel } from "../src/build/native-model.mjs";
import { cpanModuleName, perlModelView, projectPerlNames } from "../src/backends/perl/naming.mjs";
import { assertPerlReceiptModule } from "./helpers/perl-module-identity.mjs";

const component = elaboratedComponent({ name: "Sample", version: "1.0.0" });
const native = () => ({ ...nativeMetadataFixture(), component, moduleName: "LeanBridge::Sample" });
const lower = input => createElaboratedSemanticModel({ metadata: input.metadata
	, request: input.sourceIdentity.request, component
	, elaborationSha256: "9".repeat(64) });
const scalar = () => {
	const input = native();
	const { metadata: context, ...selection } = input.sourceIdentity.request;
	delete selection.profile; delete selection.resources; delete selection.arities;
	input.sourceIdentity.request = createMetadataRequest(selection, {
		toolchain: context.toolchain, modules: context.modules
		, leanCompilerSha256: input.sourceIdentity.leanCompilerSha256
		, extractorSha256: input.sourceIdentity.extractorSha256
	});
	input.metadata.profile = "component-scalars-v1";
	input.metadata.producer.invocationIdentitySha256 = input.sourceIdentity.request.metadata.invocationIdentitySha256;
	for(const declaration of input.metadata.modules[0].declarations)
	{
		const { projection } = declaration;
		projection.bindingShape = "pure-function";
		const copy = type => ({ kind: type.kind, name: type.name });
		projection.parameters = projection.parameters.map(p => ({ ...p, type: copy(p.type) }));
		projection.result = copy(projection.result);
	}
	return input;
};

test("native and scalar compiler profiles lower to the same source API", () => {
	const n = createNativeModel(native()), s = lower(scalar());
	assert.equal(n.schemaVersion, 2);
	assert.notEqual(n.bindingIrSha256, s.semanticSha256, "Compiler evidence remains profile-specific");
	assert.deepEqual(sourceApiIdentity(n.bindingIr), sourceApiIdentity(s.document));
	assert.equal(n.bindingIr.component.id, "sample@1.0.0");
	assert.deepEqual(n.bindingIr.errors, [], "Pure APIs do not acquire callback errors");
});

test("the shared native model is language-neutral and CPAN adds Perl names in its own view", () => {
	const { moduleName, ...neutralInput } = native();
	const shared = createNativeModel(neutralInput);
	assert.equal(shared.moduleName, undefined, "no Perl namespace in the model other targets package from");
	assert.ok(shared.exports.every(item => item.publicName === undefined), "no Perl export names either");
	const before = JSON.stringify(shared);
	const view = perlModelView(shared, moduleName);
	assert.equal(JSON.stringify(shared), before, "the view leaves the shared model untouched");
	assert.equal(view.moduleName, moduleName);
	assert.deepEqual(view.exports, projectPerlNames(moduleName, shared.exports));
	// The view of a neutral model equals the model CPAN builds used to carry, so generated Perl is unchanged.
	assert.deepEqual(view, createNativeModel(native()));
	// Models written before the change carry their names already; they are used as they are.
	const legacy = createNativeModel(native());
	assert.equal(perlModelView(legacy, moduleName), legacy);
	assert.equal(perlModelView(legacy, undefined), legacy);
	assert.throws(() => perlModelView(legacy, "LeanBridge::Other"), /different Perl module/u);
	assert.throws(() => perlModelView(shared, undefined), /needs a module name/u);
	assert.equal(cpanModuleName(undefined, { name: "onboarding-small" }), "LeanBridge::OnboardingSmall");
	assert.equal(cpanModuleName({ module: "LeanBridge::Chosen" }, { name: "onboarding-small" }), "LeanBridge::Chosen");
});

test("CPAN receipts identify the selected component independently of native model layout", () => {
	const { moduleName, ...neutral } = native();
	const component = { target: "cpan", role: "component", name: moduleName.replaceAll("::", "-") };
	const shared = createNativeModel(neutral), legacy = createNativeModel(native());
	for(const model of [shared, legacy])
	{
		const check = (...packages) => assertPerlReceiptModule({ packages }, model, moduleName);
		check(component);
		assert.throws(() => check({ ...component, name: "LeanBridge-Other" }));
		assert.throws(() => check({ ...component, role: "runtime" }));
		assert.throws(() => check({ ...component, target: "cargo" }));
		assert.throws(() => check(component, component));
	}
	assert.throws(() => assertPerlReceiptModule({ packages: [component] }, { ...legacy, moduleName: "LeanBridge::Wrong" }, moduleName));
});

test("Perl names and module choices cannot change source semantics", () => {
	const input = native(), other = { ...input, moduleName: "LeanBridge::Different" };
	assert.deepEqual(createNativeModel(input).bindingIr, createNativeModel(other).bindingIr);
	const declarations = [{ name: "Example.incrementWord" }];
	assert.equal(projectPerlNames(input.moduleName, declarations)[0].publicName, "increment_word");
	assert.equal(declarations[0].name, "Example.incrementWord");
	assert.equal(declarations[0].publicName, undefined);
	assert.throws(() => projectPerlNames(input.moduleName, [...declarations, { name: "Other.increment_word" }]), /collision/);
	assert.throws(() => projectPerlNames("LeanBridge::Runtime", declarations), /reserved/);
});

test("API comparison excludes locations and producer identities but binds declarations and contracts", () => {
	const original = lower(scalar()).document, expected = sourceApiIdentity(original).sha256;
	const relocated = structuredClone(original);
	relocated.producers[0].extensions["lean-lang.org/elaboration-sha256"] = "f".repeat(64);
	relocated.declarations[0].source.extensions["lean-lang.org/source-position"].path = "root/Sample.lean";
	assert.equal(sourceApiIdentity(relocated).sha256, expected);
	for(const change of [
		ir => { ir.declarations[0].name = "other"; }
		, ir => { ir.declarations[0].parameters[0].type.name = "uint64"; }
		, ir => { ir.declarations[0].source.extensions["lean-lang.org/theorem-references"] = []; }
		, ir => { ir.declarations[0].source.extensions["lean-lang.org/export-contract"] = { effects: [] }; }
	]) {
		const changed = structuredClone(original); change(changed);
		assert.notEqual(sourceApiIdentity(changed).sha256, expected);
	}
});

test("shared lowering rejects stale reports, forged ABI types and invalid selections", () => {
	const input = native();
	for(const change of [
		value => { value.metadata.producer.invocationIdentitySha256 = "0".repeat(64); }
		, value => { value.metadata.modules[0].declarations[0].projection.result.abi.cType = "void *"; }
		, value => { value.metadata.modules[0].declarations[0].selected = false; }
	]) {
		const changed = structuredClone(input); change(changed);
		assert.throws(() => lower(changed));
	}
	const options = { metadata: input.metadata
		, request: input.sourceIdentity.request
		, component, elaborationSha256: "9".repeat(64) };
	assert.throws(() => createElaboratedSemanticModel({ ...options, include: ["Other.missing"] }), /admitted/);
	assert.throws(() => createElaboratedSemanticModel({ ...options, include: ["Sample.increment", "Sample.increment"] }), /admitted/);
	const empty = createElaboratedSemanticModel({ ...options, include: [] });
	assert.deepEqual(empty.document.declarations, []);
	assert.equal(empty.semanticSha256, null);
	assert.throws(() => sourceApiIdentity(empty.document), /non-empty/);
});

test("a bare produced checked record stays bare in copied builds and explicit in owned builds", () => {
	const heap = { cType: "lean_object*", box: "lean_box", unbox: "lean_unbox", heap: true };
	const policy = { ownership: "lease", disposal: "required", fallback: "queued-finalizer", cycles: "reject" };
	const ticket = { kind: "resource", name: "Sample.Ticket", lean: "Sample.Ticket", module: "Sample", abi: heap };
	const result = (input, owned) => {
		const projection = input.metadata.modules[0].declarations[0].projection;
		const claim = { kind: "record", name: "Sample.Claim", lean: "Sample.Claim"
			, constructor: "Sample.Claim.mk", abi: heap
			, fields: [...owned ? [{ name: "holder", projection: "Sample.Claim.holder", type: ticket }] : []
				, { name: "value", projection: "Sample.Claim.value", type: projection.result }]
			, erased: ["bounded"] };
		const root = { kind: "reference", name: claim.name, lean: claim.lean, abi: heap };
		projection.result = owned ? { kind: "owned-graph", root, types: [claim], policy, abi: heap }
			: { kind: "graph", root, types: [claim], abi: heap };
		return claim.fields.map(field => ({ name: field.name, refinement: null }));
	};
	// A copied build keeps a top-level produced record bare: Lean already holds its proof and
	// the copied reviewed contracts pin that decision.
	const copied = native();
	result(copied, false);
	const plain = lower(copied).document.declarations[0];
	assert.equal(Object.hasOwn(plain.source.extensions, "lean-lang.org/refinements"), false);
	// An owned build names the same occurrence explicitly so its carrier erases the record.
	const owned = native();
	const { metadata: context, ...selection } = owned.sourceIdentity.request;
	owned.sourceIdentity.request = createMetadataRequest({ ...selection
		, resources: ["Sample.Ticket"], ownedAggregates: policy }, context);
	owned.metadata.producer.invocationIdentitySha256 = owned.sourceIdentity.request.metadata.invocationIdentitySha256;
	const fields = result(owned, true);
	const explicit = createOwnedElaboratedSemanticModel({ metadata: owned.metadata
		, request: owned.sourceIdentity.request, component
		, elaborationSha256: "9".repeat(64) }).document.declarations[0];
	assert.deepEqual(explicit.source.extensions["lean-lang.org/refinements"], {
		parameters: [null]
		, result: { kind: "checked-record", name: "Sample.Claim", constructor: null, fields }
	});
});

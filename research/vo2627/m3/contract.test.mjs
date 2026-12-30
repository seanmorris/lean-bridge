/**
 * Compiler comparison, discriminator, closure and backward compatibility.
 *
 * @file
 */
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import test from "node:test";
import { canonicalizeBindingIr, canonicalizeJsonValue } from "../../../src/binding-ir/canonical.mjs";
import { validateBindingIr, validateOwnedAggregateBindingIr } from "../../../src/binding-ir/contract.mjs";
import { canonical, digest } from "./common.mjs";
import { authority, encode, parseClosed } from "./contract.mjs";
import { independentReview } from "./review.mjs";
import { sourceSurface } from "./surface.mjs";

const read = path => readFileSync(new URL(path, import.meta.url), "utf8");
const compiler = { bytes: read("../m2/evidence/compiler.json"), inputs: JSON.parse(read("../m2/evidence/inputs.json")) };
const pinned = authority(compiler);
const authored = encode(independentReview());
const declaration = (ir, site) => ir.declarations.find(d => d.id === "lean:" + site);
const checked = ir => ir.definitions.find(d => d.erased.length);
const annotated = expected => e => !!e.path && (!expected || expected.includes(e.code));
const mutate = change => {
	const ir = JSON.parse(authored);
	change(ir);
	return canonical(ir);
};

test("v5 joins neither the existing v3 nor v4 reader, all 24 M1 documents keep their bytes", () => {
	const ir = parseClosed(authored);
	for(const reader of [validateBindingIr, validateOwnedAggregateBindingIr, canonicalizeBindingIr])
		assert.throws(() => reader(ir));
	const root = "../m1/v1/";
	const files = readdirSync(new URL(root, import.meta.url), { recursive: true });
	const counts = { 3: 0, 4: 0 };
	for(const file of files.filter(name => /\.v[34]\.json$/u.test(name)))
	{
		const bytes = read(root + file);
		const legacy = JSON.parse(bytes);
		counts[legacy.schemaVersion]++;
		const rebuilt = legacy.schemaVersion === 3 ? canonicalizeBindingIr(validateBindingIr(legacy))
			: canonicalizeJsonValue(validateOwnedAggregateBindingIr(legacy));
		assert.equal(digest(rebuilt), digest(bytes), file);
		assert.throws(() => parseClosed(bytes), annotated(["schema"]));
	}
	assert.deepEqual(counts, { 3: 20, 4: 4 });
});

test("review and compiler bytes agree, including the actual source signatures", () => {
	assert.equal(digest(authored), digest(pinned.encoded));
	const surface = sourceSurface(pinned.verify(authored));
	const swap = surface.declarations.find(x => x.id === "lean:Cases.swapAliases");
	assert.deepEqual(swap.parameters.map(p => p.type.arguments.map(a => a.id)),
		[["lean:Probe.A", "lean:Probe.B"], ["lean:Probe.B", "lean:Probe.A"]]);
	const child = surface.types.find(t => t.name === "NatChild");
	assert.equal(child.fields.find(f => f.name === "toParent").type.id, "lean:Probe.NatParent");
	const twice = surface.declarations.find(d => d.id === "lean:Cases.twice");
	const selection = twice.source.extensions["lean-lang.org/refinements"].parameters;
	assert.deepEqual(selection.map(p => p.constructor), ["Probe.accept", "Probe.accept"]);
	const record = surface.types.find(t => t.name === "CheckedNat");
	assert.deepEqual(record.fields.map(f => f.name), ["item", "count"]);
	assert.deepEqual(record.source.extensions["lean-lang.org/erased-proofs"].fields, ["positive"]);
	assert.deepEqual(surface.capabilities, []);
});

test("syntax, discriminator, closed references and exact canonical representation", () => {
	for(const change of [
		ir => { ir.schemaVersion = 3; }
		, ir => { ir.kind = "closed"; }
		, ir => { ir.ownership = "owned"; }
		, ir => { ir.capabilities = ["dictionary"]; }
		, ir => { ir.bindings.version = 2; }
		, ir => { ir.live = false; }
		, ir => { ir.parents[0].owner.kind = "binding"; }
		, ir => { ir.bindings.references[0].binding = { kind: "application", id: "0".repeat(64) }; }
		, ir => { delete ir.definitions[0].erased; }
		, ir => { ir.declarations[0].result.type = "lean:Probe.A"; }
	])
		assert.throws(() => parseClosed(mutate(change)), annotated(["schema"]));
	assert.throws(() => parseClosed(authored + "\n"), annotated(["canonical"]));
	assert.throws(() => parseClosed('{"kind":"lean-closed-copy",' + authored.slice(1)), annotated(["canonical"]));
	assert.throws(() => parseClosed(mutate(ir => ir.definitions.reverse())), annotated(["order"]));
	assert.throws(() => parseClosed(mutate(ir => ir.definitions.shift())), annotated());
	assert.throws(() => parseClosed(mutate(ir => { ir.definitions[0].key.origin.module = "Other"; })), annotated(["key"]));
	assert.throws(() => parseClosed("[".repeat(129)), annotated(["depth"]));
	assert.throws(() => parseClosed(" ".repeat((4 << 20) + 1)), annotated(["byte-limit"]));
	assert.throws(() => parseClosed("{"), annotated(["syntax"]));
});

test("no structurally valid change to review metadata can authorize itself", () => {
	const twice = ir => declaration(ir, "Cases.twice").parameters;
	for(const change of [
		ir => { ir.declarations[0].source.module = "Other"; }
		, ir => { ir.parents[0].alias = "Probe.B"; }
		, ir => { ir.parents[0].type = ir.parents[0].owner; }
		, ir => ir.parents.pop()
		, ir => { twice(ir)[1].constructor = null; }
		, ir => { twice(ir)[0].constructor = "Cases.fake"; }
		, ir => { twice(ir)[1].site = twice(ir)[0].site; }
		, ir => { declaration(ir, "Probe.tree").result.constructor = "Probe.accept"; }
		, ir => { checked(ir).erased[0].predicate = "True"; }
		, ir => checked(ir).erased.pop()
		, ir => { checked(ir).constructors[0] = "Probe.forged"; }
		, ir => { checked(ir).edges[0].projection = "Probe.wrong"; }
		, ir => declaration(ir, "Cases.swapAliases").result.arguments.reverse()
		, ir => { declaration(ir, "Probe.first").result.alias = "Probe.B"; }
		, ir => { ir.bindings.types[0].name = "Fabrication"; }
		, ir => { ir.bindings.functions[0].signature = "a".repeat(64); }
		, ir => { ir.bindings.references[0].type = ir.parents[0].owner; }
		, ir => { ir.bindings.references.find(u => u.backTo).backTo = "Probe.forged"; }
		, ir => ir.bindings.references.pop()
	]){
		const bytes = mutate(change);
		parseClosed(bytes);
		assert.throws(() => pinned.verify(bytes), annotated(["drift", "missing", "extra"]));
	}
	const changed = independentReview();
	declaration(changed, "Cases.twice").parameters[1].constructor = null;
	assert.throws(() => pinned.verify(encode(changed)), annotated(["drift"]));
	const altered = { ...compiler, bytes: compiler.bytes + " " };
	assert.throws(() => authority(altered), annotated(["compiler"]));
	assert.throws(() => authority({ ...altered, inputs: { ...compiler.inputs, facts: digest(altered.bytes) } }), annotated(["drift"]));
	const subset = authority(compiler, { exports: ["Probe.first"] });
	assert.throws(() => subset.verify(authored), annotated());
	assert.equal(parseClosed(subset.encoded).definitions.length, 2);
});

test("all previously accepted native and component signatures retain their public IDs and selections", () => {
	const current = sourceSurface(pinned.verify(authored));
	const signature = item => {
		const copy = structuredClone(item);
		delete copy.documentation;
		const { declaration, extensions } = copy.source;
		copy.source = {
			declaration
			, refined: extensions["lean-lang.org/refinements"]
			, erased: extensions["lean-lang.org/erased-proofs"]
		};
		return copy;
	};
	for(const profile of ["native-library-v1", "component-scalars-v1"])
		for(const route of ["ordinary", "reviewed"])
		{
			const previous = JSON.parse(read("../m1/v1/corpus/" + profile + "-" + route + ".v3.json"));
			assert.equal(previous.declarations.length, route === "ordinary" ? 9 : 6);
			for(const group of ["types", "declarations"])
				for(const item of previous[group])
				{
					const retained = current[group].find(d => d.id === item.id);
					assert.deepEqual(signature(retained), signature(item), profile + " " + route + " " + item.id);
				}
		}
});

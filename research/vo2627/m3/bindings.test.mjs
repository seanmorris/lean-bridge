/**
 * Offline route, spelling and stability checks.
 *
 * @file
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { bindingMap, defaultName } from "./bindings.mjs";
import { canonical, digest } from "./common.mjs";
import { ordinaryModel } from "./ordinary.mjs";
import { independentReview } from "./review.mjs";

const read = path => readFileSync(new URL(path, import.meta.url), "utf8");
const facts = JSON.parse(read("../m2/evidence/compiler.json"));
const ordinary = ordinaryModel(facts);
const reviewed = independentReview();
const defaults = bindingMap(reviewed);
const echo = JSON.parse(read("echoBox.json"));
const seek = name => defaults.references.find(r => r.site === name);
const code = expected => error => error.code === expected && !!error.path;

test("independent definitions, constructor decisions, argument spellings and parent choices agree", () => {
	assert.deepEqual(ordinary, reviewed);
	assert.deepEqual(bindingMap(ordinary), defaults);
	assert.equal(ordinary.definitions.length, 43);
	assert.equal(defaults.types.length, 27);
	assert.equal(defaults.functions.length, 26);
	assert.equal(defaults.references.length, 468);
	assert.equal(new Set(defaults.references.map(r => r.site)).size, 468);
	const used = new Set(defaults.references.map(r => r.type.id));
	assert.deepEqual(used, new Set(ordinary.definitions.map(d => d.id)));
});

test("public aliases share a key without replacing each other or an unnamed use", () => {
	const positions = ["Probe.first", "Probe.second", "Probe.bare"].map(name => seek(name + ".result"));
	assert.equal(new Set(positions.map(p => p.type.id)).size, 1);
	assert.deepEqual(positions.map(p => p.binding.id), ["lean:Probe.A", "lean:Probe.B", "lean:Closed.T" + positions[0].type.id]);
	const nested = key => [0, 1].map(i => seek("Cases.swapAliases." + key + ".payload[" + i + "]").binding.id);
	assert.deepEqual(nested("parameters[0]"), ["lean:Probe.A", "lean:Probe.B"]);
	for(const key of ["parameters[1]", "result"]) assert.deepEqual(nested(key), ["lean:Probe.B", "lean:Probe.A"]);
	assert.deepEqual(ordinary.parents.map(p => p.alias), ["Probe.NatParent"]);
	assert.equal(seek("Probe.inherited.result.Probe.Child.mk.toParent").binding.id, "lean:Probe.NatParent");
	assert.ok(defaults.references.some(u => u.backTo));
	for(const u of defaults.references.filter(r => r.backTo))
	{
		const original = seek(u.backTo);
		assert.ok(u.site.startsWith(u.backTo + "."));
		assert.deepEqual(u.type, original.type);
		assert.deepEqual(u.binding, original.binding);
	}
});

test("ordering, equivalent aliases and public renames cannot change a key", () => {
	const reverse = structuredClone(ordinary);
	reverse.declarations.reverse();
	reverse.definitions.reverse();
	assert.deepEqual(bindingMap(reverse), defaults);
	const alias = structuredClone(ordinary.declarations.find(d => d.id === "lean:Probe.first"));
	alias.id = "lean:Probe.extra";
	alias.source.declaration = "Probe.extra";
	for(const u of [...alias.parameters, alias.result])
	{
		u.alias = "Probe.Additional";
		u.site = u.site.replace("Probe.first", "Probe.extra");
	}
	reverse.declarations.push(alias);
	const extended = bindingMap(reverse);
	assert.deepEqual(extended.types.filter(t => t.source !== "Probe.Additional"), defaults.types);
	assert.deepEqual(extended.references.filter(r => !r.site.startsWith("Probe.extra.")), defaults.references);
	const b = defaults.types.find(t => t.name.startsWith("BoxNatX"));
	assert.equal(b.name, "BoxNatX147a015d954d");
	const key = ordinary.definitions.find(d => d.id === b.type.id).key;
	assert.equal(defaultName(key), b.name);
	assert.notEqual(defaultName({ ...key, origin: { ...key.origin, module: "Other" } }), b.name);
	const changed = bindingMap(ordinary, [...echo, { id: b.id, expected: b.type.id, name: "MyBox" }]);
	const expected = structuredClone(defaults);
	expected.types.find(t => t.id === b.id).name = "MyBox";
	expected.functions.find(d => d.id === echo[0].id).name = "echoBox";
	assert.deepEqual(changed, expected);
	assert.deepEqual(ordinary, reviewed);
});

test("explicit selections must match digest, public ID, allowed role and portable grammar", () => {
	const o = echo[0];
	for(const [options, expected] of [
		[[{ ...o, expected: "forged" }], "stale-override"]
		, [[{ ...o, id: "lean:Missing" }], "unused-override"]
		, [[{ ...o, id: "lean:Probe.B" }], "pinned-name"]
		, [[{ ...o, name: "bad/name" }], "override"]
		, [[{ ...o, name: "A".repeat(64) }], "override"]
		, [[{ ...o, extra: true }], "override"]
		, [[o, o], "duplicate-override"]
		, [[{ ...o, name: "tree" }], "public-conflict"]
	])
		assert.throws(() => bindingMap(ordinary, options), code(expected));
	assert.throws(() => bindingMap(ordinary, [{ ...o, name: "tree" }]), e => !!e.otherPath && e.otherPath !== e.path);
});

test("reject ambiguous inherited parents, missing constructor and nested checked inputs before naming", () => {
	assert.throws(() => ordinaryModel(facts, ["Probe.ambiguous"]), e => e.code === "ambiguous-parent"
		&& e.path.endsWith("toBox") && e.otherPath === "Probe.A, Probe.B");
	for(const name of ["Cases.hiddenChecked", "Probe.nestedChecked"])
		assert.throws(() => ordinaryModel(facts, [name]), code("nested-checked"));
	assert.throws(() => ordinaryModel(facts, ["Probe.unchecked"]), code("constructor"));
	assert.throws(() => ordinaryModel(facts, ["Made.up"]), code("unknown-export"));
	for(const list of [[], ["Probe.tree", "Probe.tree"]])
		assert.throws(() => ordinaryModel(facts, list), code("exports"));
	const inherited = ordinaryModel(facts, ["Probe.inherited"]);
	assert.equal(inherited.parents.length, 1);
	assert.throws(() => bindingMap({ ...inherited, parents: [] }), code("parent"));
});

test("archived document can be rebuilt from either input without a checkout", () => {
	const bytes = read("evidence/api.binding-ir.v5.json");
	for(const model of [ordinary, reviewed])
	{
		const ir = { schemaVersion: 5, kind: "lean-closed-copy", ownership: "copy", capabilities: [], ...model, bindings: bindingMap(model) };
		assert.equal(digest(canonical(ir)), digest(bytes));
	}
});

/**
 * Independently stated review for the corpus. The only inputs here are
 * the source declarations and the public encoding rules. No compiler
 * observations, reflected definitions or generated signatures are read.
 *
 * @file
 */
import { canonical, digest, orderModel, ref } from "./common.mjs";

const origins = {
	Probe: ["vo2662-probe", "Corpus"]
	, Cases: ["vo2627-controls", "Cases"]
	, LeanBridge: ["lean-bridge-dictionaries", "Portable"]
};

const origin = (declaration, core = "Init.Prelude") => {
	const [pkg, module] = origins[declaration.split(".")[0]] ?? ["lean-4.37.1", core];
	return { declaration, module, package: pkg };
};

const tuple = (name, args = [], universes = [], mod) => ({
	version: 1
	, origin: origin(name, mod)
	, arity: args.length
	, arguments: args
	, universes
});

const keyId = key => digest(canonical(key));
const target = key => ref(keyId(key));
const arg = key => ({ kind: "type", key });
const literal = n => ({ kind: "nat", value: String(n) });
const nat = tuple("Nat"), string = tuple("String");
const app = (name, ...args) => tuple(name, args.map(arg));
const option = key => tuple("Option", [arg(key)], [0]);
const array = key => tuple("Array", [arg(key)], [0]);
const pair = (left, right) => tuple("Prod", [arg(left), arg(right)], [0, 0]);
const box = key => app("Probe.Box", key);
const chain = key => app("Probe.Chain", key);
const entries = key => app("LeanBridge.Dictionary.Entries", key);
const width = n => tuple("Cases.Width", [literal(n), arg(nat)]);
const tree = tuple("Probe.Tree"), nested = tuple("Probe.Nested.Tree");
const outline = tuple("Probe.Outline"), children = app("Probe.Children", outline);
const left = app("Probe.Left", nat), right = app("Probe.Right", nat);
const even = tuple("Probe.Even"), odd = tuple("Probe.Odd");
const parent = app("Probe.Parent", nat), child = app("Probe.Child", nat);
const checked = app("Probe.Checked", nat), tag = app("Probe.Phantom", tree);
const standard = ["LinearOrderPackage.toLinearPreorderPackage", "LinearPreorderPackage.toPreorderPackage", "PreorderPackage.toBEq"]
	.reduce((term, name) => tuple("Std." + name, [string, term], [0], "Init.Data.Order.PackageFactories")
		, tuple("String.instLinearOrderPackage", [], [], "Init.Data.String.Compare"));
const eqBox = tuple("Cases.EqBox", [arg(string), { kind: "instance", term: standard }]);

/**
 * Construct the author's expected tables with independently selected
 * constructors, field order, projections and aliases at each position.
 */
export function independentReview()
{
	const table = new Map(), declarations = [], parents = [];
	const link = (kind, label, key, projection = null) => ({ kind, label, to: target(key), projection });
	const add = (key, constructors = [], fields = [], erased = []) => {
		const id = keyId(key);
		if(table.has(id)) return;
		const edges = [];
		const definition = { id, key, constructors, erased, edges };
		table.set(id, definition);
		const name = key.origin.declaration;
		for(const [i, a] of key.arguments.entries())
		{
			if(a.kind !== "type") continue;
			edges.push(link("provenance", "arguments[" + i + "]", a.key));
			if(["Option", "Prod", "Array"].includes(name))
				edges.push(link("storage", "payload[" + i + "]", a.key));
		}
		edges.sort((a, b) => Number(a.kind === "storage") - Number(b.kind === "storage"));
		edges.push(...fields);
	};
	const builtin = key => {
		if(key.origin.package !== "lean-4.37.1") return;
		add(key);
		for(const a of key.arguments) builtin(a.key);
	};
	const record = (key, members, proofs = []) => {
		const name = key.origin.declaration;
		const ctor = name + ".mk";
		const fields = members.map(([field, type, relation]) => {
			builtin(type);
			return link(relation ?? "storage", ctor + "." + field, type, name + "." + field);
		});
		add(key, [ctor], fields, proofs);
	};
	const variant = (key, cases) => {
		const name = key.origin.declaration;
		const ctors = cases.map(([ctor]) => name + "." + ctor);
		add(key, ctors, cases.map(([, field, type], i) => {
			builtin(type);
			return link("storage", ctors[i] + "." + field, type);
		}));
	};
	for(const t of [nat, string])
		record(chain(t), [["item", t], ["tail", option(chain(t))]]);
	variant(tree, [["leaf", "n", nat], ["children", "xs", array(tree)]]);
	variant(nested, [["leaf", "n", nat], ["branch", "children", entries(nested)]]);
	variant(outline, [["tip", "n", nat], ["node", "children", children]]);
	record(children, [["items", array(outline)]]);
	for(const t of [tree, nested]) record(entries(t), [["pairs", array(pair(string, t))]]);
	for(const t of [tree, nat, box(nat)]) record(box(t), [["item", t]]);
	record(tag, [["count", nat]]);
	record(even, [["next", option(odd)]]);
	record(odd, [["next", option(even)]]);
	record(left, [["value", nat], ["next", option(right)]]);
	record(right, [["next", option(left)]]);
	record(parent, [["payload", nat]]);
	record(child, [["toParent", parent, "parent"], ["next", option(child)]]);
	parents.push({
		site: "Probe.Child.toParent"
		, owner: target(child)
		, type: target(parent)
		, alias: "Probe.NatParent"
	});
	record(checked, [["item", nat], ["count", nat]], [
		{ field: "positive", position: 2, projection: "Probe.Checked.positive", predicate: "0 < count" }
	]);
	for(const n of [3, 4]) record(width(n), [["item", nat]]);
	record(eqBox, [["item", string]]);
	const use = (key, alias = null, names = [], constructor = null) => ({ key, alias, names, constructor });
	const declare = (name, inputs, output) => {
		const position = ({ key, alias, names, constructor }, label) => {
			builtin(key);
			const site = name + "." + label;
			const args = names.map((spelling, i) => ({
				site: site + ".arguments[" + i + "]"
				, alias: spelling
				, type: target(key.arguments[i].key)
			}));
			return { site, type: target(key), alias, arguments: args, constructor };
		};
		declarations.push({
			id: "lean:" + name, source: origin(name)
			, parameters: inputs.map((input, i) => position(input, "parameters[" + i + "]"))
			, result: position(output, "result")
		});
	};
	const identity = (name, type, alias) => declare(name, [use(type, alias)], use(type, alias));
	identity("Probe.natChain", chain(nat), "Probe.NatChain");
	identity("Probe.textChain", chain(string), "Probe.TextChain");
	identity("Probe.directChain", chain(nat));
	identity("Probe.outline", outline);
	identity("Probe.tree", tree);
	identity("Probe.entries", entries(tree), "Probe.TreeEntries");
	identity("Probe.Nested.nested", nested);
	identity("Probe.box", box(tree), "Probe.TreeBox");
	identity("Probe.phantom", tag, "Probe.TreeTag");
	identity("Probe.both", even);
	identity("Probe.left", left, "Probe.LeftNat");
	identity("Probe.right", right, "Probe.RightNat");
	identity("Probe.inherited", child, "Probe.NatChild");
	identity("Probe.first", box(nat), "Probe.A");
	identity("Probe.second", box(nat), "Probe.B");
	identity("Probe.bare", box(nat));
	const a = use(box(nat), "Probe.A");
	const boxes = (...names) => use(pair(box(nat), box(nat)), null, names);
	declare("Probe.repeated", [a, a], boxes("Probe.A", "Probe.A"));
	const required = use(checked, "Probe.CheckedNat", [], "Probe.accept");
	declare("Probe.checked", [required], use(checked, "Probe.CheckedNat"));
	identity("Cases.width3", width(3));
	identity("Cases.width4", width(4));
	identity("Cases.standard", eqBox);
	identity("Cases.nestedBox", box(box(nat)));
	declare("Cases.resultOnly", [use(nat)], use(option(checked), null, ["Probe.CheckedNat"]));
	const forward = pair(nat, string), reverse = pair(string, nat);
	declare("Cases.ordered", [use(forward), use(reverse)], use(pair(forward, reverse)));
	declare("Cases.twice", [required, required], use(pair(checked, checked), null, ["Probe.CheckedNat", "Probe.CheckedNat"]));
	const swapped = boxes("Probe.B", "Probe.A");
	declare("Cases.swapAliases", [boxes("Probe.A", "Probe.B"), swapped], swapped);
	return orderModel({ definitions: [...table.values()], declarations, parents });
}

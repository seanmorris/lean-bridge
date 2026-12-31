/**
 * An independently written binding contract for the nine YamlViews
 * operations. It was written from the Lean declarations in YamlViews.lean
 * and the two L4YAML schema types they mention, and from the ownership rules
 * for reviewed contracts. It imports nothing from the compiler and reads no
 * compiler output.
 *
 * Run it to print the contract as JSON. The build stores that text as
 * `reviewed.binding-ir.json` in the Lean project, where the compiler checks
 * every decision against a fresh elaboration before it builds anything.
 *
 * @file
 */
import { fileURLToPath } from "node:url";

const describe = summary => ({ summary, details: "" });
const primitive = name => ({ kind: "primitive", name });
const named = declaration => ({ kind: "named", id: `lean:${declaration}` });
const applied = (constructor, ...parts) => ({ kind: "apply", constructor, arguments: parts });
const producer = "yamlViewsReview";
const source = declaration => ({ producer, declaration, extensions: {} });

// The three named types. Lean spells the two schema types in
// L4YAML/Schema/Schema.lean and the resource in YamlViews.lean.
const floatValue = named("L4YAML.Schema.FloatValue");
const yamlType = named("L4YAML.Schema.YamlType");
const root = named("YamlViews.Root");
const text = primitive("string"), nat = primitive("nat");

const field = (name, type, summary) => ({ name, type, mutability: "immutable", documentation: describe(summary) });
const branch = (name, summary, fields = []) => ({ name, fields, documentation: describe(summary) });
const definition = (declaration, kind, representation, summary, properties) => ({
	id: `lean:${declaration}`
	, name: declaration.split(".").at(-1)
	, kind
	, representation
	, mutability: kind === "resource" ? "read" : "immutable"
	, typeParameters: []
	, fields: []
	, cases: []
	, target: null
	, resource: null
	, callable: null
	, host: null
	, aggregate: null
	, documentation: describe(summary)
	, source: source(declaration)
	, assurance: []
	, ...properties
});

const types = [
	// inductive FloatValue | finite (f : Float) | inf (positive : Bool) | nan
	definition("L4YAML.Schema.FloatValue", "variant", "copied", "A YAML float, with infinity and NaN kept apart.", {
		cases: [
			branch("finite", "An ordinary number.", [field("f", primitive("float64"), "The number.")])
			, branch("inf", "An infinity.", [field("positive", primitive("bool"), "True for positive infinity.")])
			, branch("nan", "Not a number.")
		]
	})
	// inductive YamlType | null | bool (b : Bool) | int (n : Int) | float (f : FloatValue)
	//   | str (s : String) | seq (items : Array YamlType)
	//   | map (pairs : Array (YamlType × YamlType))
	, definition("L4YAML.Schema.YamlType", "variant", "copied", "A resolved YAML value, copied whole.", {
		cases: [
			branch("null", "The null value.")
			, branch("bool", "A boolean.", [field("b", primitive("bool"), "The boolean.")])
			, branch("int", "An integer of any size.", [field("n", primitive("int"), "The integer.")])
			, branch("float", "A float.", [field("f", floatValue, "The float.")])
			, branch("str", "A string.", [field("s", text, "The text.")])
			, branch("seq", "A sequence.", [field("items", applied("array", yamlType), "The items in order.")])
			, branch("map", "A mapping.", [
				field("pairs", applied("array", applied("tuple", yamlType, yamlType)), "The key and value pairs in order.")
			])
		]
	})
	// structure Root, with a private field. It crosses the boundary as a live
	// resource the caller must release, never as data.
	, definition("YamlViews.Root", "resource", "identity", "A live YAML value held in Lean.", {
		resource: {
			kindId: "resource:YamlViews.Root", disposal: "required"
			, fallback: "queued-finalizer", cycles: "explicit-cut"
		}
	})
];

// A value is copied when it is a primitive, a copied named type, or built
// only from copied parts. Anything that holds a Root is live.
const copied = type => type.kind === "primitive"
	|| (type.kind === "named" ? type.id !== root.id : type.arguments.every(copied));
// A copied value is copied in both directions. A live argument is borrowed
// for the call. A live result is a new lease the caller releases.
const site = (type, result) => copied(type)
	? { type, ownership: "copy", lifetime: null }
	: { type, ownership: result ? "lease" : "borrow", lifetime: { scope: result ? "explicit" : "call", anchor: null } };
const parameter = ([name, type]) => ({ name, ...site(type, false), mutability: "immutable", optional: false, default: null });

// `Except String α` crosses as a result whose first part is the value.
const failing = type => applied("result", type, text);
const maybe = type => applied("option", type);

// Each row: the Lean name, its parameters in order, its result, a summary.
const signatures = [
	// def openStream (input : String) : Except String Root
	["openStream", [["input", text]], failing(root), "Parse a YAML stream and hold its documents as one live sequence."]
	// def kind (r : Root) : String
	, ["kind", [["root", root]], text, "Name the kind of the value a root holds."]
	// def size (r : Root) : Nat
	, ["size", [["root", root]], nat, "Count the items of a sequence or the pairs of a mapping."]
	// def child (r : Root) (i : Nat) : Option Root
	, ["child", [["root", root], ["index", nat]], maybe(root), "Take the item or the pair value at a position."]
	// def keyAt (r : Root) (i : Nat) : Option Root
	, ["keyAt", [["root", root], ["index", nat]], maybe(root), "Take the key of the pair at a position."]
	// def lookup (r : Root) (key : String) : Except String (Option Root)
	, ["lookup", [["root", root], ["key", text]], failing(maybe(root)), "Find the value under a string key of a mapping."]
	// def withKey (r : Root) (key : String) (replacement : Root) : Except String Root
	, [
		"withKey"
		, [["root", root], ["key", text], ["replacement", root]]
		, failing(root)
		, "Make a new mapping with one key set."
	]
	// def withIndex (r : Root) (i : Nat) (replacement : Root) : Except String Root
	, [
		"withIndex"
		, [["root", root], ["index", nat], ["replacement", root]]
		, failing(root)
		, "Make a new sequence with one item replaced."
	]
	// def snapshot (r : Root) : YamlType
	, ["snapshot", [["root", root]], yamlType, "Copy the whole value a root holds."]
];

const declarations = signatures.map(([name, parameters, result, summary]) => ({
	id: `lean:YamlViews.${name}`
	, name
	, kind: "function"
	, owner: null
	, overloadKey: `YamlViews.${name}`
	, typeParameters: []
	, receiver: null
	, parameters: parameters.map(parameter)
	, result: site(result, true)
	, mutability: "immutable"
	// Reading a live argument and handing out a new lease are the only effects.
	, effects: [
		...parameters.some(([, type]) => !copied(type)) ? ["reads-resource"] : []
		, ...copied(result) ? [] : ["allocates"]
	]
	// No operation throws. A Lean failure arrives as the error part of a result.
	, failure: { mode: "none", errors: [], unexpected: "poison-runtime" }
	, resultMode: "value"
	, capabilities: []
	, assurance: []
	, documentation: describe(summary)
	, source: source(`YamlViews.${name}`)
}));

export const review = {
	schemaVersion: 4
	// lakefile.toml: name = "yamlviews", version = "0.1.0"
	, component: { id: "yamlviews@0.1.0", name: "yamlviews", version: "0.1.0" }
	, producers: [{
		id: producer, adapter: "independent-yaml-views-contract", adapterVersion: 1
		, tool: "YamlViews contract review", toolVersion: "1", extensions: {}
	}]
	// The same policy the ordinary route states in its export configuration.
	, aggregatePolicy: { ownership: "lease", disposal: "required", fallback: "queued-finalizer", cycles: "reject" }
	, types
	, declarations
	, errors: []
	, capabilities: []
	, assurance: []
	, documentation: describe("Reviewed live YAML values: open, read, edit and copy.")
};

// Print the contract when this file is the program, not when it is imported.
if(process.argv[1] === fileURLToPath(import.meta.url)) process.stdout.write(JSON.stringify(review, null, 2) + "\n");

/**
 * Wrong versions of the reviewed contract, one decision at a time. Each
 * entry names a change and applies it to a private copy of the contract.
 * The two lists at the end are changes a review is free to make.
 *
 * @file
 */
import { review } from "./review.mjs";

const primitive = name => ({ kind: "primitive", name });
const rootType = { kind: "named", id: "lean:YamlViews.Root" };
const option = type => ({ kind: "apply", constructor: "option", arguments: [type] });
const copy = { ownership: "copy", lifetime: null };
const lease = { ownership: "lease", lifetime: { scope: "explicit", anchor: null } };
const swapFirstTwo = list => list.splice(0, 2, list[1], list[0]);

const declaration = (document, name) => document.declarations.find(item => item.name === name);
const type = (document, name) => document.types.find(item => item.name === name);
const branch = (document, typeName, name) => type(document, typeName).cases.find(item => item.name === name);

// Each row is a name and a function that changes a contract in place.
export const wrong = [
	// Ownership decisions.
	["kind takes its root as a copy", d => Object.assign(declaration(d, "kind").parameters[0], copy)]
	, ["child returns a copy", d => Object.assign(declaration(d, "child").result, copy)]
	, ["child returns a borrow", d => { declaration(d, "child").result.ownership = "borrow"; }]
	, ["keyAt keeps its lease for the call only", d => { declaration(d, "keyAt").result.lifetime.scope = "call"; }]
	, ["withKey takes ownership of the replacement", d => { declaration(d, "withKey").parameters[2].ownership = "transfer"; }]
	, ["snapshot returns a lease", d => Object.assign(declaration(d, "snapshot").result, structuredClone(lease))]
	// Signatures.
	, ["lookup cannot fail", d => { declaration(d, "lookup").result.type = option(rootType); }]
	, ["openStream cannot fail", d => { declaration(d, "openStream").result.type = rootType; }]
	, ["withKey may find nothing", d => { declaration(d, "withKey").result.type = option(rootType); }]
	, ["withIndex fails with a number", d => { declaration(d, "withIndex").result.type.arguments[1] = primitive("nat"); }]
	, ["size returns text", d => { declaration(d, "size").result.type = primitive("string"); }]
	, ["kind returns a number", d => { declaration(d, "kind").result.type = primitive("nat"); }]
	, ["child takes a text position", d => { declaration(d, "child").parameters[1].type = primitive("string"); }]
	, ["lookup takes a numeric key", d => { declaration(d, "lookup").parameters[1].type = primitive("nat"); }]
	, ["openStream takes a root", d => { declaration(d, "openStream").parameters[0] = { ...declaration(d, "kind").parameters[0], name: "input" }; }]
	, ["keyAt takes one more position", d => declaration(d, "keyAt").parameters.push({ ...declaration(d, "keyAt").parameters[1], name: "extra" })]
	, ["withIndex takes no replacement", d => declaration(d, "withIndex").parameters.pop()]
	, ["withKey takes its key first", d => swapFirstTwo(declaration(d, "withKey").parameters)]
	, ["snapshot returns a float", d => { declaration(d, "snapshot").result.type.id = "lean:L4YAML.Schema.FloatValue"; }]
	// The set of operations.
	, ["snapshot is not exported", d => { d.declarations = d.declarations.filter(item => item.name !== "snapshot"); }]
	, ["a private helper is exported", d => {
		const extra = structuredClone(declaration(d, "size"));
		Object.assign(extra, { id: "lean:YamlViews.bucket", name: "bucket", overloadKey: "YamlViews.bucket" });
		extra.source.declaration = "YamlViews.bucket";
		d.declarations.push(extra);
	}]
	, ["size names another declaration", d => {
		const item = declaration(d, "size");
		Object.assign(item, { id: "lean:YamlViews.count", overloadKey: "YamlViews.count" });
		item.source.declaration = "YamlViews.count";
	}]
	, ["kind is exported under another name", d => { declaration(d, "kind").name = "type"; }]
	// Effects and failure.
	, ["kind reads nothing", d => { declaration(d, "kind").effects = []; }]
	, ["size allocates", d => declaration(d, "size").effects.push("allocates")]
	, ["child allocates nothing", d => { declaration(d, "child").effects = ["reads-resource"]; }]
	, ["lookup throws", d => { declaration(d, "lookup").failure.mode = "declared"; }]
	, ["kind is a method", d => { declaration(d, "kind").kind = "method"; }]
	// The YAML value type.
	, ["null and bool change places", d => swapFirstTwo(type(d, "YamlType").cases)]
	, ["a sequence names its items values", d => { branch(d, "YamlType", "seq").fields[0].name = "values"; }]
	, ["an integer is a natural number", d => { branch(d, "YamlType", "int").fields[0].type = primitive("nat"); }]
	, ["an integer is 64 bits", d => { branch(d, "YamlType", "int").fields[0].type = primitive("int64"); }]
	, ["a mapping holds values only", d => { branch(d, "YamlType", "map").fields[0].type.arguments[0] = { kind: "named", id: "lean:L4YAML.Schema.YamlType" }; }]
	, ["a mapping key is text", d => { branch(d, "YamlType", "map").fields[0].type.arguments[0].arguments[0] = primitive("string"); }]
	, ["a sequence is a list", d => { branch(d, "YamlType", "seq").fields[0].type.constructor = "list"; }]
	, ["there is no float case", d => { type(d, "YamlType").cases = type(d, "YamlType").cases.filter(item => item.name !== "float"); }]
	, ["a string case is named text", d => { branch(d, "YamlType", "str").name = "text"; }]
	, ["a YAML value is owned", d => { type(d, "YamlType").representation = "owned"; }]
	, ["a YAML value is a record", d => { type(d, "YamlType").kind = "record"; }]
	, ["a YAML field can change", d => { branch(d, "YamlType", "str").fields[0].mutability = "mutable"; }]
	// The float type.
	, ["an infinity carries a number", d => { branch(d, "FloatValue", "inf").fields[0].type = primitive("float64"); }]
	, ["a finite float is 32 bits", d => { branch(d, "FloatValue", "finite").fields[0].type = primitive("float32"); }]
	, ["NaN carries a payload", d => branch(d, "FloatValue", "nan").fields.push(structuredClone(branch(d, "FloatValue", "finite").fields[0]))]
	, ["the float type has another name", d => {
		type(d, "FloatValue").id = "lean:L4YAML.Schema.Float";
		type(d, "FloatValue").source.declaration = "L4YAML.Schema.Float";
		branch(d, "YamlType", "float").fields[0].type.id = "lean:L4YAML.Schema.Float";
	}]
	// The resource.
	, ["a root is copied data", d => Object.assign(type(d, "Root"), { kind: "record", representation: "copied", mutability: "immutable", resource: null })]
	, ["a root need not be released", d => { type(d, "Root").resource.disposal = "optional"; }]
	, ["a root has no fallback release", d => { type(d, "Root").resource.fallback = "none"; }]
	, ["a root is another kind of resource", d => { type(d, "Root").resource.kindId = "resource:YamlViews.Node"; }]
	, ["a root can be written", d => { type(d, "Root").mutability = "write"; }]
	, ["a root rejects cycles", d => { type(d, "Root").resource.cycles = "reject"; }]
	// The whole contract.
	, ["aggregates are owned outright", d => { d.aggregatePolicy.ownership = "transfer"; }]
	, ["aggregates may hold cycles", d => { d.aggregatePolicy.cycles = "explicit-cut"; }]
	, ["the component has another version", d => Object.assign(d.component, { id: "yamlviews@0.2.0", version: "0.2.0" })]
	, ["the component has another name", d => Object.assign(d.component, { id: "yaml@0.1.0", name: "yaml" })]
	, ["the contract is version 3", d => { d.schemaVersion = 3; }]
	, ["the contract claims a capability", d => d.capabilities.push("filesystem")]
	, ["the contract declares an error", d => d.errors.push({
		id: "error:parse", name: "ParseFailure", category: "boundary", payload: null
		, documentation: { summary: "A parse failure.", details: "" }
	})]
	, ["the producer carries compiler evidence", d => { d.producers[0].extensions["lean-lang.org/toolchain"] = "leanprover/lean4:v4.37.1"; }]
	, ["a declaration carries compiler parameter names", d => { declaration(d, "kind").source.extensions["lean-lang.org/parameter-names"] = ["r"]; }]
];

// Changes to names, descriptions and order, which a review may make freely.
export const allowed = [
	["a parameter has another name", d => { declaration(d, "kind").parameters[0].name = "value"; }]
	, ["an operation has another description", d => { declaration(d, "size").documentation.summary = "Count."; }]
	, ["a field has another description", d => { branch(d, "YamlType", "str").fields[0].documentation.summary = "Text."; }]
	, ["the declarations come in another order", d => d.declarations.reverse()]
	, ["the effects come in another order", d => declaration(d, "child").effects.reverse()]
];

/**
 * Apply one change to a fresh copy of the contract.
 *
 * @param change - A function from the lists above.
 */
export const changed = change => {
	const document = structuredClone(review);
	change(document);
	return document;
};

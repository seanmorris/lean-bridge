/** @file Derive a separately versioned companion contract from validated Binding IR and fresh Lean facts. */
import { sha256Text } from "./sha256.mjs";

/**
 * @typedef {{kind:string, name?:string, id?:string, constructor?:string, arguments?:Ref[]}} Ref
 * @typedef {{type:Ref, ownership:string, optional?:boolean}} Site
 * @typedef {{id:string, kind:string, resultMode:string, effects:string[], parameters:Site[], result:Site, typeParameters:unknown[], source:{declaration:string, producer:string}}} Declaration
 * @typedef {{id:string, representation:string, source:{declaration:string}, kind:string, target:Ref, fields:Site[], cases:{fields:Site[]}[]}} Definition
 * @typedef {{schemaVersion:number, declarations:Declaration[], types:Definition[]}} Document
 */

const primitiveNames = new Map([
	"Nat", "Int", "String", "Bool", "Char", "UInt8", "UInt16", "UInt32", "UInt64"
	, "Int8", "Int16", "Int32", "Int64", "Float32", "Unit"
].map(name => [name, name.toLowerCase()]));
primitiveNames.set("Float", "float64");

/**
 * Require a direct compiler definition with a closed, synchronous copied result.
 *
 * @param {Document} ir Validated compiler document.
 * @param {string} name Qualified Lean name.
 * @returns {Declaration} Exact selected export.
 */
const select = (ir, name) => {
	const matches = ir.declarations.filter(item => item.source.declaration === name);
	const declaration = matches[0];
	if(matches.length !== 1 || declaration.source.producer !== "lean" || declaration.id !== "lean:" + name
		|| declaration.kind !== "function" || declaration.resultMode !== "value"
		|| declaration.effects.length || declaration.typeParameters.length || declaration.result.ownership !== "copy")
		throw new TypeError("Expected a unique pure copied Lean export for " + name);
	return declaration;
};

/**
 * Follow finite nominal edges once even when a copied value is recursive.
 *
 * @param {Document} ir Validated compiler document.
 * @param {Ref} root Selected result.
 */
const checkCopied = (ir, root) => {
	const definitions = new Map(ir.types.map(item => [item.id, item]));
	const pending = [root], seen = new Set();
	while(pending.length)
	{
		const edge = pending.pop();
		if(edge?.kind === "primitive") continue;
		if(edge?.kind === "apply" && edge.arguments)
		{
			pending.push(...edge.arguments);
			continue;
		}
		const definition = edge?.kind === "named" && edge.id && definitions.get(edge.id);
		if(!definition || definition.representation !== "copied")
			throw new TypeError("Views require closed copied values");
		if(seen.has(definition.id)) continue;
		seen.add(definition.id);
		if(definition.kind === "alias") pending.push(definition.target);
		else if(definition.kind === "record") pending.push(...definition.fields.map(field => field.type));
		else if(definition.kind === "variant")
			for(const branch of definition.cases) pending.push(...branch.fields.map(field => field.type));
		else throw new TypeError("Unsupported View result kind");
	}
};

/**
 * Validate a generated Array (String × α) → Except String (Array (String × α)) transport.
 * Ordinary pair arrays never trigger this path without the compiler projection.
 *
 * @param {Document} ir Validated compiler document.
 * @param {string} bytes Canonical JSON emitted by derive_dictionary.
 * @returns {string} Qualified adapter name.
 */
const dictionary = (ir, bytes) => {
	const { adapter, declaration, representation, value } = JSON.parse(bytes);
	const expected = { adapter, declaration, duplicates: "reject", key: "String"
		, kind: "lean-bridge-dictionary-projection"
		, order: "unicode-scalar"
		, representation
		, schemaVersion: 1
		, value };
	if(JSON.stringify(expected) !== bytes || ![adapter, declaration, value].every(name => typeof name === "string" && name.length)
		|| adapter === declaration || !["Std.HashMap", "LeanBridge.Dictionary.Entries"].includes(representation))
		throw new TypeError("Invalid compiler dictionary evidence");
	const selected = select(ir, adapter);
	const input = selected.parameters[0], result = selected.result.type;
	const pair = input?.type.arguments?.[0], key = pair?.arguments?.[0], item = pair?.arguments?.[1];
	const error = result.arguments?.[1];
	if(selected.parameters.length !== 1 || input.ownership !== "copy" || input.optional
		|| input.type.kind !== "apply" || input.type.constructor !== "array"
		|| pair?.kind !== "apply" || pair.constructor !== "tuple" || pair.arguments?.length !== 2
		|| key?.kind !== "primitive" || key.name !== "string"
		|| !(item?.kind === "primitive" && primitiveNames.get(value) === item.name
			|| item?.kind === "named" && ir.types.some(type => type.id === item.id && type.source.declaration === value))
		|| result.kind !== "apply" || result.constructor !== "result"
		|| JSON.stringify(result.arguments?.[0]) !== JSON.stringify(input.type)
		|| error?.kind !== "primitive" || error.name !== "string")
		throw new TypeError("Compiler dictionary transport differs from Binding IR");
	checkCopied(ir, result);
	return adapter;
};

/**
 * The caller supplies canonical bytes from the v3 or v4 validator and freshly
 * compiled descriptors. A review is only an exact expectation of this output.
 *
 * @param {string} canonicalIr Canonical validated compiler Binding IR.
 * @param {readonly string[]} facts Compiler dictionary descriptors.
 * @param {readonly string[]} views Explicitly requested Lean result names.
 * @param {string} [review] Previously approved companion JSON.
 * @returns {Readonly<{bytes:string, sha256:string}>} Immutable contract identity.
 */
export const deriveBindingCompanions = (canonicalIr, facts, views, review) => {
	/** @type {Document} */
	const ir = JSON.parse(canonicalIr);
	if(![3, 4].includes(ir.schemaVersion)) throw new TypeError("Unsupported companion Binding IR");
	const adapters = facts.map(bytes => dictionary(ir, bytes));
	if(new Set(adapters).size !== facts.length || new Set(views).size !== views.length)
		throw new TypeError("Duplicate companion selection");
	const operations = views.toSorted().map(name => {
		const selected = select(ir, name);
		checkCopied(ir, selected.result.type);
		return { declaration: selected.id, resultSha256: sha256Text(JSON.stringify(selected.result.type)) };
	});
	const bytes = JSON.stringify({
		bindingIrSha256: sha256Text(canonicalIr), bindingIrVersion: ir.schemaVersion
		, dictionaries: facts.toSorted().map(fact => JSON.parse(fact))
		, kind: "lean-bridge-binding-companions"
		, schemaVersion: 1, views: operations
	});
	if(review !== undefined && review !== bytes) throw new TypeError("Companion review differs from fresh compiler evidence");
	return Object.freeze({ bytes, sha256: sha256Text(bytes) });
};

/**
 * Check requested capabilities against an independently measured installed receipt.
 * With no requested contract, existing copy consumers need no companion support.
 *
 * @param {Readonly<{bytes:string, sha256:string}> | null} expected Freshly derived companion identity, or a copy-only consumer.
 * @param {{version:number, sha256:string, views:boolean, dictionaries:boolean} | null} offered Installed backend capabilities.
 * @returns {boolean} Whether to enable the requested companion API.
 */
export const requireBindingCompanions = (expected, offered) => {
	if(expected === null) return false;
	if(offered?.version !== 1 || sha256Text(expected.bytes) !== expected.sha256 || offered.sha256 !== expected.sha256)
		throw new TypeError("Incompatible binding companion identity");
	const contract = JSON.parse(expected.bytes);
	if(contract.schemaVersion !== 1 || contract.kind !== "lean-bridge-binding-companions"
		|| (contract.views.length && offered.views !== true)
		|| (contract.dictionaries.length && offered.dictionaries !== true))
		throw new TypeError("Unsupported binding companion capability");
	return true;
};

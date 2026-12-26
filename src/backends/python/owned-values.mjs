/**
 * Python values for explicit ownership graphs, without package admission.
 *
 * @file
 */
import { generateOwnedCValues, ownedCProjectionRequiresValueCopies } from "../c/owned-values.mjs";
import { cIdentifier } from "../c/generate.mjs";
import { pythonCompoundNames, pythonCompoundPublic } from "./compounds.mjs";
import { ownedCallbackRecovery } from "../../build/owned-callback-carriers.mjs";
import { editorOverview } from "../../binding-ir/editor-docs.mjs";
import { pythonKeywords } from "./checked.mjs";

const reserved = new Set("False None True and as assert async await break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield match case type list tuple str bytes bytearray int float bool object dict set frozenset len range super property staticmethod classmethod isinstance getattr setattr dataclass abs ord chr sum min max enumerate callable BaseException Exception RuntimeError TypeError ValueError MemoryError ImportError LeanBridgeError Some Option Ok Err Result WithRecovery with_recovery".split(" "));
const primitive = {
	unit: "None", bool: "bool", char: "str", string: "str", bytes: "bytes"
	, nat: "int", int: "int", usize: "int", isize: "int"
	, float32: "float", float64: "float"
	, uint8: "int", uint16: "int", uint32: "int", uint64: "int"
	, int8: "int", int16: "int", int32: "int", int64: "int"
};

/**
 * Keep resource identity separate from immutable value storage. Named records,
 * constructors and aliases remain public; containers have finite alias bounds.
 *
 * @param ir - Validated concrete ownership contract.
 * @param options - Explicit C transport capabilities.
 * @param options.transferredInputs - Admit consuming resource-containing inputs.
 * @param options.anchoredResults - Preserve whole original result owners.
 * @param options.receiverExports - Expose nominal methods and properties.
 * @param options.callbackResultAnchors - Preserve callback-local result owners.
 * @param options.hostCallbacks - The compiled adapter provides callbacks and copies.
 */
export const generateOwnedPythonValues = (ir, { transferredInputs = false, anchoredResults = false, receiverExports = false, callbackResultAnchors = false, hostCallbacks = true } = {}) => {
	const options = { hostCallbacks, transferredInputs, anchoredResults, receiverExports, callbackResultAnchors };
	let c = generateOwnedCValues(ir, options);
	if(!c.copies && ownedCProjectionRequiresValueCopies(c))
		c = generateOwnedCValues(ir, { ...options, valueCopies: true });
	const anchors = Boolean(c.anchoredResults);
	const callbackAnchors = c.callbacks.some(item => item.anchor !== undefined);
	const receivers = c.functions.some(fn => fn.receiver === 0), wholeOwners = anchors || receivers;
	const occupied = new Set(reserved), names = new Map();
	if(wholeOwners) for(const name of ["Value", "copy_value"]) occupied.add(name);
	const claim = name => {
		if(typeof name !== "string" || !/^[A-Za-z][A-Za-z0-9_]*$/u.test(name) || name.includes("__") || occupied.has(name))
			throw new TypeError(`Owned Python name is reserved or duplicated: ${name}`);
		occupied.add(name); return name;
	};
	const functions = c.functions.map(fn => ({ ...fn, publicName: claim(fn.cName.slice(c.prefix.length + 1))
		, ...fn.receiver === 0 ? { receiverKind: ir.declarations.find(item => item.id === fn.id).kind } : {} }));
	const byId = new Map(ir.declarations.map(d => [d.id, d]));
	const keywords = new Set([...reserved, "self"]);
	for(const fn of functions)
	{
		const names = pythonKeywords(byId.get(fn.id), keywords);
		if(!names) continue;
		if(wholeOwners && names.some((name, i) => /^arg\d+$/u.test(name)
			&& Number(name.slice(3)) < names.length && name !== "arg" + i))
			throw new TypeError("Python keyword conflicts with a positional copy selector: " + fn.publicName);
		fn.keywords = names;
		fn.inputCheck = names.length > 0;
	}
	const checks = functions.some(fn => fn.inputCheck);
	if(checks) claim("input_checks");
	for(const fn of functions.filter(fn => fn.receiver === 0))
		if(["get", "retain", "close", "is_closed", "copy_value", "same_identity"].includes(fn.publicName))
			throw new TypeError(`Owned Python receiver member is reserved: ${fn.publicName}`);
	for(const node of c.nodes) if(node.kind !== "primitive" && node.name) names.set(node.id, claim(node.name));
	const definitions = new Map(ir.types.map(node => [node.id, node]));
	for(const alias of c.native.aliases) names.set(alias.id, claim(definitions.get(alias.id).name));
	const members = (fields, variant = false) => {
		const seen = new Set();
		return fields.map(field => {
			const name = cIdentifier(field.sourceName);
			const publicName = reserved.has(name) || variant && name === "kind" ? `${name}_` : name;
			if(seen.has(publicName)) throw new TypeError(`Owned Python field name collides: ${publicName}`);
			seen.add(publicName); return { ...field, publicName };
		});
	};
	const types = c.nodes.map((node, index) => ({ ...node, index
		, publicType: node.kind === "primitive" ? primitive[node.name] : names.get(node.id) ?? `_Value${index}`
		, inputType: node.kind === "primitive" ? primitive[node.name] : names.get(node.id) ?? `_Input${index}`
		, fields: members(node.fields)
		, cases: node.cases.map(branch => ({ ...branch
			, publicName: claim(names.get(node.id) + branch.name.split("_").map(part => part ? part[0].toUpperCase() + part.slice(1) : "_").join(""))
			, fields: members(branch.fields, true) }))
	}));
	const table = new Map(types.map(node => [node.id, node])), containers = [], visiting = new Set(), visited = new Set();
	const hostRecords=new Map();
	for(const call of c.hostFieldCalls)for(const slot of call.hostRecordSlots)
	{
		const id=slot.node.id;
		if(hostRecords.has(id))continue;
		let name=table.get(id).publicType+"Input";
		while(occupied.has(name))name+="Input";
		hostRecords.set(id,{name: claim(name),fields: slot.fields.map(f=>f.name),cType: slot.inputType});
	}
	const visit = node => {
		if(visited.has(node.id) || node.name) return;
		if(visiting.has(node.id)) throw new TypeError("Owned Python container recursion requires a nominal boundary");
		visiting.add(node.id);
		for(const id of [node.element, ...node.fields.map(field => field.type)].filter(Boolean)) visit(table.get(id));
		visiting.delete(node.id); visited.add(node.id); containers.push(node);
	};
	for(const node of types) visit(node);
	const compoundModel = { surface: { copies: types.map(node => ({ compound: node.kind })) } };
	const exports = [...pythonCompoundNames(compoundModel)
		, ...checks ? ["input_checks"] : []
		, ...types.filter(node => names.has(node.id)).flatMap(node => [node.publicType, ...node.cases.map(branch => branch.publicName)])
		, ...c.native.aliases.map(alias => names.get(alias.id)), "LeanBridgeError"
		, ...wholeOwners ? ["Value", "copy_value"] : []
		, ...hostCallbacks && c.callbacks.length ? ["WithRecovery", "with_recovery"] : []
		, ...Array.from(hostRecords.values(),r=>r.name)
		, ...functions.map(fn => fn.publicName)];
	const parameterType = (fn, i) => c.hostArgument?.(fn, i)
		? `_CallbackInput${table.get(fn.parameters[i]).index}` : c.hostFieldCalls.some(f=>f.id===fn.id && f.hostRecordSlots.some(s=>s.index===i))
			? table.get(fn.parameters[i]).publicType+" | "+hostRecords.get(fn.parameters[i]).name : wholeOwners && (fn.anchor === i || fn.transfers?.includes(i))
				? `Value[${table.get(fn.parameters[i]).publicType}]` : callbackAnchors && table.get(fn.parameters[i]).kind === "callback"
					? `${table.get(fn.parameters[i]).publicType} | Value[${table.get(fn.parameters[i]).publicType}]` : table.get(fn.parameters[i]).inputType;
	const resultType = fn => wholeOwners && table.get(fn.result).representation !== "copied"
		? `Value[${table.get(fn.result).publicType}]` : table.get(fn.result).publicType;
	const forward = (expression, arguments_, indentation) => {
		const pad = " ".repeat(indentation);
		return callbackAnchors ? [
			`${pad}from . import _native`, `${pad}try:`
			, `${pad}    return ${expression}`, `${pad}finally:`
			, `${pad}    ${arguments_.length ? arguments_.join(" = ") + " = None" : "pass"}`
		].join("\n") : `${pad}from . import _native\n${pad}return ${expression}`;
	};
	const member = (fn, stub, whole) => {
		const node = table.get(fn.parameters[0]);
		const arguments_ = fn.keywords?.slice(1) ?? fn.parameters.slice(1).map((_, i) => `arg${i + 1}`);
		return [...fn.receiverKind === "property" ? ["    @property"] : []
			, `    def ${fn.publicName}(self${whole ? `: Value[${node.publicType}]` : ""}${arguments_.map((name, i) => `, ${name}: ${parameterType(fn, i + 1)}`).join("")}) -> ${resultType(fn)}:`
			, stub ? "        ..." : forward(`_native._call${functions.indexOf(fn)}(self${arguments_.length ? ", " + arguments_.join(", ") : ""})`, ["self", ...arguments_], 8)];
	};
	const annotation = (field, original) => original?.type.kind === "named" && names.has(original.type.id)
		? names.get(original.type.id) : table.get(field.type).inputType;
	const fields = (node, branch) => {
		const definition = definitions.get(node.id);
		const original = branch ? definition.cases.find(item => item.name === branch.sourceName).fields : definition.fields;
		return (branch ?? node).fields.map((field, index) => `    ${field.publicName}: ${annotation(field, original[index])}`);
	};
	const containerType = (node, input) => {
		const child = id => table.get(id)[input ? "inputType" : "publicType"];
		if(node.element) return `tuple[${child(node.element)}, ...]${input ? ` | list[${child(node.element)}]` : ""}`;
		return `${{ option: "Option", result: "Result", tuple: "tuple" }[node.kind]}[${node.fields.map(field => child(field.type)).join(", ")}]`;
	};
	const render = stub => {
		const lines = ["from __future__ import annotations"
			, "from dataclasses import dataclass as _dataclass"
			, "from typing import ClassVar as _ClassVar, Literal as _Literal, TypeAlias as _TypeAlias, Never as _Never"
			, ...stub ? [] : [`from ._owned import _OwnedResource, LeanBridgeError${wholeOwners ? ", Value" : ""}`
				, ""
				, ...containers.length ? ["try:", "    from typing import TypeAliasType as _TypeAliasType", "except ImportError:", "    from typing_extensions import TypeAliasType as _TypeAliasType"] : []]
			, ""
			, `__all__ = (${exports.map(name => JSON.stringify(name)).join(", ")}${exports.length ? "," : ""})`
			, ""
			, pythonCompoundPublic(compoundModel)];
		if(stub) lines.push("class LeanBridgeError(RuntimeError):", "    status: int"
			, "    def __init__(self, status: int, message: str | None = None) -> None: ...", "");
		if(wholeOwners)
		{
			lines.push("from typing import Any as _Any, Callable as _CopyCallable, Generic as _ValueGeneric, TypeVar as _ValueTypeVar, overload as _overload"
				, '_ValueT = _ValueTypeVar("_ValueT")', "");
			if(stub)
			{
				lines.push("class Value(_ValueGeneric[_ValueT]):"
					, "    def __init__(self, _forbidden: _Never) -> None: ..."
					, "    def get(self) -> _ValueT: ...", "    def retain(self) -> Value[_ValueT]: ..."
					, "    def close(self) -> None: ...", "    @property", "    def is_closed(self) -> bool: ..."
					, "    def __enter__(self) -> Value[_ValueT]: ..."
					, "    def __exit__(self, *args: object) -> None: ..."
					, "    def __copy__(self) -> Value[_ValueT]: ...");
				for(const callback of c.callbacks)
				{
					if(c.callbacks.length > 1) lines.push("    @_overload");
					const node = table.get(callback.id);
					lines.push(`    def __call__(self: Value[${node.publicType}]${callback.parameters.slice(1).map((_, i) => `, arg${i}: ${parameterType(callback, i + 1)}`).join("")}) -> ${resultType(callback)}: ...`);
				}
				for(const fn of functions.filter(fn => fn.receiver === 0)) lines.push(...member(fn, true, true));
				lines.push("");
			}
			lines.push("@_overload"
				, "def copy_value(value: object, *, result_of: _CopyCallable[..., Value[_ValueT]]) -> Value[_ValueT]: ..."
				, "@_overload", "def copy_value(value: _ValueT) -> Value[_ValueT]: ..."
				, "@_overload", "def copy_value(value: object, *, parameter_of: tuple[_CopyCallable[..., object], str]) -> Value[_Any]: ...");
			if(!stub) lines.push("def copy_value(value, *, result_of=None, parameter_of=None):"
				, forward("_native._copy_value(value, result_of=result_of, parameter_of=parameter_of)", ["value", "result_of", "parameter_of"], 4), "");
		}
		if(hostCallbacks && c.callbacks.length) lines.push("from typing import Callable as _Callable, Generic as _Generic, ParamSpec as _ParamSpec, TypeVar as _TypeVar"
			, '_CallbackArgs = _ParamSpec("_CallbackArgs")', '_CallbackReturn = _TypeVar("_CallbackReturn")', ""
			, ...callbackAnchors ? ['_CallbackRecovery = _TypeVar("_CallbackRecovery")', ""] : []
			, "@_dataclass(frozen=True, slots=True)"
			, "class WithRecovery(_Generic[_CallbackArgs, _CallbackReturn]):"
			, "    function: _Callable[_CallbackArgs, _CallbackReturn]", "    recovery: _CallbackReturn", ""
			, callbackAnchors
				? "def with_recovery(function: _Callable[_CallbackArgs, _CallbackReturn], recovery: _CallbackRecovery) -> WithRecovery[_CallbackArgs, _CallbackReturn | _CallbackRecovery]:"
				: "def with_recovery(function: _Callable[_CallbackArgs, _CallbackReturn], recovery: _CallbackReturn) -> WithRecovery[_CallbackArgs, _CallbackReturn]:"
			, stub ? "    ..." : "    return WithRecovery(function, recovery)", "");
		for(const node of types)
		{
			if(node.identity)
			{
				lines.push(`class ${node.publicType}${stub ? "" : "(_OwnedResource)"}:`
					, "    __slots__ = ()"
					, ...stub ? ["    def __init__(self, _forbidden: _Never) -> None: ..."
						, "    @property", "    def is_closed(self) -> bool: ..."
						, "    def close(self) -> None: ..."
						, `    def __enter__(self) -> ${node.publicType}: ...`
						, "    def __exit__(self, *args: object) -> None: ..."] : []
					, `    def retain(self) -> ${node.publicType}:`
					, stub ? "        ..." : forward(`_native._retain${node.index}(self)`, ["self"], 8));
				if(anchors || c.callbackArgumentViews) lines.push(`    def same_identity(self, other: ${node.publicType}) -> bool:`
					, stub ? "        ..." : forward(`_native._equal${node.index}(self, other)`, ["self", "other"], 8)
					, "    def __eq__(self, other: object) -> bool:"
					, stub ? "        ..." : anchors ? `        if type(other) is not type(self): return NotImplemented\n        return self.same_identity(other)` : `        if type(other) is not type(self): return NotImplemented
        if super().__eq__(other): return True
        if self.is_closed or other.is_closed or self._lease.state is not other._lease.state: return False
        try: return self.same_identity(other)
        except LeanBridgeError: return False`);
				if(node.kind === "callback")
				{
					const fn = c.callbacks.find(fn => fn.id === node.id), parameters = fn.parameters.slice(1).map(id => table.get(id));
					lines.push(`    def __call__(self${parameters.map((_, i) => `, arg${i}: ${parameterType(fn, i + 1)}`).join("")}) -> ${resultType(fn)}:`
						, stub ? "        ..." : forward(`_native._invoke${node.index}(self${parameters.map((_, i) => `, arg${i}`).join("")})`, ["self", ...parameters.map((_, i) => `arg${i}`)], 8));
				}
				for(const fn of functions.filter(fn => fn.receiver === 0 && fn.parameters[0] === node.id
					&& fn.anchor !== 0 && !fn.transfers?.includes(0))) lines.push(...member(fn, stub, false));
				lines.push("");
			}
			else if(node.kind === "record") lines.push("@_dataclass(frozen=True, slots=True)", `class ${node.publicType}:`
				, ...node.fields.length ? fields(node) : ["    pass"], "");
			else if(node.kind === "variant") for(const branch of node.cases)
				lines.push("@_dataclass(frozen=True, slots=True)", `class ${branch.publicName}:`
					, `    kind: _ClassVar[_Literal[${JSON.stringify(branch.sourceName)}]] = ${JSON.stringify(branch.sourceName)}`
					, ...fields(node, branch), "");
			const record=hostRecords.get(node.id);
			if(record)lines.push("@_dataclass(frozen=True, slots=True)",`class ${record.name}:`,
				'    """Input view. Caller-supplied functions are borrowed for this call."""',
				...node.fields.map((f,i)=>record.fields.includes(f.name)
					?`    ${f.publicName}: _CallbackInput${table.get(f.type).index}`:fields(node)[i]),"");
		}
		for(const node of types.filter(node => node.kind === "variant"))
			lines.push(`${node.publicType}: _TypeAlias = ${node.cases.map(branch => branch.publicName).join(" | ") || "_Never"}`);
		for(const node of containers) for(const input of [false, true])
		{
			const name = node[input ? "inputType" : "publicType"], expression = containerType(node, input);
			lines.push(stub ? `${name}: _TypeAlias = ${expression}` : `${name} = _TypeAliasType(${JSON.stringify(name)}, ${expression})`);
		}
		for(const alias of c.native.aliases) lines.push(`${names.get(alias.id)}: _TypeAlias = ${table.get(alias.target).publicType}`);
		if(hostCallbacks) for(const callback of c.callbacks)
		{
			const node = table.get(callback.id), result = table.get(callback.result);
			const borrowed = callback.anchor !== undefined;
			const parameters = callback.parameters.slice(1).map((id, i) => JSON.stringify(borrowed ? table.get(id).publicType : parameterType(callback, i + 1))).join(", ");
			const automatic = ownedCallbackRecovery(c.native.model, node, id => id) !== null;
			const reply = borrowed ? `${result.publicType} | Value[${result.publicType}]` : result.publicType;
			const recoveries = (borrowed ? [result.publicType, `Value[${result.publicType}]`, reply] : [reply])
				.map(type => `WithRecovery[[${parameters}], ${type}]`).join(" | ");
			lines.push(`_CallbackInput${node.index}: _TypeAlias = ${node.publicType}${wholeOwners ? ` | Value[${node.publicType}]` : ""}${automatic ? ` | _Callable[[${parameters}], ${reply}]` : ""} | ${recoveries}`);
		}
		const argumentsOf = fn => fn.keywords ?? fn.parameters.map((_, i) => `arg${i}`);
		const signature = fn => argumentsOf(fn).map((name, i) => `${name}: ${parameterType(fn, i)}`).join(", ");
		const docs = fn => {
			const d = byId.get(fn.id), args = argumentsOf(fn);
			const notes = editorOverview(ir, d, args);
			if(!d.documentation.summary && !d.documentation.details) notes.unshift("Call " + fn.publicName + ".");
			if(fn.anchor !== undefined) notes.push("Keep " + args[fn.anchor] + " open while using the borrowed result. Retain it for an independent owner.");
			if(fn.transfers?.length) notes.push("Transfer " + fn.transfers.map(i => args[i]).join(", ")
				+ " when Lean takes ownership. Validation errors leave the inputs usable. After the transfer, shared aliases close even if the call fails.");
			if(wholeOwners && table.get(fn.result).representation !== "copied")
				notes.push("Use the result in a with block or call close() when finished.");
			if(fn.parameters.some((_, i) => c.hostArgument?.(fn, i)))
				notes.push("Callback arguments are borrowed for the call. Retain them before storing them.");
			return "    " + JSON.stringify(notes.join("\n"));
		};
		for(const [index, fn] of functions.entries()) lines.push(""
			, `def ${fn.publicName}(${signature(fn)}) -> ${resultType(fn)}:`
			, ...fn.keywords ? [docs(fn)]
				: fn.transfers?.length ? [`    """Consume resource leases in ${fn.transfers.map(i => `arg${i}`).join(", ")} at the Lean call boundary.

    Shared aliases close at handoff; independently retained owners stay usable.
    Validation and preparation failures preserve ownership. Failures after
    handoff leave inputs consumed. Callback borrows must be retained first.
    """`] : []
			, stub ? "    ..." : forward(`_native._call${index}(${argumentsOf(fn).join(", ")})`, argumentsOf(fn), 4));
		if(checks)
		{
			lines.push("", "class input_checks:", '    """Check current arguments without calling Lean, moving owners, or extending borrows."""');
			for(const [index, fn] of functions.entries()) if(fn.inputCheck)
				lines.push("", "    @staticmethod", `    def ${fn.publicName}(${signature(fn)}) -> None:`
					, `        """Check the inputs to ${fn.publicName} now. The actual call checks them again."""`
					, stub ? "        ..." : forward(`_native._call${index}(${argumentsOf(fn).join(", ")}, _check_only=True)`, argumentsOf(fn), 8));
		}
		return lines.join("\n") + "\n";
	};
	return {
		c, types, functions, exports, hostRecords, packageDir: `lean_${c.prefix}`
		, source: render(false), stub: render(true) };
};

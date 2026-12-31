/**
 * Closed selections for existing owned Wasm components. Retain the actual
 * v4 type, anchor, parameter and direction at every call site. This policy
 * grants no generic dictionary capability and accepts no copy-only input.
 *
 * @file
 */
import assert from "node:assert/strict";
import { canonical, digest } from "../../m3/common.mjs";

/**
 * Hash a canonical value.
 *
 * @param item - Verified object.
 */
export const hash = item => digest(canonical(item));
export const names = { ticket: "@owned/borrows", yaml: "@lean-bridge/yaml-views" };
const ticket = "lean:Owned.Ticket", bundle = "lean:Owned.Bundle", root = "lean:YamlViews.Root";
const tagged = "lean:L4YAML.Schema.YamlType";
const schema = {
	ticket: [
		["newTicket", ["nat", "string"], ticket, "lease", "make", "construct"]
		, ["echoRecord", [bundle], bundle, "borrow", "open", "bundle"]
		, ["primary", [bundle], ticket, "borrow", "primary", "anchor"]
		, ["serial", [ticket], "nat", "copy", "serial", "field"]
		, ["label", [ticket], "string", "copy", "label", "field"]
	]
	, yaml: [
		["openStream", ["string"], "result:" + root, "lease", "parse", "construct"]
		, ["kind", [root], "string", "copy", "kind", "field"]
		, ["size", [root], "nat", "copy", "size", "field"]
		, ["snapshot", [root], tagged, "copy", "snapshot", "snapshot"]
		, ["child", [root, "nat"], "option:" + root, "lease", "at", "child"]
		, ["keyAt", [root, "nat"], "option:" + root, "lease", "keyAt", "child"]
		, ["lookup", [root, "string"], "result:option:" + root, "lease", "get", "child"]
		, ["withKey", [root, "string", root], "result:" + root, "lease", "withKey", "edit"]
		, ["withIndex", [root, "nat", root], "result:" + root, "lease", "withIndex", "edit"]
	]
};
const type = code => {
	if(code.startsWith("lean:")) return { kind: "named", id: code };
	const split = code.indexOf(":");
	if(split < 0) return { kind: "primitive", name: code };
	const constructor = code.slice(0, split), args = [type(code.slice(split + 1))];
	if(constructor === "result") args.push(type("string"));
	return { kind: "apply", constructor, arguments: args };
};

/**
 * Derive one finite method table from separately admitted compiler metadata.
 *
 * @param role - Ticket or YAML selection.
 * @param ir - Installed owned Binding IR.
 */
export function project(role, ir)
{
	assert.ok(Object.hasOwn(schema, role));
	assert.equal(ir.schemaVersion, 4);
	assert.deepEqual(ir.aggregatePolicy, {
		cycles: "reject"
		, disposal: "required"
		, fallback: "queued-finalizer"
		, ownership: "lease"
	});
	const isTicket = role === "ticket";
	const resource = isTicket ? ticket : root;
	const declaration = id => {
		const matches = ir.types.filter(row => row.id === id);
		assert.equal(matches.length, 1);
		return matches[0];
	};
	assert.equal(declaration(resource).kind, "resource");
	if(isTicket)
	{
		assert.equal(declaration(bundle).kind, "record");
		assert.deepEqual(declaration(bundle).fields.find(f => f.name === "primary").type, type(ticket));
	}
	else assert.equal(declaration(tagged).kind, "variant");
	const reserved = new Set(["close", "dispose", "retain", "then", "stats", "constructor"]);
	const sites = schema[role].map(([op, parameters, result, ownership, method, action]) => {
		const id = (isTicket ? "Owned." : "YamlViews.") + op;
		const rows = ir.declarations.filter(d => d.id === "lean:" + id);
		assert.equal(rows.length, 1);
		const [d] = rows;
		assert.equal(d.source.declaration, id);
		assert.equal(d.name, op);
		assert.equal(d.kind, "function");
		assert.equal(d.mutability, "immutable");
		assert.equal(d.failure.unexpected, "poison-runtime");
		assert.equal(d.resultMode, "value");
		assert.equal(d.parameters.length, parameters.length);
		assert.deepEqual(d.typeParameters, []);
		assert.ok(!reserved.has(method));
		reserved.add(method);
		for(const [i, code] of parameters.entries())
		{
			const p = d.parameters[i], handle = code.startsWith("lean:");
			assert.deepEqual(p.type, type(code));
			assert.equal(p.ownership, handle ? "borrow" : "copy");
			assert.deepEqual(p.lifetime, handle ? { scope: "call", anchor: null } : null);
			assert.equal(p.optional, false);
		}
		assert.deepEqual(d.result.type, type(result));
		assert.equal(d.result.ownership, ownership);
		const anchor = ownership === "borrow" ? d.parameters[0].name : null;
		const lifetime = ownership === "copy" ? null : { anchor, scope: anchor ? "parameter" : "explicit" };
		assert.deepEqual(d.result.lifetime, lifetime);
		const site = {
			binding: d.id
			, parameterSites: parameters.map((_, i) => id + ".parameters[" + i + "]")
			, resultSite: id + ".result"
			, op: d.name
			, method
			, action
			, parameters
			, result
			, ownership
			, lifetime
			, declaration: hash(d)
		};
		return { ...site, identity: hash(site) };
	});
	return {
		kind: "vo-browser-selection"
		, version: 1
		, role
		, irVersion: ir.schemaVersion
		, ir: hash(ir)
		, component: ir.component.id, resource, types: hash(ir.types), sites
		, checks: ["session", "worker", "site", "owner", "anchor", "generation", "liveness", "abort"]
		, lifetime: ["borrow", "retain", "snapshot", "dispose", "retire"]
	};
}

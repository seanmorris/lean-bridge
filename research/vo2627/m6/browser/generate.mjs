/**
 * Emit public ES modules, declarations and the worker operation table.
 * Each call target comes from the authenticated selection in selection.mjs.
 *
 * @file
 */
import assert from "node:assert/strict";
import { names } from "./selection.mjs";

const string = JSON.stringify;
const header = id => "// Generated browser View " + id + "\n";
const methods = (selection, ticket) => {
	const roots = {}, view = { retain: ["owner", 0] }, scope = {}, owner = { dispose: ["copy", 0] };
	const lines = [], types = [], fields = [];
	const add = (name, args, code, params, returns, output) => {
		lines.push(name + ": (" + args + ") => " + code);
		types.push({ name, params, returns });
		view[name] = [output, params.length];
	};
	for(const site of selection.sites)
	{
		const { method, op, action, parameters, result } = site;
		const access = "api." + op;
		const arg = parameters[1] === "nat" ? "index: number" : "key: string";
		const call = access + "(h, key)";
		switch(action)
		{
			case "construct":
				roots[method] = [ticket ? "scope" : "owner", parameters.length];
				break;
			case "bundle": break;
			case "anchor": scope[method] = ["view", 0]; break;
			case "field":
			case "snapshot":
			{
				const type = action === "snapshot" ? "YamlType" : result === "nat" ? "bigint" : "string";
				const read = access + (ticket ? "(h.get())" : "(h)");
				if(ticket) fields.push(method + ": " + read);
				add(method, "", "ops.read(self(), " + string(method) + ", (api,h) => " + read + ")", [], type, "copy");
				break;
			}
			case "child":
			{
				const child = result.startsWith("result:") ? "ops.unwrap(" + call + ")" : call;
				add(method, "key", "ops.child(self(), " + string(method) + ", key, (api,h,key) => " + child + ")"
					, [arg], "View | undefined", "optional");
				break;
			}
			case "edit":
				add(method, "key,next", "ops.edit(self(), " + string(method)
					+ ", key, next, (api,h,k,n) => " + access + "(h,k,n))", [arg, "next: View"], "Owner", "owner");
				break;
			default: throw new Error("Unsupported operation");
		}
	}
	if(ticket)
	{
		assert.equal(fields.length, 2);
		add("snapshot", "", "ops.read(self(), 'ticket', (api,h) => ({" + fields.join(",") + "}))"
			, [], "Readonly<{serial: bigint; label: string}>", "copy");
	}
	return {
		lines, types
		, wire: {
			root: { ...roots, stats: ["copy", 0], close: ["close", 0] }
			, scope: { ...scope, ...owner }, view, owner: { ...view, ...owner }
		}
	};
};

const declarations = (types, ticket, remote) => {
	const result = type => remote ? "Promise<" + type + ">" : type;
	const fn = (name, args, returns) => {
		const params = remote ? [...args, "options?: { signal?: AbortSignal }"] : args;
		return "  " + name + "(" + params.join(", ") + "): " + result(returns) + ";";
	};
	const preamble = ticket
		? remote ? "" : 'import type { Bundle, LeanValue } from "@owned/borrows";'
		: 'import type { YamlType } from "@lean-bridge/yaml-views";';
	const root = ticket ? fn("make", ["serial: bigint", "label: string"], "Scope") : fn("parse", ["source: string"], "Owner");
	const close = fn("dispose", [], "boolean");
	return [
		preamble
		, "declare const brand: unique symbol;"
		, "export declare const identity: string;"
		, "export interface View {", "  readonly [brand]: true;"
		, ...types.map(({ name, params, returns }) => fn(name, params, returns))
		, fn("retain", [], "Owner"), "}"
		, "export interface Owner extends View {", close, "}"
		, ...ticket ? ["export interface Scope {", fn("primary", [], "View"), close, "}"] : []
		, "export interface Stats { owners: number; leases: number; hits: number; retired: boolean }"
		, "export interface Session {", root
		, ...ticket && !remote ? [fn("open", ["bundle: LeanValue<Bundle>"], "Scope")] : []
		, fn("stats", [], "Stats"), "  close(): " + result("boolean") + ";", "}"
		, remote ? "export declare function connect(worker: Worker, timeoutMs?: number): Session;"
			: "export declare function createViews(): Session;"
		, ""
	].join("\n");
};

/**
 * Generate the selected client and its worker-side dispatcher.
 *
 * @param plan - Exact installed selection.
 * @param identity - Digest of the measured route and policy.
 */
export function generate(plan, identity)
{
	const ticket = plan.role === "ticket";
	const { lines, types, wire } = methods(plan, ticket);
	const op = name => plan.sites.find(site => site.action === name).op;
	const head = header(identity) + "export const identity = " + string(identity) + ";\n";
	const source = [
		head, "import api from " + string(names[plan.role]) + ";"
		, 'import { bind } from "@vo/browser-runtime";'
		, "const surface = {"
		, "construct: (api,...args) => api." + op("construct") + "(...args),"
		, ...ticket ? [
			"bundle: (api,h) => api.copyValue({ primary:h.get(), spare:{tag:'none'}, peers:[], history:[],"
			, "payload:{count:-1n,bytes:new Uint8Array()} }, {resultOf:" + string(op("bundle")) + "}),"
			, "primary: (api,h) => api." + op("anchor") + "(h),"
			, "roots: ops => ({make:ops.make,open:ops.open}),"
		] : ["roots: ops => ({parse:ops.parse}),"]
		, "view: (ops,self) => ({", lines.join(",\n"), "}) };"
		, "export const createViews = () => bind(api,surface);", ""
	].join("\n");
	const worker = [
		header(identity), 'import { serve } from "@vo/browser-runtime/channel";'
		, "serve(" + string(identity) + ", " + string(wire) + ","
		, '  () => import("./index.mjs").then(client => client.createViews()));', ""
	].join("\n");
	const client = [
		head, 'import { open } from "@vo/browser-runtime/channel";'
		, "export const connect = (worker, timeoutMs) => open(worker, identity, " + string(wire) + ", timeoutMs);"
		, ""
	].join("\n");
	return {
		"index.mjs": source, "client.mjs": client, "worker.mjs": worker
		, "index.d.mts": head.split("export")[0] + declarations(types, ticket, false)
		, "client.d.mts": header(identity) + declarations(types, ticket, true)
	};
}

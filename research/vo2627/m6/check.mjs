/**
 * No View runtime is implemented by this protocol test. Exercise a positive
 * message exchange with test bytes and refuse actual copy-only inventories.
 *
 * @file
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { canonical, digest } from "../m3/common.mjs";
import * as copies from "../m4/admit.mjs";
import * as dictionaries from "../m5/admit.mjs";
import { describe, negotiate } from "./contract.mjs";

const read = name => JSON.parse(readFileSync(new URL(name, import.meta.url)));
const graph = read("../m3/evidence/api.binding-ir.v5.json");
const selection = read("../m5/evidence/dictionary.json");
const hash = object => digest(canonical(object));
const identities = [], denied = [];
const [target, m4, m5] = process.argv.slice(2);
const release = (version, route) => read("../" + version + "/evidence/" + route + "/release.json");
const descriptor = route => describe(release("m5", route), graph, selection);
for(const route of ["ordinary", "reviewed"])
{
	const expected = descriptor(route), request = canonical(expected);
	const deny = (name, call) => {
		assert.throws(call, { name: "AssertionError" });
		denied.push(route + "/" + name);
	};
	assert.equal(expected.sites.length, 7);
	assert.equal(new Set(expected.sites.map(s => s.identity)).size, 7);
	const [raw, dict, map] = [2, 4, 5].map(i => expected.sites[i]);
	assert.equal(raw.type.carrier, dict.type.carrier);
	assert.equal(raw.type.carrier, map.type.carrier);
	assert.equal(raw.type.projection, null);
	assert.notEqual(dict.type.projection, map.type.projection);
	assert.equal(expected.sites[0].constructor, "Probe.accept");
	identities.push(hash(expected));
	assert.equal(negotiate(expected, null, null, null), null);
	const runtime = Buffer.from("protocol-only dummy runtime");
	const component = Buffer.from("protocol-only dummy component");
	const offer = {
		version: 1
		, kind: "vo-view-offer"
		, base: expected.base
		, request: hash(expected)
		, runtime: digest(runtime)
		, component: digest(component)
		, layout: expected.layout
		, lifetime: hash(expected.lifetime), checks: hash(expected.checks)
		, dispatch: expected.sites.map(s => ({ identity: s.identity, operations: s.operations }))
	};
	const measured = { runtime, component, receipt: canonical(offer) };
	const pin = {
		kind: "vo-view-release", version: 1, base: expected.base
		, request: hash(expected), runtime: offer.runtime, component: offer.component
		, receipt: hash(offer)
	};
	assert.deepEqual(negotiate(expected, request, pin, measured), expected);
	deny("copy-only", () => negotiate(expected, request, null, null));
	deny("noncanonical", () => negotiate(expected, request + " ", pin, measured));
	const foreign = descriptor(route === "ordinary" ? "reviewed" : "ordinary");
	deny("cross-route", () => negotiate(expected, canonical(foreign), pin, measured));
	for(const [name, change] of Object.entries({
		direction: s => s.sites[0].result = s.sites[0].passBack
		, constructor: s => s.sites[0].constructor = null
		, alias: s => s.sites[1].type.alias = raw.type.alias
		, raw: s => s.sites[2].operations.push("lookup")
		, substitution: s => s.sites[4].type = map.type
		, path: s => s.sites[6].dictionary[1] = "other"
		, lifetime: s => s.lifetime.child = "own"
		, checks: s => s.checks.splice(2, 1)
		, version: s => ++s.version, ir: s => s.irVersion = 4
	})){
		const altered = structuredClone(expected);
		change(altered);
		deny("request/" + name, () => negotiate(expected, canonical(altered), pin, measured));
	}
	for(const key of ["runtime", "component", "receipt"])
		deny("bytes/" + key, () => negotiate(expected, request, pin, { ...measured, [key]: "changed" }));
	for(const [name, change] of Object.entries({
		version: o => ++o.version, missing: o => o.dispatch.pop()
		, extra: o => o.unchecked = true
		, operation: o => o.dispatch[2].operations.shift()
		, edit: o => o.dispatch[2].operations.push("remove")
		, layout: o => o.layout = foreign.base, base: o => o.base = foreign.base
		, lifetime: o => o.lifetime = null, checks: o => o.checks = null
	})){
		const altered = structuredClone(offer);
		change(altered);
		// Even a newly pinned offer must implement the full selected contract.
		deny("offer/" + name, () => negotiate(expected, request, { ...pin, receipt: hash(altered) }
			, { ...measured, receipt: canonical(altered) }));
	}
	if(target)
	{
		for(const [version, loader, packages] of [["m4", copies, m4], ["m5", dictionaries, m5]])
		{
			const approved = release(version, route);
			for(const host of ["c", "node"])
			{
				const path = resolve(packages, route + "1", host + ".tgz");
				const dir = resolve(target, version, route, host);
				const profile = host === "c" ? host : "node-javascript";
				loader.admitArchive(approved, path, profile, route);
				mkdirSync(dir, { recursive: true });
				execFileSync("tar", ["--no-same-owner", "-xzf", path], { cwd: dir });
				const pkg = join(dir, "package");
				loader.admitInstalled(approved, pkg, profile, route);
				const ordinary = JSON.parse(readFileSync(join(pkg, "receipt.json")));
				assert.equal(negotiate(expected, null, approved, ordinary), null);
				deny(version + "/" + host, () => negotiate(expected, request, approved, ordinary));
				if(host === "node")
				{
					const api = await import(pathToFileURL(join(pkg, "index.mjs")));
					const tree = { kind: "leaf", n: 1n << 256n };
					assert.deepEqual(api.tree(tree), tree);
					assert.notEqual(api.tree(tree), tree);
				}
			}
		}
	}
}
assert.notEqual(...identities);
assert.equal(new Set(denied).size, target ? 58 : 50);
console.log(JSON.stringify({ identities, denied, installed: target ? 8 : 0 }, null, 2));

/**
 * Versioned public names for closed applications. A spelling never enters
 * the closed key and a new alias never displaces an existing binding.
 *
 * @file
 */
import { by, canonical, digest, fail, orderModel, ref } from "./common.mjs";

const short = name => name.split(".").at(-1);
const human = key => short(key.origin.declaration) + key.arguments.map(a => {
	if(a.kind === "nat") return a.value;
	if(a.kind === "instance") return short(a.term.origin.declaration);
	return human(a.key);
}).join("");

/**
 * Form a readable stem and a domain-separated suffix over the entire tuple.
 *
 * @param key - Versioned closed application.
 */
export function defaultName(key)
{
	const stem = human(key).replace(/[^A-Za-z0-9]/gu, "").slice(0, 32);
	const suffix = digest("lean-bridge/closed-name/v1\0" + canonical(key)).slice(0, 12);
	return (stem || "Application") + "X" + suffix;
}

const publicRef = id => ({ kind: "binding", id });
const builtin = key => key.origin.package === "lean-4.37.1";

/**
 * Index every use separately. Stop at an active application, retaining
 * the binding already chosen on that path for the recursive reference.
 *
 * @param input - Verified or independently stated semantic tables.
 * @param overrides - Public name selections pinned to the expected digest.
 */
export function bindingMap(input, overrides = [])
{
	const model = orderModel(input);
	const defs = new Map(model.definitions.map(d => [d.id, d]));
	const types = new Map(), references = [], seenSites = new Set();
	const choices = new Map(), used = new Set();
	for(const [i, o] of overrides.entries())
	{
		const site = "overrides[" + i + "]";
		if(!o || typeof o !== "object" || Object.keys(o).sort().join() !== "expected,id,name"
			|| typeof o.name !== "string" || !/^[A-Za-z][a-zA-Z0-9_]{0,62}$/u.test(o.name))
			fail("override", site, "Expected an exact binding, digest and portable name");
		if(choices.has(o.id)) fail("duplicate-override", site, o.id, choices.get(o.id).site);
		choices.set(o.id, { ...o, site });
	}
	const select = (id, expected, old, locked) => {
		const o = choices.get(id);
		if(!o) return old;
		if(locked) fail("pinned-name", o.site, "A published type spelling cannot be replaced", id);
		if(o.expected !== expected) fail("stale-override", o.site, "Binding identity changed", id);
		used.add(id);
		return o.name;
	};
	const typeBinding = (key, id, alias) => {
		if(!alias && builtin(key)) return null;
		const declaration = key.origin.declaration;
		const generated = !alias && key.arguments.length > 0;
		const source = alias ?? (generated ? null : declaration);
		const publicId = source ? "lean:" + source : "lean:Closed.T" + id;
		const existing = types.get(publicId);
		if(existing)
		{
			if(existing.type.id !== id) fail("retarget", publicId, "One binding names different applications");
			return publicRef(publicId);
		}
		const name = generated ? defaultName(key) : alias ? short(alias) : declaration.split(".").slice(1).join("");
		const role = alias ? "alias" : generated ? "generated" : "declaration";
		types.set(publicId, { id: publicId, type: ref(id), source, role, name: select(publicId, id, name, !generated) });
		return publicRef(publicId);
	};
	const visitSite = root => {
		const aliases = new Map(root.arguments.map(a => [a.site, a]));
		const active = new Map();
		/**
		 * Follow a field or type argument with its own public spelling.
		 *
		 * @param site - Outward path.
		 * @param id - Closed key ID.
		 * @param spelling - Alias selected for this occurrence.
		 * @param lookup - Argument path in the original signature.
		 */
		function walk(site, id, spelling, lookup)
		{
			if(references.length >= 32768 || active.size > 128) fail("binding-budget", site, "Too many public paths");
			if(seenSites.has(site)) fail("duplicate-site", site, "Repeated binding path");
			seenSites.add(site);
			const def = defs.get(id);
			if(!def) fail("missing-type", site, id);
			const cycle = active.get(id);
			const binding = cycle ? cycle.binding : typeBinding(def.key, id, spelling);
			references.push({ site, type: ref(id), binding, backTo: cycle?.site ?? null });
			if(cycle) return;
			active.set(id, { binding, site });
			for(const edge of def.edges)
			{
				const path = site + "." + edge.label;
				const nested = lookup + "." + edge.label.replace(/^payload\[/u, "arguments[");
				const arg = aliases.get(nested);
				if(arg && arg.type.id !== edge.to.id) fail("argument", path, "Wrong occurrence for alias");
				let alias = arg?.alias ?? null;
				if(edge.kind === "parent")
				{
					const choices = model.parents.filter(p => p.owner.id === id && p.site === edge.projection);
					if(choices.length !== 1 || choices[0].type.id !== edge.to.id)
						fail("parent", path, "Missing, ambiguous or retargeted parent", edge.projection);
					alias = choices[0].alias;
				}
				walk(path, edge.to.id, alias, nested);
			}
			active.delete(id);
		}
		walk(root.site, root.type.id, root.alias, root.site);
	};
	const functions = model.declarations.map(d => {
		for(const u of [...d.parameters, d.result]) visitSite(u);
		const signature = digest(canonical(d));
		const site = d.source.declaration;
		return { id: d.id, site, signature, name: select(d.id, signature, short(site), false) };
	});
	for(const [id, o] of choices)
		if(!used.has(id)) fail("unused-override", o.site, "Unknown override", id);
	const sorted = [...types.values()].sort(by("id"));
	for(const group of [sorted, functions])
	{
		const taken = new Map();
		for(const b of group)
		{
			if(taken.has(b.name)) fail("public-conflict", b.site ?? b.id, "Duplicate public spelling " + b.name, taken.get(b.name));
			taken.set(b.name, b.site ?? b.id);
		}
	}
	return { version: 1, types: sorted, functions, references: references.sort(by("site")) };
}

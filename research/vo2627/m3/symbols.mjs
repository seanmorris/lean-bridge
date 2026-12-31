/**
 * Project public spellings into the selected generator's namespace.
 *
 * @file
 */
import { fail } from "./common.mjs";
import { checkHostNames } from "./host-names.mjs";

/**
 * Perl takes function names directly from Lean provenance. An override
 * must fail before emission if that generator would silently ignore it.
 *
 * @param profile - Name of a fixture context.
 * @param bindings - Compiler-verified public tables.
 */
export function hostSymbols(profile, bindings)
{
	if(profile === "perl")
		for(const b of bindings.functions)
			if(b.name !== b.site.split(".").at(-1))
				fail("unsupported-override", b.site, "Perl exports the original Lean name", "rule:perl:declaration");
	return checkHostNames(profile, [
		...bindings.types.map(b => ({ site: b.source ?? b.id, name: b.name, kind: "type" }))
		, ...bindings.functions.map(b => ({ site: b.site, name: b.name, kind: "function" }))
	]);
}

/**
 * Check each operation against the strongest evidence returned by its
 * generator. The C family and Rust value probes expose layout roots.
 *
 * @param profile - Selected context.
 * @param generated - Unmodified generator result.
 * @param symbols - Previously checked public spelling plan.
 */
export function checkFunctions(profile, generated, symbols)
{
	const { functions, layout } = generated.model ?? generated;
	for(const { site, kind, symbol } of symbols)
	{
		if(kind !== "function") continue;
		const id = "lean:" + site;
		let found;
		if(profile === "wit-wasi")
			found = generated.wit.includes("  " + symbol + ": func(");
		else if(/^(?:node|browser)-/u.test(profile))
			found = (generated.files ?? generated)["index.d.ts"].includes("export declare function " + symbol + "(");
		else if(["rust", "c", "cpp"].includes(profile))
			found = layout.roots.some(r => r.bindingId === id && r.name === layout.prefix + "_" + symbol);
		else
			found = functions.some(f => (f.bindingId ?? f.id) === id && f.publicName === symbol);
		if(!found) fail("generator-name", site, "Generator did not honor " + symbol, profile);
	}
}

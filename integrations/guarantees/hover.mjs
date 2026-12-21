/** @file Offline TypeScript overlay for a specific reviewed checkout handoff. */
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { component, digest, packages, snapshot } from "./installed.mjs";

// Reviewed independently of the consumer's installation and map file.
const pin = "3261c84cf8464e436c283b6ce34b726e51aca863770167d320559cad1cdc9393";

/**
 * Read only pinned metadata and return the declarations from that same snapshot.
 *
 * @param modules Flat npm installation directory.
 * @param mapFile Local copy of the reviewed evidence.
 */
export function inspect(modules, mapFile = new URL("discount.json", import.meta.url))
{
	const bytes = readFileSync(mapFile);
	if(digest(bytes) !== pin) throw Error("Unknown guarantee map digest");
	const map = JSON.parse(bytes);
	if(map.schemaVersion !== 1 || map.component !== component) throw Error("Unsupported guarantee map");
	let types;
	for(const name of packages)
	{
		const { tree, files } = snapshot(modules, name);
		if(tree !== map.artifacts[name].tree) throw Error("Installation differs from recorded " + name);
		if(name === component) types = files.get("index.d.ts").toString();
	}
	return { map, types };
}

/**
 * Annotate only explicitly selected functions. Never issue a live verification
 * verdict from a static comment or treat the mapped theorem as a host proof.
 *
 * @param modules Installation to inspect.
 */
export function declarations(modules)
{
	const { map, types } = inspect(modules);
	let overlay = types;
	for(const claim of map.symbols)
	{
		if(claim.conjectureHypotheses.length) throw Error("Conditional conjectures need separate review");
		const original = `/** Call ${claim.lean}. */\nexport function ${claim.symbol}(`;
		if(overlay.split(original).length !== 2) throw Error("Unexpected signature for " + claim.symbol);
		const lines = [
			`Lean theorem: [${claim.theorem}](${claim.proof}). ${claim.summary}`
			, "Assumptions: " + claim.assumes
			, `Runtime checks: ${claim.checks}`
			, `[Lean source](${claim.implementation}) · Recorded receipt ${map.receiptSha256.slice(0, 16)}…`
		];
		const comment = "/**\n * " + lines.join("\n *\n * ") + "\n */";
		overlay = overlay.replace(original, () => comment + "\nexport function " + claim.symbol + "(");
	}
	return overlay;
}

if(process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
{
	const [, , modules, symbol] = process.argv;
	if(!modules) throw Error("Pass a node_modules directory and optionally a symbol");
	if(!symbol) process.stdout.write(declarations(modules));
	else
	{
		const { map } = inspect(modules);
		const claim = map.symbols.find(item => item.symbol === symbol);
		if(!claim) throw Error("No selected claim for this symbol");
		console.log(JSON.stringify({ ...map, symbols: [claim] }, null, 2));
	}
}

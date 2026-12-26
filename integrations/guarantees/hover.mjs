/** @file Offline TypeScript overlay for a specific reviewed checkout handoff. */
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { component, digest, packages, snapshot } from "./installed.mjs";

// Reviewed independently of the consumer's installation and map file.
const pin = "fd19d4ae16032d3308c69a7d978affd4e0ff128690db17ca46612efb6b4b1f65";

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
		const signature = ` */\nexport function ${claim.symbol}(`;
		const marker = ` * Lean: ${claim.lean} (`;
		const end = overlay.indexOf(signature);
		const start = overlay.lastIndexOf("/**", end);
		const insert = overlay.indexOf(marker, start);
		if(end < 0 || overlay.lastIndexOf(signature) !== end || start < 0 || insert < start || insert >= end
			|| overlay.indexOf("*/", start) !== end + 1) throw Error("Unexpected signature for " + claim.symbol);
		const lines = [
			`Lean theorem: [${claim.theorem}](${claim.proof}). ${claim.summary}`
			, "Assumptions: " + claim.assumes
			, `Runtime checks: ${claim.checks}`
			, `[Lean source](${claim.implementation}) · Recorded receipt ${map.receiptSha256.slice(0, 16)}…`
		];
		const addition = " * " + lines.join("\n *\n * ") + "\n *\n";
		overlay = overlay.slice(0, insert) + addition + overlay.slice(insert);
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

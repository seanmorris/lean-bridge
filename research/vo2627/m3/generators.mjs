/**
 * Reuse the pinned #2662 generator entry points. Outputs never leave
 * memory. Import paths come from the local verified fixture inventory.
 *
 * @file
 */
import { readFileSync } from "node:fs";
import { digest, fail } from "./common.mjs";

import { checkFunctions } from "./symbols.mjs";

const inventory = JSON.parse(readFileSync(new URL("../../vo2662/evidence/profiles.json", import.meta.url)));
const profiles = inventory.profiles;
export const hosts = Object.freeze(profiles.map(p => p.id));

/**
 * Invoke one of the existing source generators with its original arguments.
 *
 * @param profile - Pinned generator context.
 * @param ir - Private in-memory copy of the source projection.
 * @param symbols - Required plan in preflight. Omit only in raw generator controls.
 */
export async function runGenerator(profile, ir, symbols)
{
	const row = profiles.find(p => p.id === profile);
	if(!row) fail("profile", "profile", "Unknown host");
	const path = "src/" + row.file;
	const url = new URL("../../../" + path, import.meta.url);
	if(digest(readFileSync(url)) !== inventory.sourceFiles[path]) fail("generator", path, "Source drift");
	const generate = (await import(url.href))[row.entry];
	const args = { c: ["c"], perl: "LeanBridge::Probe", "php-wasm": { integerBits: 32, wordBits: 32 } };
	const output = generate(structuredClone(ir), args[profile]);
	if(symbols) checkFunctions(profile, output, symbols);
	const files = Object.entries(output.files ?? output).filter(([, value]) => typeof value === "string");
	if(!files.length) fail("empty-output", profile, "Generator produced no text");
	return Object.fromEntries(files);
}

/**
 * Record host, width, generator identity and executable entry point.
 *
 * @param profile - Host identifier.
 */
export function generatorIdentity(profile)
{
	const p = profiles.find(item => item.id === profile);
	if(!p) fail("profile", "profile", "Unknown host");
	const { id, context, wordBits, entry, file } = p;
	return { id, context, wordBits, entry, file, sha256: inventory.sourceFiles["src/" + file] };
}

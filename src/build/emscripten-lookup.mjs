/** @file Stage the pinned Emscripten loader with deferred export indexing. */
// @ts-check
import { createHash } from "node:crypto";
import { cp, lstat, mkdir, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { basename, dirname, join, relative, sep } from "node:path";

const library = "src/lib/libdylink.js";
const digest = "37342422027bba9f80c23a8a426217e7cffa3ae2a0a2a1fcdf5416c2ec4316e8";

/**
 * Only a newly added function needs an enumeration index for other threads.
 * Compute it before addFunction can mutate the table. Never cache export keys.
 *
 * @param {string} source - Unmodified 6.0.6 dynamic linker source.
 */
export const deferLookup = source => {
	if(createHash("sha256").update(source).digest("hex") !== digest)
		throw new Error("Unrecognized Emscripten 6.0.6 dynamic linker");
	const edits = [
		["    var newSymIndex;", "    var indexSymbol = symbol;"]
		, ['    newSymIndex = Object.keys(lib.exports).indexOf(symbol);\n    if (newSymIndex == -1 || lib.exports[symbol].stub) {'
			, '    if (!Object.prototype.propertyIsEnumerable.call(lib.exports, symbol) || lib.exports[symbol].stub) {']
		, ["      newSymIndex = Object.keys(lib.exports).indexOf(origSym);", "      indexSymbol = origSym;"]
		, ["        result = addFunction(result, result.sig);"
			, "        var newSymIndex = Object.keys(lib.exports).indexOf(indexSymbol);\n        result = addFunction(result, result.sig);"]
	];
	for(const [before, after] of edits)
	{
		if(source.split(before).length !== 2) throw new Error("Expected exactly one lookup site");
		source = source.replace(before, after);
	}
	return source;
};

/**
 * Create a private compiler tree for dynamic linking. Leave the SDK alone.
 *
 * @param {string} original - Upstream Emscripten directory in the pinned SDK.
 * @param {string} output - New, unoccupied directory outside that SDK.
 */
export const stageLookup = async (original, output) => {
	original = await realpath(original);
	output = join(await realpath(dirname(output)), basename(output));
	if(output === original || output.startsWith(original + sep))
		throw new Error("Stage the compiler outside the Emscripten tree");
	const source = await readFile(join(original, library), "utf8");
	const patched = deferLookup(source);
	await mkdir(output);
	try
	{
		// Nix inputs have read-only directories. Create writable directories
		// for the private compiler and its cache, including the patch target.
		await cp(original, output, {
			recursive: true
			, filter: async path => {
				if(path === join(original, library) || basename(path) === "__pycache__") return false;
				if((await lstat(path)).isDirectory())
					await mkdir(join(output, relative(original, path)), { recursive: true });
				return true;
			}
		});
		await writeFile(join(output, library), patched, { flag: "wx" });
		return { upstream: digest, linked: createHash("sha256").update(patched).digest("hex") };
	}
	catch(error)
	{
		await rm(output, { recursive: true, force: true });
		throw error;
	}
};

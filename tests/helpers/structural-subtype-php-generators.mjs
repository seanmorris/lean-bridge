/**
 * Replay archived PHP APIs with their producer's complete JavaScript closure.
 * No current generator module or historical installation path is used.
 *
 * @file
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, posix } from "node:path";
import { pathToFileURL } from "node:url";
import { moduleSpecifiers } from "./module-closure.mjs";
import { saveLakeFile } from "./lake-workspace.mjs";

const generators = new Map();

/**
 * Import exact Git blobs for the original PHP generator and every relative import.
 *
 * @param producerCommit - Full immutable Git revision authenticated by the archive.
 * @param entry - Generator module used by the original package builder.
 */
const loadGenerators = (producerCommit, entry) => {
	assert.match(producerCommit, /^[a-f0-9]{40}$/u);
	const key = producerCommit + ":" + entry;
	if(!generators.has(key)) generators.set(key, (async () => {
		const sources = new Map();
		const visit = path => {
			assert.ok(path.startsWith("src/") && path.endsWith(".mjs") && posix.normalize(path) === path);
			if(sources.has(path)) return;
			const source = execFileSync("git", ["show", `${producerCommit}:${path}`], { encoding: "utf8", maxBuffer: 16 * 1024 * 1024 });
			// This frozen closure needs neither data-file lookups nor dynamic imports.
			assert.doesNotMatch(source, /\bimport\.meta|\bimport\s*\(/u, path);
			sources.set(path, source);
			for(const specifier of moduleSpecifiers(source, path))
				visit(posix.normalize(posix.join(posix.dirname(path), specifier)));
		};
		visit(entry);
		const directory = await mkdtemp(join(tmpdir(), "lean-bridge-structural-php-producer-"));
		try
		{
			for(const [path, source] of sources) await saveLakeFile(directory, path, source);
			const values = await import(pathToFileURL(join(directory, entry)).href);
			if(entry === "src/backends/php/copied-zend.mjs") return values;
			const model = await import(pathToFileURL(join(directory, "src/backends/php/copied-model.mjs")).href);
			return Object.freeze({ ...values, ...model });
		}
		finally
		{ await rm(directory, { recursive: true, force: true }); }
	})());
	return generators.get(key);
};

/**
 * Load the original native PHP generators for structural subtypes.
 *
 * @param producerCommit - Authenticated Git revision.
 */
export const structuralSubtypePhpGenerators = producerCommit => loadGenerators(producerCommit, "src/backends/php/copied-values.mjs");

/**
 * Rebuild the entire installed PHP-Wasm API, including any checked constructors.
 * Only the producer's Zend adapter knows which helpers it emitted for this IR.
 *
 * @param producerCommit - Authenticated Git revision.
 * @param ir - Binding IR from the checked package.
 */
export const phpWasmPublicApi = async (producerCommit, ir) => {
	const { generateCopiedPhpZendAdapter } = await loadGenerators(producerCommit, "src/backends/php/copied-zend.mjs");
	const api = generateCopiedPhpZendAdapter(ir, { integerBits: 32 })["src/Api.php"];
	assert.equal(typeof api, "string");
	return api;
};

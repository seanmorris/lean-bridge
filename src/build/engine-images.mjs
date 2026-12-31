/**
 * Prebuilt engine images: the pins a CLI release ships, and the definition hash that ties each pin
 * to the exact engine sources that CLI carries. A pin is used only when its hash equals the hash of
 * the engine files beside it, so an image of any other engine definition is never run in its place.
 *
 * @file
 */
import { createHash } from "node:crypto";
import { readFile, readdir, stat } from "node:fs/promises";
import { dirname, isAbsolute, join, normalize } from "node:path";
import { canonicalJson } from "../capsule/node.mjs";
import { CanonicalBuildError } from "./build-error.mjs";

export const engineImagePinsPath = "containers/engine-images.json";
export const engineImagePinsKind = "lean-bridge-engine-images";

const fail = (code, message, options) => {
	throw new CanonicalBuildError(code, message, options);
};
const sha256 = bytes => createHash("sha256").update(bytes).digest("hex");
const exists = path => stat(path).then(() => true, error => {
	if(error.code === "ENOENT") return false;
	throw error;
});

const listFiles = async (root, relative) => {
	const files = [];
	const visit = async directory => {
		for(const entry of await readdir(join(root, directory), { withFileTypes: true }))
		{
			const path = `${directory}/${entry.name}`;
			if(entry.isDirectory()) await visit(path);
			else if(entry.isFile()) files.push(path);
		}
	};
	await visit(relative);
	return files;
};

/**
 * List every file that decides an engine's store path: the flake and its lock, the Nix definitions
 * and the boundaries beside them, the builder entrypoint, every repository path a Nix file names,
 * and every file each engine source boundary admits.
 *
 * @param root - Engine root: a checkout or an installed CLI package.
 */
export const engineDefinitionFiles = async root => {
	const files = new Set(["containers/builder/entrypoint.sh", "flake.lock", "flake.nix"]);
	const definitions = (await readdir(join(root, "nix"))).filter(name => /\.(?:nix|json)$/u.test(name));
	for(const name of definitions) files.add(`nix/${name}`);
	for(const path of [...files].filter(file => file.endsWith(".nix")))
	{
		const source = await readFile(join(root, path), "utf8");
		for(const [literal] of source.matchAll(/(?<![\w.$])\.{1,2}\/[A-Za-z0-9_./-]*[A-Za-z0-9_-]/gu))
		{
			const relative = normalize(join(dirname(path), literal));
			if(relative.startsWith("..") || isAbsolute(relative)) continue;
			const target = join(root, relative);
			if(!(await exists(target))) continue;
			if((await stat(target)).isDirectory())
				for(const file of await listFiles(root, relative)) files.add(file);
			else files.add(relative);
		}
	}
	for(const name of definitions.filter(file => file.endsWith("-source-boundary.json")))
	{
		const boundary = JSON.parse(await readFile(join(root, "nix", name), "utf8"));
		for(const file of boundary.includedFiles ?? []) files.add(file);
		for(const prefix of boundary.includedDirectoryPrefixes ?? [])
			for(const file of await listFiles(root, prefix)) files.add(file);
	}
	return [...files].sort();
};

/**
 * Hash the engine definition files, so a pin made from one source tree matches only that tree.
 *
 * @param root - Directory holding the flake: a checkout or an installed CLI package.
 */
export const engineDefinitionSha256 = async root => {
	// Check the actual tree on every selection, including repeated calls
	// in a long-lived process. A path alone does not identify its contents.
	const records = [];
	for(const path of await engineDefinitionFiles(root))
	{
		let bytes;
		try
		{ bytes = await readFile(join(root, path)); }
		catch(error)
		{
			fail("engine-definition-incomplete", `Engine definition file is unavailable: ${path}`, { details: { path, cause: error.message } });
		}
		records.push({ path, sha256: sha256(bytes) });
	}
	return sha256(canonicalJson({ schemaVersion: 1, files: records }));
};

const exactKeys = (value, keys, label) => {
	if(value === null || typeof value !== "object" || Array.isArray(value)
		|| JSON.stringify(Object.keys(value).sort()) !== JSON.stringify([...keys].sort()))
		fail("invalid-engine-image-pins", `${label} fields must be exactly ${keys.join(", ")}`);
};

/**
 * Read and validate an engine image pin file.
 *
 * @param path - Pin file path.
 */
export const readEngineImagePins = async path => {
	let pins;
	try
	{
		pins = JSON.parse(await readFile(path, "utf8"));
	} catch(error)
	{
		fail("invalid-engine-image-pins", `Engine image pins are unavailable or invalid: ${path}`, { details: { cause: error.message } });
	}
	return validateEngineImagePins(pins);
};

export const imageEngines = Object.freeze([
	"component-build-engine", "native-build-engine", "native-build-engine-managed"
	, "native-build-engine-jvm"
	, "native-build-engine-rust"
	, "native-build-engine-wit"
	, "native-build-engine-full"
	, "npm-effects-build-engine"
	, "php-wasm-build-engine"
]);

/**
 * Validate an entire pin set before using it or replacing the installed set.
 *
 * @param pins - Untrusted decoded pin file.
 */
export const validateEngineImagePins = pins => {
	exactKeys(pins, ["schemaVersion", "kind", "repository", "images"], "Engine image pins");
	if(pins.schemaVersion !== 1 || pins.kind !== engineImagePinsKind || !Array.isArray(pins.images))
		fail("invalid-engine-image-pins", "Engine image pins have an unsupported shape");
	if(typeof pins.repository !== "string" || !/^[a-z0-9.-]+(?::[0-9]+)?(?:\/[a-z0-9._-]+)+$/u.test(pins.repository))
		fail("invalid-engine-image-pins", "The engine image repository must be a registry path without a tag");
	const engines = new Set();
	for(const image of pins.images)
	{
		exactKeys(image, ["engine", "engineDefinitionSha256", "enginePath", "digest"], "Engine image pin");
		if(!imageEngines.includes(image.engine) || engines.has(image.engine))
			fail("invalid-engine-image-pins", "Each engine image pin names a distinct engine output");
		if(![image.engineDefinitionSha256, image.enginePath, image.digest].every(value => typeof value === "string")
			|| !/^[0-9a-f]{64}$/u.test(image.engineDefinitionSha256)
			|| !/^\/nix\/store\/[0-9a-z]{32}-[A-Za-z0-9+._?=-]+$/u.test(image.enginePath)
			|| !/^sha256:[0-9a-f]{64}$/u.test(image.digest))
			fail("invalid-engine-image-pins", `The engine image pin for ${image.engine} is malformed`);
		engines.add(image.engine);
	}
	return Object.freeze({ ...pins, images: Object.freeze(pins.images.map(image => Object.freeze({ ...image }))) });
};

/**
 * Choose the pinned image for an engine, or null to build the engine instead. LEAN_BRIDGE_ENGINE_IMAGES
 * set to off always builds; LEAN_BRIDGE_ENGINE_IMAGE_PINS names another pin file, for trials.
 *
 * @param root0 - Selection request.
 * @param root0.engineRoot - Engine root holding the flake and the shipped pins.
 * @param root0.engineOutput - Engine flake output about to run.
 * @param root0.environment - Environment carrying the settings.
 */
export const selectEngineImage = async ({ engineRoot, engineOutput, environment }) => {
	const setting = environment.LEAN_BRIDGE_ENGINE_IMAGES ?? "auto";
	if(setting === "off") return null;
	if(setting !== "auto")
		fail("invalid-engine-images-setting", "LEAN_BRIDGE_ENGINE_IMAGES must be auto or off", {
			hint: "Unset it to use pinned engine images, or set it to off to build every engine from source."
		});
	const override = environment.LEAN_BRIDGE_ENGINE_IMAGE_PINS ?? null;
	const path = override ?? join(engineRoot, engineImagePinsPath);
	if(override === null && !(await exists(path))) return null;
	const pins = await readEngineImagePins(path);
	const pin = pins.images.find(image => image.engine === engineOutput);
	if(pin === undefined) return null;
	// A pin made from different engine sources would run another engine: build this one instead.
	if(pin.engineDefinitionSha256 !== await engineDefinitionSha256(engineRoot)) return null;
	const { engine, enginePath, digest } = pin;
	return Object.freeze({ engine, enginePath, digest, reference: `${pins.repository}@${digest}` });
};

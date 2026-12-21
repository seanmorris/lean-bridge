/** @file Production-only specialization for a closed set of browser packages. */
import { createRequire } from "node:module";
import { readFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { component, digest, specialize } from "./specialize.mjs";

const runtimeName = "@lean-bridge/runtime";
const normalize = file => file.replaceAll("\\", "/");

/**
 * Pin inputs before bundling, including packages loaded by dynamic import.
 *
 * @param dirs Installed package roots.
 */
export async function planRuntime(dirs)
{
	if(!dirs.length) throw Error("List every Lean component, including lazy imports");
	let root;
	const allowed = new Map();
	for(const dir of dirs)
	{
		const side = await component(dir);
		const runtime = dirname(createRequire(join(dir, "package.json")).resolve(runtimeName));
		if(root && root !== runtime) throw Error("Deduplicate the installed Lean runtime first");
		root = runtime;
		if(allowed.has(side.id)) throw Error("Duplicate Lean component: " + side.id);
		allowed.set(side.id, side);
	}
	const parts = [...allowed.values()].sort((a, b) => a.id.localeCompare(b.id, "en"));
	const raw = await readFile(join(root, "runtime-identity.json"));
	const expected = digest(raw);
	const meta = JSON.parse(raw);
	const version = "0.0.0-abi" + meta.metadata.leanBridge.componentScalarAbi + "." + expected;
	const pkg = JSON.parse(await readFile(join(root, "package.json")));
	if(meta.metadata.leanBridge.profile !== "side-lazy" || pkg.name !== runtimeName
		|| pkg.version !== version || pkg.leanBridge.runtimeIdentity !== expected)
		throw Error("Invalid or unsupported Lean runtime");
	for(const side of parts)
	{
		if(side.pkg.dependencies?.[runtimeName] !== version || side.pkg.leanBridge.runtimeIdentity !== expected)
			throw Error("Incompatible Lean runtime for " + side.pkg.name);
	}
	const inputs = parts.map(({ id, integrity, buildHash }) => [id, integrity, buildHash]);
	const files = new Map();
	for(const { path, sha256 } of meta.files)
	{
		if(!/^(?:internal|notices)\/[\w./-]+$|^(?:index\.mjs|LICENSE)$/u.test(path) || path.includes(".."))
			throw Error("Invalid runtime file: " + path);
		const bytes = await readFile(join(root, path));
		if(digest(bytes) !== sha256) throw Error("Runtime file mismatch: " + path);
		files.set(path, bytes);
	}
	const main = files.get("internal/main.wasm");
	const loader = files.get("internal/main.mjs").toString("utf8");
	const { binary, glue } = await specialize(main, loader, parts.map(item => item.bytes));
	const importers = new Set(dirs.map(dir => normalize(join(dir, "internal/runtime.mjs"))));
	return { binary, glue, inputs, root, importers };
}

/**
 * Bind a verified plan to a single Vite output graph.
 *
 * @param getPlan Resolves the plan for the Vite project root.
 */
export function runtimePlugin(getPlan)
{
	let root, plan, used, ref;
	return {
		name: "lean-bridge:specialize"
		, enforce: "pre"
		, apply: "build"
		, /**
		 * Reject unsupported build modes.
		 *
		 * @param config Resolved Vite configuration.
		 */
		configResolved(config) {
			if(config.build.ssr || config.build.watch) throw Error("Use a clean browser build for Lean specialization");
			root = config.root;
		}
		, /** Analyze once per build, never during dev. */
		async buildStart() {
			plan = await getPlan(root);
			ref = undefined;
			used = false;
		}
		, /**
		 * Reject components from outside the declared application.
		 *
		 * @param source Requested module.
		 * @param importer Component loader.
		 */
		async resolveId(source, importer) {
			if(source !== runtimeName) return;
			if(!plan.importers.has(importer)) throw Error("Unlisted Lean component: " + importer);
			const result = await this.resolve(source, importer, { skipSelf: true });
			if(!result || result.external) throw Error("Bundle the Lean runtime; do not externalize it");
			const dir = dirname(result.id);
			if(dir !== plan.root || normalize(join(dir, "index.mjs")) !== result.id)
				throw Error("Unexpected Lean runtime: " + result.id);
			return result;
		}
		, /**
		 * Replace the runtime entry and its generated loader.
		 *
		 * @param id Resolved file name.
		 */
		load(id) {
			if(!plan) return;
			const dir = plan.root;
			if(id === normalize(join(dir, "internal/main.mjs")))
			{
				// Avoid Vite also bundling Emscripten's unused universal fallback URL.
				const fallback = 'new URL("main.wasm",import.meta.url).href';
				if(!ref || !plan.glue.includes(fallback)) throw Error("Unknown Lean Wasm loader");
				return plan.glue.replace(fallback, "import.meta.ROLLUP_FILE_URL_" + ref);
			}
			if(id !== normalize(join(dir, "index.mjs"))) return;
			used = true;
			ref = this.emitFile({ type: "asset", name: "main.wasm", source: plan.binary });
			return `import createMain from "./internal/main.mjs";
import { createComponentRuntime } from "./internal/component-runtime.mjs";
const selected = ${JSON.stringify(plan.inputs)};
const runtime = await createComponentRuntime(createMain, new URL(import.meta.ROLLUP_FILE_URL_${ref}, import.meta.url));
export function loadComponent(descriptor) {
  if (!selected.some(([id, hash, build]) => id === descriptor.id && hash === descriptor.integrity && build === descriptor.buildHash))
    throw Error("Component outside this specialized Lean runtime: " + descriptor.id + ". Rebuild with the full set or disable specialization.");
  return runtime.loadComponent(descriptor);
}`;
		}
		, /** Refuse to claim optimization when the runtime was external. */
		generateBundle() {
			if(!used) throw Error("No bundled Lean runtime. Check your entry points, aliases, and externals.");
		}
	};
}

/**
 * Opt into a fixed application deployment. Development keeps the normal loader.
 *
 * @param options Build-time package list.
 * @param options.components Installed public npm component names.
 */
export function specializeLean({ components })
{
	return runtimePlugin(async root => {
		if(!Array.isArray(components)) throw Error("Expected a list of Lean package names");
		const require = createRequire(resolve(root, "package.json"));
		const dirs = components.map(name => {
			if(!/^(?:@[\w.-]+\/)?[\w-][\w.-]*$/u.test(name)) throw Error("Expected an npm package name");
			return dirname(require.resolve(name));
		});
		return planRuntime(dirs);
	});
}

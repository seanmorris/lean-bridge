/**
 * Implements the canonical build module in the build subsystem.
 *
 * @file
 */

import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import {
	copyFile,
	cp,
	mkdir,
	mkdtemp,
	readFile,
	realpath,
	rename,
	rm,
	stat,
	writeFile,
} from "node:fs/promises";
import {
	basename,
	dirname,
	isAbsolute,
	join,
	relative,
	resolve,
	sep,
} from "node:path";
import { homedir, tmpdir } from "node:os";
import { gunzipSync } from "node:zlib";
import { fileURLToPath, pathToFileURL } from "node:url";

import { ComponentBuildPlanError, createComponentBuildPlan } from "./component-plan.mjs";
import { analyzeLeanProject, inspectLeanProject } from "../analyze/lean-project.mjs";
import { generateCompilerAdapters } from "./compiler-adapters.mjs";
import { prepareComponentCompilationPlan, writeComponentCompilationInputs } from "./component-compilation-plan.mjs";
import { captureLockedLakeProject } from "./lake-workspace.mjs";
import { prepareLakeDependencySnapshot, stagedLakeCaptureName, verifyLakeSnapshotProject, writeLakeDependencySnapshot } from "./lake-dependency-snapshot.mjs";
import { identifyBuildEngine, identifyComponentInputClosure, npmPackRequest, writeEngineExecutionRequest } from "./engine-execution-request.mjs";
import { packageSetReceiptName, readVerifiedPackageSetReceipt, writeBuilderIdentity } from "../release/package-set-receipt.mjs";
import { canonicalJson } from "../capsule/node.mjs";
import { hashBindingIr, parseBindingIr } from "../binding-ir/canonical.mjs";
import { readVerifiedCanonicalBundle } from "../release/canonical-bundle-input.mjs";
import { validateComponentReleaseBundleManifest } from "../release/component-release-bundle.mjs";
import { parsePublicationIndex } from "../release/release-rehearsal.mjs";
import { resolveComponentRuntimeRoot } from "../release/component-runtime-root.mjs";
import { CanonicalBuildError } from "./build-error.mjs";
import { decodeComponentEngineFailure } from "./component-engine-failure.mjs";
import { selectEngineImage } from "./engine-images.mjs";
import { cpanXsPerls } from "./cpan-projection.mjs";
import { readNativeReviewedSource } from "../analyze/reviewed-owned-source.mjs";
import { processBuildRunner } from "./process-runner.mjs";
import { buildNativeProject, preflightNativeProject, usesNativeEffects } from "./native-project.mjs";
import { assertHostToolchain } from "./host-project-source.mjs";
import { buildMultiProfileProject } from "./multi-profile-project.mjs";
import { buildPhpWasmProject } from "./php-wasm-project.mjs";
import { assertPhpWasmIOConfiguration } from "./php-wasm-io-project.mjs";
import { assertPhpWasmSyncHostConfiguration, assertPhpWasmTaskConfiguration } from "../release/php-wasm-task-packages.mjs";
import { readVerifiedPhpWasmCompilerInputs } from "../release/php-wasm-compiler-inputs.mjs";
import { buildOwnedJavaScriptProject, usesOwnedJavaScript } from "./javascript-wasm-owned-project.mjs";
import { readExportConfiguration } from "../analyze/export-configuration.mjs";
import { buildJavaScriptIOProject } from "./javascript-wasm-io-project.mjs";
import { prepareLakeEntryIntent, writeLakeEntryInputs } from "./lake-entry-intent.mjs";

export { CanonicalBuildError, processBuildRunner };

const sha256 = value => createHash("sha256").update(value).digest("hex");
const backendNames = new Set(["auto", "docker", "nix"]);
const buildBackendNames = new Set([...backendNames, "host"]);
// The flake defines the component engine and release outputs for x86-64 Linux only.
// Elsewhere Docker runs the same build as linux/amd64.
const nixBuildPlatforms = new Set(["linux/x64"]);
const nativeBuildTargets = ["c", "cpp", "nuget", "maven", "rubygems", "wit-wasi", "pypi", "cargo", "php-native", "cpan"];

/**
 * What each build route can run on. `isolated` means the route has a Docker or Nix
 * build; `host` means it can build with the Lean and compilers installed on the machine.
 * A route gains `isolated` when its locked engine lands; until then `auto` refuses it.
 */
export const buildRouteCapabilities = Object.freeze({
	"universal-fixture": Object.freeze({ label: "The reference release", isolated: true, host: false })
	, "primitive-npm": Object.freeze({ label: "An npm package of primitive values", isolated: true, host: false })
	, "owned-npm": Object.freeze({ label: "An owned npm package", isolated: true, host: true })
	// Synchronous IO, host imports, threaded tasks and async iterators build in the npm effects
	// engine, which builds its own threaded SDK with its own Emscripten.
	, "npm-effects": Object.freeze({ label: "An npm package with IO, tasks, or host imports", isolated: true, host: true })
	// Ordinary and owned PHP-Wasm build in the PHP-Wasm engine; tasks and host imports build in
	// the npm effects engine, whose toolchain they use.
	, "php-wasm": Object.freeze({ label: "A PHP-Wasm package", isolated: true, host: true })
	, native: Object.freeze({ label: "A native package", isolated: false, host: true })
	, "native-engine": Object.freeze({ label: "A package for a native language", isolated: true, host: true })
	// A combined set builds each member in its own route, so it is isolated when every member
	// is: native packages in the native engine, PHP-Wasm in the PHP-Wasm engine, and npm in the
	// component or npm effects engine.
	, combined: Object.freeze({ label: "A combined package set", isolated: true, host: true })
});
// Native targets each locked native engine output builds, smallest first. The base output has
// C, C++, Python and CPAN (whose XS ships as source, LEAN_BRIDGE_PERL_XS=source-only). Each
// family output adds one toolchain family, so an author downloads only the tools their targets
// need; a set that spans families takes the full output.
const baseEngineTargets = Object.freeze(["pypi", "cpan", "c", "cpp"]);
const nativeEngineProfiles = Object.freeze({
	"native-build-engine": baseEngineTargets
	, "native-build-engine-managed": Object.freeze([...baseEngineTargets, "rubygems", "php-native", "nuget"])
	, "native-build-engine-jvm": Object.freeze([...baseEngineTargets, "maven"])
	, "native-build-engine-rust": Object.freeze([...baseEngineTargets, "cargo"])
	, "native-build-engine-wit": Object.freeze([...baseEngineTargets, "wit-wasi"])
	, "native-build-engine-full": Object.freeze([...baseEngineTargets, "rubygems", "php-native", "nuget", "maven", "cargo", "wit-wasi"])
});
const nativeEngineTargets = nativeEngineProfiles["native-build-engine-full"];
// The smallest engine output whose tools cover every requested native target. A target no
// output covers has no engine, and the request stops.
const nativeEngineOutputFor = targets => Object.keys(nativeEngineProfiles)
	.find(output => targets.every(target => nativeEngineProfiles[output].includes(target === "perl" ? "cpan" : target)))
	?? fail("isolated-build-unavailable", `No native engine builds ${targets.join(", ")}`);
// The flake outputs a build ran, recorded in its identity. Routes without an engine output
// record none.
const routeOutputs = Object.freeze({
	"primitive-npm": "component-build-engine"
	, "owned-npm": "component-build-engine"
	, "npm-effects": "npm-effects-build-engine"
	, "php-wasm": "php-wasm-build-engine"
	, "universal-fixture": "universal-release-bundle"
});
const lockedOutputsFor = (routes, targets) => [...new Set(routes.flatMap(route =>
	route === "native-engine" ? [nativeEngineOutputFor(targets.filter(target => nativeBuildTargets.includes(target)))]
		: Object.hasOwn(routeOutputs, route) ? [routeOutputs[route]] : []))].sort();

/**
 * Decide, before anything is compiled, whether a request builds in an isolated
 * engine or with the host's tools. It runs no command. `auto`, `docker`, and `nix`
 * need a route with an isolated build; `host` needs a route with a host build.
 * Nothing ever falls back from one to the other.
 *
 * @param root0 - Request to classify.
 * @param root0.environment - Environment carrying `LEAN_BRIDGE_BUILD_BACKEND`.
 * @param root0.routes - Routes the request needs; a combined set lists one per member.
 * @param root0.targets - Requested targets, reported in failures.
 */
export const resolveBuildPolicy = ({ environment = process.env, routes, targets = [] }) => {
	// Test suites set LEAN_BRIDGE_REQUIRE_DECLARED_BACKEND=1 so that a real build which never said
	// where it should run fails here, instead of silently taking the default. Authors never set it.
	// It is read from the build's environment and from this process, so a build whose environment
	// was assembled from scratch is still checked.
	const declarationRequired = [environment, process.env].some(source => source.LEAN_BRIDGE_REQUIRE_DECLARED_BACKEND === "1");
	if(declarationRequired && environment.LEAN_BRIDGE_BUILD_BACKEND === undefined)
		fail("undeclared-build-backend", "This build does not declare LEAN_BRIDGE_BUILD_BACKEND, which this test run requires", {
			hint: "Set LEAN_BRIDGE_BUILD_BACKEND to auto, docker, nix, or host in the test's build environment."
		});
	const requested = environment.LEAN_BRIDGE_BUILD_BACKEND ?? "auto";
	if(!buildBackendNames.has(requested))
		fail("invalid-build-backend", `LEAN_BRIDGE_BUILD_BACKEND must be auto, docker, nix, or host; received ${requested}`);
	if(!Array.isArray(routes) || !routes.length || routes.some(route => !Object.hasOwn(buildRouteCapabilities, route)))
		fail("invalid-build-route", "A build request must name known routes");
	const members = [...new Set(routes)];
	const label = members.length === 1 ? buildRouteCapabilities[members[0]].label : "A combined package set";
	const details = { requested, routes: members, targets };
	if(requested === "host")
	{
		const missing = members.filter(route => !buildRouteCapabilities[route].host);
		if(missing.length)
			fail("host-build-unsupported", `${label} has no host build`, {
				hint: members.length === 1 ? "Unset LEAN_BRIDGE_BUILD_BACKEND, or set it to docker or nix."
					: "Build the npm package separately; it builds only in Docker or Nix."
				, details: { ...details, missing }
			});
		return Object.freeze({ requested, mode: "host", routes: members });
	}
	const missing = members.filter(route => !buildRouteCapabilities[route].isolated);
	if(missing.length)
	{
		const hostable = members.every(route => buildRouteCapabilities[route].host);
		fail("isolated-build-unavailable", `${label} cannot be built in Docker or Nix yet`, {
			hint: hostable ? "Set LEAN_BRIDGE_BUILD_BACKEND=host to build with the Lean and compilers installed on this machine. Host-built packages are for local use."
				: "Build the npm package and the other targets separately until every target builds in Docker or Nix."
			, details: { ...details, missing }
		});
	}
	return Object.freeze({ requested, mode: "isolated", routes: members });
};

const fileSha256 = async path => {
	const hash = createHash("sha256");
	for await(const chunk of createReadStream(path)) hash.update(chunk);
	return hash.digest("hex");
};

const executableOnPath = async (command, environment) => {
	if(command.includes("/")) return resolve(command);
	for(const directory of (environment.PATH ?? "").split(":").filter(Boolean))
	{
		const candidate = join(directory, command);
		const found = await stat(candidate).catch(error => {
			if(["ENOENT", "ENOTDIR"].includes(error.code)) return null;
			throw error;
		});
		if(found?.isFile()) return candidate;
	}
	return fail("host-tool-unavailable", `The host build needs ${command}, which is not on PATH`);
};

// Target tools a host build uses, resolved by the same rules the routes use. A tool is
// recorded only when one of its targets is built and the author configured its path;
// a packager that finds its tool on PATH by itself is not recorded.
// Each target's packager runs its tool from the setting, or else the same default it names.
const configuredHostTools = [
	["python", "LEAN_BRIDGE_PYTHON", "pypi", "python3"]
	, ["ruby", "LEAN_BRIDGE_RUBY", "rubygems", "ruby"]
	, ["rustc", "LEAN_BRIDGE_RUSTC", "cargo", "rustc"]
	, ["cargo", "LEAN_BRIDGE_CARGO", "cargo", "cargo"]
	, ["dotnet", "LEAN_BRIDGE_DOTNET", "nuget", "dotnet"]
	, ["javac", "LEAN_BRIDGE_JAVAC", "maven", "javac"]
	, ["php", "LEAN_BRIDGE_PHP", "php-native", "php"]
	, ["wasm-tools", "LEAN_BRIDGE_WASM_TOOLS", "wit-wasi", "wasm-tools"]
];

const describeLockedDefinition = async (engine, { routes, targets }) => Object.freeze({
	engineIdentitySha256: (await identifyBuildEngine(engine)).identitySha256
	, flakeLockSha256: await fileSha256(join(engine, "flake.lock"))
	, outputs: lockedOutputsFor(routes, targets)
});

// The executable's hash identifies a tool; the version line describes it. Emscripten's
// launcher needs its own environment, so its version comes from the file it ships.
const toolVersion = async ({ tool, executable, runner, environment, signal }) => {
	if(tool.startsWith("emcc"))
	{
		const shipped = await readFile(join(dirname(executable), "emscripten-version.txt"), "utf8").catch(() => null);
		if(shipped !== null) return `emcc ${shipped.trim().replaceAll('"', "")}`.slice(0, 256);
	}
	try
	{
		const { stdout, stderr } = await runner.capture({ command: executable, args: ["--version"], env: environment, signal, timeoutMs: 15_000 });
		return (`${stdout || stderr}`.split("\n").map(line => line.trim()).find(Boolean) ?? "unknown").slice(0, 256);
	}
	catch
	{
		signal?.throwIfAborted();
		return "unknown";
	}
};

/**
 * Name and hash each tool a host build will use, before it compiles anything, so the build
 * stops early when a tool is missing. A target's tool comes from its setting or else the
 * packager's default on PATH. Versions come from each tool's `--version`; no path is recorded.
 *
 * @param options - Host build to describe.
 * @param options.routes - Routes the build takes.
 * @param options.targets - Requested targets.
 * @param options.environment - Environment the routes read their tools from.
 * @param options.runner - Process runner for `lean --print-prefix` and `--version`.
 * @param options.project - Source project root.
 * @param options.engine - Engine root holding the default Emscripten SDK.
 * @param options.signal - Abort signal.
 */
const describeHostToolchain = async ({ routes, targets, environment, runner, project, engine, signal }) => {
	// Find lean on the build's PATH before running it, so a missing compiler is named, not a spawn error.
	const leanPrefix = environment.LEAN_BRIDGE_LEAN_PREFIX ?? await (async () => {
		const lean = await executableOnPath("lean", environment).catch(error => {
			if(!["ENOENT", "ENOTDIR"].includes(error.code)) throw error;
			return fail("host-tool-unavailable", "The host build needs lean, which does not exist", {
				hint: "Install Lean 4.37.1, set LEAN_BRIDGE_LEAN_PREFIX, or build in Docker or Nix."
			});
		});
		return (await runner.capture({ command: lean, args: ["--print-prefix"], cwd: project, env: environment, signal })).stdout.trim();
	})();
	const wanted = new Map([["lean", join(leanPrefix, "bin", "lean")]]);
	// Both native routes compile with the C compiler when they build on the host.
	if(routes.includes("native") || routes.includes("native-engine")) wanted.set("cc", environment.CC ?? "cc");
	if(targets.includes("cpp")) wanted.set("c++", environment.CXX ?? "c++");
	if(routes.some(route => route.endsWith("npm")))
		wanted.set("emcc", join(environment.LEAN_BRIDGE_JS_EMSDK ?? join(engine, ".toolchains/emsdk"), "upstream/emscripten/emcc"));
	if(routes.includes("php-wasm") && environment.LEAN_BRIDGE_PHP_EMSDK)
		wanted.set("emcc-php", join(environment.LEAN_BRIDGE_PHP_EMSDK, "upstream/emscripten/emcc"));
	for(const [tool, variable, target, fallback] of configuredHostTools)
		if(targets.includes(target)) wanted.set(tool, environment[variable] ?? fallback);
	// CPAN compiles prebuilt XS with each Perl its packager selects: the listed ones, or the one
	// on PATH. Source-only XS needs none.
	if(targets.includes("cpan"))
	{
		let perls;
		try
		{ perls = cpanXsPerls(environment); }
		catch(error)
		{ fail("invalid-perl-selection", error.message); }
		perls.forEach((perl, index) => wanted.set(index ? `perl-${index + 1}` : "perl", perl));
	}
	const tools = [];
	for(const [tool, command] of wanted)
	{
		signal?.throwIfAborted();
		const executable = await realpath(await executableOnPath(command, environment)).catch(error => {
			if(!["ENOENT", "ENOTDIR"].includes(error.code)) throw error;
			return fail("host-tool-unavailable", `The host build needs ${command}, which does not exist`);
		});
		tools.push({ tool, version: await toolVersion({ tool, executable, runner, environment, signal }), sha256: await fileSha256(executable) });
	}
	return tools;
};

/**
 * Write the builder identity beside the route's package-set receipt and attach what only
 * this run knows (the requested setting, the transport and the platform) to the result.
 * Routes without a package-set receipt, such as primitive npm, return their result unchanged
 * apart from the run details.
 *
 * @param options - Finished build to record.
 * @param options.result - The route's result, with its `output` directory.
 * @param options.policy - The request's build decision.
 * @param options.routes - Routes the build took.
 * @param options.prepared - Engine root and host tools from `prepareBuilderRecord`.
 * @param options.lakeSnapshot - The caller's Lake snapshot, if any.
 * @param options.environment - Environment carrying the requested setting.
 * @param options.signal - Abort signal.
 */
/**
 * Prepare what the builder record needs before anything compiles: for a host build, the
 * identities of its tools, so a missing tool stops the build before any output exists.
 *
 * @param options - Build to prepare for.
 * @param options.policy - The request's build decision.
 * @param options.targets - Requested targets.
 * @param options.environment - Environment the routes read their tools from.
 * @param options.runner - Process runner for the tool queries.
 * @param options.project - Source project root.
 * @param options.engine - Engine root.
 * @param options.signal - Abort signal.
 */
// Host routes that check their own toolchains and cache settings before they compile, with their
// own diagnostics and hints. Their tools are named after the build, once it has used them.
const selfCheckingHostRoutes = new Set(["owned-npm", "npm-effects", "php-wasm"]);
const prepareBuilderRecord = async ({ policy, targets, environment, runner, project, engine, signal }) => {
	if(policy.mode !== "host") return Object.freeze({ engine, toolchain: null });
	const describe = () => describeHostToolchain({ routes: policy.routes, targets, environment, runner, project, engine, signal });
	if(policy.routes.some(route => selfCheckingHostRoutes.has(route)))
		return Object.freeze({ engine, toolchain: undefined, describe });
	return Object.freeze({ engine, toolchain: await describe() });
};

/**
 * Name the transport a finished build ran through. A combined set builds each member in its own
 * engine, so each member keeps its own transport, and the set's is theirs when they agree.
 *
 * @param root0 - What the build reported.
 * @param root0.mode - The request's build mode.
 * @param root0.backend - Backend of a single build.
 * @param root0.members - Member results of a combined build, each with its targets and backend.
 */
export const builderTransport = ({ mode, backend, members }) => {
	const name = value => value === "docker-nix" || value === "docker" ? "docker" : value === "native-nix" || value === "nix" ? "nix" : "isolated";
	if(mode === "host") return Object.freeze({ transport: "host", members: null });
	if(!Array.isArray(members) || !members.length) return Object.freeze({ transport: name(backend), members: null });
	const named = Object.freeze(members.map(member => Object.freeze({ targets: Object.freeze([...member.targets]), transport: name(member.backend) })));
	const distinct = new Set(named.map(member => member.transport));
	return Object.freeze({ transport: distinct.size === 1 ? named[0].transport : "mixed", members: named });
};

const recordBuilder = async ({ result, policy, routes, prepared, lakeSnapshot, environment, signal }) => {
	const output = result?.output;
	const receipt = output && await stat(join(output, packageSetReceiptName)).catch(error => {
		if(error.code === "ENOENT") return null;
		throw error;
	});
	const { transport, members } = builderTransport({ mode: policy.mode, backend: result?.backend, members: result?.members });
	const run = Object.freeze({
		requested: environment.LEAN_BRIDGE_BUILD_BACKEND ?? "auto"
		, transport
		, ...(members ? { members } : {})
		, reason: environment.LEAN_BRIDGE_BUILD_BACKEND === undefined || environment.LEAN_BRIDGE_BUILD_BACKEND === "auto" ? "auto" : "requested"
		, platform: `${process.platform}/${process.arch}`
	});
	if(!receipt?.isFile()) return Object.freeze({ ...result, builder: Object.freeze({ mode: policy.mode, routes, identity: null, run }) });
	const snapshotSha256 = lakeSnapshot?.sha256 ?? result.source?.lakeSnapshotSha256 ?? result.lakeSnapshotSha256 ?? null;
	// The receipt is the authority on the source and targets the packages were built from.
	const receiptDocument = JSON.parse(await readFile(join(output, packageSetReceiptName), "utf8"));
	const identity = await writeBuilderIdentity({
		root: output
		, mode: policy.mode
		, routes
		, targets: receiptDocument.packages.map(pkg => pkg.target)
		, source: receiptDocument.source
		, lakeSnapshot: snapshotSha256 === null ? null : { sha256: snapshotSha256 }
		, definition: policy.mode === "isolated"
			? await describeLockedDefinition(prepared.engine, { routes, targets: receiptDocument.packages.map(pkg => pkg.target) })
			: null
		, toolchain: prepared.toolchain === undefined ? await prepared.describe() : prepared.toolchain
		, signal
	});
	return Object.freeze({ ...result, builder: Object.freeze({ mode: policy.mode, routes, identity, run }) });
};
const installedEngineRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../..");

// Flake outputs the build may run as an engine, with their program names. Nothing else is accepted.
const engineOutputs = Object.freeze({
	"component-build-engine": "lean-bridge-component-engine"
	, "native-build-engine": "lean-bridge-native-engine"
	, "native-build-engine-managed": "lean-bridge-native-engine-managed"
	, "native-build-engine-jvm": "lean-bridge-native-engine-jvm"
	, "native-build-engine-rust": "lean-bridge-native-engine-rust"
	, "native-build-engine-wit": "lean-bridge-native-engine-wit"
	, "native-build-engine-full": "lean-bridge-native-engine-full"
	, "npm-effects-build-engine": "lean-bridge-npm-effects-engine"
	, "php-wasm-build-engine": "lean-bridge-php-wasm-engine"
});

const componentEngineInstallable = async (engineRoot, output = "component-build-engine") => {
	if(!Object.hasOwn(engineOutputs, output)) fail("invalid-engine-output", `Unknown engine output ${output}`);
	const root = resolve(engineRoot);
	let gitWorktree = false;
	try
	{
		const git = await stat(join(root, ".git"));
		gitWorktree = git.isDirectory() || git.isFile();
	} catch(error)
	{
		if(error.code !== "ENOENT") throw error;
	}
	const flake = gitWorktree ? `git+${pathToFileURL(root).href}` : `path:${root}`;
	return `${flake}#${output}`;
};

const fail = (code, message, options) => {
	throw new CanonicalBuildError(code, message, options);
};

const dockerSourceRoot = "/workspace/source";

const optionalText = async path => {
	try
	{ return await readFile(path, "utf8"); }
	catch(error)
	{
		if(error.code === "ENOENT") return null;
		throw error;
	}
};

const mappedTarget = (mapping, source) => {
	const suffix = relative(mapping.source, source);
	if(suffix === ".." || suffix.startsWith(`..${sep}`)) return null;
	return resolve(mapping.target, suffix);
};

/**
 * Finds Git administration and alternate-object directories referenced by a
 * source checkout but not carried by its Docker source bind. Each returned
 * directory must be mounted read-only at the path encoded in the checkout's
 * Git metadata, otherwise a shared clone can be readable on the host and
 * unreadable inside the builder container.
 *
 * @param root - Host source directory mounted at /workspace/source.
 */
export const resolveDockerGitMounts = async root => {
	const source = resolve(root);
	const dotGit = join(source, ".git");
	let dotGitStatus;
	try
	{ dotGitStatus = await stat(dotGit); }
	catch(error)
	{
		if(error.code === "ENOENT") return Object.freeze([]);
		throw error;
	}

	const mappings = [{ source, target: dockerSourceRoot, emitted: false }];
	const candidates = [];
	const addMapping = (hostPath, targetPath) => {
		const mapping = {
			source: resolve(hostPath), target: resolve(targetPath), emitted: true
		};
		if([mapping.source, mapping.target].some(path => path.includes(",")))
		{
			fail("unsupported-docker-mount-path"
				, "Docker Git object paths cannot contain commas");
		}
		const duplicate = mappings.find(item => item.source === mapping.source
			&& item.target === mapping.target);
		if(duplicate === undefined)
		{
			mappings.push(mapping);
			candidates.push(mapping);
		}
		return mapping;
	};

	let gitDirectory, containerGitDirectory;
	if(dotGitStatus.isDirectory())
	{
		gitDirectory = dotGit;
		containerGitDirectory = join(dockerSourceRoot, ".git");
	}
	else if(dotGitStatus.isFile())
	{
		const match = /^gitdir: (.+)\n?$/u.exec(await readFile(dotGit, "utf8"));
		if(match === null)
		{
			fail("unsupported-docker-git-layout"
				, "The source .git file does not name one Git directory");
		}
		gitDirectory = resolve(source, match[1]);
		containerGitDirectory = isAbsolute(match[1])
			? resolve(match[1]) : resolve(dockerSourceRoot, match[1]);
		addMapping(gitDirectory, containerGitDirectory);
	}
	else
	{
		fail("unsupported-docker-git-layout"
			, "The source .git entry must be a file or directory");
	}

	const commonText = await optionalText(join(gitDirectory, "commondir"));
	const commonDirectory = commonText === null
		? gitDirectory : resolve(gitDirectory, commonText.trim());
	const containerCommonDirectory = commonText === null
		? containerGitDirectory
		: resolve(containerGitDirectory, commonText.trim());
	if(commonText !== null)
	{ addMapping(commonDirectory, containerCommonDirectory); }

	const visited = new Set();
	const visitObjectDirectory = async (hostDirectory, containerDirectory) => {
		const key = `${resolve(hostDirectory)}\0${resolve(containerDirectory)}`;
		if(visited.has(key)) return;
		visited.add(key);
		if(visited.size > 64)
		{
			fail("unsupported-docker-git-layout"
				, "The source Git alternate-object closure exceeds 64 directories");
		}
		const alternates = await optionalText(join(hostDirectory, "info", "alternates"));
		if(alternates === null) return;
		for(const entry of alternates.split("\n").filter(Boolean))
		{
			if(entry.includes("\0") || entry.includes("\r"))
			{
				fail("unsupported-docker-git-layout"
					, "The source Git alternates file contains an invalid path");
			}
			const alternateSource = resolve(hostDirectory, entry);
			const alternateTarget = isAbsolute(entry)
				? resolve(entry) : resolve(containerDirectory, entry);
			addMapping(alternateSource, alternateTarget);
			await visitObjectDirectory(alternateSource, alternateTarget);
		}
	};
	await visitObjectDirectory(join(commonDirectory, "objects")
		, join(containerCommonDirectory, "objects"));

	const normalized = candidates.filter(candidate => !mappings.some(other =>
		other !== candidate
		&& mappedTarget(other, candidate.source) === candidate.target
		&& (other.source.length < candidate.source.length
			|| (other.source === candidate.source && !other.emitted))));
	for(const mapping of normalized)
	{
		let status;
		try
		{ status = await stat(mapping.source); }
		catch(error)
		{
			fail("missing-docker-git-object-store"
				, `Docker cannot mount Git object store ${mapping.source}`
				, { details: { cause: error.code ?? error.message } });
		}
		if(!status.isDirectory())
		{
			fail("unsupported-docker-git-layout"
				, `Docker Git path is not a directory: ${mapping.source}`);
		}
	}
	return Object.freeze(normalized.map(({ source: source_, target }) =>
		Object.freeze({ source: source_, target })));
};

const preflightReview = async (root, signal, { ownedGraphs = false, singleHostTarget = false } = {}) => {
	try
	{
		const inventory = await inspectLeanProject(root, { signal });
		// Single native and PHP-Wasm effect builds check the public review in
		// their own reader. The pure reader rejects IO resources and capabilities.
		if(singleHostTarget && usesNativeEffects(inventory.configurationRecord.configuration))
			assertHostToolchain(inventory);
		else await readNativeReviewedSource(root, inventory, signal, ownedGraphs);
		return inventory.configurationRecord;
	}
	catch(error)
	{ fail(error.code ?? "invalid-reviewed-source", error.message, { details: error.details }); }
};

const exactKeys = (value, keys, label) => {
	if(value === null || typeof value !== "object" || Array.isArray(value)) fail("invalid-builder-manifest", `${label} must be an object`);
	const actual = Object.keys(value).sort();
	const expected = [...keys].sort();
	if(JSON.stringify(actual) !== JSON.stringify(expected))
	{
		fail("invalid-builder-manifest", `${label} fields must be closed`, { details: { actual, expected } });
	}
};

const probe = async ({ runner, command, args }) => {
	try
	{
		const result = await runner.capture({ command, args, timeoutMs: 15_000 });
		return { available: true, version: (result.stdout || result.stderr).trim() || "available" };
	} catch(error)
	{
		return { available: false, version: null, reason: error.code === "ENOENT" ? "command-not-found" : error.code ?? "probe-failed" };
	}
};

/**
 * Detects build backend from explicit host capabilities and reports the selection to the isolated component build pipeline.
 *
 * @param root0 - Named inputs and dependency overrides used to detect build backend.
 * @param root0.environment - Environment variables used to resolve tools and policy.
 * @param root0.runner - Process runner used for isolated external commands.
 * @param root0.platform - Host operating system and CPU as `os/arch`; native Nix builds need `linux/x64`.
 */
export const detectBuildBackend = async ({
	environment = process.env
	, runner = processBuildRunner
	, platform = `${process.platform}/${process.arch}`
} = {}) => {
	const requested = environment.LEAN_BRIDGE_BUILD_BACKEND ?? "auto";
	if(requested === "host")
	{
		fail("host-build-unsupported", "This step runs only in Docker or native Nix", {
			hint: "Unset LEAN_BRIDGE_BUILD_BACKEND, or set it to docker or nix."
		});
	}
	if(!backendNames.has(requested))
	{
		fail("invalid-build-backend", `LEAN_BRIDGE_BUILD_BACKEND must be auto, docker, nix, or host; received ${requested}`);
	}
	if(requested === "nix" && !nixBuildPlatforms.has(platform))
	{
		fail("nix-system-unsupported", "Native Nix builds run only on x86-64 Linux", {
			hint: "Use Docker, which runs the same locked build as linux/amd64: set LEAN_BRIDGE_BUILD_BACKEND=docker."
			, details: { platform }
		});
	}
	const dockerCommand = environment.LEAN_BRIDGE_DOCKER ?? "docker";
	const nixCommand = environment.LEAN_BRIDGE_NIX ?? "nix";
	const [docker, nix] = await Promise.all([
		probe({ runner, command: dockerCommand, args: ["info", "--format", "{{.ServerVersion}}"] })
		, probe({ runner, command: nixCommand, args: ["--version"] })
	]);
	const available = { docker, nix };
	if(requested === "docker" && !docker.available)
	{
		fail("docker-unavailable", "Docker was explicitly selected but its daemon is unavailable", {
			hint: "Install and start Docker, or set LEAN_BRIDGE_BUILD_BACKEND=nix."
			, details: available
		});
	}
	if(requested === "nix" && !nix.available)
	{
		fail("nix-unavailable", "Native Nix was explicitly selected but is unavailable", {
			hint: "Install Nix, or set LEAN_BRIDGE_BUILD_BACKEND=docker."
			, details: available
		});
	}
	if(requested === "docker" || (requested === "auto" && docker.available))
	{
		return Object.freeze({ backend: "docker", command: dockerCommand, version: docker.version, available });
	}
	if(requested === "nix" || (requested === "auto" && nix.available && nixBuildPlatforms.has(platform)))
	{
		return Object.freeze({ backend: "nix", command: nixCommand, version: nix.version, available });
	}
	fail("build-tools-unavailable", "Lean Bridge requires Docker or native Nix to run the canonical flake", {
		hint: nixBuildPlatforms.has(platform) ? "Install and start Docker, or install Nix and run with LEAN_BRIDGE_BUILD_BACKEND=nix."
			: "Install and start Docker. Native Nix builds run only on x86-64 Linux."
		, details: { ...available, platform }
	});
};

/**
 * Loads builder manifest, verifies its structure and identity, and returns it to the isolated component build pipeline.
 *
 * @param projectRoot - Filesystem root containing the project.
 */
export const readBuilderManifest = async projectRoot => {
	const directory = join(resolve(projectRoot), "containers", "builder");
	let manifest;
	try
	{
		manifest = JSON.parse(await readFile(join(directory, "manifest.json"), "utf8"));
	} catch(error)
	{
		fail("invalid-builder-manifest", "The pinned builder manifest is missing or invalid", { details: { cause: error.message } });
	}
	exactKeys(manifest, [
		"schemaVersion"
		, "name"
		, "platform"
		, "sourceDateEpoch"
		, "image"
		, "bases"
		, "files"
		, "definitionSha256", "execution", "flakeOutputs"
	], "builder manifest");
	if(manifest.schemaVersion !== 1 || manifest.platform !== "linux/amd64") fail("invalid-builder-manifest", "The builder manifest version or platform is unsupported");
	if(!Number.isSafeInteger(manifest.sourceDateEpoch) || manifest.sourceDateEpoch <= 0) fail("invalid-builder-manifest", "The builder source date epoch is invalid");
	exactKeys(manifest.image, ["localTag", "configSha256", "publishedReference", "publicationStatus"], "builder image");
	if(!/^lean-bridge-builder:[0-9a-f]{16}$/.test(manifest.image.localTag)) fail("invalid-builder-manifest", "The local builder tag is invalid");
	if(!/^[0-9a-f]{64}$/.test(manifest.image.configSha256)) fail("invalid-builder-manifest", "The builder config digest is invalid");
	if(!Array.isArray(manifest.files) || manifest.files.length === 0) fail("invalid-builder-manifest", "The builder file inventory is empty");
	const records = [];
	for(const item of [...manifest.files].sort((left, right) => left.path.localeCompare(right.path)))
	{
		exactKeys(item, ["path", "sha256"], "builder file");
		if(item.path.startsWith("/") || item.path.split("/").includes("..") || !/^[0-9a-f]{64}$/.test(item.sha256))
		{
			fail("invalid-builder-manifest", `Invalid builder file record ${item.path}`);
		}
		const bytes = await readFile(join(directory, item.path));
		const actual = sha256(bytes);
		if(actual !== item.sha256) fail("builder-definition-drift", `Builder file changed: ${item.path}`, { details: { expected: item.sha256, actual } });
		records.push(`${actual}  ${item.path}\n`);
	}
	const identity = sha256(records.join(""));
	if(identity !== manifest.definitionSha256 || !manifest.image.localTag.endsWith(identity.slice(0, 16)))
	{
		fail("builder-definition-drift", "The builder definition identity differs from its file inventory");
	}
	const dockerfile = await readFile(join(directory, "Dockerfile"), "utf8");
	for(const base of manifest.bases)
	{
		if(typeof base.reference !== "string" || !/@sha256:[0-9a-f]{64}$/.test(base.reference) || !dockerfile.includes(base.reference))
		{
			fail("builder-base-drift", `Pinned builder base is absent from Dockerfile: ${base.reference}`);
		}
	}
	if(JSON.stringify(manifest.flakeOutputs) !== JSON.stringify(["universal-release-bundle", "release-rehearsal", ...Object.keys(engineOutputs)]))
	{
		fail("builder-output-drift", "The builder must expose the canonical bundle, release rehearsal, component engine, and native engine flake outputs");
	}
	return Object.freeze({ directory, manifest: Object.freeze(manifest) });
};

const assertOutputIsAbsent = async ({ projectRoot, outputRoot }) => {
	const project = resolve(projectRoot);
	const output = resolve(outputRoot);
	if(output === project || project.startsWith(`${output}${sep}`)) fail("unsafe-build-output", "Build output cannot replace the project or one of its parents");
	try
	{
		await stat(output);
		fail("build-output-exists", `Build output already exists: ${output}`, { hint: "Choose a new empty output path." });
	} catch(error)
	{
		if(error instanceof CanonicalBuildError) throw error;
		if(error.code !== "ENOENT") throw error;
	}
	return output;
};

const runNativeNix = async ({ root, staging, selection, runner, environment }) => {
	const isolatedStore = environment.LEAN_BRIDGE_NIX_STORE ?? null;
	const stagingParent = resolve(staging, "..");
	const storeRoot = isolatedStore === null ? null : resolve(isolatedStore);
	if(storeRoot !== null && (storeRoot === stagingParent || !storeRoot.startsWith(`${stagingParent}${sep}`)))
	{
		fail("unsafe-nix-store", "LEAN_BRIDGE_NIX_STORE must be a child of the generated build staging parent");
	}
	const common = [
		"--extra-experimental-features", "nix-command flakes"
		, ...(environment.LEAN_BRIDGE_NIX_REFRESH === "1" ? ["--refresh"] : [])
		, ...(storeRoot === null ? [] : ["--store", `local?root=${storeRoot}`])
	];
	await runner.capture({
		command: selection.command
		, args: [...common, "build", "--no-link", "--no-write-lock-file", ".#universal-release-bundle"]
		, cwd: root
	});
	const bundle = await runner.capture({
		command: selection.command
		, args: [...common, "path-info", "--no-write-lock-file", ".#universal-release-bundle"]
		, cwd: root
	});
	await runner.capture({
		command: selection.command
		, args: [...common, "build", "--no-link", "--no-write-lock-file", ".#release-rehearsal"]
		, cwd: root
	});
	const packages = await runner.capture({
		command: selection.command
		, args: [...common, "path-info", "--no-write-lock-file", ".#release-rehearsal"]
		, cwd: root
	});
	const bundleStorePath = bundle.stdout.trim().split(/\s+/).at(-1);
	const packagesStorePath = packages.stdout.trim().split(/\s+/).at(-1);
	await cp(bundleStorePath, join(staging, "bundle"), { recursive: true, dereference: true, preserveTimestamps: true });
	await cp(packagesStorePath, join(staging, "packages"), { recursive: true, dereference: true, preserveTimestamps: true });
	await writeFile(join(staging, "build-report.json"), canonicalJson({
		schemaVersion: 1
		, backend: "native-nix"
		, builder: selection.version
		, bundleStorePath
		, packagesStorePath
		, bundlePath: "bundle"
		, packagesPath: "packages"
		, flakeOutputs: ["universal-release-bundle", "release-rehearsal"]
		, sourceReadOnly: true
		, componentBinariesRebuiltByProjection: false
	}));
};

/**
 * Run an engine command and keep its structured failure when the engine reports one.
 *
 * @param runner - Command transport.
 * @param command - Engine command description.
 */
const captureComponentEngine = (runner, command) => runner.capture(command).catch(error => {
	throw decodeComponentEngineFailure(error);
});

/**
 * Runs native component engine and returns a structured result suitable for the isolated component build pipeline.
 *
 * @param root0 - Named inputs and dependency overrides used to run native component engine.
 * @param root0.engineRoot - Filesystem root containing the engine.
 * @param root0.inputRoot - Filesystem root containing the input.
 * @param root0.requestPath - Filesystem path to the request.
 * @param root0.outputRoot - Filesystem root containing the output.
 * @param root0.selection - Resolved build backend selection containing its command, environment, and provenance.
 * @param root0.runner - Process runner used for isolated external commands.
 * @param root0.environment - Environment variables used to resolve tools and policy.
 * @param root0.engineOutput - Flake output to run, from the closed set of engine outputs.
 */
export const runNativeComponentEngine = async ({
	engineRoot
	, inputRoot
	, requestPath
	, outputRoot
	, selection
	, runner
	, environment
	, engineOutput = "component-build-engine"
}) => {
	const installable = await componentEngineInstallable(engineRoot, engineOutput);
	const isolatedStore = environment.LEAN_BRIDGE_NIX_STORE ?? null;
	const common = [
		"--extra-experimental-features", "nix-command flakes"
		, ...(environment.LEAN_BRIDGE_NIX_REFRESH === "1" ? ["--refresh"] : [])
		, ...(isolatedStore === null ? [] : ["--store", `local?root=${resolve(isolatedStore)}`])
	];
	await captureComponentEngine(runner, {
		command: selection.command
		, args: [
			...common
			, "run", "--no-write-lock-file", installable, "--"
			, "--request", resolve(requestPath)
			, "--component", resolve(inputRoot)
			, "--output", resolve(outputRoot)
			, "--engine", resolve(engineRoot)
			, "--backend", "native-nix"
		]
		, cwd: resolve(engineRoot)
		, env: environment
		, timeoutMs: 60 * 60 * 1000
	});
};

const prepareDockerNixClosureCache = async ({ engineRoot, selection, runner, environment, cache, engineOutput = "component-build-engine" }) => {
	if(cache.policy === "off" || selection.available.nix.available !== true) return null;
	const nixCommand = environment.LEAN_BRIDGE_NIX ?? "nix";
	const userCache = environment.XDG_CACHE_HOME ?? join(homedir(), ".cache");
	const root = resolve(environment.LEAN_BRIDGE_DOCKER_NIX_CACHE_ROOT ?? join(userCache, "lean-bridge", "docker-nix"));
	if(root.includes(",")) fail("unsupported-docker-mount-path", "Docker Nix cache path cannot contain commas");
	await mkdir(root, { recursive: true });
	const common = [
		"--extra-experimental-features", "nix-command flakes"
		, ...(cache.policy === "refresh" ? ["--refresh"] : [])
	];
	const installable = await componentEngineInstallable(engineRoot, engineOutput);
	const program = engineOutputs[engineOutput];
	const realized = await runner.capture({
		command: nixCommand
		, args: [...common, "build", "--no-link", "--print-out-paths", "--no-write-lock-file", installable]
		, cwd: resolve(engineRoot)
		, timeoutMs: 60 * 60 * 1000
	});
	const storePath = realized.stdout.trim().split(/\s+/).at(-1);
	if(!new RegExp(`^/nix/store/[0-9a-z]{32}-${program}$`).test(storePath))
	{
		fail("component-engine-store-path-invalid", "Native Nix returned an invalid component engine store path", { details: { storePath } });
	}
	await runner.capture({
		command: nixCommand
		, args: [...common, "copy", "--to", `local?root=${root}&require-sigs=false`, storePath]
		, cwd: resolve(engineRoot)
		, timeoutMs: 60 * 60 * 1000
	});
	const physicalStore = join(root, "nix", "store");
	const programPath = `${storePath}/bin/${program}`;
	try
	{
		await stat(join(root, programPath.replace(/^\/+/, "")));
	} catch(error)
	{
		fail("component-engine-cache-incomplete", "Docker Nix closure cache does not contain the engine program", { details: { root, program: programPath, cause: error.message } });
	}
	return Object.freeze({ physicalStore, program: programPath, storePath });
};

/**
 * Runs docker component engine and returns a structured result suitable for the isolated component build pipeline.
 *
 * @param root0 - Named inputs and dependency overrides used to run docker component engine.
 * @param root0.engineRoot - Filesystem root containing the engine.
 * @param root0.inputRoot - Filesystem root containing the input.
 * @param root0.requestPath - Filesystem path to the request.
 * @param root0.outputRoot - Filesystem root containing the output.
 * @param root0.selection - Resolved build backend selection containing its command, environment, and provenance.
 * @param root0.runner - Process runner used for isolated external commands.
 * @param root0.environment - Environment variables used to resolve tools and policy.
 * @param root0.cache - Cache settings propagated to the isolated build while preserving the requested cache policy.
 * @param root0.engineOutput - Flake output to run, from the closed set of engine outputs.
 */
export const runDockerComponentEngine = async ({
	engineRoot
	, inputRoot
	, requestPath
	, outputRoot
	, selection
	, runner
	, environment
	, cache
	, engineOutput = "component-build-engine"
}) => {
	if(!Object.hasOwn(engineOutputs, engineOutput)) fail("invalid-engine-output", `Unknown engine output ${engineOutput}`);
	if(cache.directory !== null)
	{
		fail("cache-directory-unsupported", "An explicit cache directory requires the native Nix backend", {
			hint: "Select native Nix or omit --cache-directory when Docker is active."
		});
	}
	const builder = await readBuilderManifest(engineRoot);
	const mounts = [
		"--mount"
		, `type=bind,source=${resolve(engineRoot)},target=/workspace/engine,readonly`
		, "--mount"
		, `type=bind,source=${resolve(inputRoot)},target=/workspace/component,readonly`
		, "--mount"
		, `type=bind,source=${resolve(dirname(requestPath))},target=/workspace/request,readonly`
		, "--mount"
		, `type=bind,source=${resolve(dirname(outputRoot))},target=/workspace/output`
	];
	const requestEnvironment = [
		"--env", `LEAN_BRIDGE_REQUEST=/workspace/request/${basename(requestPath)}`
		, "--env", `LEAN_BRIDGE_OUTPUT=/workspace/output/${basename(outputRoot)}`
	];
	const ownerEnvironment = [
		"--env"
		, `LEAN_BRIDGE_OUTPUT_UID=${typeof process.getuid === "function" ? process.getuid() : 0}`
		, "--env"
		, `LEAN_BRIDGE_OUTPUT_GID=${typeof process.getgid === "function" ? process.getgid() : 0}`
	];
	// A pinned image of this exact engine holds the built engine, so the run needs neither the
	// builder image, a Nix closure, nor the network. The digest makes Docker verify every byte.
	const imageOverride = environment.LEAN_BRIDGE_BUILDER_IMAGE ?? null;
	// A builder explicitly selected by the caller, refresh and no-cache all
	// require the ordinary builder path. Never retry an image that failed.
	const prebuilt = cache.policy === "use" && imageOverride === null
		? await selectEngineImage({ engineRoot, engineOutput, environment }) : null;
	if(prebuilt !== null)
	{
		const paths = [engineRoot, inputRoot, dirname(requestPath), dirname(outputRoot)];
		if(paths.some(path => path.includes(","))) fail("unsupported-docker-mount-path", "Docker build paths cannot contain commas");
		await mkdir(dirname(outputRoot), { recursive: true });
		await captureComponentEngine(runner, {
			command: selection.command
			, args: [
				"run", "--rm", "--pull", "missing"
				, "--platform", builder.manifest.platform, "--network", "none"
				, ...mounts, ...requestEnvironment, ...ownerEnvironment
				, prebuilt.reference, "component"
			]
			, cwd: resolve(engineRoot)
			, timeoutMs: 60 * 60 * 1000
		});
		return;
	}
	let image;
	if(imageOverride !== null)
	{
		if(!/@sha256:[0-9a-f]{64}$/.test(imageOverride))
		{
			fail("unpinned-builder-image", "LEAN_BRIDGE_BUILDER_IMAGE must use an immutable sha256 digest");
		}
		image = imageOverride;
	} else
	{
		image = (await buildPinnedBuilderImage({
			projectRoot: engineRoot
			, dockerCommand: selection.command
			, runner
			, builder
			, cachePolicy: cache.policy
		})).image;
	}
	const closureCache = await prepareDockerNixClosureCache({ engineRoot, selection, runner, environment, cache, engineOutput });
	const paths = [engineRoot, inputRoot, dirname(requestPath), dirname(outputRoot), ...(closureCache === null ? [] : [closureCache.physicalStore])];
	if(paths.some(path => path.includes(","))) fail("unsupported-docker-mount-path", "Docker build paths cannot contain commas");
	await mkdir(dirname(outputRoot), { recursive: true });
	await captureComponentEngine(runner, {
		command: selection.command
		, args: [
			"run", "--rm", "--platform", builder.manifest.platform, "--network", "bridge"
			, ...mounts
			, ...(closureCache === null ? [] : ["--mount", `type=bind,source=${closureCache.physicalStore},target=/nix/store,readonly`])
			, ...requestEnvironment
			, ...(closureCache === null ? [] : ["--env", `LEAN_BRIDGE_ENGINE_PROGRAM=${closureCache.program}`])
			// Only a non-default engine is named, so component engine runs keep their exact arguments.
			, ...(engineOutput === "component-build-engine" ? [] : ["--env", `LEAN_BRIDGE_ENGINE_OUTPUT=${engineOutput}`])
			, ...ownerEnvironment
			, image, "component"
		]
		, cwd: resolve(engineRoot)
		, timeoutMs: 60 * 60 * 1000
	});
};

const runDockerNix = async ({ root, staging, selection, builder, runner, environment, cache }) => {
	if(cache.directory !== null)
	{
		fail("cache-directory-unsupported", "An explicit cache directory requires the native Nix backend", {
			hint: "Select native Nix or omit --cache-directory when Docker is active."
		});
	}
	const imageOverride = environment.LEAN_BRIDGE_BUILDER_IMAGE ?? null;
	let image;
	if(imageOverride !== null)
	{
		if(!/@sha256:[0-9a-f]{64}$/.test(imageOverride))
		{
			fail("unpinned-builder-image", "LEAN_BRIDGE_BUILDER_IMAGE must use an immutable sha256 digest");
		}
		image = imageOverride;
	} else image = (await buildPinnedBuilderImage({
		projectRoot: root
		, dockerCommand: selection.command
		, runner
		, builder
		, cachePolicy: cache.policy
	})).image;
	const gitMounts = await resolveDockerGitMounts(root);
	if(root.includes(",") || staging.includes(",")) fail("unsupported-docker-mount-path", "Docker build paths cannot contain commas");
	await runner.capture({
		command: selection.command
		, args: [
			"run", "--rm", "--platform", builder.manifest.platform, "--network", "bridge"
			, "--mount", `type=bind,source=${root},target=/workspace/source,readonly`
			, ...gitMounts.flatMap(mount => [
				"--mount"
				, `type=bind,source=${mount.source},target=${mount.target},readonly`
			])
			, "--mount", `type=bind,source=${staging},target=/workspace/output`
			, "--env"
			, `LEAN_BRIDGE_OUTPUT_UID=${typeof process.getuid === "function" ? process.getuid() : 0}`
			, "--env"
			, `LEAN_BRIDGE_OUTPUT_GID=${typeof process.getgid === "function" ? process.getgid() : 0}`
			, image, "build"
		]
		, cwd: root
		, timeoutMs: 60 * 60 * 1000
		, outputPolicy: "bounded-tail"
		, maximumOutputBytes: 1024 * 1024
	});
};

/**
 * Builds pinned builder image from validated inputs with deterministic output suitable for the isolated component build pipeline.
 *
 * @param root0 - Named inputs and dependency overrides used to build pinned builder image.
 * @param root0.projectRoot - Filesystem root containing the project.
 * @param root0.dockerCommand - Docker-compatible executable used to build the pinned builder image.
 * @param root0.runner - Process runner used for isolated external commands.
 * @param root0.builder - Pinned builder implementation or image metadata used to produce release artifacts.
 * @param root0.cachePolicy - Closed policy selecting reuse, refresh, or complete cache bypass.
 */
export const buildPinnedBuilderImage = async ({
	projectRoot
	, dockerCommand = "docker"
	, runner = processBuildRunner
	, builder = null
	, cachePolicy = "use"
} = {}) => {
	const root = resolve(projectRoot ?? process.cwd());
	const resolvedBuilder = builder ?? await readBuilderManifest(root);
	const image = resolvedBuilder.manifest.image.localTag;
	await runner.capture({
		command: dockerCommand
		, args: [
			"build", "--pull", ...(cachePolicy === "use" ? [] : ["--no-cache"])
			, "--build-arg"
			, `SOURCE_DATE_EPOCH=${resolvedBuilder.manifest.sourceDateEpoch}`
			, "--tag", image
			, resolvedBuilder.directory
		]
		, cwd: root
		, outputPolicy: "bounded-tail"
		, maximumOutputBytes: 1024 * 1024
	});
	const inspected = await runner.capture({
		command: dockerCommand
		, args: ["image", "inspect", "--format", "{{json .Config}}", image]
		, cwd: root
	});
	let config;
	try
	{
		config = JSON.parse(inspected.stdout);
	} catch(error)
	{
		fail("builder-image-inspect-invalid", "Docker returned an invalid builder runtime configuration", {
			details: { cause: error.message }
		});
	}
	const runtimeConfig = {
		cmd: config.Cmd ?? null
		, entrypoint: config.Entrypoint ?? null
		, environment: config.Env ?? []
		, exposedPorts: Object.keys(config.ExposedPorts ?? {}).sort()
		, healthcheck: config.Healthcheck ?? null
		, labels: config.Labels ?? {}
		, onBuild: config.OnBuild ?? []
		, shell: config.Shell ?? null
		, stopSignal: config.StopSignal ?? null
		, user: config.User ?? ""
		, volumes: Object.keys(config.Volumes ?? {}).sort()
		, workingDirectory: config.WorkingDir ?? ""
	};
	const actual = sha256(canonicalJson(runtimeConfig));
	if(actual !== resolvedBuilder.manifest.image.configSha256)
	{
		fail("builder-image-drift", "The locally built builder runtime configuration differs from its reviewed digest", {
			details: { expected: resolvedBuilder.manifest.image.configSha256, actual }
		});
	}
	return Object.freeze({
		image
		, configSha256: actual
		, definitionSha256: resolvedBuilder.manifest.definitionSha256
	});
};

const validateBuildOutput = async staging => {
	const { manifest, manifestSha256 } = await readVerifiedCanonicalBundle(join(staging, "bundle"));
	const index = parsePublicationIndex(await readFile(join(staging, "packages", "publication-index.json"), "utf8"));
	if(index.bundle.canonicalManifestSha256 !== manifestSha256)
	{
		fail("build-package-identity-drift", "Package projections do not name the canonical bundle produced by this build");
	}
	const report = JSON.parse(await readFile(join(staging, "build-report.json"), "utf8"));
	if(report.componentBinariesRebuiltByProjection !== false || report.sourceReadOnly !== true)
	{
		fail("invalid-build-report", "The builder did not preserve the compile-once and read-only source policies");
	}
	return { manifest, manifestSha256, index, report };
};

const selectPublicationTargets = (index, requested) => {
	const selected = requested.length === 0
		? index.packages.filter(item => item.status === "ready")
		: index.packages.filter(item => requested.includes(item.ecosystem) || requested.includes(item.target));
	for(const target of requested)
	{
		if(!index.packages.some(item => item.ecosystem === target || item.target === target))
		{
			fail("unknown-package-target", `The canonical package manifest does not define target ${target}`, {
				hint: `Choose one of: ${index.packages.map(item => item.ecosystem).sort().join(", ")}.`
			});
		}
	}
	const ineligible = selected.filter(item => item.status !== "ready");
	if(ineligible.length > 0)
	{
		fail("package-target-ineligible", `Requested package target ${ineligible[0].ecosystem} is not eligible`, {
			hint: ineligible[0].reason
			, details: { targets: ineligible.map(item => ({ ecosystem: item.ecosystem, target: item.target, reason: item.reason })) }
		});
	}
	return Object.freeze(selected
    .map(item => Object.freeze({ ecosystem: item.ecosystem, target: item.target, name: item.name, version: item.version }))
    .sort((left, right) => left.ecosystem.localeCompare(right.ecosystem)));
};

const readComponentEngineOutput = async ({ executionRoot, request }) => {
	const bundleRoot = join(executionRoot, request.document.output.bundleDirectory);
	const manifestPath = join(bundleRoot, "component-release-bundle.json");
	const reportPath = join(executionRoot, request.document.output.executionReport);
	let manifest;
	let report;
	try
	{
		[manifest, report] = await Promise.all([
			readFile(manifestPath, "utf8").then(JSON.parse)
			, readFile(reportPath, "utf8").then(JSON.parse)
		]);
	} catch(error)
	{
		fail("component-engine-output-invalid", "Component engine did not emit its bundle and execution report", { details: { cause: error.message } });
	}
	validateComponentReleaseBundleManifest(manifest);
	const manifestSha256 = sha256(canonicalJson(manifest));
	if(
		report?.schemaVersion !== 1
    || report.kind !== "lean-bridge-engine-execution-report"
    || report.requestSha256 !== request.sha256
    || report.engineIdentitySha256 !== request.document.engine.identitySha256
    || report.inputClosureSha256 !== request.document.component.inputClosureSha256
    || report.bundleIdentitySha256 !== manifest.identitySha256
    || report.component !== request.document.component.id
    || report.bundleManifestSha256 !== manifestSha256
    || report.sourceReadOnly !== true
    || report.authorizedOutputsOnly !== true
    || report.runtimeBinaryIncluded !== false
	) fail("component-engine-output-invalid", "Component execution report does not match the requested component bundle");
	if(request.document.schemaVersion === 2)
	{
		for(const [name, expected] of [["component-build-plan", report.componentPlanSha256], ["component-compilation-plan", report.compilationPlanSha256]])
			if(sha256(await readFile(join(bundleRoot, `locks/${name}.json`))) !== expected) fail("component-engine-output-invalid", "Compiler-owned plans differ from the execution report");
		const plan = JSON.parse(await readFile(join(bundleRoot, "locks/component-build-plan.json"), "utf8"));
		if(plan.component.id !== request.document.component.id || plan.source.treeSha256 !== request.document.component.sourceTreeSha256 || plan.bindingIr.origin !== "lean-elaborated")
			fail("component-engine-output-invalid", "Compiler-owned component differs from the requested source intent");
	}
	return Object.freeze({ bundleRoot, manifest: Object.freeze(manifest), manifestSha256, report: Object.freeze(report) });
};

const buildPlainComponentProject = async ({
	root
	, engine
	, output
	, componentPlan
	, entryIntent
	, lakeSnapshot
	, selection
	, runner
	, environment
	, targets
	, cache
	, signal
	, onProgress
}) => {
	await mkdir(dirname(output), { recursive: true });
	const workParent = selection.backend === "docker"
		? resolve(environment.LEAN_BRIDGE_DOCKER_STAGING_ROOT ?? tmpdir())
		: tmpdir();
	await mkdir(workParent, { recursive: true });
	const work = await mkdtemp(join(await realpath(workParent), ".lean-bridge-component-work-"));
	let finalStaging;
	const isolatedStore = selection.backend === "nix" && cache.policy === "off" ? `${work}-nix-store` : null;
	try
	{
		finalStaging = await mkdtemp(join(dirname(output), ".lean-bridge-build-"));
		onProgress?.({ phase: "prepare", state: "started", message: "Preparing the verified component input" });
		let analysis, compilationPlan;
		const inputRoot = join(work, "component");
		if(entryIntent) await writeLakeEntryInputs({ intent: entryIntent, outputRoot: inputRoot, signal });
		else
		{
			analysis = await analyzeLeanProject(root, { signal, targets });
			const compilerAdapters = generateCompilerAdapters({ analysis, componentPlan });
			compilationPlan = await prepareComponentCompilationPlan({ projectRoot: root, analysis, componentPlan, compilerAdapters });
			await writeComponentCompilationInputs({ projectRoot: root, outputRoot: inputRoot, analysis, componentPlan, compilerAdapters, lakeSnapshot });
		}
		const requestPath = join(work, "request", "engine-execution-request.json");
		const request = await writeEngineExecutionRequest({
			output: requestPath
			, engineRoot: engine
			, inputRoot
			, componentPlan
			, compilationPlan
			, entryIntent
			, cachePolicy: cache.policy
			, targets
		});
		onProgress?.({ phase: "prepare", state: "completed", message: "Verified component input prepared" });
		signal?.throwIfAborted();
		const effectiveEnvironment = {
			...environment,
			...(isolatedStore !== null
				? { LEAN_BRIDGE_NIX_STORE: isolatedStore }
				: cache.directory === null ? {} : { LEAN_BRIDGE_NIX_STORE: cache.directory }),
			...(cache.policy === "refresh" ? { LEAN_BRIDGE_NIX_REFRESH: "1" } : {}),
		};
		const executionRoot = selection.backend === "docker"
			? join(work, "docker-output", "execution")
			: join(work, "execution");
		onProgress?.({ phase: "compile", state: "started", message: "Compiling the Lean component once" });
		if(selection.backend === "docker")
		{
			await runDockerComponentEngine({
				engineRoot: engine, inputRoot, requestPath, outputRoot: executionRoot
				, selection, runner, environment: effectiveEnvironment, cache
			});
		} else
		{
			await runNativeComponentEngine({ engineRoot: engine, inputRoot, requestPath, outputRoot: executionRoot, selection, runner, environment: effectiveEnvironment });
		}
		signal?.throwIfAborted();
		onProgress?.({ phase: "compile", state: "completed", message: "Lean component compiled against the shared runtime contract" });
		onProgress?.({ phase: "validate", state: "started", message: "Validating component and provenance identities" });
		const checked = await readComponentEngineOutput({ executionRoot, request });
		await cp(checked.bundleRoot, join(finalStaging, "bundle"), { recursive: true, dereference: true, preserveTimestamps: true });
		await cp(join(executionRoot, request.document.output.executionReport), join(finalStaging, "engine-execution-report.json"));
		await cp(requestPath, join(finalStaging, "engine-execution-request.json"));
		if(entryIntent)
		{
			await verifyLakeSnapshotProject({ snapshot: entryIntent.lakeSnapshot, projectRoot: root, signal });
			const fresh = await prepareLakeEntryIntent({ projectRoot: root, lakeSnapshot, signal });
			if(fresh.sha256 !== entryIntent.sha256)
				fail("lake-source-drift", "Project inputs changed during the component build");
		}
		else if(componentPlan.document.schemaVersion === 2)
		{
			if(lakeSnapshot) await verifyLakeSnapshotProject({ snapshot: lakeSnapshot, projectRoot: root, signal });
			const snapshot = lakeSnapshot ?? await captureLockedLakeProject({ projectRoot: root, inputs: analysis.inputs, signal });
			if(snapshot?.sha256 !== componentPlan.document.source.lakeSnapshotSha256)
				fail("lake-source-drift", "Locked project inputs changed during the component build");
		}
		onProgress?.({ phase: "validate", state: "completed", message: "Component and provenance identities validated" });
		await rename(finalStaging, output);
		return Object.freeze({
			schemaVersion: 1
			, backend: selection.backend
			, backendVersion: selection.version
			, output
			, bundle: Object.freeze({
				path: "bundle"
				, component: checked.manifest.component.id
				, manifestSha256: checked.manifestSha256
				, identitySha256: checked.manifest.identitySha256
				, runtime: checked.manifest.runtime
			})
			, targets: Object.freeze([...targets])
			, cache
			, engineIdentitySha256: request.document.engine.identitySha256
			, executionRequestSha256: request.sha256
			, executionReportSha256: sha256(canonicalJson(checked.report))
			, componentPlanSha256: checked.report.componentPlanSha256
			, compilationPlanSha256: checked.report.compilationPlanSha256
			, sourceReadOnly: true
			, componentBinariesRebuiltByProjection: false
		});
	} catch(error)
	{
		if(finalStaging) await rm(finalStaging, { recursive: true, force: true });
		throw error;
	} finally
	{
		await rm(work, { recursive: true, force: true });
		if(isolatedStore !== null) await rm(isolatedStore, { recursive: true, force: true });
	}
};

/**
 * Select the same graph-locked contract for release analysis and build planning.
 *
 * @param root - Universal fixture checkout.
 * @param signal - Optional cancellation signal.
 */
export const inspectUniversalFixture = async (root, signal = undefined) => {
	// The repository's universal fixture has its own package projections.
	// Reviewed contracts in tests and evidence do not select this API.
	const inspected = await inspectLeanProject(root, { signal });
	const graph = JSON.parse(await readFile(join(root, "poc/lean-link-spike/graph-lock.json"), "utf8"));
	const path = "poc/lean-link-spike/bindings/alpha.binding-ir.json";
	const bytes = await readFile(join(root, path));
	const document = parseBindingIr(bytes.toString("utf8"));
	const semanticSha256 = hashBindingIr(document);
	const matching = graph.libraries.filter(library => library.id === document.component.id);
	const binding = matching[0]?.bindingIr;
	if(matching.length !== 1
		|| binding?.path !== "bindings/alpha.binding-ir.json"
		|| binding.sha256 !== sha256(bytes)
		|| binding.semanticSha256 !== semanticSha256
		|| inspected.inputs.find(input => input.path === path)?.sha256 !== sha256(bytes)
	) {
		fail("universal-fixture-binding-ir-mismatch", "The universal fixture requires its exact graph-pinned Alpha contract");
	}
	const analysis = { ...inspected, adapterHints: []
		, bindingIr: { origin: "existing-validated", path, semanticSha256, document } };
	return { analysis, runtime: graph.runtime };
};

// Whether `child` is `parent` or lies inside it.
const insideTree = (parent, child) => {
	const path = relative(parent, child);
	return !isAbsolute(path) && path !== ".." && !path.startsWith(`..${sep}`);
};

/**
 * Run one closed request through a locked engine output and move its result into place. The
 * request pins the configuration, the source tree and the Lake snapshot (the project with the
 * dependency sources its lock pins) by hash. The snapshot's bytes are staged beside the request,
 * and the engine builds from them after checking them against the pinned hash, so the build does
 * not depend on dependency caches in the checkout. Docker runs the engine through the builder
 * image's closed set of outputs; native Nix runs it directly. Nothing runs on the host.
 *
 * @param root0 - The request, its source, and where the engine writes.
 * @param root0.root - Source project root, mounted read-only. It must hold the snapshot's root files.
 * @param root0.lakeSnapshot - A caller's capture of the author's tree, such as the reproducibility
 * gate's, for a clean checkout that has no dependency caches. Without it the project is captured here.
 * @param root0.cache - Cache policy and optional Nix store directory for the engine closure.
 * @param root0.engine - Engine root holding the flake.
 * @param root0.output - Absent output directory.
 * @param root0.environment - Environment carrying the backend selection.
 * @param root0.runner - Process runner for the engine.
 * @param root0.signal - Abort signal.
 * @param root0.onProgress - Progress observer.
 * @param root0.kind - Request kind the engine accepts.
 * @param root0.fields - Request fields beyond the source identity, such as targets.
 * @param root0.engineOutput - Flake output to run, from the closed set.
 * @param root0.message - Progress message while the engine builds.
 * @param root0.stage - Writes inputs the request pins into the request directory, which the
 * engine reads read-only.
 */
const runLockedEngine = async ({ root, engine, output, environment, runner, signal, onProgress, kind, fields = {}, engineOutput, message, stage = null, lakeSnapshot: authorized = undefined, cache = { policy: "use", directory: null } }) => {
	// The cache policy is the component engine's: `use` reuses the engine closure, `refresh` checks
	// it against its sources again, `off` builds it in a private store that is removed afterwards,
	// and a directory names the Nix store to use. A setting no backend can honor stops here.
	if(cache === null || typeof cache !== "object" || !["use", "refresh", "off"].includes(cache.policy))
		fail("invalid-cache-policy", "Build cache policy must be use, refresh, or off");
	const cacheDirectory = cache.directory ?? null;
	if(cacheDirectory !== null && typeof cacheDirectory !== "string") fail("invalid-cache-directory", "Build cache directory must be a path or null");
	if(cache.policy === "off" && cacheDirectory !== null) fail("invalid-cache-policy", "Build cache directory must be null when caching is off");
	const inventory = await inspectLeanProject(root, { signal });
	// A caller's capture, such as the reproducibility gate's, was taken from the author's tree with
	// its locked dependencies. A clean checkout holds only the root files, so those are compared
	// here and the dependencies reach the engine from the capture.
	if(authorized) await verifyLakeSnapshotProject({ snapshot: authorized, projectRoot: root, signal });
	const lakeSnapshot = authorized ?? await prepareLakeDependencySnapshot({ projectRoot: root, includeProject: true, allowMissingLock: true, signal });
	const selectedRunner = signal === undefined ? runner : Object.freeze({ capture: request => runner.capture({ ...request, signal }) });
	onProgress?.({ phase: "backend", state: "started", message: "Preparing the isolated build environment" });
	const selection = await detectBuildBackend({ environment, runner: selectedRunner });
	onProgress?.({ phase: "backend", state: "completed", message: "Isolated build environment ready" });
	// The request and the capture staged beside it stay outside the project and the engine: a
	// capture is never written into a tree it was taken from. Docker has to see the directory, so
	// it honors the same staging root as the component engine, and creates it the same way. The
	// root is resolved before anything is created beside the output, so a root that cannot be
	// used leaves nothing behind.
	const stagingRoot = selection.backend === "docker" && environment.LEAN_BRIDGE_DOCKER_STAGING_ROOT
		? resolve(environment.LEAN_BRIDGE_DOCKER_STAGING_ROOT) : tmpdir();
	await mkdir(stagingRoot, { recursive: true });
	const stagingParent = await realpath(stagingRoot);
	await mkdir(dirname(output), { recursive: true });
	const work = await mkdtemp(join(dirname(output), ".lean-bridge-locked-engine-"));
	let staging = null, privateStore = null;
	try
	{
		// Docker keeps the engine closure in its own cache and cannot take a store directory.
		if(selection.backend === "docker" && cacheDirectory !== null)
			fail("cache-directory-unsupported", "An explicit cache directory requires the native Nix backend", {
				hint: "Select native Nix or omit --cache-directory when Docker is active."
			});
		if(insideTree(root, stagingParent) || insideTree(engine, stagingParent))
			fail("invalid-output-root", "Locked engine staging must be outside the source and engine trees", {
				hint: "Set LEAN_BRIDGE_DOCKER_STAGING_ROOT or TMPDIR to a directory outside the project."
			});
		staging = await mkdtemp(join(stagingParent, ".lean-bridge-locked-request-"));
		const requestPath = join(staging, "request", `${kind.replace(/^lean-bridge-/u, "")}.json`);
		await mkdir(dirname(requestPath));
		if(stage) await stage(dirname(requestPath));
		// The engine builds from these bytes, not from the checkout it is given.
		await writeLakeDependencySnapshot({ snapshot: lakeSnapshot, outputRoot: join(dirname(requestPath), stagedLakeCaptureName), signal });
		await writeFile(requestPath, canonicalJson({
			schemaVersion: 1
			, kind
			, ...fields
			, configurationSha256: inventory.configurationRecord.sha256
			, sourceTreeSha256: inventory.sourceTreeSha256
			, lakeSnapshotSha256: lakeSnapshot.sha256
		}), { flag: "wx" });
		const engineResult = join(work, "output");
		onProgress?.({ phase: "compile", state: "started", message });
		if(selection.backend === "nix" && cache.policy === "off") privateStore = `${staging}-nix-store`;
		const engineRun = {
			engineRoot: engine
			, inputRoot: root
			, requestPath
			, outputRoot: engineResult
			, selection
			, runner: selectedRunner
			, environment: {
				...environment
				, ...(privateStore !== null ? { LEAN_BRIDGE_NIX_STORE: privateStore } : cacheDirectory === null ? {} : { LEAN_BRIDGE_NIX_STORE: cacheDirectory })
				, ...(cache.policy === "refresh" ? { LEAN_BRIDGE_NIX_REFRESH: "1" } : {})
			}
			, engineOutput
		};
		if(selection.backend === "docker") await runDockerComponentEngine({ ...engineRun, cache: { policy: cache.policy, directory: cacheDirectory } });
		else await runNativeComponentEngine(engineRun);
		signal?.throwIfAborted();
		onProgress?.({ phase: "compile", state: "completed", message: "Locked engine build finished" });
		await rename(engineResult, output);
		// The builder record names the Lake snapshot the request pinned, dependencies included.
		return Object.freeze({ backend: selection.backend === "docker" ? "docker-nix" : "native-nix", lakeSnapshotSha256: lakeSnapshot.sha256 });
	}
	finally
	{
		await rm(work, { recursive: true, force: true });
		if(staging) await rm(staging, { recursive: true, force: true });
		if(privateStore) await rm(privateStore, { recursive: true, force: true });
	}
};

/**
 * Build native packages in the smallest native engine output that covers the targets.
 *
 * @param root0 - Build request.
 * @param root0.root - Source project root.
 * @param root0.engine - Engine root holding the flake.
 * @param root0.outputRoot - Absent output directory, or null for the default.
 * @param root0.environment - Environment carrying the backend selection.
 * @param root0.runner - Process runner for the engine.
 * @param root0.targets - Native targets, each one the engine builds.
 * @param root0.signal - Abort signal.
 * @param root0.onProgress - Progress observer.
 * @param root0.lakeSnapshot - A caller's capture of the author's tree, staged for the engine in place of a new one.
 * @param root0.cache - Cache policy and optional Nix store directory for the engine closure.
 */
const buildNativeProjectInEngine = async ({ root, engine, outputRoot, environment, runner, targets, signal, onProgress, lakeSnapshot, cache }) => {
	if(targets.some(target => !nativeEngineTargets.includes(target)))
		fail("isolated-build-unavailable", `The native engine does not build ${targets.filter(target => !nativeEngineTargets.includes(target)).join(", ")}`);
	// A request the engine would refuse, such as reviewed inputs or invalid settings, stops here
	// with the same code, before any Docker or Nix probe.
	await preflightNativeProject({ projectRoot: root, targets, signal });
	const output = await assertOutputIsAbsent({
		projectRoot: root
		, outputRoot: outputRoot ?? join(root, targets.length === 1 && targets[0] === "cpan" ? "build/lean-bridge-perl" : "build/lean-bridge-native")
	});
	const { backend, lakeSnapshotSha256 } = await runLockedEngine({
		root
		, engine
		, output
		, environment
		, runner
		, signal
		, onProgress
		, lakeSnapshot
		, cache
		, kind: "lean-bridge-native-build-request"
		, fields: { targets }
		, engineOutput: nativeEngineOutputFor(targets)
		, message: "Building native packages in the locked engine"
	});
	const manifest = JSON.parse(await readFile(join(output, "native-release.json"), "utf8"));
	return Object.freeze({ schemaVersion: 1, project: root, output, targets, ...manifest, backend, lakeSnapshotSha256 });
};

/**
 * Package verified compiler output with the component engine's Node, never the caller's.
 * The host checks the archives before copying them into the private release staging tree.
 *
 * @param options - Source, runtime, destination and build transport.
 * @param options.componentRoot - Verified owned component, or use bundleRoot instead.
 * @param options.bundleRoot - Verified copied component bundle.
 * @param options.runtimeRoot - Prepared browser runtime.
 * @param options.outputRoot - New npm handoff directory.
 * @param options.engineRoot - CLI engine sources.
 * @param options.environment - Build environment.
 * @param options.runner - Command transport.
 * @param options.selection - Already selected backend, when compiling and packing together.
 * @param options.cache - Engine closure cache policy.
 * @param options.privateStore - Reuse only the invoking compiler's private cache-off store.
 * @param options.signal - Cancellation signal.
 */
export const packIsolatedNpm = async ({
	componentRoot
	, bundleRoot
	, runtimeRoot
	, outputRoot
	, engineRoot = installedEngineRoot
	, environment = process.env
	, runner = processBuildRunner
	, selection
	, cache = { policy: "use" }
	, privateStore
	, signal
}) => {
	signal?.throwIfAborted();
	if(Boolean(componentRoot) === Boolean(bundleRoot)) fail("invalid-npm-pack-request", "Expected one compiled npm input");
	const inputRoot = resolve(componentRoot ?? bundleRoot);
	const profile = componentRoot ? "owned" : "copied";
	const transport = selection ?? await detectBuildBackend({ environment, runner });
	const parent = await realpath(transport.backend === "docker" && environment.LEAN_BRIDGE_DOCKER_STAGING_ROOT
		? environment.LEAN_BRIDGE_DOCKER_STAGING_ROOT : tmpdir());
	if(insideTree(inputRoot, parent) || insideTree(engineRoot, parent))
		fail("invalid-output-root", "npm packing must stage outside compiler inputs and the engine");
	const work = await mkdtemp(join(parent, ".lean-bridge-npm-pack-"));
	try
	{
		const requestPath = join(work, "request/npm-pack-request.json");
		const runtime = join(work, "request/runtime");
		const output = join(work, "output/npm");
		await mkdir(runtime, { recursive: true });
		await mkdir(dirname(output));
		for(const name of ["main.mjs", "main.wasm"]) await copyFile(join(runtimeRoot, name), join(runtime, name));
		const request = await npmPackRequest(profile, engineRoot, inputRoot, runtime);
		await writeFile(requestPath, canonicalJson(request), { flag: "wx" });
		const options = {
			engineRoot, inputRoot, requestPath, outputRoot: output, selection: transport
			, runner: { capture: command => runner.capture({ ...command, signal }) }
			, cache: { ...cache, directory: cache.directory ?? null }
			, environment: {
				...environment
				, ...(cache.policy === "off" ? { LEAN_BRIDGE_NIX_STORE: privateStore ?? join(work, "store") }
					: cache.directory ? { LEAN_BRIDGE_NIX_STORE: cache.directory } : {})
				, ...(cache.policy === "refresh" ? { LEAN_BRIDGE_NIX_REFRESH: "1" } : {})
			}
		};
		if(transport.backend === "docker") await runDockerComponentEngine(options);
		else await runNativeComponentEngine(options);
		signal?.throwIfAborted();
		if(canonicalJson(request) !== canonicalJson(await npmPackRequest(profile, engineRoot, inputRoot, runtime)))
			fail("invalid-engine-output", "Inputs changed during npm packaging");
		const contents = await identifyComponentInputClosure(output);
		const { receipt } = await readVerifiedPackageSetReceipt({ receiptPath: join(output, packageSetReceiptName), signal });
		const allowed = new Set([packageSetReceiptName, `${packageSetReceiptName}.sha256`]);
		for(const pkg of receipt.packages) for(const item of pkg.artifacts) allowed.add(item.path);
		if(bundleRoot)
		{
			allowed.add("component-package-receipt.json");
			allowed.add("verify-component-package-receipt.mjs");
		}
		if(receipt.packages.length !== 2 || contents.files.some(({ path }) => !allowed.has(path)
			&& !path.startsWith("runtime/package/") && !path.startsWith("component/package/")))
			fail("invalid-engine-output", "Unexpected npm packaging output");
		const shipped = await readShippedJavaScriptRuntime({ output, manifest: { ...receipt, packageSet: packageSetReceiptName }, threaded: false });
		if(shipped.moduleSha256 !== await fileSha256(join(runtime, "main.mjs"))
			|| shipped.wasmSha256 !== await fileSha256(join(runtime, "main.wasm")))
			fail("invalid-engine-output", "The npm package ships a different prepared runtime");
		await cp(output, outputRoot, { recursive: true, errorOnExist: true, force: false });
		const result = { output: outputRoot, runtimeIdentity: receipt.profiles[0].runtimeIdentity };
		if(bundleRoot) result.report = JSON.parse(await readFile(join(output, "component-package-receipt.json")));
		return result;
	}
	finally
	{
		await rm(work, { recursive: true, force: true });
	}
};

// Release manifests the npm effects build writes, one per profile.
const npmEffectsManifests = [
	"javascript-wasm-io-release.json"
	, "javascript-wasm-host-release.json"
	, "javascript-wasm-task-release.json"
	, "php-wasm-host-release.json"
	, "php-wasm-task-release.json"
];

// npm packages with synchronous IO, host imports, tasks, or async iterators build on the effects
// route and embed the shared JavaScript runtime; everything else is a component package.
const npmEffectsConfiguration = configuration => Boolean(configuration.taskExports?.length || configuration.asyncIterators?.length
	|| configuration.hostImports || Object.hasOwn(configuration, "nativeEffects"));

/**
 * Whether an npm build of this project takes the effects route. A configuration that cannot be
 * read answers false, so the build itself reports the problem.
 *
 * @param root0 - Project to inspect.
 * @param root0.projectRoot - Lean project root.
 * @param root0.signal - Abort signal.
 */
export const selectsNpmEffects = async ({ projectRoot, signal = undefined }) => {
	const record = await readExportConfiguration(projectRoot, { signal }).catch(() => {
		signal?.throwIfAborted();
		return null;
	});
	return record !== null && npmEffectsConfiguration(record.configuration);
};

/**
 * Read named regular files from a gzip-compressed ustar archive, such as an npm package a release
 * ships. A name the archive does not hold is left out of the result.
 *
 * @param archive - Archive bytes.
 * @param names - Entry paths to read.
 */
const tarGzEntries = (archive, names) => {
	const tar = gunzipSync(archive, { maxOutputLength: 512 * 1024 * 1024 });
	const wanted = new Set(names), found = new Map();
	for(let offset = 0; offset + 512 <= tar.length;)
	{
		const header = tar.subarray(offset, offset + 512);
		if(header.every(byte => byte === 0)) break;
		const field = (start, length) => {
			const bytes = header.subarray(start, start + length), end = bytes.indexOf(0);
			return bytes.subarray(0, end < 0 ? length : end).toString("utf8");
		};
		const size = Number.parseInt(field(124, 12).trim(), 8);
		if(!Number.isSafeInteger(size) || size < 0) fail("invalid-engine-output", "A shipped package archive has an invalid entry size");
		const prefix = field(345, 155), path = prefix ? `${prefix}/${field(0, 100)}` : field(0, 100);
		// Type "0" is a regular file.
		if(header[156] === 48 && wanted.has(path)) found.set(path, Buffer.from(tar.subarray(offset + 512, offset + 512 + size)));
		offset += 512 + Math.ceil(size / 512) * 512;
	}
	return found;
};

/**
 * Hash the runtime module and Wasm a finished npm effects build shipped, read from its runtime
 * package: `main.mjs` and `main.wasm`, or `task.mjs` and `task.wasm` for tasks and async iterators.
 * These are the bytes a consumer installs, so the builder record never names a runtime the
 * package does not embed.
 *
 * @param root0 - Finished build.
 * @param root0.output - Release directory the engine wrote.
 * @param root0.manifest - Its release manifest.
 * @param root0.threaded - Whether the project has tasks or async iterators.
 */
const readShippedJavaScriptRuntime = async ({ output, manifest, threaded }) => {
	const invalid = message => fail("invalid-engine-output", message);
	const relativePath = value => typeof value === "string" && !isAbsolute(value)
		&& value.split("/").every(part => part && part !== "." && part !== "..");
	const runtimes = Array.isArray(manifest.packages) ? manifest.packages.filter(pkg => pkg?.role === "runtime") : [];
	const artifact = runtimes.length === 1 && runtimes[0].artifacts?.length === 1 ? runtimes[0].artifacts[0] : null;
	if(!artifact || !relativePath(artifact.path) || !relativePath(manifest.packageSet))
		invalid("The npm release must name exactly one shipped runtime package");
	const archive = await readFile(join(output, dirname(manifest.packageSet), artifact.path));
	const sha256 = bytes => createHash("sha256").update(bytes).digest("hex");
	if(sha256(archive) !== artifact.sha256) invalid("The shipped runtime package differs from the release's record of it");
	const stem = threaded ? "task" : "main";
	const files = tarGzEntries(archive, [`package/internal/${stem}.mjs`, `package/internal/${stem}.wasm`]);
	if(files.size !== 2) invalid(`The shipped runtime package does not embed ${stem}.mjs and ${stem}.wasm`);
	return { moduleSha256: sha256(files.get(`package/internal/${stem}.mjs`)), wasmSha256: sha256(files.get(`package/internal/${stem}.wasm`)) };
};

/**
 * Build a package with synchronous IO, host imports, tasks or async iterators in the locked npm
 * effects engine: an npm package, or a PHP-Wasm package of class bindings over the same
 * JavaScript-Wasm runtime. The engine builds both with one toolchain and threaded SDK.
 *
 * @param root0 - Build request.
 * @param root0.target - The package target: "npm", or "php-wasm" for PHP class bindings.
 * @param root0.root - Source project root.
 * @param root0.engine - Engine root holding the flake.
 * @param root0.outputRoot - Absent output directory, or null for the default.
 * @param root0.environment - Environment carrying the backend selection.
 * @param root0.runner - Process runner for the engine.
 * @param root0.signal - Abort signal.
 * @param root0.onProgress - Progress observer.
 * @param root0.lakeSnapshot - A caller's capture of the author's tree, staged for the engine in place of a new one.
 * @param root0.cache - Cache policy and optional Nix store directory for the engine closure.
 */
const buildNpmEffectsInEngine = async ({ root, engine, outputRoot, environment, runner, signal, onProgress, target = "npm", lakeSnapshot, cache }) => {
	const output = await assertOutputIsAbsent({ projectRoot: root, outputRoot: outputRoot ?? join(root, "build/lean-bridge-release") });
	// A package with tasks or async iterators embeds the threaded runtime, which the engine builds
	// from its own flake, so the request pins no prepared runtime for it. Every other package
	// embeds the installed CLI's prepared single-threaded runtime, which the engine does not
	// compile. That one goes in beside the request, pinned by hash.
	const { configuration } = await readExportConfiguration(root, { signal });
	const threaded = Boolean(configuration.taskExports?.length || configuration.asyncIterators?.length);
	const runtimeRoot = threaded ? null : await resolveComponentRuntimeRoot({ engineRoot: engine, environment });
	const runtime = threaded ? null : {
		mainModuleSha256: await fileSha256(join(runtimeRoot, "main.mjs"))
		, mainWasmSha256: await fileSha256(join(runtimeRoot, "main.wasm"))
	};
	const { backend, lakeSnapshotSha256 } = await runLockedEngine({
		root
		, engine
		, output
		, environment
		, runner
		, signal
		, onProgress
		, lakeSnapshot
		, cache
		, kind: "lean-bridge-npm-effects-build-request"
		, fields: { runtime, target }
		, engineOutput: "npm-effects-build-engine"
		, message: `Building the ${target === "npm" ? "npm" : "PHP-Wasm"} package in the locked engine`
		, stage: threaded ? null : async directory => {
			await mkdir(join(directory, "runtime"));
			for(const name of ["main.mjs", "main.wasm"]) await copyFile(join(runtimeRoot, name), join(directory, "runtime", name));
		}
	});
	const present = [];
	for(const name of npmEffectsManifests)
		if(await stat(join(output, name)).catch(error => { if(error.code === "ENOENT") return null; throw error; })) present.push(name);
	if(present.length !== 1) fail("invalid-engine-output", "The npm effects engine must write exactly one release manifest");
	const manifest = JSON.parse(await readFile(join(output, present[0]), "utf8"));
	// The record names the runtime the package ships, hashed from the shipped runtime package. A
	// single-threaded package must ship the prepared runtime its request pinned. A threaded one
	// ships the engine's own, named with the identity of the SDK the engine built it from.
	const shipped = await readShippedJavaScriptRuntime({ output, manifest, threaded });
	if(threaded !== (typeof manifest.taskInputsSha256 === "string"))
		fail("invalid-engine-output", "The release's profile disagrees with the project's use of tasks and async iterators");
	if(!threaded && (shipped.moduleSha256 !== runtime.mainModuleSha256 || shipped.wasmSha256 !== runtime.mainWasmSha256))
		fail("invalid-engine-output", "The package ships a shared runtime other than the one its build request pinned");
	const sharedRuntime = threaded
		? { taskInputsSha256: manifest.taskInputsSha256, taskModuleSha256: shipped.moduleSha256, taskWasmSha256: shipped.wasmSha256 }
		: runtime;
	// The gate records it for both builds and refuses two builds that shipped different runtimes.
	return Object.freeze({ ...manifest, output, targets: [target], backend, lakeSnapshotSha256, sharedRuntime: Object.freeze(sharedRuntime) });
};

/**
 * Build an ordinary or owned PHP-Wasm package in the locked PHP-Wasm engine. The compiler inputs
 * (the prebuilt runtime and configured PHP headers) are the ones the installed CLI ships, or
 * LEAN_BRIDGE_PHP_INPUTS; they go in beside the request, pinned by identity.
 *
 * @param root0 - Build request.
 * @param root0.root - Source project root.
 * @param root0.engine - Engine root holding the flake.
 * @param root0.outputRoot - Absent output directory, or null for the default.
 * @param root0.environment - Environment carrying the backend selection.
 * @param root0.runner - Process runner for the engine.
 * @param root0.signal - Abort signal.
 * @param root0.onProgress - Progress observer.
 * @param root0.lakeSnapshot - A caller's capture of the author's tree, staged for the engine in place of a new one.
 * @param root0.cache - Cache policy and optional Nix store directory for the engine closure.
 */
const buildPhpWasmInEngine = async ({ root, engine, outputRoot, environment, runner, signal, onProgress, lakeSnapshot, cache }) => {
	const raw = ["LEAN_BRIDGE_PHP_SOURCE", "LEAN_BRIDGE_PHP_COPIED_RUNTIME", "LEAN_BRIDGE_PHP_LEAN_RUNTIME"].filter(name => environment[name] !== undefined);
	if(raw.length)
		fail("isolated-build-unavailable", `An isolated PHP-Wasm build uses prepared compiler inputs, not ${raw.join(", ")}`, {
			hint: "Unset them, or set LEAN_BRIDGE_PHP_INPUTS to prepared PHP-Wasm compiler inputs."
		});
	const inputsRoot = environment.LEAN_BRIDGE_PHP_INPUTS ?? join(engine, "runtime/php-wasm");
	const inputs = await readVerifiedPhpWasmCompilerInputs(inputsRoot, { signal }).catch(error => {
		signal?.throwIfAborted();
		fail("php-wasm-toolchain-unavailable", `The PHP-Wasm compiler inputs are unavailable: ${error.message}`, {
			hint: "Use a Lean Bridge CLI that includes PHP-Wasm compiler inputs, or set LEAN_BRIDGE_PHP_INPUTS to them."
		});
	});
	const output = await assertOutputIsAbsent({ projectRoot: root, outputRoot: outputRoot ?? join(root, "build/lean-bridge-php-wasm") });
	const { backend, lakeSnapshotSha256 } = await runLockedEngine({
		root
		, engine
		, output
		, environment
		, runner
		, signal
		, onProgress
		, lakeSnapshot
		, cache
		, kind: "lean-bridge-php-wasm-build-request"
		, fields: { phpWasmInputs: { identity: inputs.identity } }
		, engineOutput: "php-wasm-build-engine"
		, message: "Building the PHP-Wasm package in the locked engine"
		, stage: async directory => {
			for(const [path, bytes] of inputs.files)
			{
				await mkdir(dirname(join(directory, "php-wasm-inputs", path)), { recursive: true });
				await writeFile(join(directory, "php-wasm-inputs", path), bytes, { flag: "wx" });
			}
		}
	});
	const manifest = JSON.parse(await readFile(join(output, "php-wasm-release.json"), "utf8"));
	// The compiler inputs are an input the engine did not build; the gate records them.
	return Object.freeze({ ...manifest, output, targets: ["php-wasm"], backend, lakeSnapshotSha256, phpWasmInputs: Object.freeze({ identity: inputs.identity }) });
};

/**
 * Builds canonical project from validated inputs with deterministic output suitable for the isolated component build pipeline.
 *
 * @param root0 - Named inputs and dependency overrides used to build canonical project.
 * @param root0.projectRoot - Filesystem root containing the project.
 * @param root0.engineRoot - Filesystem root containing the engine.
 * @param root0.outputRoot - Filesystem root containing the output.
 * @param root0.environment - Environment variables used to resolve tools and policy.
 * @param root0.runner - Process runner used for isolated external commands.
 * @param root0.targets - Closed target identifiers selected for planning, building, or reproducibility comparison.
 * @param root0.cache - Cache settings propagated to the isolated build while preserving the requested cache policy.
 * @param root0.signal - Abort signal used to cancel the operation.
 * @param root0.onProgress - Observer invoked when progress occurs.
 * @param root0.lakeSnapshot - Optional immutable capture authorized by the local reproducibility gate.
 * @param root0.recordIdentity - Whether to write the builder identity beside the receipt. A combined
 * build turns it off for its inner npm build, whose output it absorbs.
 */
export const buildCanonicalProject = async ({
	projectRoot
	, engineRoot = installedEngineRoot
	, outputRoot = null
	, environment = process.env
	, runner = processBuildRunner
	, targets = []
	, cache = { policy: "use", directory: null }
	, signal = undefined
	, onProgress = undefined
	, lakeSnapshot = undefined
	, recordIdentity = true
} = {}) => {
	const root = resolve(projectRoot ?? process.cwd());
	const engine = resolve(engineRoot);
	if(!Array.isArray(targets) || targets.some(target => typeof target !== "string" || target === ""))
	{
		fail("invalid-package-targets", "Build targets must be an array of non-empty names");
	}
	if(new Set(targets).size !== targets.length) fail("invalid-package-targets", "Build targets must be unique");
	const normalized = targets.map(target => target === "perl" ? "cpan" : target);
	if(new Set(normalized).size !== normalized.length) fail("invalid-package-targets", "Build targets must be unique, including aliases");
	// An unknown name stops here, before it can fall through to a route meant for other targets.
	const unknownTargets = normalized.filter(target => !["npm", "php-wasm", ...nativeBuildTargets].includes(target));
	if(unknownTargets.length) fail("invalid-package-targets", `Unknown build targets: ${unknownTargets.join(", ")}`);
	const phpWasm = targets.includes("php-wasm");
	if(phpWasm)
	{
		if(normalized.some(target => !["npm", "cpan", "c", "cpp", "nuget", "maven", "rubygems", "wit-wasi", "pypi", "cargo", "php-native", "php-wasm"].includes(target)))
			fail("invalid-package-targets", "PHP-Wasm cannot be combined with an unsupported package target");
		if(root === engine)
			fail("invalid-package-targets", "Ordinary PHP-Wasm builds require a source project with fresh Lean metadata, not the universal fixture");
		if(cache === null || typeof cache !== "object" || !["use", "refresh", "off"].includes(cache.policy)) fail("invalid-cache-policy", "Build cache policy must be use, refresh, or off");
		if(cache.directory !== null && cache.directory !== undefined) fail("cache-directory-unsupported", "PHP-Wasm builds do not implement --cache-directory; use a verified LEAN_BRIDGE_PHP_COPIED_RUNTIME input for shared runtime reuse");
	}
	const sourceC = root !== engine && targets.some(target => nativeBuildTargets.filter(native => native !== "cpan").includes(target));
	const mixed = phpWasm || sourceC || targets.includes("cpan") || targets.includes("perl");
	if(mixed && normalized.some(target => !["npm", "cpan", "c", "cpp", "nuget", "maven", "rubygems", "wit-wasi", "pypi", "cargo", "php-native", "php-wasm"].includes(target)))
		fail("invalid-package-targets", "Combined ordinary builds support npm, cpan, c, cpp, nuget, maven, rubygems, wit-wasi, pypi, cargo, php-native, and php-wasm targets");
	const selectsNpm = root !== engine && (normalized.length === 0 || normalized.includes("npm"));
	if(selectsNpm)
	{
		const record = await readExportConfiguration(root, {signal}).catch(error => {
			signal?.throwIfAborted(); throw new CanonicalBuildError(error.code ?? "invalid-export-configuration", error.message);
		});
		const threaded=Boolean(record.configuration.taskExports?.length || record.configuration.asyncIterators?.length);
		if(npmEffectsConfiguration(record.configuration))
		{
			if(mixed || normalized.some(target => target !== "npm")) fail("invalid-package-targets", "Build JavaScript effects as a separate npm handoff");
			const policy = resolveBuildPolicy({ environment, routes: ["npm-effects"], targets: normalized });
			const prepared = await prepareBuilderRecord({ policy, targets: normalized, environment, runner, project: root, engine, signal });
			const result = policy.mode === "isolated"
				? await buildNpmEffectsInEngine({ root, engine, outputRoot, environment, runner, signal, onProgress, lakeSnapshot, cache })
				: await buildJavaScriptIOProject({projectRoot: root, engineRoot: engine, outputRoot, environment, runner, cache, signal, onProgress, lakeSnapshot, record,threaded, policy});
			return recordIdentity ? recordBuilder({ result, policy, routes: policy.routes, prepared, lakeSnapshot, environment, signal }) : result;
		}
	}
	const ownedNpm = selectsNpm && await usesOwnedJavaScript(root, signal);
	// One decision for the whole request, before anything compiles. A combined set
	// builds in one mode: every member must support it.
	const nativeSelected = normalized.filter(target => nativeBuildTargets.includes(target));
	const nativeRoute = nativeSelected.every(target => nativeEngineTargets.includes(target)) ? "native-engine" : "native";
	const routes = !mixed ? [ownedNpm ? "owned-npm" : root === engine ? "universal-fixture" : "primitive-npm"]
		: [...(nativeSelected.length ? [nativeRoute] : [])
			, ...(phpWasm ? ["php-wasm"] : [])
			, ...(normalized.includes("npm") ? [ownedNpm ? "owned-npm" : "primitive-npm"] : [])
			, ...((normalized.includes("npm") || phpWasm) && normalized.length > 1 ? ["combined"] : [])];
	// Tool-free input checks come before the backend decision: a request that cannot build anywhere,
	// such as reviewed inputs its targets do not accept, says so instead of naming a backend.
	const reviewedRecord = mixed
		? await preflightReview(root, signal, {
			ownedGraphs: normalized.every(target => ["c", "cpp", "cargo", "pypi", "rubygems", "nuget", "maven", "cpan", "php-native", "php-wasm", "wit-wasi", ...(ownedNpm ? ["npm"] : [])].includes(target))
			, singleHostTarget: normalized.length === 1
		}) : null;
	// Reject unsupported effects before inspecting compiler inputs, even for isolated builds.
	const phpRecord = normalized.length === 1 && phpWasm ? reviewedRecord : null;
	const phpTasks = phpRecord?.configuration.taskExports?.length || phpRecord?.configuration.asyncIterators?.length;
	if(phpTasks) assertPhpWasmTaskConfiguration(phpRecord.configuration);
	else if(phpRecord?.configuration.hostImports) assertPhpWasmSyncHostConfiguration(phpRecord.configuration);
	else if(phpRecord?.configuration.nativeEffects !== undefined) assertPhpWasmIOConfiguration(phpRecord.configuration);
	const policy = resolveBuildPolicy({ environment, routes, targets: normalized });
	const prepared = await prepareBuilderRecord({ policy, targets: normalized, environment, runner, project: root, engine, signal });
	const recordedRoutes = policy.routes.filter(route => route !== "combined");
	const finish = async pending => recordIdentity
		? recordBuilder({ result: await pending, policy, routes: recordedRoutes, prepared, lakeSnapshot, environment, signal }) : pending;
	if(mixed)
	{
		// Both PHP-Wasm frontends check the review against their own source
		// contract. A synchronous effectful review is not a pure copied API.
		if(phpRecord)
		{
			const record = phpRecord;
			const effects = phpTasks || record.configuration.hostImports;
			// Tasks and host imports make PHP class bindings over the JavaScript-Wasm runtime, so they
			// build with the npm effects engine's toolchain and threaded SDK.
			// The builder record names the route the build took: the npm effects engine.
			if(policy.mode === "isolated" && effects)
			{
				const built = buildNpmEffectsInEngine({ root, engine, outputRoot, environment, runner, signal, onProgress, target: "php-wasm", lakeSnapshot, cache });
				if(!recordIdentity) return built;
				return recordBuilder({ result: await built, policy, routes: ["npm-effects"], prepared, lakeSnapshot, environment, signal });
			}
			if(policy.mode === "isolated")
				return finish(buildPhpWasmInEngine({ root, engine, outputRoot, environment, runner, signal, onProgress, lakeSnapshot, cache }));
			if(phpTasks)
				return finish(buildJavaScriptIOProject({projectRoot: root,engineRoot: engine,outputRoot,environment,runner,cache,signal,onProgress,lakeSnapshot,record,threaded: true,phpWasm: true,policy}));
			if(record.configuration.hostImports)
				return finish(buildJavaScriptIOProject({projectRoot: root,engineRoot: engine,outputRoot,environment,runner,cache,signal,onProgress,lakeSnapshot,record,threaded: false,phpWasm: true,policy}));
			return finish(buildPhpWasmProject({ projectRoot: root, engineRoot: engine, outputRoot, environment, signal, onProgress, lakeSnapshot }));
		}
		if(!normalized.includes("npm") && !phpWasm)
			return finish(policy.mode === "isolated"
				? buildNativeProjectInEngine({ root, engine, outputRoot, environment, runner, cache, targets: normalized, signal, onProgress, lakeSnapshot })
				: buildNativeProject({ projectRoot: root, outputRoot, environment, targets: normalized, signal, onProgress, lakeSnapshot }));
		// An isolated combined set builds its native members in the locked native engine.
		const isolatedNative = options => buildNativeProjectInEngine({
			root
			, engine
			, outputRoot: options.outputRoot
			, environment
			, runner
			, cache
			, targets: options.targets
			, signal
			, onProgress
			, lakeSnapshot: options.lakeSnapshot
		});
		return finish(buildMultiProfileProject({ projectRoot: root, engineRoot: engine
			, outputRoot, environment, runner, cache, signal, onProgress, lakeSnapshot
			, nativeTargets: normalized.filter(target => !["npm", "php-wasm"].includes(target))
			, wasmTargets: normalized.filter(target => ["npm", "php-wasm"].includes(target))
			, buildWasm: options => buildCanonicalProject({ ...options, recordIdentity: false })
			, ...(policy.mode === "isolated" ? {
				buildNative: isolatedNative
				, buildPhpWasm: options => buildPhpWasmInEngine({ root, engine, outputRoot: options.outputRoot, environment, runner, signal, onProgress, lakeSnapshot: options.lakeSnapshot, cache })
			} : {}) }));
	}
	if(ownedNpm)
	{
		if(normalized.some(target => target !== "npm")) fail("invalid-package-targets", "Owned JavaScript compilation requires the npm target");
		return finish(buildOwnedJavaScriptProject({ projectRoot: root, engineRoot: engine, outputRoot, environment, runner, cache, signal, onProgress, lakeSnapshot, policy }));
	}
	if(root !== engine) await preflightReview(root, signal);
	if(cache === null || typeof cache !== "object" || !new Set(["use", "refresh", "off"]).has(cache.policy))
	{
		fail("invalid-cache-policy", "Build cache policy must be use, refresh, or off");
	}
	const normalizedCache = Object.freeze({ policy: cache.policy, directory: cache.directory ?? null });
	if(normalizedCache.directory !== null && typeof normalizedCache.directory !== "string")
	{
		fail("invalid-cache-directory", "Build cache directory must be a path or null");
	}
	if(normalizedCache.policy === "off" && normalizedCache.directory !== null)
	{
		fail("invalid-cache-policy", "Build cache directory must be null when caching is off");
	}
	const selectedRunner = signal === undefined
		? runner
		: Object.freeze({ capture: request => runner.capture({ ...request, signal }) });
	signal?.throwIfAborted();
	let componentPlan, entryIntent;
	try
	{
		if(root === engine)
		{
			const { analysis, runtime } = await inspectUniversalFixture(root, signal);
			componentPlan = createComponentBuildPlan({ analysis, runtime, targets });
		}
		else
		{
			entryIntent = await prepareLakeEntryIntent({ projectRoot: root, lakeSnapshot, signal });
		}
	} catch(error)
	{
		if(!(error instanceof ComponentBuildPlanError)) throw error;
		fail(error.code, error.message, { details: error.details });
	}
	onProgress?.({ phase: "backend", state: "started", message: "Preparing the isolated build environment" });
	const selection = await detectBuildBackend({ environment, runner: selectedRunner });
	onProgress?.({ phase: "backend", state: "completed", message: "Isolated build environment ready" });
	signal?.throwIfAborted();
	const output = await assertOutputIsAbsent({
		projectRoot: root
		, outputRoot: outputRoot ?? join(root, "build", "lean-bridge-release")
	});
	if(root !== engine)
	{
		return finish(buildPlainComponentProject({
			root, engine, output, componentPlan, entryIntent, lakeSnapshot
			, selection, runner: selectedRunner
			, environment, targets, cache: normalizedCache, signal, onProgress
		}));
	}
	const builder = await readBuilderManifest(engine);
	await mkdir(dirname(output), { recursive: true });
	const staging = await mkdtemp(join(dirname(output), ".lean-bridge-build-"));
	const isolatedStore = selection.backend === "nix" && normalizedCache.policy === "off" ? `${staging}-nix-store` : null;
	try
	{
		const effectiveEnvironment = {
			...environment,
			...(isolatedStore !== null
				? { LEAN_BRIDGE_NIX_STORE: isolatedStore }
				: normalizedCache.directory === null ? {} : { LEAN_BRIDGE_NIX_STORE: normalizedCache.directory }),
			...(normalizedCache.policy === "refresh" ? { LEAN_BRIDGE_NIX_REFRESH: "1" } : {}),
		};
		onProgress?.({ phase: "compile", state: "started", message: "Building component and package artifacts" });
		if(selection.backend === "docker")
		{
			await runDockerNix({ root, staging, selection, builder, runner: selectedRunner, environment: effectiveEnvironment, cache: normalizedCache });
		} else
		{
			await runNativeNix({ root, staging, selection, runner: selectedRunner, environment: effectiveEnvironment });
		}
		signal?.throwIfAborted();
		onProgress?.({ phase: "compile", state: "completed", message: "Component and package artifacts built" });
		onProgress?.({ phase: "validate", state: "started", message: "Validating package identities and selected targets" });
		const checked = await validateBuildOutput(staging);
		const selectedTargets = selectPublicationTargets(checked.index, targets);
		signal?.throwIfAborted();
		onProgress?.({ phase: "validate", state: "completed", message: "Package identities and selected targets validated" });
		await rename(staging, output);
		return finish(Object.freeze({
			schemaVersion: 1
			, backend: selection.backend
			, backendVersion: selection.version
			, output
			, bundle: {
				path: "bundle"
				, component: checked.manifest.component.id
				, canonicalManifestSha256: checked.manifestSha256
				, coreArtifactSetSha256: checked.index.bundle.coreArtifactSetSha256
			}
			, packages: {
				path: "packages"
				, ready: checked.index.publication.ready
				, omitted: checked.index.publication.omitted
				, selected: selectedTargets
			}
			, cache: normalizedCache
			, builderDefinitionSha256: builder.manifest.definitionSha256
			, componentPlanSha256: componentPlan.sha256
			, sourceReadOnly: true
			, componentBinariesRebuiltByProjection: false
		}));
	} catch(error)
	{
		await rm(staging, { recursive: true, force: true });
		throw error;
	} finally
	{
		if(isolatedStore !== null) await rm(isolatedStore, { recursive: true, force: true });
	}
};

/**
 * Expresses the resolved output directory as a platform-neutral path relative to the project root.
 *
 * @param root0 - Project and output roots used to compute the portable relative path.
 * @param root0.projectRoot - Base project directory for the relative-path calculation.
 * @param root0.outputRoot - Build output directory to express relative to the project.
 */
export const relativeBuildOutput = ({ projectRoot, outputRoot }) =>
	relative(resolve(projectRoot), resolve(outputRoot)).replaceAll("\\", "/");

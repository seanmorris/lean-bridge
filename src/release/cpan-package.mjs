/**
 * Prepared CPAN archives. Packaging only copies and hashes precompiled inputs.
 *
 * @file
 */
import { copyFile, mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { canonicalJson, sha256 } from "../capsule/node.mjs";
import { generatePerlBindingPackage } from "../backends/perl/generate.mjs";
import { cpanModuleName, perlModelView } from "../backends/perl/naming.mjs";
import { createDeterministicTarGzFromFiles, tarGzipPackingIdentity } from "./deterministic-archive.mjs";
import { readVerifiedNativeRuntime, readVerifiedNativeComponent } from "../build/native-artifacts.mjs";
import { readVerifiedSourceNotices } from "./source-notices.mjs";
import { cpanPackageMetadata, verifyPackageMetadataSource } from "../analyze/package-metadata.mjs";
import { generateOwnedPerlPackage } from "../backends/perl/owned-package.mjs";
import { renderOwnedPerlCallbackBuild } from "../backends/perl/owned-callback-build.mjs";
import { readOwnedPerlGmp } from "../build/owned-perl-artifacts.mjs";
import { verifyOwnedCpanTransfers } from "./owned-cpan-contract.mjs";
import { preparePerlIOFiles, renderPerlIOBuild, verifyPerlIOFiles } from "../backends/perl/sync-io.mjs";
import { perlTaskAssets } from "../backends/perl/task-xs.mjs";
import {preparePerlHostFiles,verifyPerlHostFiles} from "./perl-host-payload.mjs";
import { taskResourceLedger } from "../build/task-resource-ledger.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const templates = join(root, "src/backends/perl");
const runtimeModule = "LeanBridge::Runtime";
const runtimeVersionPattern = /^0\.002[0-9]{78}1$/;
const componentVersionPattern = /^\d+\.\d{3}(?:_\d{2})?$/;
const makefilePL = "use strict;\nuse warnings;\nuse lib '.';\nuse LeanBridgeBuild;\nLeanBridgeBuild::configure();\n";
const loadTest = name => `use strict;\nuse warnings;\nuse Test::More tests => 1;\nuse_ok('${name}');\n`;
const save = async (path, value) => { await mkdir(dirname(path), { recursive: true }); await writeFile(path, value); };
const copy = async (from, to) => { await mkdir(dirname(to), { recursive: true }); await copyFile(from, to); };
const json = canonicalJson;
const runtimePacking = async () => ({ sourceDateEpoch: 1, ...await tarGzipPackingIdentity() });
const paths = async (directory, prefix = "") => {
	const files = [];
	for(const entry of await readdir(join(directory, prefix), { withFileTypes: true }))
	{
		const name = prefix ? `${prefix}/${entry.name}` : entry.name;
		if(entry.isSymbolicLink()) throw new Error(`symlink in CPAN payload: ${name}`);
		if(entry.isDirectory()) files.push(...await paths(directory, name));
		else if(entry.isFile()) files.push(name);
		else throw new Error(`special file in CPAN payload: ${name}`);
	}
	return files.sort();
};
const empty = async directory => {
	await mkdir(directory, { recursive: true });
	if((await readdir(directory)).length) throw new Error(`CPAN output is not empty: ${directory}`);
};

// Hash the complete payload with only its derived version fields normalized.
// The fixed-width decimal encoding preserves all 256 bits in Perl's version
// grammar. A nonzero terminator prevents trailing-zero version equivalence.
const runtimeCoordinate = (manifest, files) => {
	const normalized = new Map(files), marker = "__LEAN_BRIDGE_RUNTIME_VERSION__";
	const pmPath = "lib/LeanBridge/Runtime.pm", pm = files.get(pmPath)?.toString("utf8");
	const declaration = `our $VERSION = '${manifest.version}';`;
	if(!pm || pm.split(declaration).length !== 2) throw new Error("CPAN runtime module version differs from manifest");
	normalized.set(pmPath, pm.replace(declaration, `our $VERSION = '${marker}';`));
	const metadataBytes = files.get("META.json"), metadata = JSON.parse(metadataBytes);
	if(metadataBytes.toString("utf8") !== json(metadata) || metadata.version !== manifest.version
		|| metadata.provides?.[runtimeModule]?.version !== manifest.version || manifest.runtimeVersion !== manifest.version)
		throw new Error("CPAN runtime metadata version differs from manifest");
	metadata.version = marker; metadata.provides[runtimeModule].version = marker;
	normalized.set("META.json", json(metadata));
	const basis = { ...manifest, version: marker, runtimeVersion: marker };
	delete basis.files; delete basis.runtimePackageIdentity;
	const identity = sha256(json({ schemaVersion: 1, manifest: basis
		, files: [...normalized].map(([path, bytes]) => ({ path, sha256: sha256(bytes) })).sort((a, b) => a.path.localeCompare(b.path)) }));
	return { identity, version: `0.002${BigInt(`0x${identity}`).toString().padStart(78, "0")}1` };
};

/**
 * Read exact prepared bytes, checking both their inventory and runtime coordinate.
 *
 * @param packageRoot - Prepared distribution directory.
 */
export const readVerifiedCpanPackage = async packageRoot => {
	const directory = resolve(packageRoot);
	const manifest = JSON.parse(await readFile(join(directory, "lean-bridge-package.json"), "utf8"));
	const isRuntime = manifest.module === runtimeModule;
	if(manifest.schemaVersion !== 1 || !/^LeanBridge(?:-[A-Za-z][A-Za-z0-9_]*)+$/.test(manifest.distribution)
		|| manifest.distribution !== manifest.module?.replaceAll("::", "-")
		|| !(isRuntime ? runtimeVersionPattern : componentVersionPattern).test(manifest.version)) throw new Error("invalid CPAN archive identity");
	const expected = [...Object.keys(manifest.files), "lean-bridge-package.json"].sort();
	if(canonicalJson(await paths(directory)) !== canonicalJson(expected)) throw new Error("CPAN payload contains unrecorded files");
	const files = new Map();
	for(const path of Object.keys(manifest.files).sort())
	{
		if(!/^[A-Za-z0-9_.+/-]+$/.test(path) || path.split("/").some(part => !part || part === "." || part === "..")) throw new Error("invalid CPAN payload path");
		const bytes = await readFile(join(directory, path));
		if(sha256(bytes) !== manifest.files[path]) throw new Error(`CPAN payload changed: ${path}`);
		files.set(path, bytes);
	}
	if(isRuntime)
	{
		const coordinate = runtimeCoordinate(manifest, files);
		if(coordinate.identity !== manifest.runtimePackageIdentity || coordinate.version !== manifest.version)
			throw new Error("CPAN runtime package coordinate differs from payload");
	} else
	{
		verifyOwnedCpanTransfers(manifest, files);
		const host = manifest.hostImports;
		const hostPayload=files.has("host-imports.json") || files.has("host-scope.h") || files.has("ph-interface.h")
			|| files.has("binding-manifest.json") && JSON.parse(files.get("binding-manifest.json")).profile==="native-perl-host-v1";
		if(Boolean(host)!==hostPayload || (host && (manifest.syncIO || manifest.taskDelivery || manifest.ownedValues)))
			throw new Error("CPAN host manifest and payload select different profiles");
		if(host)
		{
			if(files.get("Makefile.PL")?.toString()!==makefilePL || files.get("t/00-load.t")?.toString()!==loadTest(manifest.module)
				|| !files.get("inc/LeanBridge/Runtime/Platform.pm")?.equals(await readFile(join(templates,"Platform.pm"))))
				throw new Error("CPAN host configuration or load test differs from its source");
			await verifyPerlHostFiles(manifest,files,await readFile(join(templates,"Build.pm"),"utf8"));
		}
		const io = manifest.syncIO ?? manifest.taskDelivery;
		const ioPayload = files.has("sync-wire.h") || (files.has("binding-manifest.json")
			&& ["native-perl-io-v1","native-perl-task-v1"].includes(JSON.parse(files.get("binding-manifest.json")).profile));
		if(Boolean(io || host) !== ioPayload || Boolean(manifest.taskDelivery || host?.profile==="native-perl-task-v1")!==files.has("task-wire.h") || (manifest.syncIO && manifest.taskDelivery))
			throw new Error("CPAN IO manifest and payload select different profiles");
		if(io) verifyPerlIOFiles(manifest, files, await readFile(join(templates, "Build.pm"), "utf8"), await readFile(join(templates, "sync-wire.h")),manifest.taskDelivery ? await perlTaskAssets() : null);
		if(io?.resourceLedger && io.resourceLedger.id !== (await taskResourceLedger(manifest.nativeRuntimeIdentity)).id)
			throw new Error("CPAN resource ledger identity differs from the native runtime and ledger sources");
		if(manifest.ownedValues?.schemaVersion === 5)
		{
			const installer = renderOwnedPerlCallbackBuild(
				await readFile(join(templates, "Build.pm"), "utf8")
				, await readFile(join(templates, "BuildCallbackResults.pm"), "utf8")
				, { moduleName: manifest.module, model: JSON.parse(files.get("model.json")) });
			if(files.get("LeanBridgeBuild.pm")?.toString() !== installer)
				throw new Error("Owned CPAN callback installer differs from its generated source");
		}
		const metadata = JSON.parse(files.get("META.json"));
		if((manifest.taskDelivery || host?.profile==="native-perl-task-v1") && (metadata.prereqs?.runtime?.requires?.["IO::Async::Loop"] !== "0.805" || metadata.prereqs.runtime.requires.Future !== "0.54"))
			throw new Error("CPAN task component lacks its event-loop dependencies");
		const pin = `== ${manifest.runtimeVersion}`;
		const pm = files.get(`lib/${manifest.module.replaceAll("::", "/")}.pm`)?.toString("utf8");
		if(!runtimeVersionPattern.test(manifest.runtimeVersion)
			|| metadata.prereqs?.configure?.requires?.[runtimeModule] !== pin
			|| metadata.prereqs?.runtime?.requires?.[runtimeModule] !== pin
			|| !pm?.includes(`$LeanBridge::Runtime::VERSION eq '${manifest.runtimeVersion}'`))
			throw new Error("CPAN component runtime dependency differs from manifest");
	}
	return { manifest, files };
};
/**
  Record every prepared payload file before compiler-free archive assembly.

 * @param directory - Prepared distribution root.
 * @param manifest - Closed CPAN payload manifest and hash inventory.
 */
export const refreshCpanInventory = async (directory, manifest) => {
	const inventory = [...new Set([...(await paths(directory)), "MANIFEST", "lean-bridge-package.json"])].sort();
	await save(join(directory, "MANIFEST"), `${inventory.join("\n")}\n`);
	if(manifest.module === runtimeModule)
	{
		const files = new Map();
		for(const path of inventory) if(path !== "lean-bridge-package.json") files.set(path, await readFile(join(directory, path)));
		const coordinate = runtimeCoordinate(manifest, files);
		const pmPath = "lib/LeanBridge/Runtime.pm";
		await save(join(directory, pmPath), files.get(pmPath).toString("utf8").replace(`our $VERSION = '${manifest.version}';`, `our $VERSION = '${coordinate.version}';`));
		const metadata = JSON.parse(files.get("META.json"));
		metadata.version = coordinate.version; metadata.provides[runtimeModule].version = coordinate.version;
		await save(join(directory, "META.json"), json(metadata));
		manifest.version = coordinate.version; manifest.runtimeVersion = coordinate.version;
		manifest.runtimePackageIdentity = coordinate.identity;
	}
	manifest.files = {};
	for(const path of await paths(directory)) if(path !== "lean-bridge-package.json")
    manifest.files[path] = sha256(await readFile(join(directory, path)));
	await save(join(directory, "lean-bridge-package.json"), json(manifest));
};

/**
 * Stage a shared runtime or generated component distribution from checked artifacts.
 *
 * @param root0 - Named inputs for this native build or packaging operation.
 * @param root0.outputRoot - New output directory; existing output must not be overwritten.
 * @param root0.runtimeRoot - Verified process-wide native runtime directory.
 * @param root0.componentRoot - Compiled native component directory, or null for the shared runtime package.
 * @param root0.componentModuleName - Configured CPAN module for an ordinary component, or null for the default name.
 * @param root0.runtimePackageRoot - Completed shared CPAN runtime, including all selected XS variants.
 * @param root0.ownedGmpRoot - Verified private GMP root, or null for ordinary packages.
 * @param root0.ownedModuleName - Owned Perl namespace, separate from the native model.
 * @param root0.syncIO - Standalone synchronous wire, verified library and compiler evidence.
 * @param root0.hostImports - Compiler-selected host entries with their authored import contract.
 * @param root0.leanPrefix - Pinned Lean installation containing the compiler and matching headers.
 * @param root0.version - Pinned interpreter version or CPAN decimal release version.
 * @param root0.glibcMinimumVersion - Minimum documented Linux glibc version.
 */
export const stageCpanPackage = async ({ outputRoot
	, runtimeRoot
	, componentRoot = null
	, runtimePackageRoot = null
	, ownedGmpRoot = null, ownedModuleName = null, componentModuleName = null
	, syncIO = null, hostImports = null
	, leanPrefix
	, version = "0.001", glibcMinimumVersion = "2.38" }) => {
	if(!componentVersionPattern.test(version)) throw new TypeError("CPAN version must use Perl decimal version syntax");
	const component = Boolean(componentRoot || syncIO || hostImports);
	if((syncIO && hostImports) || (syncIO || hostImports) && (componentRoot || ownedGmpRoot || ownedModuleName)) throw new TypeError("Ambiguous CPAN component projection");
	if(!component && version !== "0.001") throw new Error("CPAN runtime version is derived from its prepared payload");
	if((ownedGmpRoot === null) !== (ownedModuleName === null) || ownedGmpRoot !== null && !componentRoot)
		throw new TypeError("Owned CPAN staging requires a component, private GMP and module name");
	if(!/^2\.\d+$/.test(glibcMinimumVersion)) throw new TypeError("invalid CPAN glibc floor");
	const directory = resolve(outputRoot); await empty(directory);
	const { manifest: runtime, identity: nativeRuntimeIdentity } = await readVerifiedNativeRuntime(runtimeRoot);
	const bindingSources = {};
	for(const name of ["Runtime.xs", "runtime.h", "host-domain.h", "host-domain.inc", "Runtime.pm", "Platform.pm", "OwnedAssets.pm"])
		bindingSources[name] = sha256(await readFile(join(templates, name)));
	const binding = { schemaVersion: 1, nativeRuntimeIdentity, sources: bindingSources };
	const runtimeIdentity = sha256(canonicalJson(binding));
	void leanPrefix;
	let moduleName = "LeanBridge::Runtime", xs = "Runtime.xs", include = "lib/LeanBridge/Runtime/include";
	let packageMetadata = {}, runtimeVersion = version, ownedValues = null;
	let callbackModel = null, ioContract = null;
	if(component)
	{
		if(!runtimePackageRoot) throw new Error("Component packaging requires the completed CPAN runtime package");
		const prepared = await readVerifiedCpanPackage(runtimePackageRoot);
		if(prepared.manifest.module !== runtimeModule || prepared.manifest.runtimeIdentity !== runtimeIdentity
			|| prepared.manifest.glibcMinimumVersion !== glibcMinimumVersion) throw new Error("Component and prepared CPAN runtime differ");
		runtimeVersion = prepared.manifest.version;
	}
	if(syncIO || hostImports)
	{
		const input=hostImports??syncIO;
		if(input.runtimeIdentity !== nativeRuntimeIdentity || hostImports && input.version!==version) throw new Error("Perl runtime or version differs from the compiled component");
		moduleName = input.name; xs = "Component.xs"; include = ".";
		packageMetadata = input.projectContract.metadata ?? {};
		const projection = await (hostImports?preparePerlHostFiles:preparePerlIOFiles)(input, { version, runtimeVersion, runtimeIdentity });
		ioContract = projection.contract;
		for(const [path, bytes] of projection.files) await save(join(directory, path), bytes);
		for(const [path, bytes] of Object.entries(input.projectContract.notices)) await save(join(directory, "notices", path), bytes);
	}
	else if(componentRoot)
	{
		const isOwned = ownedGmpRoot !== null;
		const { model, receipt } = await readVerifiedNativeComponent(componentRoot, nativeRuntimeIdentity
			, { copiedGraphs: true, ownedGraphs: isOwned, ownedHostCallbacks: isOwned, ownedInputTransfers: isOwned, ownedAnchoredResults: isOwned, ownedReceiverExports: isOwned, ownedCallbackResultAnchors: isOwned, nativeRefinements: true, nativeCallbackRefinements: true, nativeCheckedRecords: true });
		const sourceNotices = await readVerifiedSourceNotices(componentRoot, receipt.sourceIdentity);
		packageMetadata = verifyPackageMetadataSource(receipt.sourceIdentity, sourceNotices.document.packages[0].source.inputs);
		for(const [path, bytes] of sourceNotices.files)
			await save(join(directory, "notices", path), bytes);
		const perlModel = ownedModuleName ? null : perlModelView(model, model.moduleName ?? componentModuleName ?? cpanModuleName(null, model.component));
		moduleName = ownedModuleName ?? perlModel.moduleName; xs = "Component.xs"; include = ".";
		const relative = moduleName.replaceAll("::", "/");
		let files;
		if(isOwned)
		{
			const gmp = await readOwnedPerlGmp(ownedGmpRoot);
			const generated = generateOwnedPerlPackage({ model
				, receipt: { ...receipt, runtimeIdentity }
				, metadata: JSON.parse(await readFile(join(componentRoot, "metadata.json"), "utf8"))
				, moduleName, gmpSha256: gmp.sha256 });
			files = generated.files; ownedValues = generated.owned;
			if(model.ownedGraph.callbackResultAnchors) callbackModel = model;
			for(const path of gmp.paths) await copy(join(ownedGmpRoot, path), join(directory, "owned/gmp", path));
			await copy(join(ownedGmpRoot, "lib", gmp.library), join(directory, `lib/${relative}/native/${gmp.library}`));
		} else files = generatePerlBindingPackage(perlModel, { ...receipt, runtimeIdentity });
		for(const [path, bytes] of Object.entries(files)) await save(join(directory, path), path.endsWith(".pm") ? bytes.replace("our $VERSION = '0.001';", `our $VERSION = '${version}';`)
			.replace("use LeanBridge::Runtime;", `use LeanBridge::Runtime;\ndie "Incompatible shared Lean runtime package version\\n" unless $LeanBridge::Runtime::VERSION eq '${runtimeVersion}';`) : bytes);
		await copy(join(componentRoot, receipt.library), join(directory, `lib/${relative}/native/${receipt.library}`));
		for(const path of ["component.h", "model.json", "binding-ir.json", "native-component.json", "metadata.json", "generated.lean", "allocation-guard.h", "artifacts.json"])
      await copy(join(componentRoot, path), join(directory, path));
		if(model.ownedGraph?.hostCallbacks && (model.ownedGraph.inputTransfers || model.ownedGraph.resultAnchors || model.ownedGraph.receiverExports || model.ownedGraph.callbackResultAnchors))
			await copy(join(componentRoot, "callbacks.c"), join(directory, "callbacks.c"));
		const generatedDigest = receipt.sourceIdentity?.lakeDependencies?.generatedSourcesSha256;
		if(generatedDigest !== undefined)
		{
			const bytes = await readFile(join(componentRoot, "lake-generated-sources.json"));
			if(sha256(bytes) !== generatedDigest) throw new Error("native generated source handoff differs from compilation");
			await save(join(directory, "lake-generated-sources.json"), bytes);
		}
	} else
	{
		await copy(join(templates, "Runtime.xs"), join(directory, "Runtime.xs"));
		const runtimePm = join(directory, "lib/LeanBridge/Runtime.pm");
		await save(runtimePm, (await readFile(join(templates, "Runtime.pm"), "utf8")).replace("our $VERSION = '0.001';", `our $VERSION = '${version}';`));
		await copy(join(runtimeRoot, "runtime.json"), join(directory, "lib/LeanBridge/Runtime/runtime.json"));
		await save(join(directory, "lib/LeanBridge/Runtime/binding.json"), json(binding));
		await save(join(directory, "lib/LeanBridge/Runtime/target.json"), json({ glibcMinimumVersion }));
		await copy(join(templates, "Platform.pm"), join(directory, "lib/LeanBridge/Runtime/Platform.pm"));
		await copy(join(templates, "OwnedAssets.pm"), join(directory, "lib/LeanBridge/Runtime/OwnedAssets.pm"));
		for(const path of Object.keys(runtime.files).filter(path => path.startsWith("lib/")))
      await copy(join(runtimeRoot, path), join(directory, "lib/LeanBridge/Runtime/native", basename(path)));
		for(const path of Object.keys(runtime.files).filter(path => path.startsWith("include/lean/")))
      await copy(join(runtimeRoot, path), join(directory, include, path.slice("include/".length)));
		await copy(join(runtimeRoot, "include/lean_bridge_native_runtime.h"), join(directory, include, "lean_bridge_native_runtime.h"));
		await copy(join(templates, "runtime.h"), join(directory, include, "runtime.h"));
		await copy(join(templates, "host-domain.h"), join(directory, include, "host-domain.h"));
		await copy(join(templates, "host-domain.inc"), join(directory, "host-domain.inc"));
	}
	const taskDelivery = ioContract?.profile === "native-perl-task-v1";
	if(ioContract)
		await save(join(directory, "LeanBridgeBuild.pm"), renderPerlIOBuild(await readFile(join(templates, "Build.pm"), "utf8"), moduleName, ioContract.library, taskDelivery, ioContract.resourceLedger, Boolean(hostImports)));
	else if(callbackModel)
		await save(join(directory, "LeanBridgeBuild.pm"), renderOwnedPerlCallbackBuild(
			await readFile(join(templates, "Build.pm"), "utf8")
			, await readFile(join(templates, "BuildCallbackResults.pm"), "utf8")
			, { moduleName, model: callbackModel }));
	else await copy(join(templates, "Build.pm"), join(directory, "LeanBridgeBuild.pm"));
	await copy(join(templates, "Platform.pm"), join(directory, "inc/LeanBridge/Runtime/Platform.pm"));
	await copy(join(root, "LICENSE"), join(directory, component ? "notices/LeanBridge-LICENSE" : "LICENSE"));
	for(const name of ["lean.txt", "lean-bundled.txt"]) await copy(join(root, "notices/runtime", name), join(directory, "notices", name));
	await save(join(directory, "Makefile.PL"), makefilePL);
	await save(join(directory, "t/00-load.t"), loadTest(moduleName));
	const distribution = moduleName.replaceAll("::", "-");
	await save(join(directory, "META.json"), json({ "meta-spec": { version: 2, url: "https://metacpan.org/pod/CPAN::Meta::Spec" }
		, name: distribution
		, version
		, abstract: "Generated native Lean bindings"
		, author: [component ? "Author not declared" : "Lean Bridge contributors"]
		, license: [component ? "unknown" : "mit"]
		, ...cpanPackageMetadata(packageMetadata)
		, dynamic_config: true
		, release_status: version.includes("_") ? "testing" : "stable"
		, generated_by: "lean-bridge cpan-package-v1"
		, prereqs: { configure: { requires: { "ExtUtils::MakeMaker": "6.64", "ExtUtils::CBuilder": "0", "ExtUtils::ParseXS": "0", "JSON::PP": "0", "Digest::SHA": "0", ...(component ? { [runtimeModule]: `== ${runtimeVersion}` } : {}) } }
			, runtime: { requires: { perl: "5.036", "Math::BigInt": "0", "JSON::PP": "0", "Digest::SHA": "0", ...(component ? { [runtimeModule]: `== ${runtimeVersion}` } : {}), ...taskDelivery ? { "IO::Async::Loop": "0.805", Future: "0.54" } : {} } }
			, test: { requires: { "Test::More": "0" } } }
		, provides: { [moduleName]: { file: `lib/${moduleName.replaceAll("::", "/")}.pm`, version } }
		, ...(component ? {} : { resources: { repository: { type: "git", url: "https://github.com/seanmorris/lean-bridge.git" } } })
		, no_index: { directory: ["inc", "prebuilt", "notices", "t"], file: ["LeanBridgeBuild.pm"], package: ["LeanBridge::Runtime::Platform"] } }));
	const manifest = { schemaVersion: 1
		, ecosystem: "cpan"
		, backend: "perl"
		, module: moduleName
		, version
		, distribution
		, runtimeVersion
		, ...(!component ? { runtimePacking: await runtimePacking() } : {})
		, runtimeIdentity
		, nativeRuntimeIdentity
		, glibcMinimumVersion
		, xs
		, include
		, prebuilt: []
		, ...(ownedValues ? { ownedValues } : {})
		, ...(ioContract ? { [hostImports ? "hostImports" : taskDelivery ? "taskDelivery" : "syncIO"]: ioContract } : {})
		, files: {} };
	await refreshCpanInventory(directory, manifest);
	return { directory, manifest };
	};

/**
 * Archive exact prepared inputs; this function has no compiler or process runner.
 *
 * @param root0 - Named inputs for this native build or packaging operation.
 * @param root0.packageRoot - Prepared CPAN distribution directory.
 * @param root0.outputRoot - New output directory; existing output must not be overwritten.
 * @param root0.sourceDateEpoch - Fixed archive timestamp for reproducible output.
 */
export const archiveCpanPackage = async ({ packageRoot, outputRoot, sourceDateEpoch = 1 }) => {
	const directory = resolve(packageRoot), output = resolve(outputRoot);
	const { manifest, files: payload } = await readVerifiedCpanPackage(directory);
	if(manifest.module === runtimeModule && sourceDateEpoch !== 1) throw new Error("CPAN runtime archive timestamp must match its prepared coordinate");
	if(manifest.module === runtimeModule && json(manifest.runtimePacking) !== json(await runtimePacking()))
		throw new Error("CPAN runtime archive implementation differs from prepared coordinate");
	await mkdir(output, { recursive: true });
	const name = `${manifest.distribution}-${manifest.version}`;
	const files = [];
	payload.set("lean-bridge-package.json", Buffer.from(canonicalJson(manifest)));
	for(const [path, bytes] of payload) files.push({ path: `${name}/${path}`, bytes, mode: 0o644 });
	const archive = createDeterministicTarGzFromFiles({ files, sourceDateEpoch });
	const path = join(output, `${name}.tar.gz`); await writeFile(path, archive);
	const receipt = { schemaVersion: 1
		, ecosystem: "cpan"
		, backend: "perl"
		, archive: basename(path)
		, sha256: sha256(archive)
		, runtimeIdentity: manifest.runtimeIdentity
		, abiVariants: manifest.prebuilt.map(item => item.abiKey)
		, compilerAccess: false };
	await save(join(output, `${name}.receipt.json`), json(receipt));
	return { path, receipt };
};

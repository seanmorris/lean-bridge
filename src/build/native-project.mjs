/**
 * Build shared native inputs once before invoking host-package projections.
 *
 * @file
 */
import { mkdir, mkdtemp, readdir, rename, rm, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { buildNativeComponent, buildNativeSharedRuntime } from "./native-component.mjs";
import { projectCpanPackages } from "./cpan-projection.mjs";
import { ownedPerlNamespace, projectOwnedPerl } from "./owned-perl-projection.mjs";
import { canonicalJson } from "../capsule/node.mjs";
import { assertExportConfigurationCapabilities, readExportConfiguration } from "../analyze/export-configuration.mjs";
import { processBuildRunner } from "./process-runner.mjs";
import { CanonicalBuildError } from "./build-error.mjs";
import { inspectLeanProject } from "../analyze/lean-project.mjs";
import { readNativeReviewedSource } from "../analyze/reviewed-owned-source.mjs";
import { buildHostProject } from "./host-project.mjs";
import { generateOwnedCValues } from "../backends/c/owned-values.mjs";
import { generateOwnedCppPackage } from "../backends/cpp/owned-package.mjs";
import { generateOwnedRustPackage } from "../backends/rust/owned-package.mjs";
import { generateOwnedPythonPackage } from "../backends/python/owned-package.mjs";
import { generateOwnedRubyPackage } from "../backends/ruby/owned-package.mjs";
import { generateOwnedDotnetPackage } from "../backends/dotnet/owned-package.mjs";
import { generateOwnedJvmPackage } from "../backends/jvm/owned-package.mjs";
import { generateOwnedPerlXs } from "../backends/perl/owned-xs.mjs";
import { generateOwnedPhpPackage } from "../backends/php/owned-package.mjs";
import { compilePrimitiveCSurface } from "../backends/c/primitive-surface.mjs";
import { compilePrimitiveCppModel } from "../backends/cpp/primitives.mjs";
import { validateGmpSurface } from "../backends/c/gmp-projection.mjs";
import { compileNativeGraphProjection } from "./native-graph-projection.mjs";
import { projectNativeCFamily } from "./native-c-projection.mjs";
import { validateNativeCSettings } from "../release/native-c-family.mjs";
import { compileCopiedDotnetModel, validateOrdinaryNugetSettings } from "../backends/dotnet/copied-model.mjs";
import { compileCopiedJvmModel, validateOrdinaryMavenSettings } from "../backends/jvm/copied-model.mjs";
import { compileCopiedRubyModel, validateOrdinaryRubySettings } from "../backends/ruby/copied-model.mjs";
import { compileCopiedWitModel, validateOrdinaryWasiSettings } from "../backends/wit/copied-model.mjs";
import { compileOwnedWitGraphModel } from "../backends/wit/owned-graph-model.mjs";
import { compileCopiedPythonModel, validateOrdinaryPythonSettings } from "../backends/python/copied-model.mjs";
import { compileCopiedRustModel, validateOrdinaryCargoSettings } from "../backends/rust/copied-model.mjs";
import { compileCopiedPhpModel, validateOrdinaryPhpSettings } from "../backends/php/copied-model.mjs";
import { validatePerlModel } from "../backends/perl/generate.mjs";
import { cpanModuleName, perlModelView } from "../backends/perl/naming.mjs";
import { writeNativePackageSet } from "../release/package-set-assembly.mjs";

/**
 * Admit callback-local result anchors only when every native projection understands them.
 *
 * @param targets - Validated native package target names.
 */
export const supportsNativeCallbackResultTargets = targets => targets.every(target =>
	["c", "cpp", "cargo", "pypi", "rubygems", "nuget", "maven", "cpan", "php-native", "wit-wasi"].includes(target));

/**
 * Admit checked top-level Fin sites only when every requested projection checks bounds.
 *
 * @param targets - Validated native package target names.
 */
export const supportsNativeRefinementTargets = targets => targets.every(target => ["c", "cpp", "pypi", "cargo", "rubygems", "nuget", "maven", "php-native", "wit-wasi", "cpan"].includes(target));

/**
 * Admit Fin in a leased closure's arguments and in values Lean gives the host only when every
 * requested projection checks closure arguments before Lean runs.
 *
 * @param targets - Validated native package target names.
 */
export const supportsNativeCallbackRefinementTargets = targets => targets.every(target =>
	["c", "cpp", "pypi", "cargo", "rubygems", "nuget", "maven", "php-native", "wit-wasi", "cpan"].includes(target));

/**
 * Host and effect projects validate their public reviews against their own export contract.
 *
 * @param config - The inspected export configuration.
 */
export const usesNativeEffects = config => Boolean(config.hostImports || config.taskExports
	|| config.asyncIterators || config.iterators || config.nativeEffects !== undefined);

/**
 * Check a native build request without running any tool: the targets, the project inventory,
 * reviewed inputs, and each target's settings. The locked engine's caller runs this before it
 * dispatches, so a request that cannot build stops with the same code the build would give.
 *
 * @param root0 - The project and targets to check.
 * @param root0.projectRoot - Lean project to inspect.
 * @param root0.targets - Targets the build would produce, from the ten native ones.
 * @param root0.signal - Optional abort signal.
 */
export const preflightNativeProject = async ({ projectRoot, targets, signal }) => {
	if(!Array.isArray(targets) || !targets.length || new Set(targets).size !== targets.length || targets.some(target => !["cpan", "c", "cpp", "nuget", "maven", "rubygems", "wit-wasi", "pypi", "cargo", "php-native"].includes(target)))
		throw new CanonicalBuildError("unsupported-native-targets", "Ordinary native builds support c, cpp, nuget, maven, rubygems, wit-wasi, pypi, cargo, php-native, and cpan targets");
	const ownedGraphs = targets.every(target => ["c", "cpp", "cargo", "pypi", "rubygems", "nuget", "maven", "cpan", "php-native", "wit-wasi"].includes(target));
	let inventory;
	try
	{
		inventory = await inspectLeanProject(projectRoot, { signal });
		const config = inventory.configurationRecord.configuration;
		if(usesNativeEffects(config))
			return { inventory, ownedGraphs, effects: true };
		await readNativeReviewedSource(projectRoot, inventory, signal, ownedGraphs);
	}
	catch(error)
	{ throw new CanonicalBuildError(error.code ?? "native-project-build-failed", error.message, { details: error.details }); }
	const record = await readExportConfiguration(projectRoot, { signal });
	const config = record.configuration;
	for(const target of targets)
	{
		assertExportConfigurationCapabilities(config, { target
			, fields: ["package", "modules", "exports", "resources", "arities"
				, "specializations", "hostProjections", "contracts", "generators"
				, ...(ownedGraphs ? ["ownedAggregates"] : [])]
			, targetFields: target === "cpan" ? ["module", "version"]
				: target === "wit-wasi" ? ["name", "version", "hostCallbacks"]
					: ["name", "version"] });
		if(target === "nuget") validateOrdinaryNugetSettings(config.targets?.[target]);
		else if(target === "maven") validateOrdinaryMavenSettings(config.targets?.[target]);
		else if(target === "rubygems") validateOrdinaryRubySettings(config.targets?.[target]);
		else if(target === "wit-wasi") validateOrdinaryWasiSettings(config.targets?.[target]);
		else if(target === "pypi") validateOrdinaryPythonSettings(config.targets?.[target]);
		else if(target === "cargo") validateOrdinaryCargoSettings(config.targets?.[target]);
		else if(target === "php-native") validateOrdinaryPhpSettings(config.targets?.[target]);
		else if(target !== "cpan") validateNativeCSettings(config.targets?.[target]);
	}
	const withoutHostCallbacks = targets.includes("wit-wasi")
		&& config.targets?.["wit-wasi"]?.hostCallbacks === false;
	if(withoutHostCallbacks && targets.length !== 1)
		throw new CanonicalBuildError("incompatible-native-targets"
			, "A WIT/WASI release with hostCallbacks disabled must be built as its own target");
	return { inventory, record, ownedGraphs, effects: false, withoutHostCallbacks };
};

/**
 * Build Lean once, compile XS per Perl ABI, then archive the checked inputs.
 *
 * @param root0 - Named inputs for this native build or packaging operation.
 * @param root0.projectRoot - Ordinary Lean project root to compile without modifying source.
 * @param root0.outputRoot - New output directory; existing output must not be overwritten.
 * @param root0.environment - Explicit environment passed to build subprocesses.
 * @param root0.targets - Native package targets supported by the installed projections.
 * @param root0.signal - Optional cancellation signal for child build processes.
 * @param root0.onProgress - Optional callback receiving build progress messages.
 * @param root0.lakeSnapshot - Shared immutable capture for a multi-profile build.
 */
export async function buildNativeProject({ projectRoot, outputRoot, environment = process.env, targets = ["cpan"], signal, onProgress, lakeSnapshot })
{
	const checked = await preflightNativeProject({ projectRoot, targets, signal });
	if(checked.effects)
	{
		return await buildHostProject({
			projectRoot
			, outputRoot
			, targets
			, environment
			, signal
			, onProgress
			, lakeSnapshot
			, inventory: checked.inventory
		});
	}
	const { record, ownedGraphs, withoutHostCallbacks } = checked;
	const config = record.configuration;
	const cTargets = targets.filter(target => target !== "cpan");
	const project = resolve(projectRoot), output = resolve(outputRoot ?? join(project, targets.length === 1 && targets[0] === "cpan" ? "build/lean-bridge-perl" : "build/lean-bridge-native"));
	if(output === project || project.startsWith(`${output}/`)) throw new CanonicalBuildError("invalid-output-root", "Native output cannot replace the source project");
	try
	{ await readdir(output); throw new Error(`output already exists: ${output}`); }
	catch(error)
	{ if(error.code !== "ENOENT") throw error; }
	await mkdir(dirname(output), { recursive: true });
	const working = await mkdtemp(join(dirname(output), ".lean-bridge-native-project-"));
	try
	{
		const leanPrefix = environment.LEAN_BRIDGE_LEAN_PREFIX ?? (await processBuildRunner.capture({ command: "lean", args: ["--print-prefix"], cwd: project, env: environment, signal })).stdout.trim();
		const runtimeRoot = join(working, "native/runtime"), nativeRoot = join(working, "native/component");
		onProgress?.({ phase: "build", state: "info", message: "Compiling checked native Lean exports" });
		await buildNativeSharedRuntime({ outputRoot: runtimeRoot, leanPrefix });
		const built = await buildNativeComponent({ projectRoot: project
			, outputRoot: nativeRoot
			, runtimeRoot
			, leanPrefix
			, configurationSha256: record.sha256
			, lakeSnapshot
			, targets
			, ownedGraphs
			, ownedHostCallbacks: ownedGraphs && !withoutHostCallbacks
			, ownedInputTransfers: targets.every(target => ["c", "cpp", "cargo", "pypi", "rubygems", "nuget", "maven", "cpan", "php-native", "wit-wasi"].includes(target))
			, ownedAnchoredResults: targets.every(target => ["c", "cpp", "cargo", "pypi", "rubygems", "nuget", "maven", "cpan", "php-native", "wit-wasi"].includes(target))
			, ownedReceiverExports: targets.every(target => ["c", "cpp", "cargo", "pypi", "rubygems", "nuget", "maven", "cpan", "php-native", "wit-wasi"].includes(target))
			, ownedCallbackResultAnchors: supportsNativeCallbackResultTargets(targets)
			, nativeRefinements: supportsNativeRefinementTargets(targets)
			, nativeCallbackRefinements: supportsNativeCallbackRefinementTargets(targets)
			, copiedGraphs: targets.every(target => ["c", "cpp", "cargo", "pypi", "rubygems", "cpan", "nuget", "maven", "php-native", "wit-wasi"].includes(target))
			, validateModel: model => {
				if(model.ownedGraph)
				{
					generateOwnedCValues(model.bindingIr, { hostCallbacks: Boolean(model.ownedGraph.hostCallbacks)
						, transferredInputs: Boolean(model.ownedGraph.inputTransfers)
						, anchoredResults: Boolean(model.ownedGraph.resultAnchors)
						, receiverExports: Boolean(model.ownedGraph.receiverExports)
						, callbackResultAnchors: Boolean(model.ownedGraph.callbackResultAnchors) });
					if(targets.includes("cpp")) generateOwnedCppPackage(model.bindingIr, { transferredInputs: Boolean(model.ownedGraph.inputTransfers), anchoredResults: Boolean(model.ownedGraph.resultAnchors), receiverExports: Boolean(model.ownedGraph.receiverExports), callbackResultAnchors: Boolean(model.ownedGraph.callbackResultAnchors), hostCallbacks: Boolean(model.ownedGraph.hostCallbacks) });
					if(targets.includes("cargo")) generateOwnedRustPackage(model.bindingIr, null, {}, { transferredInputs: Boolean(model.ownedGraph.inputTransfers), anchoredResults: Boolean(model.ownedGraph.resultAnchors), receiverExports: Boolean(model.ownedGraph.receiverExports), callbackResultAnchors: Boolean(model.ownedGraph.callbackResultAnchors), hostCallbacks: Boolean(model.ownedGraph.hostCallbacks) });
					if(targets.includes("pypi")) generateOwnedPythonPackage(model.bindingIr, null, { transferredInputs: Boolean(model.ownedGraph.inputTransfers), anchoredResults: Boolean(model.ownedGraph.resultAnchors), receiverExports: Boolean(model.ownedGraph.receiverExports), callbackResultAnchors: Boolean(model.ownedGraph.callbackResultAnchors), hostCallbacks: Boolean(model.ownedGraph.hostCallbacks) });
					if(targets.includes("rubygems")) generateOwnedRubyPackage(model.bindingIr, null, { transferredInputs: Boolean(model.ownedGraph.inputTransfers), anchoredResults: Boolean(model.ownedGraph.resultAnchors), receiverExports: Boolean(model.ownedGraph.receiverExports), callbackResultAnchors: Boolean(model.ownedGraph.callbackResultAnchors), hostCallbacks: Boolean(model.ownedGraph.hostCallbacks) });
					if(targets.includes("nuget")) generateOwnedDotnetPackage(model.bindingIr, null, { transferredInputs: Boolean(model.ownedGraph.inputTransfers), anchoredResults: Boolean(model.ownedGraph.resultAnchors), receiverExports: Boolean(model.ownedGraph.receiverExports), callbackResultAnchors: Boolean(model.ownedGraph.callbackResultAnchors), hostCallbacks: Boolean(model.ownedGraph.hostCallbacks) });
					if(targets.includes("maven")) generateOwnedJvmPackage(model.bindingIr, null, { transferredInputs: Boolean(model.ownedGraph.inputTransfers), anchoredResults: Boolean(model.ownedGraph.resultAnchors), receiverExports: Boolean(model.ownedGraph.receiverExports), callbackResultAnchors: Boolean(model.ownedGraph.callbackResultAnchors), hostCallbacks: Boolean(model.ownedGraph.hostCallbacks) });
					if(targets.includes("cpan")) generateOwnedPerlXs(model.bindingIr, ownedPerlNamespace(model.component, config.targets?.cpan), { transferredInputs: Boolean(model.ownedGraph.inputTransfers), anchoredResults: Boolean(model.ownedGraph.resultAnchors), receiverExports: Boolean(model.ownedGraph.receiverExports), callbackResultAnchors: Boolean(model.ownedGraph.callbackResultAnchors), hostCallbacks: Boolean(model.ownedGraph.hostCallbacks) });
					if(targets.includes("php-native")) generateOwnedPhpPackage(model.bindingIr, null, { transferredInputs: Boolean(model.ownedGraph.inputTransfers), anchoredResults: Boolean(model.ownedGraph.resultAnchors), receiverExports: Boolean(model.ownedGraph.receiverExports), callbackResultAnchors: Boolean(model.ownedGraph.callbackResultAnchors), hostCallbacks: Boolean(model.ownedGraph.hostCallbacks) });
					if(targets.includes("wit-wasi")) compileOwnedWitGraphModel(model.bindingIr, config.targets?.["wit-wasi"], { transferredInputs: Boolean(model.ownedGraph.inputTransfers), anchoredResults: Boolean(model.ownedGraph.resultAnchors), receiverExports: Boolean(model.ownedGraph.receiverExports), callbackResultAnchors: Boolean(model.ownedGraph.callbackResultAnchors) });
					return;
				}
				if(model.copiedGraph)
				{ compileNativeGraphProjection(model.bindingIr, targets, model.moduleName ?? (targets.includes("cpan") ? cpanModuleName(config.targets?.cpan, model.component) : undefined)); return; }
				if(targets.includes("cpan")) validatePerlModel(perlModelView(model, cpanModuleName(config.targets?.cpan, model.component)));
				if(!cTargets.length) return;
				const cSurface = compilePrimitiveCSurface(model.bindingIr, { structuredCallables: cTargets.every(target => ["c", "cpp", "cargo", "pypi", "rubygems", "nuget", "maven", "php-native", "wit-wasi"].includes(target)), variants: cTargets.every(target => ["c", "cpp", "pypi", "cargo", "nuget", "maven", "rubygems", "php-native", "wit-wasi"].includes(target)), lists: cTargets.every(target => ["c", "cpp", "pypi", "cargo", "nuget", "maven", "rubygems", "php-native", "wit-wasi"].includes(target)), compounds: cTargets.every(target => ["c", "cpp", "pypi", "cargo", "nuget", "maven", "rubygems", "php-native", "wit-wasi"].includes(target)), callables: cTargets.every(target => ["c", "cpp", "pypi", "rubygems", "cargo", "nuget", "maven", "php-native", "wit-wasi"].includes(target)) });
				if(targets.includes("c")) validateGmpSurface(cSurface);
				if(targets.includes("cpp")) compilePrimitiveCppModel(model.bindingIr);
				if(targets.includes("nuget")) compileCopiedDotnetModel(model.bindingIr);
				if(targets.includes("maven")) compileCopiedJvmModel(model.bindingIr);
				if(targets.includes("rubygems")) compileCopiedRubyModel(model.bindingIr);
				if(targets.includes("wit-wasi")) compileCopiedWitModel(model.bindingIr, config.targets?.["wit-wasi"], { callables: true });
				if(targets.includes("pypi")) compileCopiedPythonModel(model.bindingIr);
				if(targets.includes("cargo")) compileCopiedRustModel(model.bindingIr);
				if(targets.includes("php-native")) compileCopiedPhpModel(model.bindingIr, { structuredCallables: true, lists: true, variants: true });
			}
			, signal });
		const projections = cTargets.length ? await projectNativeCFamily({
			working, nativeRoot, runtimeRoot, leanPrefix
			, targets: cTargets, settings: config.targets
			, environment, signal }) : [];
		if(targets.includes("cpan")) projections.push(await (built.model.ownedGraph ? projectOwnedPerl : projectCpanPackages)({
			working, runtimeRoot, nativeRoot, leanPrefix
			, settings: config.targets?.cpan
			, environment, signal, onProgress }));
		const manifest = { schemaVersion: 1
			, profile: "native-library-v1"
			, ...(projections.length === 1 ? projections[0] : { projections, packages: projections.flatMap(projection => projection.packages) })
			, component: built.model.component
			, nativeRuntimeIdentity: built.receipt.runtimeIdentity
			, bindingIrSha256: built.model.bindingIrSha256
			, ...(built.model.sourceIdentity.reviewedBindingIr ? { reviewedBindingIrSha256: built.model.sourceIdentity.reviewedBindingIr.semanticSha256 } : {})
			, configurationSha256: record.sha256 };
		await writeFile(join(working, "native-release.json"), canonicalJson(manifest));
		await writeNativePackageSet({ root: working, model: built.model, runtimeIdentity: built.receipt.runtimeIdentity, projections, signal });
		signal?.throwIfAborted();
		await rename(working, output);
		return { schemaVersion: 1, project, output, targets, ...manifest };
	} catch(error)
	{
		await rm(working, { recursive: true, force: true });
		if(error instanceof CanonicalBuildError) throw error;
		throw new CanonicalBuildError(error.code ?? "native-project-build-failed", error.message, { details: error.details });
	}
}

/**
 * Build one captured source API for distinct ABIs, then expose every package atomically.
 *
 * @file
 */
import { lstat, mkdir, mkdtemp, readFile, rename, rm, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { canonicalJson, sha256 } from "../capsule/node.mjs";
import { readExportConfiguration, assertExportConfigurationCapabilities } from "../analyze/export-configuration.mjs";
import { sourceApiIdentity } from "../analyze/semantic-model.mjs";
import { canonicalizeJsonValue, hashBindingIr } from "../binding-ir/canonical.mjs";
import { buildNativeProject, supportsNativeCallbackRefinementTargets, supportsNativeCallbackResultTargets, supportsNativeRefinementTargets } from "./native-project.mjs";
import { createCompiledNativeModel } from "./native-graph-model.mjs";
import { verifyNativeFiles } from "./native-artifacts.mjs";
import { prepareLakeEntryIntent } from "./lake-entry-intent.mjs";
import { verifyLakeSnapshotProject, verifyLakeSnapshotSourceTree } from "./lake-dependency-snapshot.mjs";
import { validateComponentBuildPlan } from "./component-plan.mjs";
import { packIsolatedNpm } from "./canonical-build.mjs";
import { verifyComponentPackageReceipt } from "../release/component-package-receipt.mjs";
import { resolveComponentRuntimeRoot } from "../release/component-runtime-root.mjs";
import { CanonicalBuildError } from "./build-error.mjs";
import { buildPhpWasmProject } from "./php-wasm-project.mjs";
import { readVerifiedPhpWasmCopiedComponent } from "./php-wasm-copied-artifacts.mjs";
import { readVerifiedOwnedJavaScriptWasmComponent } from "./javascript-wasm-owned-artifacts.mjs";
import { usesOwnedJavaScript } from "./javascript-wasm-owned-project.mjs";
import { readVerifiedPackageSetReceipt } from "../release/package-set-receipt.mjs";
import { ownedReleaseReport } from "../release/owned-javascript-release-evidence.mjs";
import { writeCombinedPackageSet } from "../release/package-set-assembly.mjs";

const fail = message => { throw new CanonicalBuildError("multi-profile-mismatch", message); };
const json = async path => JSON.parse(await readFile(path, "utf8"));
const absent = async path => {
	try
	{ await lstat(path); }
	catch(error)
	{ if(error.code === "ENOENT") return; throw error; }
	throw new CanonicalBuildError("output-exists", `Build output already exists: ${path}`);
};

/**
 * Bind the copied Wasm report to the verified build before archiving it.
 * The member provenance keeps the actual transport outside the release tree.
 *
 * @param wasm - Isolated build result containing the verified identities.
 * @param report - Original execution report written by that engine.
 */
export const combinedWasmReport = (wasm, report) => {
	const backend = wasm.backend === "docker" ? "docker-nix" : wasm.backend === "nix" ? "native-nix" : null;
	if(!backend || report?.backend !== backend
		|| sha256(canonicalJson(report)) !== wasm.executionReportSha256)
		fail("Wasm execution report differs from the isolated build");
	return ownedReleaseReport(report);
};

/**
 * Compare native and Wasm models against an independent source capture.
 * Pointer widths remain profile-specific; only source API meaning must match.
 *
 * @param options - Captured intent, author configuration and verified models.
 */
export const assertCompiledProfileApiAgreement = options => {
	const { intent, configurationSha256, models, ownedGraphs = false } = options;
	if(!Array.isArray(models) || !models.length || new Set(models.map(model => model.profile)).size !== models.length) fail("Expected one model per compiled profile");
	const captured = intent.document.source, first = models[0];
	const expected = sourceApiIdentity(first.bindingIr, { ownedGraphs }).sha256;
	for(const model of models)
	{
		const source = model.sourceIdentity;
		if(canonicalJson(source.reviewedBindingIr ?? null) !== canonicalJson(intent.document.reviewedBindingIr ?? null))
			fail("Compiled profiles do not retain the captured reviewed contract");
		if(!["native-library-v1", "php-wasm-copied-v1", "javascript-wasm-owned-v1"].includes(model.profile)
			|| model.pointerBits !== (model.profile === "native-library-v1" ? 64 : 32)
			|| source.sourceTreeSha256 !== captured.treeSha256
			|| source.lakeDependencies?.snapshotSha256 !== captured.lakeSnapshotSha256
			|| source.exportConfigurationSha256 !== configurationSha256
			|| `leanprover/lean4:v${source.leanVersion}` !== captured.toolchain
			|| source.leanCommit !== first.sourceIdentity.leanCommit
			|| source.leanCompilerSha256 !== first.sourceIdentity.leanCompilerSha256
			|| source.extractorSha256 !== first.sourceIdentity.extractorSha256)
			fail("Compiled profiles do not share captured sources, configuration, compiler and extractor");
		const api = sourceApiIdentity(model.bindingIr, { ownedGraphs });
		const bindingIrSha256 = ownedGraphs && model.bindingIr.schemaVersion === 4 ? sha256(canonicalizeJsonValue(model.bindingIr)) : hashBindingIr(model.bindingIr);
		if(model.bindingIrSha256 !== bindingIrSha256
			|| canonicalJson(model.component) !== canonicalJson(intent.document.component)
			|| canonicalJson(model.bindingIr.component) !== canonicalJson(intent.document.component)
			|| api.sha256 !== expected)
			fail("Compiled profiles disagree on the selected source API");
	}
	return expected;
};

/**
 * Compare compiler-derived APIs while retaining each profile's complete evidence.
 *
 * @param options - Independent original capture and authenticated profile models.
 * @param options.intent - Source-only intent captured before either compilation.
 * @param options.configurationSha256 - Captured export-configuration digest.
 * @param options.wasmPlan - Validated component build plan.
 * @param options.wasmIr - Compiler-derived Wasm Binding IR.
 * @param options.nativeModel - Reconstructed native model, before Perl projection.
 * @param options.wasmElaboration - Retained scalar compiler report for reviewed builds.
 */
export const assertProfileApiAgreement = ({ intent, configurationSha256, wasmPlan, wasmIr, nativeModel, wasmElaboration }) => {
	assertCompiledProfileApiAgreement({ intent, configurationSha256, models: [nativeModel] });
	validateComponentBuildPlan(wasmPlan);
	const source = intent.document.source, native = nativeModel.sourceIdentity;
	if(canonicalJson(wasmElaboration?.reviewedBindingIr ?? null) !== canonicalJson(intent.document.reviewedBindingIr ?? null))
		fail("WebAssembly compilation does not retain the captured reviewed contract");
	if(wasmPlan.source.treeSha256 !== source.treeSha256 || native.sourceTreeSha256 !== source.treeSha256
		|| wasmPlan.source.lakeSnapshotSha256 !== source.lakeSnapshotSha256
		|| native.lakeDependencies?.snapshotSha256 !== source.lakeSnapshotSha256
		|| native.exportConfigurationSha256 !== configurationSha256
		|| wasmPlan.source.toolchain !== source.toolchain
		|| `leanprover/lean4:v${native.leanVersion}` !== source.toolchain
		|| native.leanCommit !== wasmPlan.runtime.leanCommit)
		fail("Compiled profiles do not share the captured sources, configuration and Lean toolchain");
	if(wasmPlan.bindingIr.origin !== "lean-elaborated"
		|| wasmPlan.bindingIr.semanticSha256 !== hashBindingIr(wasmIr)
		|| nativeModel.bindingIrSha256 !== hashBindingIr(nativeModel.bindingIr)
		|| canonicalJson(wasmPlan.component) !== canonicalJson(intent.document.component)
		|| canonicalJson(wasmIr.component) !== canonicalJson(intent.document.component)
		|| canonicalJson(nativeModel.component) !== canonicalJson(intent.document.component))
		fail("Compiled profiles do not retain their checked Binding IR identities");
	const api = sourceApiIdentity(wasmIr);
	if(sourceApiIdentity(nativeModel.bindingIr).sha256 !== api.sha256)
		fail("Native and WebAssembly profiles disagree on the selected source API");
	return api.sha256;
};

/**
 * What each member of a combined build reports about how it was built: the backend its engine ran
 * through, and for PHP-Wasm the prepared compiler inputs it used. A combined build compiles each
 * member in its own engine, so the set has no single backend of its own. The set also carries the
 * PHP-Wasm inputs at its top level, where a PHP-Wasm build alone carries them, so the
 * reproducibility gate compares them for both.
 *
 * @param members - Finished member builds, with null for a member the set does not have.
 * @param members.npm - The npm member's result.
 * @param members.native - The native member's result.
 * @param members.php - The PHP-Wasm member's result.
 * @param members.nativeTargets - Targets the native member built.
 */
export const combinedMemberProvenance = ({ npm, native, php, nativeTargets }) => {
	const member = (targets, result) => Object.freeze({
		targets: Object.freeze([...targets])
		, backend: result.backend ?? null
		, ...(result.phpWasmInputs ? { phpWasmInputs: Object.freeze({ ...result.phpWasmInputs }) } : {})
	});
	return Object.freeze({
		members: Object.freeze([
			...(npm ? [member(["npm"], npm)] : [])
			, ...(native ? [member(nativeTargets, native)] : [])
			, ...(php ? [member(["php-wasm"], php)] : [])
		])
		, ...(php?.phpWasmInputs ? { phpWasmInputs: Object.freeze({ ...php.phpWasmInputs }) } : {})
	});
};

/**
 * Compile once per compatible profile and commit the complete output directory.
 *
 * @param options - Canonical build options with the non-native build entry point.
 * @param options.projectRoot - Read-only ordinary Lean project.
 * @param options.engineRoot - Installed compiler engine and runtime location.
 * @param options.outputRoot - Absent final release directory.
 * @param options.environment - Explicit compiler and Perl environment.
 * @param options.runner - Wasm build's isolated command transport.
 * @param options.cache - Wasm engine cache policy.
 * @param options.signal - Optional abort signal.
 * @param options.onProgress - Build progress observer.
 * @param options.lakeSnapshot - Optional independently captured source tree.
 * @param options.buildWasm - Canonical single-profile build entry point.
 * @param options.buildNative - Native member build: the locked native engine for an isolated
 * request, or the host build by default.
 * @param options.buildPhpWasm - PHP-Wasm member build: the locked PHP-Wasm engine for an isolated
 * request, or the host build by default.
 * @param options.nativeTargets - Native packages sharing the native compilation.
 * @param options.wasmTargets - Independently compiled npm and/or PHP-Wasm profiles.
 */
export const buildMultiProfileProject = async ({
	projectRoot, engineRoot, outputRoot
	, environment, runner, cache, signal, onProgress, lakeSnapshot, buildWasm
	, buildNative = buildNativeProject
	, buildPhpWasm = buildPhpWasmProject
	, nativeTargets = ["cpan"]
	, wasmTargets = ["npm"]
}) => {
	signal?.throwIfAborted();
	if(!Array.isArray(nativeTargets) || !Array.isArray(wasmTargets)
		|| nativeTargets.some(target => !["cpan", "c", "cpp", "nuget", "maven", "rubygems", "wit-wasi", "pypi", "cargo", "php-native"].includes(target))
		|| wasmTargets.some(target => !["npm", "php-wasm"].includes(target))
		|| new Set([...nativeTargets, ...wasmTargets]).size !== nativeTargets.length + wasmTargets.length
		|| Number(nativeTargets.length > 0) + wasmTargets.length < 2)
		throw new CanonicalBuildError("invalid-package-targets", "Combined builds require two distinct ABIs and unique supported targets");
	const npmSelected = wasmTargets.includes("npm"), phpSelected = wasmTargets.includes("php-wasm");
	const ownedNpm = npmSelected && await usesOwnedJavaScript(projectRoot, signal);
	const ownedGraphs = !npmSelected || ownedNpm;
	const project = resolve(projectRoot), output = resolve(outputRoot ?? join(project, "build/lean-bridge-release"));
	if(output === project || project.startsWith(`${output}/`))
		throw new CanonicalBuildError("invalid-output-root", "Build output cannot replace the source project");
	await absent(output);
	const record = await readExportConfiguration(project, { signal });
	const fields = ["package", "modules", "exports", "resources", "arities", "specializations", "hostProjections", "contracts", "generators", ...(ownedGraphs ? ["ownedAggregates"] : [])];
	for(const target of nativeTargets)
		assertExportConfigurationCapabilities(record.configuration, { target, fields, targetFields: target === "cpan" ? ["module", "version"] : target === "wit-wasi" ? ["name", "version", "hostCallbacks"] : ["name", "version"] });
	if(phpSelected) assertExportConfigurationCapabilities(record.configuration, { target: "php-wasm", fields, targetFields: ["npm", "composer", "hostCallbacks"] });
	const intent = await prepareLakeEntryIntent({ projectRoot: project, lakeSnapshot, signal, purpose: npmSelected && !ownedNpm ? "build" : "analysis", ownedGraphs });
	const runtimeRoot = npmSelected && !ownedNpm ? await resolveComponentRuntimeRoot({ engineRoot, environment }) : null;
	await mkdir(dirname(output), { recursive: true });
	const staging = await mkdtemp(join(dirname(output), ".lean-bridge-multi-profile-"));
	try
	{
		const wasmRoot = join(staging, "profiles/wasm"), nativeRoot = join(staging, "profiles/native"), phpRoot = join(staging, "profiles/php-wasm");
		const shared = { projectRoot: project, environment, signal, onProgress, lakeSnapshot: intent.lakeSnapshot };
		const wasm = npmSelected ? await buildWasm({ ...shared, engineRoot, runner, cache, targets: ["npm"], outputRoot: wasmRoot }) ?? {} : null;
		signal?.throwIfAborted();
		const built = nativeTargets.length ? await buildNative({ ...shared, targets: nativeTargets, outputRoot: nativeRoot }) : null;
		const php = phpSelected ? await buildPhpWasm({ ...shared, engineRoot, outputRoot: phpRoot }) : null;
		signal?.throwIfAborted();
		const componentRoot = join(nativeRoot, "native/component"), bundleRoot = join(wasmRoot, "bundle");
		const models = [];
		let nativeModel;
		if(built)
		{
			nativeModel = await json(join(componentRoot, "model.json"));
			const nativeReceipt = await json(join(componentRoot, "native-component.json"));
			await verifyNativeFiles(componentRoot, (await json(join(componentRoot, "artifacts.json"))).files);
			const reconstructed = createCompiledNativeModel({ metadata: await json(join(componentRoot, "metadata.json"))
				, component: nativeModel.component, moduleName: nativeModel.moduleName
				, sourceIdentity: nativeReceipt.sourceIdentity }, { ownedGraphs
				, ownedHostCallbacks: ownedGraphs, ownedInputTransfers: ownedGraphs
				, ownedAnchoredResults: ownedGraphs, ownedReceiverExports: ownedGraphs
				, ownedCallbackResultAnchors: ownedGraphs && supportsNativeCallbackResultTargets(nativeTargets)
				, nativeRefinements: supportsNativeRefinementTargets(nativeTargets)
				, nativeCallbackRefinements: supportsNativeCallbackRefinementTargets(nativeTargets) });
			if(canonicalJson(reconstructed) !== canonicalJson(nativeModel) || sha256(canonicalJson(nativeModel)) !== nativeReceipt.modelSha256) fail("Native model changed after compilation");
			models.push(nativeModel);
		}
		if(php) models.push((await readVerifiedPhpWasmCopiedComponent(join(phpRoot, "php-wasm/component"), php.runtimeIdentity)).model);
		const ownedWasm = ownedNpm ? await readVerifiedOwnedJavaScriptWasmComponent(join(wasmRoot, "javascript-wasm/component")) : null;
		if(ownedWasm) models.push(ownedWasm.model);
		let sourceApiSha256 = assertCompiledProfileApiAgreement({ intent, configurationSha256: record.sha256, models, ownedGraphs });
		let npm, wasmIr;
		if(ownedNpm)
		{
			const output = join(wasmRoot, "packages/npm");
			const { receipt } = await readVerifiedPackageSetReceipt({ receiptPath: join(output, "package-set-receipt.json"), signal });
			npm = { output, receipt };
		}
		else if(npmSelected)
		{
			const reportPath = join(wasmRoot, "engine-execution-report.json");
			const archived = combinedWasmReport(wasm, await json(reportPath));
			await writeFile(reportPath, canonicalJson(archived));
			const wasmPlan = await json(join(bundleRoot, "locks/component-build-plan.json"));
			wasmIr = await json(join(bundleRoot, "binding/binding-ir.json"));
			const wasmElaboration = await json(join(bundleRoot, "metadata/lake-entry-exports.json"));
			sourceApiSha256 = assertProfileApiAgreement({ intent, configurationSha256: record.sha256, wasmPlan, wasmIr, nativeModel: models[0], wasmElaboration });
			npm = await packIsolatedNpm({
				bundleRoot, runtimeRoot, outputRoot: join(staging, "packages/npm")
				, engineRoot, environment, runner, cache, signal
			});
			await verifyComponentPackageReceipt({ receiptPath: join(npm.output, "component-package-receipt.json") });
		}
		const identify = async path => ({ path, sha256: sha256(await readFile(join(staging, path))) });
		const archives = async (prefix, entries) => Promise.all(entries.map(async entry => {
			const file = await identify(`${prefix}/${entry.archive}`);
			if(file.sha256 !== entry.sha256) fail("Package archive changed after projection");
			return file;
		}));
		const profiles = [], packages = [];
		if(ownedNpm)
		{
			profiles.push({ profile: "javascript-wasm-owned-v1", target: "npm", path: "profiles/wasm", bindingIrSha256: ownedWasm.model.bindingIrSha256, evidence: await identify("profiles/wasm/javascript-wasm/component/javascript-wasm-component.json") });
			packages.push({ target: "npm", path: "profiles/wasm/packages/npm", receipt: await identify("profiles/wasm/packages/npm/package-set-receipt.json"), archives: await archives("profiles/wasm/packages/npm", npm.receipt.packages.flatMap(item => item.artifacts.map(file => ({ archive: file.path, sha256: file.sha256 })))) });
		}
		else if(npm)
		{
			profiles.push({ profile: "component-scalars-v1", target: "npm", path: "profiles/wasm", bindingIrSha256: hashBindingIr(wasmIr), evidence: await identify("profiles/wasm/engine-execution-report.json") });
			packages.push({ target: "npm", path: "packages/npm", receipt: await identify("packages/npm/component-package-receipt.json"), archives: await archives("packages/npm", [npm.report.runtime, npm.report.package]) });
		}
		if(built)
		{
			profiles.push({ profile: "native-library-v1", ...(nativeTargets.length === 1 ? { target: nativeTargets[0] } : { targets: nativeTargets }), path: "profiles/native", bindingIrSha256: nativeModel.bindingIrSha256, evidence: await identify("profiles/native/native/component/native-component.json") });
			packages.push(...await Promise.all((built.projections ?? [built]).map(async projection => ({ target: projection.ecosystem, path: "profiles/native/archives", receipt: await identify("profiles/native/native-release.json"), archives: await archives("profiles/native/archives", projection.packages) }))));
		}
		if(php)
		{
			profiles.push({ profile: "php-wasm-copied-v1", target: "php-wasm", path: "profiles/php-wasm", bindingIrSha256: php.bindingIrSha256, evidence: await identify("profiles/php-wasm/php-wasm/component/php-wasm-component.json") });
			packages.push({ target: "php-wasm", path: "profiles/php-wasm/packages/php-wasm", receipt: await identify("profiles/php-wasm/packages/php-wasm/php-wasm-package-set.json"), archives: await archives("profiles/php-wasm/packages/php-wasm/archives", php.packages) });
		}
		const manifest = {
			schemaVersion: phpSelected || ownedNpm ? 2 : 1
			, kind: "lean-bridge-multi-profile-release"
			, component: intent.document.component
			, source: { treeSha256: intent.document.source.treeSha256
				, lakeSnapshotSha256: intent.lakeSnapshot.sha256
				, configurationSha256: record.sha256
				, toolchain: intent.document.source.toolchain }
			, ...(intent.document.reviewedBindingIr ? { reviewedBindingIrSha256: intent.document.reviewedBindingIr.semanticSha256 } : {})
			, sourceApiSha256
			, profiles, packages
			, policies: { sourceReadOnly: true, profilesCompiledOnce: true
				, componentBinariesRebuiltByProjection: false }
		};
		// Whoever captured the tree rechecks all of it. A caller's capture, such as the reproducibility
		// gate's, comes with a clean checkout that has no dependency caches: its root files are compared
		// here and the caller rechecks the tree it captured.
		await (lakeSnapshot ? verifyLakeSnapshotProject : verifyLakeSnapshotSourceTree)({ snapshot: intent.lakeSnapshot, projectRoot: project, signal });
		if((await readExportConfiguration(project, { signal })).sha256 !== record.sha256)
			fail("Export configuration changed during the multi-profile build");
		await writeFile(join(staging, "multi-profile-release.json"), canonicalJson(manifest), { flag: "wx" });
		await writeCombinedPackageSet({ root: staging, roots: [...(npm ? [ownedNpm ? "profiles/wasm/packages/npm" : "packages/npm"] : []), ...(built ? ["profiles/native"] : []), ...(php ? ["profiles/php-wasm"] : [])], component: manifest.component, source: { treeSha256: manifest.source.treeSha256 }, signal });
		signal?.throwIfAborted();
		await absent(output);
		await rename(staging, output);
		return Object.freeze({
			...manifest
			, output
			, targets: [...(npmSelected ? ["npm"] : []), ...nativeTargets, ...(phpSelected ? ["php-wasm"] : [])]
			, ...combinedMemberProvenance({ npm: wasm, native: built, php, nativeTargets })
		});
	} catch(error)
	{ await rm(staging, { recursive: true, force: true }); throw error; }
};

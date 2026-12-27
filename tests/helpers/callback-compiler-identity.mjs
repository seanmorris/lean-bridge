/**
 * Separate immutable callback evidence from fresh extractor invocation identities.
 *
 * @file
 */
import { leanToolchainPrefix } from "./lean-toolchain.mjs";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { canonicalJson, sha256 } from "../../src/capsule/node.mjs";
import { createMetadataRequest, identifyLeanInterface } from "../../src/analyze/elaborated-metadata.mjs";
import { projectNativeMetadata } from "../../src/analyze/native-metadata.mjs";
import { processBuildRunner } from "../../src/build/process-runner.mjs";
import { beforeFinRefinementSource } from "./fin-refinement-source-history.mjs";
import { sourceAtFinHistoryRevision } from "./source-at-fin-history-milestone.mjs";
import { saveLakeFile } from "./lake-workspace.mjs";
import { ownedDotnetCallbackResultSource, ownedDotnetCallbackResultCombinedSource } from "./owned-dotnet-callback-result-fixture.mjs";

const baselineExtractor = "9d39776bae35a6a4c0074e45dc710e17d4e4d7a74103b2b39ec9dfdd84818764";
const baselineExtractorRevision = "44c6789c830869b9923245cb38c29d4215da1433";

/**
 * Authenticate the invocation and check new binder annotations before comparing
 * with the older extractor, which recorded the same names without the flags.
 *
 * @param input - Observed metadata and independently recorded source identity.
 * @param readSource - Current source or authenticated historical source reader.
 */
export const callbackCompilerInputAtBaseline = async (input, readSource = readFile) => {
	const path = "src/analyze/NativeExports.lean", bytes = await readSource(path);
	const extractor = beforeFinRefinementSource(path, bytes, input.sourceIdentity.extractorSha256);
	assert.equal(sha256(extractor), input.sourceIdentity.extractorSha256);
	const baselineSource = await sourceAtFinHistoryRevision(
		baselineExtractorRevision, path, baselineExtractor);
	assert.equal(sha256(baselineSource), baselineExtractor);
	projectNativeMetadata(input.metadata, input.sourceIdentity, { ownedGraphs: true, copiedGraphs: true });
	const copy = structuredClone(input), identity = copy.sourceIdentity;
	// These fixed callback fixtures use only named binders and Lean's generated
	// placeholder for "_". The frozen digest still binds each exact binder name.
	const annotated = extractor.toString().includes('("anonymous", toJson (binder.userName.isAnonymous || binder.userName.hasMacroScopes))');
	for(const module of copy.metadata.modules)
		for(const declaration of module.declarations)
			for(const parameter of declaration.parameters)
			{
				assert.equal(Object.hasOwn(parameter, "anonymous"), annotated, "Binder annotation differs from extractor");
				if(!annotated) continue;
				assert.equal(parameter.anonymous, parameter.name === "a._@._internal._hyg.0", parameter.name);
				delete parameter.anonymous;
			}
	const selection = structuredClone(identity.request);
	delete selection.metadata;
	identity.extractorSha256 = baselineExtractor;
	identity.request = createMetadataRequest(selection, {
		toolchain: `leanprover/lean4:v${identity.leanVersion}`
		, modules: identity.modules.map(item => ({
			name: item.module
			, sourcePath: item.source.path
			, sourceSha256: item.source.sha256
			, interfaceSha256: item.interface.interfaceSha256 }))
		, leanCompilerSha256: identity.leanCompilerSha256
		, ...identity.reviewedBindingIr === undefined ? {} : { reviewedBindingIrSha256: sha256(canonicalJson(identity.reviewedBindingIr)) }
		, extractorSha256: baselineExtractor
	});
	copy.metadata.producer.invocationIdentitySha256 = identity.request.metadata.invocationIdentitySha256;
	return copy;
};

// Recompiled the authored Owned fixtures and the same projects with CPAN
// metadata under 4.37.1. Hash after the same binder/extractor normalization as
// the original compiler, without projecting away toolchain or interface changes.
const upgradedCallbacks = {
	"direct-ordinary-basic": ["3e4d703cbb7cdc21195c36f50b3a5dd774892719763f5109fdb6dcafceffbd86", "15fed1c84e840344ef68f5c6917dba15f8832d9464c0462025b3d28c17906dc8"]
	, "package-ordinary-basic": ["9bd5bb10b6984217fe5991229d10d4b328238e371d8a37746164cd4a97efe2d4", "e5761c13d3928dd9aad196c9fb12578fcbe84c6f54ca40da2d0eb26a66865723"]
	, "direct-reviewed-basic": ["9aae5ee023281e2284285c4395b07c06b0b3bbe420891647dad76b88e147691b", "8219c6f50b2831b0ce9b324e5174232c448ec696e889b8c9b0ce948b3cd7f341"]
	, "package-reviewed-basic": ["9aae5ee023281e2284285c4395b07c06b0b3bbe420891647dad76b88e147691b", "c437cc919ae17ecbe1cc6035472eb834bceee53c8a09410240e1cd8295c10007"]
	, "direct-ordinary-combined": ["5a365ceeae260b754b4fe414b49cf7b9efc8d95d7cae206f8514f7c1a8b33e67", "ac549995894d7e9df3702039a332ea1d361f2ca1cbe5fe49dda31995d9c33c9b"]
	, "package-ordinary-combined": ["7ff407e5aee3d30f71f3284af287bf7cf3bd0f3131a20feb7c219606654b9030", "aede2d4ad543b77cc540b2ba7fc48427b5bd579aef3829ac1872331156dc17dd"]
	, "direct-reviewed-combined": ["2ffcc9bb8f6ab27c2851c3b83dc7a60fb9a732e4abc7d7bdf2513a4ab94d0f8d", "e423a3db996c4816ef13c33c5cec7b5921f2edf21411fe753a86ece7c46cfdac"]
	, "package-reviewed-combined": ["2ffcc9bb8f6ab27c2851c3b83dc7a60fb9a732e4abc7d7bdf2513a4ab94d0f8d", "9dc87fe8fd2ea585327f3ec1293d8c19ec25784703fa1fbc92465dad58c28a8a"]
};

/**
 * Keep the original compiler observations separate from the new artifacts.
 *
 * @param baseline - Independently checked and normalized compiler input.
 * @param route - Direct fixture or installed package.
 * @param mode - Ordinary or reviewed source.
 * @param combined - Whether the fixture includes the extra transports.
 * @param original - Original metadata and optional identity hashes.
 */
export const assertCallbackCompilerPins = (baseline, route, mode, combined, original) => {
	const identity = baseline.sourceIdentity;
	const current = identity.leanVersion === "4.37.1";
	assert.equal(identity.leanVersion, current ? "4.37.1" : "4.32.2");
	assert.equal(identity.leanCommit, current ? "6be762c4573d467cf3159beda61a8e74cc269a36" : "f3b06c705e6c85f5314019d5d3baab0fec5b580c");
	assert.equal(identity.leanCompilerSha256, current ? "d42bdbe506509e88ecadfef183c0df6f55ddb4dd0c7a9933cb224000c0688490" : "e8baaa71855a616dc351028f3ad2200051b0671f423a1696a100e809302d5550");
	const [metadata, source] = current ? upgradedCallbacks[`${route}-${mode}-${combined ? "combined" : "basic"}`] : original;
	assert.equal(sha256(canonicalJson(baseline.metadata)), metadata);
	if(source !== undefined) assert.equal(sha256(canonicalJson(identity)), source);
};

const compiled = new Map();
export const callbackWitnessSource = `import Owned
@[export owned_test_record_identity]
def recordIdentity (_ : Unit) : Array (Owned.Bundle → Owned.Bundle) := #[fun value => value]
@[export owned_test_tree_identity]
def treeIdentity (_ : Unit) : Array (Owned.Tree → Owned.Tree) := #[fun value => value]
`;

/**
 * Keep historical compiler pins, but independently compile all three current modules.
 * Do not accept a new C hash merely because a report claims to have produced it.
 *
 * @param input - Authenticated current or historical compiler input.
 * @param carriers - Independently generated typed Lean carriers.
 * @param historicalDigests - Frozen compiler observations for the original input.
 */
export const callbackCompilerCDigests = async (input, carriers, historicalDigests) => {
	if(input.sourceIdentity.leanVersion === "4.32.2" && input.sourceIdentity.extractorSha256 === baselineExtractor)
		return historicalDigests;
	const key = sha256(canonicalJson({ identity: input.sourceIdentity, module: carriers.module, source: carriers.leanSource }));
	if(!compiled.has(key)) compiled.set(key, (async () => {
		const identity = input.sourceIdentity;
		const prefix = resolve(process.env.LEAN_BRIDGE_LEAN_PREFIX ?? leanToolchainPrefix);
		const lean = join(prefix, "bin/lean");
		assert.equal(sha256(await readFile(lean)), identity.leanCompilerSha256);
		const base = await readFile("tests/fixtures/onboarding/owned-aggregates/Owned.lean", "utf8");
		const source = [ownedDotnetCallbackResultSource, ownedDotnetCallbackResultCombinedSource]
			.map(suffix => base + suffix).find(source => sha256(source) === identity.sourceTreeSha256);
		assert.equal(typeof source, "string", "known authored callback fixture");
		const directory = await mkdtemp(join(tmpdir(), "lean-bridge-callback-recheck-"));
		try
		{
			const run = args => processBuildRunner.capture({
				command: lean
				, args
				, cwd: directory
				, env: { ...process.env, LEAN_PATH: directory, PATH: `${join(prefix, "bin")}:${process.env.PATH}` }
				, timeoutMs: 180000 });
			await saveLakeFile(directory, "Owned.lean", source);
			await run(["-o", "Owned.olean", "-c", "Owned.c", "Owned.lean"]);
			const measured = await identifyLeanInterface(join(directory, "Owned.olean"));
			assert.deepEqual(identity.modules[0].interface, { sha256: measured.oleanSha256, interfaceSha256: measured.interfaceSha256 });
			await saveLakeFile(directory, carriers.module + ".lean", carriers.leanSource);
			await run(["-o", carriers.module + ".olean", "-c", "Carriers.c", carriers.module + ".lean"]);
			await saveLakeFile(directory, "Witness.lean", callbackWitnessSource);
			await run(["-o", "Witness.olean", "-c", "Witness.c", "Witness.lean"]);
			const digests = {};
			for(const path of ["Owned.c", "Carriers.c", "Witness.c"])
				digests[path] = sha256(await readFile(join(directory, path)));
			return Object.freeze(digests);
		}
		finally
		{ await rm(directory, { recursive: true, force: true }); }
	})());
	return compiled.get(key);
};

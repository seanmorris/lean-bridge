/**
 * Reproduce a project's package set twice in Docker or Nix and authorize exactly the bytes both
 * builds agree on. Lean Bridge has no registry adapter for these ecosystems, so the result is a
 * checked handoff: the author uploads the authorized archives with each ecosystem's own tool.
 *
 * @file
 */
import { createHash } from "node:crypto";
import { cp, mkdir, mkdtemp, rename, rm, stat, writeFile } from "node:fs/promises";
import { dirname, join, resolve, sep } from "node:path";
import { buildCanonicalProject, processBuildRunner } from "../build/canonical-build.mjs";
import { prepareLakeDependencySnapshot } from "../build/lake-dependency-snapshot.mjs";
import { canonicalJson } from "../capsule/node.mjs";
import { collectReleaseInventory, compareReleaseInventories, hashReleaseInventory } from "./reproducibility.mjs";
import { boundedCommandFailureDetails, ReproducibilityGateError } from "./reproducibility-gate.mjs";
import { assertPublishableBuild, prepareCleanComponentSources, refuseHostPublication } from "./component-reproducibility-gate.mjs";
import { packageSetReceiptName, readVerifiedPackageSetReceipt } from "./package-set-receipt.mjs";

export const packageSetReportKind = "lean-bridge-package-set-reproducibility-report";
export const packageSetAuthorizationKind = "lean-bridge-package-set-authorization";
const sha256 = value => createHash("sha256").update(value).digest("hex");
const fail = (code, message, options = {}) => { throw new ReproducibilityGateError(code, message, options); };
const records = inventory => [...inventory.entries()].map(([path, item]) => Object.freeze({
	path, bytes: item.bytes.length, mode: item.mode, sha256: sha256(item.bytes)
}));

const outputAbsent = async ({ projectRoot, outputRoot }) => {
	const project = resolve(projectRoot), output = resolve(outputRoot);
	if(output === project || project.startsWith(`${output}${sep}`)) fail("unsafe-gate-output", "Gate output cannot replace the project or one of its parents");
	const found = await stat(output).catch(error => { if(error.code === "ENOENT") return null; throw error; });
	if(found) fail("gate-output-exists", `Gate output already exists: ${output}`, { hint: "Choose a new empty output path." });
	return output;
};

/**
 * Build the selected targets twice from two clean checkouts, each in Docker or Nix, verify each
 * package-set receipt, compare every output file, and write the matching set with its evidence
 * and a handoff authorization. A host build stops before anything is compared.
 *
 * @param root0 - Gate request.
 * @param root0.projectRoot - Committed source project.
 * @param root0.outputRoot - New, absent gate directory.
 * @param root0.environment - Environment carrying the backend selection.
 * @param root0.runner - Process runner for the source checkouts.
 * @param root0.build - Build entry point; the canonical build by default.
 * @param root0.sourcePreparer - Creates the two clean checkouts.
 * @param root0.now - Clock for the report's creation time.
 * @param root0.targets - Package targets to build and compare.
 * @param root0.cache - Build cache policy; a custom cache directory is refused.
 * @param root0.signal - Abort signal.
 * @param root0.onProgress - Progress observer.
 */
export const runPackageSetReproducibilityGate = async ({
	projectRoot
	, outputRoot
	, environment = process.env
	, runner = processBuildRunner
	, build = buildCanonicalProject
	, sourcePreparer = prepareCleanComponentSources
	, now = () => Date.now()
	, targets
	, cache = { policy: "use", directory: null }
	, signal = undefined
	, onProgress = undefined
} = {}) => {
	const project = resolve(projectRoot ?? process.cwd());
	if(cache.directory !== null)
		fail("reproducibility-cache-directory-unsupported", "The reproducibility gate creates its own build outputs", { hint: "Remove --cache-directory and run the dry run again." });
	if(!Array.isArray(targets) || !targets.length) fail("unknown-package-target", "Name the package targets to reproduce");
	refuseHostPublication(environment);
	const output = await outputAbsent({ projectRoot: project, outputRoot: outputRoot ?? join(project, "build", "lean-bridge-dry-run") });
	await mkdir(dirname(output), { recursive: true });
	const scratch = await mkdtemp(join(dirname(output), ".lean-bridge-package-set-repro-"));
	const staging = join(scratch, "result");
	await mkdir(staging);
	const report = {
		schemaVersion: 1
		, kind: packageSetReportKind
		, result: "failed"
		, createdAt: new Date(now()).toISOString()
		, source: null
		, targets: [...new Set(targets)].sort()
		, candidate: null
		, builds: []
		, artifacts: []
		, differences: []
		, policy: {
			cleanCommittedSource: true
			, independentSourceCheckouts: true
			, independentBuildOutputs: true
			, isolatedBuildsRequired: true
			, byteIdenticalArtifactsRequired: true
			, externalRegistryWrites: false
		}
		, failure: null
	};
	try
	{
		onProgress?.({ phase: "source", state: "started", message: "Preparing two clean project checkouts" });
		const prepared = await sourcePreparer({ projectRoot: project, scratchRoot: scratch, runner });
		report.source = prepared.source;
		onProgress?.({ phase: "source", state: "completed", message: "Project revision is clean and locked" });
		const built = [];
		for(const [index, name] of ["A", "B"].entries())
		{
			const buildRoot = join(scratch, `build-${name.toLowerCase()}`);
			const started = now();
			onProgress?.({ phase: `build-${name.toLowerCase()}`, state: "started", message: `Building clean package set ${name}`, current: index, total: 2 });
			const result = await build({
				projectRoot: prepared.roots[index]
				, outputRoot: buildRoot
				, environment
				, targets
				, cache
				, signal
				, ...(prepared.lakeSnapshot ? { lakeSnapshot: prepared.lakeSnapshot } : {})
			});
			assertPublishableBuild(result, name);
			const { result: receipt } = await readVerifiedPackageSetReceipt({ receiptPath: join(buildRoot, packageSetReceiptName), signal });
			built.push({ name, buildRoot, result, receipt, inventory: await collectReleaseInventory(buildRoot), durationMs: Math.max(0, now() - started) });
			onProgress?.({ phase: `build-${name.toLowerCase()}`, state: "completed", message: `Clean package set ${name} built`, current: index + 1, total: 2 });
		}
		if(prepared.lakeSnapshot)
		{
			const current = await prepareLakeDependencySnapshot({ projectRoot: project, includeProject: true, allowMissingLock: true, signal });
			if(current.sha256 !== prepared.lakeSnapshot.sha256) fail("lake-source-drift", "Project inputs or locked dependencies changed during release reproduction");
		}
		const [left, right] = built;
		report.builds = built.map(item => ({
			name: item.name
			, builder: {
				mode: item.result.builder.mode
				, transport: item.result.builder.run?.transport ?? null
				// A combined set names the transport of each member's engine.
				, ...(item.result.builder.run?.members ? { members: item.result.builder.run.members } : {})
				, outputs: item.result.builder.identity?.definition?.outputs ?? null
			}
			// The JavaScript runtime an npm package with effects ships, hashed from its shipped
			// runtime package: the prepared single-threaded runtime its request pinned, or the
			// engine's threaded runtime for tasks and async iterators. And the prepared PHP-Wasm
			// compiler inputs, which the engines do not build and each request pins.
			, sharedRuntime: item.result.sharedRuntime ?? null
			, phpWasmInputs: item.result.phpWasmInputs ?? null
			, receiptSha256: item.receipt.receiptSha256 ?? null
			, artifacts: item.inventory.size
			, durationMs: item.durationMs
		}));
		const [leftRuntime, rightRuntime] = report.builds.map(item => item.sharedRuntime);
		if(canonicalJson(leftRuntime) !== canonicalJson(rightRuntime))
			fail("shared-runtime-drift", "The two clean builds embedded different shared JavaScript runtimes", {
				hint: "Run the dry run again with one installed Lean Bridge CLI and no LEAN_BRIDGE_RUNTIME_ROOT change between builds."
			});
		const [leftInputs, rightInputs] = report.builds.map(item => item.phpWasmInputs);
		if(canonicalJson(leftInputs) !== canonicalJson(rightInputs))
			fail("php-wasm-inputs-drift", "The two clean builds used different PHP-Wasm compiler inputs", {
				hint: "Run the dry run again with one installed Lean Bridge CLI and no LEAN_BRIDGE_PHP_INPUTS change between builds."
			});
		report.artifacts = records(left.inventory);
		report.differences = compareReleaseInventories(left.inventory, right.inventory).differences;
		if(report.differences.length)
			fail("release-not-reproducible", `${report.differences.length} package set paths differ between clean builds`, {
				hint: `Inspect ${join(output, "evidence", "reproducibility.json")}.`
			});
		const inventorySha256 = hashReleaseInventory(report.artifacts);
		report.candidate = { id: sha256(canonicalJson({ source: report.source, targets: report.targets, inventorySha256 })), inventorySha256 };
		report.result = "passed";
		await cp(left.buildRoot, join(staging, "release"), { recursive: true, dereference: true });
		await mkdir(join(staging, "evidence"));
		const reportSource = canonicalJson(report);
		await writeFile(join(staging, "evidence", "reproducibility.json"), reportSource);
		// The handoff: these exact archives, from these two isolated builds, may be uploaded with
		// each ecosystem's own tool. Lean Bridge writes to no registry.
		const authorization = {
			schemaVersion: 1
			, kind: packageSetAuthorizationKind
			, candidate: report.candidate
			, source: report.source
			, targets: report.targets
			, builds: report.builds
			, reportSha256: sha256(reportSource)
			, handoff: "manual"
			, externalRegistryWrites: false
		};
		await writeFile(join(staging, "release-authorization.json"), canonicalJson(authorization));
		await rename(staging, output);
		return Object.freeze({
			kind: "lean-bridge-package-set-reproducibility-gate"
			, output
			, result: "passed"
			, candidate: Object.freeze({ ...report.candidate })
			, report: join(output, "evidence", "reproducibility.json")
			, reportSha256: authorization.reportSha256
			, authorization: join(output, "release-authorization.json")
			, release: join(output, "release")
			, externalRegistryWrites: false
		});
	} catch(error)
	{
		report.result = "failed";
		report.failure = {
			code: error.code ?? "package-set-reproducibility-gate-failed"
			, message: error.message ?? String(error)
			, hint: error.hint ?? null
		};
		await mkdir(join(staging, "evidence"), { recursive: true });
		const reportSource = canonicalJson(report);
		await writeFile(join(staging, "evidence", "reproducibility.json"), reportSource);
		await rename(staging, output);
		throw new ReproducibilityGateError(report.failure.code, report.failure.message, {
			hint: report.failure.hint
			, details: {
				output
				, report: join(output, "evidence", "reproducibility.json")
				, reportSha256: sha256(reportSource)
				, cause: boundedCommandFailureDetails(error)
			}
		});
	} finally
	{ await rm(scratch, { recursive: true, force: true }); }
};

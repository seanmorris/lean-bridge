/**
 * Entry point for the pinned native build environment. The flake runs it with its own Lean,
 * C compiler, Perl, and Python, and nothing from the caller's PATH.
 *
 * Two invocations:
 * - `--project SOURCE --output NEW_DIRECTORY [--targets cpan,pypi]`: the original Perl engine.
 *   Without `--targets` it builds CPAN packages, as it always has.
 * - `--request REQUEST --component SOURCE --output NEW_DIRECTORY [--engine ROOT] [--backend NAME]`:
 *   the closed request the build front door sends through native Nix or Docker, the same shape
 *   the component engine takes. Its source is the Lake capture staged beside the request, checked
 *   against the digest the request pins.
 *
 * @file
 */
import { readFile } from "node:fs/promises";
import { buildNativeProject } from "../src/build/native-project.mjs";
import { inspectLeanProject } from "../src/analyze/lean-project.mjs";
import { openStagedLakeCapture } from "../src/build/lake-dependency-snapshot.mjs";
import { describeComponentEngineFailure, encodeComponentEngineFailure } from "../src/build/component-engine-failure.mjs";

// Any failure, a Lean source error included, ends stderr with the one structured line the front
// door decodes, as in the other engines, so the CLI reports its code, message and compiler reason.
process.on("uncaughtException", error => {
	process.stderr.write(describeComponentEngineFailure(error) + encodeComponentEngineFailure(error));
	process.exitCode = 1;
});

// Targets whose tools each engine profile supplies. The flake names the profile; the original
// Perl engine names none and gets the base tools.
const base = ["cpan", "pypi", "c", "cpp"];
const profiles = {
	base
	, managed: [...base, "rubygems", "php-native", "nuget"]
	, jvm: [...base, "maven"]
	, rust: [...base, "cargo"]
	, wit: [...base, "wit-wasi"]
	, full: [...base, "rubygems", "php-native", "nuget", "maven", "cargo", "wit-wasi"]
};
const profile = process.env.LEAN_BRIDGE_NATIVE_ENGINE_PROFILE ?? "base";
if(!Object.hasOwn(profiles, profile)) throw new Error(`Unknown native engine profile ${profile}`);
const engineTargets = new Set(profiles[profile]);
const requestKind = "lean-bridge-native-build-request";
const legacy = new Set(["--project", "--output", "--targets"]);
const closed = new Set(["--request", "--component", "--output", "--engine", "--backend"]);

const flags = new Map();
for(let i = 2; i < process.argv.length; i += 2)
{
	const flag = process.argv[i];
	if(!(legacy.has(flag) || closed.has(flag)) || !process.argv[i + 1] || flags.has(flag))
		throw new Error("Usage: lean-bridge-perl-engine --project SOURCE --output NEW_DIRECTORY [--targets LIST]"
			+ " | --request REQUEST --component SOURCE --output NEW_DIRECTORY");
	flags.set(flag, process.argv[i + 1]);
}

const checkTargets = targets => {
	const normalized = targets.map(target => target === "perl" ? "cpan" : target);
	if(!normalized.length || new Set(normalized).size !== normalized.length || normalized.some(target => !engineTargets.has(target)))
		throw new Error(`The native engine builds ${[...engineTargets].join(" and ")} targets; received ${targets.join(", ") || "none"}`);
	return normalized;
};

let projectRoot, targets, lakeSnapshot;
if(flags.has("--request") || flags.has("--component"))
{
	if([...flags.keys()].some(flag => !closed.has(flag)) || !flags.has("--request") || !flags.has("--component") || !flags.has("--output"))
		throw new Error("request, component and output are required, and project or target flags are not accepted with a request");
	const request = JSON.parse(await readFile(flags.get("--request"), "utf8"));
	if(!request || typeof request !== "object" || Array.isArray(request)
		|| JSON.stringify(Object.keys(request).sort()) !== JSON.stringify(["configurationSha256", "kind", "lakeSnapshotSha256", "schemaVersion", "sourceTreeSha256", "targets"])
		|| request.schemaVersion !== 1 || request.kind !== requestKind || !Array.isArray(request.targets)
		|| ![request.configurationSha256, request.sourceTreeSha256, request.lakeSnapshotSha256].every(value => typeof value === "string" && /^[a-f0-9]{64}$/u.test(value)))
		throw new Error("The native build request must be closed: schemaVersion 1, kind, targets, configurationSha256, sourceTreeSha256 and lakeSnapshotSha256");
	targets = checkTargets(request.targets);
	// Build only the source the front door pinned. It staged that capture beside the request, with
	// every locked dependency, so a clean checkout without `.lake` builds the same bytes. The
	// checkout given as the component must hold the captured root files.
	const staged = await openStagedLakeCapture({
		requestPath: flags.get("--request")
		, expectedSha256: request.lakeSnapshotSha256
		, componentRoot: flags.get("--component")
	});
	projectRoot = staged.projectRoot;
	const inventory = await inspectLeanProject(projectRoot);
	if(inventory.configurationRecord.sha256 !== request.configurationSha256 || inventory.sourceTreeSha256 !== request.sourceTreeSha256)
		throw new Error("The source given to the native engine differs from the source the build request pinned");
	// Build from the snapshot the request pins, so the model records it as a host multi-profile
	// build does; the front door compares it across the members of a combined set.
	lakeSnapshot = staged.snapshot;
}
else
{
	if(!flags.has("--project") || !flags.has("--output")) throw new Error("project and output are required");
	projectRoot = flags.get("--project");
	targets = flags.has("--targets") ? checkTargets(flags.get("--targets").split(",")) : ["cpan"];
}

console.log(JSON.stringify(await buildNativeProject({ projectRoot
	, outputRoot: flags.get("--output")
	, targets
	, ...(lakeSnapshot ? { lakeSnapshot } : {})
	, onProgress: event => process.stderr.write(`${event.message}\n`) })));

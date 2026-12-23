/** @file Build fresh consumer packages from both author routes. Run from the repository root. */
import { copyFile, cp, mkdir, mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { buildCanonicalProject } from "../../../src/build/canonical-build.mjs";
import { buildCliNpmPackage } from "../../../src/release/cli-npm-package.mjs";
import { identifyBuildEngine } from "../../../src/build/engine-execution-request.mjs";
import { canonicalJson } from "../../../src/capsule/node.mjs";
import { runComponentReproducibilityGate } from "../../../src/release/component-reproducibility-gate.mjs";
import { runPackageSetReproducibilityGate } from "../../../src/release/package-set-reproducibility-gate.mjs";
import { verifyPackageGate } from "./package-gate.mjs";
import { bridgeRevision, withFixtureSource } from "./fixture-source.mjs";
import { verifyNpmGate } from "./npm-gate.mjs";
import { saveLakeFile } from "../../../tests/helpers/lake-workspace.mjs";
import { retainPackageSetEvidence } from "../../../tests/helpers/package-set.mjs";
import { prepareNativeHostFixture } from "../../../tests/helpers/native-host-import-check.mjs";
import { preparePerlWorkerProject } from "../../../tests/helpers/perl-worker-project.mjs";
import { nativeRecursiveReviewedIr } from "../../../tests/helpers/native-recursive-reviewed.mjs";
import {
	mutualCheckedRecordFixtureRoot, mutualCheckedRecordConfiguration, mutualCheckedRecordReview
} from "../../../tests/helpers/mutual-checked-record-fixture.mjs";
import { nativeRecursiveSource } from "../../../tests/helpers/native-recursive-transport.mjs";
import {
	structuredCallableArities, structuredCallableExports, structuredCallableReviewedIr
} from "../../../tests/helpers/structured-callable-fixture.mjs";
import {
	callbackSubtypeFixture, callbackSubtypeConfiguration, callbackSubtypeReviewedIr
} from "../../../tests/helpers/callback-subtype-fixture.mjs";
import {
	ownedRustBorrowConfiguration, ownedRustBorrowReviewedIr, ownedRustBorrowSource
} from "../../../tests/helpers/owned-rust-borrow-fixture.mjs";
import {
	ownedRustTransferConfiguration, ownedRustTransferReviewedIr, ownedRustTransferSource
} from "../../../tests/helpers/owned-rust-transfer-fixture.mjs";

// Source paths are part of the claim. Native packages capture Intervals.lean,
// whereas npm and PHP-Wasm capture root/Intervals.lean. Never derive pins from the build under test.
const nativePins = {
	"Intervals.ordered": "583c307f1cf0fabccecac041d070beebfac72238188dd2712a590978ba99066c"
	, "Intervals.accepts": "edc41ef1252492997e625d41d785dec232001a80436a2c857b777b56d9ecbbec"
	, "Intervals.keeps": "c3274e5a44fcfa76240a12ba78e147b771af85929099acd6b33fe5acb0073dfa"
	, "Intervals.distance": "3a67d1120c76dc738aabf96623ff9c10c2271aa35ed940fe7bc978c1bc948dd6"
};
const root = resolve(process.argv[2]);
const target = process.argv[3] ?? "npm";
const native = ["cargo", "c", "cpp", "php-native", "maven", "nuget", "pypi", "rubygems", "cpan", "wit-wasi"].includes(target);
if(!native && target !== "npm" && target !== "php-wasm")
	throw new TypeError("Expected npm, php-native, php-wasm, cargo, c, cpp, maven, nuget, pypi, rubygems, cpan, or wit-wasi");
const owned = {
	borrow: [ownedRustBorrowSource, ownedRustBorrowConfiguration, ownedRustBorrowReviewedIr]
	, transfer: [ownedRustTransferSource, ownedRustTransferConfiguration, ownedRustTransferReviewedIr]
};
const read = async path => JSON.parse(await readFile(path, "utf8"));
const examples = ["cpp", "nuget"].includes(target) ? ["intervals", "capacity", "parties"] : ["intervals", "callbacksubtypes", ...Object.keys(owned)];
const handoff = process.argv[4] === "--handoff-only";
const reproduce = process.argv[4] === "--reproduce";
if(reproduce && !["docker", "nix"].includes(process.env.LEAN_BRIDGE_BUILD_BACKEND))
	throw new TypeError("Use --reproduce with an explicit docker or nix build backend");
const primary = ["intervals", "callbacksubtypes", ...Object.keys(owned)];
const names = process.argv.slice(handoff || reproduce ? 5 : 4);
const selected = names.length || handoff ? names : reproduce ? primary : examples;
if(reproduce && selected.some(name => !primary.includes(name)))
	throw new TypeError("Choose a reproducibility example: " + primary.join(", "));
if(handoff && (!["cargo", "c"].includes(target) || !selected.length))
	throw new TypeError("Use --handoff-only with cargo or c and explicit examples");
const supported = [...examples];
if(["cargo", "c", "cpp"].includes(target) && !handoff) supported.push("dials");
if(target === "c" && !handoff) supported.push("pulse", "capacity", "parties");
if(target === "rubygems") supported.push("capacity", "parties", "bounds", "recursive", "mutualcheckedrecords", "structured");
if(target === "wit-wasi") supported.push("bounds", "parties");
if(target === "cpan") supported.push("capacity", "parties", "bounds", "recursive", "mutualcheckedrecords");
const effects = ["timers", "counting", "retained"];
if(["rubygems", "cpan"].includes(target)) supported.push(...effects);
if(target === "cpan") supported.push("workshop");
const pythonMeters = ["rack", "closures", "meters"];
const rubyBoxes = ["workshop", "station", "workers"];
if(target === "rubygems") supported.push(...rubyBoxes);
if(target === "pypi") supported.push("capacity", "parties", "recursive", "mutualcheckedrecords", ...effects, ...pythonMeters);
if(["c", "cpp", "nuget"].includes(target)) supported.push("recursive");
if(target === "cpp") supported.push("borrow", "transfer", "callbacksubtypes", "pulse");
if(target === "nuget") supported.push("workshop", "workers", "gauge", "dials", "pulse", "borrow", "transfer", "callbacksubtypes", "mutualcheckedrecords");
if(selected.some(name => !supported.includes(name))) throw new TypeError("Choose from: " + supported.join(", "));
const revision = reproduce ? bridgeRevision() : null;
await mkdir(root);
// A linked worktree's .git file points outside the Docker mount. Use the
// installed CLI boundary instead of exposing the host's Git object store.
const engine = {};
if(reproduce && process.env.LEAN_BRIDGE_BUILD_BACKEND === "docker")
{
	const outputRoot = join(root, "engine");
	await buildCliNpmPackage({ outputRoot });
	const engineRoot = join(outputRoot, "package");
	const original = await identifyBuildEngine(".");
	if((await identifyBuildEngine(engineRoot)).identitySha256 !== original.identitySha256)
		throw new Error("Packaged build engine differs from the bridge checkout");
	engine.engineRoot = engineRoot;
	engine.build = options => buildCanonicalProject({ ...options, engineRoot });
}
const failures = [];
let callbackIr;
for(const route of ["ordinary", "reviewed"])
{
	const buildExample = async name => {
		const reviewed = route === "reviewed", base = join(root, route, name);
		const projectRoot = reproduce ? join(root, "inputs", route, name) : join(base, "project");
		const outputRoot = join(base, "release");
		const configPath = "lean-bridge.exports.json";
		let config, review;
		if(target === "cpan" && name === "workshop")
		{
			config = await preparePerlWorkerProject(projectRoot);
			await copyFile("LICENSE", join(projectRoot, "LICENSE"));
			if(reviewed)
			{
				delete config.exports;
				review = await read(join(root, "ordinary", name, "release/binding-ir.json"));
				review.declarations.find(d => d.name === "relay").documentation.summary
					= "Pass the box to the Perl callback and return the box it gives back.";
			}
		}
		else if(target === "rubygems" && rubyBoxes.includes(name))
		{
			await cp("tests/fixtures/ruby-host-meter", projectRoot, { recursive: true, filter: p => !p.endsWith(".rb") });
			await copyFile("LICENSE", join(projectRoot, "LICENSE"));
			config = await read(join(projectRoot, configPath));
			const [folder, module, operation, summary] = {
				station: ["record", "Workshop", "switch_meters", "Swap the meters and add the first reading to the threshold."]
				, workshop: ["closures", "Closures", "reader", "Add the argument to the current reading of the captured box."]
				, workers: ["workers", "Workers", "relay", "Pass the box to the Ruby callback and return its reply."]
			}[name];
			const file = module + ".lean";
			await copyFile(join("tests/fixtures/ruby-host-" + folder, file), join(projectRoot, file));
			if(name === "station")
				config.exports = ["Station.mirror", "Station.switchMeters", "Station.current", "Station.combined"];
			else
			{
				const lake = await readFile(join(projectRoot, "lakefile.toml"), "utf8");
				await saveLakeFile(projectRoot, "lakefile.toml", lake + '\n[[lean_lib]]\nname = "' + module + '"\n');
				config.modules.push(module);
				if(name === "workshop") config.exports.push("Closures.remember", "Closures.reader");
				else
				{
					const hostFile = join(projectRoot, "lean-bridge.hosts.json");
					const ir = await read(hostFile);
					const leaf = structuredClone(ir.types[0]);
					leaf.id = "host:meter.Leaf";
					leaf.name = leaf.source.declaration = "Leaf";
					leaf.resource.kindId = "resource:meter.Leaf";
					const reader = structuredClone(ir.declarations.find(d => d.name === "read"));
					reader.id = leaf.id + ".read";
					reader.owner = reader.receiver.type.id = leaf.id;
					reader.overloadKey = "Leaf.read()";
					reader.source.declaration = "Leaf.read";
					ir.types[0].host.identity = "strong-canonical";
					ir.types.push(leaf);
					ir.declarations.push(reader);
					await saveLakeFile(projectRoot, "lean-bridge.hosts.json", canonicalJson(ir));
					config.taskIOErrors = ["Workers.relay", "Workers.fallback"];
					config.taskExports = [...config.taskIOErrors, "Workers.outcome", "Workers.reject", "Workers.checkPair", "Workers.weakEcho"];
					config.asyncIterators = [{ open: "Workers.openCursor", next: "Workers.pull", close: "Workers.close" }];
					config.exports.push(...config.taskExports, "Workers.openCursor", "Workers.readLeaf");
				}
			}
			if(reviewed)
			{
				delete config.exports;
				review = await read(join(root, "ordinary", name, "release/binding-ir.json"));
				review.declarations.find(d => d.name === operation).documentation.summary = summary;
			}
		}
		else if(pythonMeters.includes(name))
		{
			await cp("tests/fixtures/python-host-meter", projectRoot, { recursive: true });
			config = await read(join(projectRoot, configPath));
			const [folder, module, operation, summary] = {
				rack: ["record", "Workshop", "reorder", "Swap the two meters and add the first reading to the offset."]
				, closures: ["closures", "Closures", "remember", "Return a function that reads both meters and returns the first one."]
				, meters: ["tasks", "Workers", "relay", "Send the meter to your callback and return its reply."]
			}[name];
			const file = module + ".lean";
			await copyFile(join("tests/fixtures/python-host-" + folder, file), join(projectRoot, file));
			if(name === "rack")
				config.exports = ["Workshop.shared", "Workshop.reorder", "Workshop.selectPrimary", "Workshop.weigh"];
			else
			{
				const lake = await readFile(join(projectRoot, "lakefile.toml"), "utf8");
				await saveLakeFile(projectRoot, "lakefile.toml", lake + '\n[[lean_lib]]\nname = "' + module + '"\n');
				config.modules.push(module);
				if(name === "closures") config.exports.push("Closures.remember", "Closures.reader");
				else
				{
					config.taskIOErrors = ["Workers.relay", "Workers.project", "Workers.choose", "Workers.fallback"];
					config.taskExports = [...config.taskIOErrors, "Workers.outcome", "Workers.reject"];
					config.asyncIterators = [
						{ open: "Workers.openCursor", next: "Workers.pull", close: "Workers.close" }
						, { open: "Workers.openErrorCursor", next: "Workers.pullIO", close: "Workers.closeIO" }
					];
					config.exports.push(...config.taskExports, ...config.asyncIterators.map(p => p.open));
				}
			}
			if(reviewed)
			{
				delete config.exports;
				review = await read(join(root, "ordinary", name, "release/binding-ir.json"));
				review.declarations.find(d => d.name === operation).documentation.summary = summary;
			}
		}
		else if(effects.includes(name))
		{
			await mkdir(projectRoot, { recursive: true });
			await copyFile("LICENSE", join(projectRoot, "LICENSE"));
			if(name === "counting")
			{
				await copyFile("tests/fixtures/python-sync-iterator/Counting.lean", join(projectRoot, "Counting.lean"));
				await saveLakeFile(projectRoot, "lean-toolchain", "leanprover/lean4:v4.32.2\n");
				await saveLakeFile(projectRoot, "lakefile.toml", 'name = "counting"\nversion = "1.0.0"\n[[lean_lib]]\nname = "Counting"\n');
				const iterators = [["numbers", "next"], ["checked", "checkedNext"], ["units", "nextUnit"]]
					.map(([open, next]) => ({ open: "Counting." + open, next: "Counting." + next, close: "Counting.finish" }));
				config = {
					schemaVersion: 1, modules: ["Counting"], nativeEffects: [], iterators
					, exports: ["Counting.counts", ...iterators.map(p => p.open)]
				};
			}
			else
			{
				const fixture = name === "timers" ? "python-lean-tasks" : "python-retained-tasks";
				for(const file of ["lean-toolchain", name === "timers" ? "Timers.lean" : "Retained.lean"])
					await copyFile(join("tests/fixtures", fixture, file), join(projectRoot, file));
				config = await read(join("tests/fixtures", fixture, configPath));
				const lake = join("tests/fixtures", fixture, "lakefile.toml");
				if(target === "cpan" && name === "retained")
				{
					// Match the shared Perl worker client, including failure before a task exists.
					await copyFile("tests/fixtures/ruby-retained-tasks/Feedback.lean", join(projectRoot, "Feedback.lean"));
					config.modules.push("Feedback");
					for(const key of ["exports", "taskExports", "taskIOErrors"])
						config[key].push("Feedback.once", "Feedback.early");
					await saveLakeFile(projectRoot, "lakefile.toml", await readFile(lake, "utf8") + '\n[[lean_lib]]\nname = "Feedback"\n');
				}
				else await copyFile(lake, join(projectRoot, "lakefile.toml"));
			}
			if(reviewed)
			{
				delete config.exports;
				review = await read(join(root, "ordinary", name, "release/binding-ir.json"));
				const [operation, help] = {
					timers: ["later", "Triple the input after a short delay."]
					, retained: ["repeat_call", "Apply the same " + { rubygems: "Ruby", pypi: "Python", cpan: "Perl" }[target] + " function twice, passing its first reply into the second call."]
					, counting: ["numbers", "Count from zero, stopping before three."]
				}[name];
				review.declarations.find(d => d.name === operation).documentation.summary = help;
			}
		}
		else if(["workshop", "workers", "gauge"].includes(name))
		{
			await prepareNativeHostFixture(projectRoot, "dotnet");
			await copyFile("LICENSE", join(projectRoot, "LICENSE"));
			config = await read(join(projectRoot, configPath));
			if(name === "gauge")
			{
				await copyFile("tests/fixtures/dotnet-host-record/Workshop.lean", join(projectRoot, "Workshop.lean"));
				config.exports = ["Gauge.createPair", "Gauge.flip", "Gauge.sumRead", "Gauge.choose", "Gauge.duplicateSample"];
			}
			else
			{
				const source = await readFile("tests/fixtures/c-host-closures/Closures.lean", "utf8");
				await saveLakeFile(projectRoot, "Closures.lean", source.replaceAll("LeanBridge.Host.C", "LeanBridge.Host.Dotnet"));
				config.modules.push("Closures");
				config.exports.push("Closures.remember", "Closures.reader", "Closures.identityReader");
				if(name === "workers")
				{
					await copyFile("tests/fixtures/dotnet-host-workers/Workers.lean", join(projectRoot, "Workers.lean"));
					config.modules.push("Workers");
					config.taskExports = ["Closures.echoBox", "Workers.relay"];
					config.taskIOErrors = ["Workers.relay"];
					config.exports.push(...config.taskExports);
				}
				const lake = await readFile(join(projectRoot, "lakefile.toml"), "utf8");
				const libs = config.modules.slice(1).map(module => '\n[[lean_lib]]\nname = "' + module + '"\n');
				await saveLakeFile(projectRoot, "lakefile.toml", lake + libs.join(""));
			}
			if(reviewed)
			{
				delete config.exports;
				review = await read(join(root, "ordinary", name, "release/binding-ir.json"));
				if(name !== "gauge")
					review.declarations.find(d => d.name === "remember").documentation.summary
						= "Remember this object. Invoke the returned function to get the same object back.";
			}
		}
		else if(name === "mutualcheckedrecords")
		{
			await cp(mutualCheckedRecordFixtureRoot, projectRoot, { recursive: true });
			config = mutualCheckedRecordConfiguration(route);
			if(reviewed) review = mutualCheckedRecordReview();
		}
		else if(name === "recursive")
		{
			const ir = nativeRecursiveReviewedIr();
			await saveLakeFile(projectRoot, "Recursive.lean", await nativeRecursiveSource());
			await saveLakeFile(projectRoot, "lean-toolchain", "leanprover/lean4:v4.32.2\n");
			await saveLakeFile(projectRoot, "lakefile.toml", 'name = "recursive"\nversion = "1.0.0"\n[[lean_lib]]\nname = "Recursive"\n');
			config = { schemaVersion: 1, modules: ["Recursive"] };
			if(reviewed) review = ir;
			else config.exports = ir.declarations.map(d => d.source.declaration);
		}
		else if(["capacity", "parties", "bounds"].includes(name))
		{
			const module = name[0].toUpperCase() + name.slice(1);
			const source = module + ".lean";
			const extra = name === "parties" && ["cpan", "wit-wasi"].includes(target)
				? "\n" + await readFile(new URL("PartiesGuide.lean", import.meta.url), "utf8") : "";
			await saveLakeFile(projectRoot, source, await readFile(new URL(source, import.meta.url), "utf8") + extra);
			await saveLakeFile(projectRoot, "lean-toolchain", "leanprover/lean4:v4.32.2\n");
			await saveLakeFile(projectRoot, "lakefile.toml", `name = "${name}"\nversion = "1.0.0"\n[[lean_lib]]\nname = "${module}"\n`);
			config = { schemaVersion: 1, modules: [module] };
			if(reviewed)
			{
				review = await read(join(root, "ordinary", name, "release/native/component/binding-ir.json"));
				review.producers[0].extensions = {};
				for(const d of review.declarations)
				{
					const key = "lean-lang.org/refinements";
					const rules = d.source.extensions[key];
					d.source.extensions = rules ? { [key]: rules } : {};
				}
			}
			if(name === "bounds" && reviewed)
			{
				const names = {
					seat: ["seatCount", "seatIndex"], day: ["dayIndex"]
					, ticket: ["firstSeat", "rowSize", "position"]
				};
				for(const d of review.declarations)
					d.parameters.forEach((p, i) => { p.name = names[d.name][i]; });
			}
			else if(name === "bounds") config.exports = ["Bounds.seat", "Bounds.day", "Bounds.ticket"];
			else if(name === "parties" && reviewed)
			{
				const labels = { guests: "headCount", rows: "groups", total: "visitors" };
				for(const d of review.declarations) d.parameters[0].name = labels[d.name];
			}
			else if(name === "parties")
			{
				const group = { constructor: "Parties.check" };
				const array = rule => ({ kind: "array", arguments: [rule] });
				const input = refinement => ({ parameters: [{ ownership: "copy", lifetime: null, refinement }] });
				config.exports = ["Parties.guests", "Parties.rows"];
				config.contracts = {
					"Parties.guests": input(group)
					, "Parties.rows": input(array(array(group)))
				};
				if(["cpan", "wit-wasi"].includes(target))
				{
					config.exports.push("Parties.total");
					config.contracts["Parties.total"] = input({ constructor: "Parties.withGuide" });
				}
			}
			else if(reviewed)
			{
				const reserve = review.declarations.find(d => d.name === "reserve");
				reserve.parameters[0].name = "requestedSeats";
				reserve.parameters[1].name = "availableSeats";
				reserve.source.extensions["lean-lang.org/claim-selection"] = [{
					theorem: "Capacity.fits", specification: "Capacity.WithinCapacity"
					, evidenceSha256: "ebc197678e8f4d7a8d8a39f9e993bf6608d67a6328d1455f7c3fd6cf72807bd4"
				}];
				reserve.documentation.summary = "Return the smaller of the group size and the remaining seat count.";
			}
			else
			{
				config.exports = ["Capacity.reserve", "Capacity.emptyVan"];
				config.contracts = { "Capacity.reserve": { claims: [{ theorem: "Capacity.fits", specification: "Capacity.WithinCapacity" }] } };
			}
		}
		else if(name === "pulse")
		{
			await mkdir(projectRoot, { recursive: true });
			for(const file of ["Pulse.lean", "lean-toolchain", "lakefile.toml", configPath])
				await copyFile(join("tests/fixtures/c-lean-tasks", file), join(projectRoot, file));
			config = await read(join(projectRoot, configPath));
			if(reviewed)
			{
				delete config.exports;
				review = await read(join(root, "ordinary", name, "release/binding-ir.json"));
				review.declarations.find(d => d.name === "series").documentation.summary = "Read the label first. The next pull returns 73 or reports a stream error.";
			}
		}
		else if(name === "dials")
		{
			await mkdir(projectRoot, { recursive: true });
			for(const file of ["Dials.lean", "lean-toolchain", "lakefile.toml", configPath])
				await copyFile(join("tests/fixtures/native-immediate-cursor", file), join(projectRoot, file));
			config = await read(join(projectRoot, configPath));
			if(reviewed)
			{
				delete config.exports;
				review = await read(join(root, "ordinary", name, "release/binding-ir.json"));
				const sequence = review.declarations.find(d => d.name === "sequence");
				sequence.documentation.summary = "Count from zero up to, but not including, the limit.";
			}
		}
		else if(name === "intervals")
		{
			await cp("integrations/guarantees/intervals", projectRoot, { recursive: true });
			if(reviewed)
			{
				const { schemaVersion, modules, targets } = await read(join(projectRoot, configPath));
				config = { schemaVersion, modules, targets };
				const file = new URL("intervals.binding-ir.json", import.meta.url);
				if(!native) await copyFile(file, join(projectRoot, "api.binding-ir.json"));
				else
				{
					review = await read(file);
					for(const claim of review.declarations[0].source.extensions["lean-lang.org/claim-selection"])
						claim.evidenceSha256 = nativePins[claim.theorem];
				}
			}
		}
		else if(name === "structured")
		{
			await cp("tests/fixtures/onboarding/structured-callables", projectRoot, { recursive: true });
			config = { schemaVersion: 1, modules: ["Structured"] };
			if(reviewed) review = structuredCallableReviewedIr();
			else
			{
				config.exports = structuredCallableExports();
				config.arities = Object.fromEntries(Object.entries(structuredCallableArities)
					.filter(([key]) => config.exports.includes(key)));
			}
		}
		else if(name === "callbacksubtypes")
		{
			await cp(callbackSubtypeFixture, projectRoot, { recursive: true });
			config = callbackSubtypeConfiguration(route);
			if(reviewed)
			{
				const source = join(root, "ordinary", name, "release");
				review = callbackSubtypeReviewedIr(callbackIr ?? (target === "php-wasm"
					? (await read(join(source, "php-wasm/component/model.json"))).bindingIr
					: await read(join(source, target === "npm" ? "bundle/binding/binding-ir.json" : "native/component/binding-ir.json"))));
			}
			if(reviewed && target !== "npm")
				for(const declaration of review.declarations)
					declaration.parameters[0].name = declaration.name.startsWith("callHost") ? "handler" : "seed";
		}
		else
		{
			const [source, configuration, contract] = owned[name];
			await cp("tests/fixtures/onboarding/owned-aggregates", projectRoot, { recursive: true });
			const original = await readFile(join(projectRoot, "Owned.lean"), "utf8");
			await saveLakeFile(projectRoot, "Owned.lean", original + source);
			config = reviewed ? { schemaVersion: 1, modules: ["Owned"] } : await configuration();
			config.targets = { npm: { name: "@owned/" + name, version: "1.0.1" } };
			if(reviewed) review = contract();
		}
		if(native && !pythonMeters.includes(name))
		{
			config ??= await read(join(projectRoot, configPath));
			const prefix = target === "wit-wasi" && name === "borrow" ? "ticket-" : target === "maven" ? "org.leanbridge:" : target === "php-native" ? "example/" : target === "pypi" && effects.includes(name) ? "lean-" : "";
			config.targets = { [target]: target === "cpan"
				? { module: "LeanBridge::" + name[0].toUpperCase() + name.slice(1), version: "1.000" }
				: { name: prefix + name, version: "1.0.0" } };
		}
		if(target === "php-wasm")
		{
			config ??= await read(join(projectRoot, configPath));
			config.targets = { [target]: {
				npm: { name: "@example/" + name, version: "1.0.0" }
				, composer: { name: "example/" + name, version: "1.0.0" }
			} };
		}
		if(reproduce && name !== "callbacksubtypes")
		{
			config ??= await read(join(projectRoot, configPath));
			config.package = { ...config.package, license: "MIT" };
			await copyFile("LICENSE", join(projectRoot, "LICENSE"));
		}
		if(config) await saveLakeFile(projectRoot, configPath, JSON.stringify(config));
		if(review) await saveLakeFile(projectRoot, owned[name] ? "reviewed.binding-ir.json" : "api.binding-ir.json", canonicalJson(review));
		console.log("Building", route, name);
		if(reproduce)
		{
			const run = target === "npm" ? runComponentReproducibilityGate : runPackageSetReproducibilityGate;
			const verify = target === "npm" ? verifyNpmGate : verifyPackageGate;
			await withFixtureSource({ projectRoot, revision, route, name, target }, source =>
				run({ projectRoot: source, outputRoot: base, targets: [target], ...engine }));
			await verify({ root, revision, route, name, target });
		}
		else if(!handoff) await buildCanonicalProject({ projectRoot, outputRoot, targets: [target] });
		else
		{
			const stage = await mkdtemp(join(tmpdir(), "lean-" + target + "-producer-"));
			try
			{
				const source = join(stage, "release");
				await buildCanonicalProject({ projectRoot, outputRoot: source, targets: [target] });
				await retainPackageSetEvidence(source, outputRoot);
				if(!reviewed && name === "callbacksubtypes")
					callbackIr = await read(join(source, "native/component/binding-ir.json"));
			}
			finally
			{
				await rm(stage, { recursive: true, force: true });
			}
		}
	};
	for(const name of selected)
	{
		if(!reproduce) await buildExample(name);
		else
		{
			try
			{
				await buildExample(name);
			}
			catch(error)
			{
				console.error(route, name, error);
				failures.push(route + "/" + name);
			}
		}
	}
}
if(failures.length) throw new Error("Release checks failed: " + failures.join(", "));

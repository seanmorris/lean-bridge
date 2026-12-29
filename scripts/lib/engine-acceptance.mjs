/** @file Closed qualification matrix shared by the hosted harness and the read-only verifier. */
import assert from "node:assert/strict";
import { imageEngines } from "../../src/build/engine-images.mjs";

const native = "native-build-engine";
const cases = {
	"component-build-engine": { copied: ["npm"], owned: ["npm"] }
	, [native]: { wheel: ["pypi"], perl: ["cpan"], pair: ["pypi", "cpan"], sdk: ["c", "cpp"] }
	, "php-wasm-build-engine": { zend: ["php-wasm"] }
	, "npm-effects-build-engine": { imports: ["npm"], tasks: ["npm"], streams: ["npm"] }
	, [native + "-managed"]: { managed: ["rubygems", "php-native", "nuget"] }
	, [native + "-jvm"]: { jvm: ["maven"] }
	, [native + "-rust"]: { rust: ["cargo"] }
	, [native + "-wit"]: { wasi: ["wit-wasi"] }
	, [native + "-full"]: { families: ["rubygems", "cargo"] }
	, mixed: { mixed: ["npm", "php-native", "php-wasm"] }
};
export const stages = {
	A: Object.keys(cases).slice(0,4)
	, B: Object.keys(cases).slice(4)
};
/**
 * List the builds for one engine.
 *
 * @param engine - Flake output or mixed control.
 */
export const scenarios = engine => {
	assert.ok(Object.hasOwn(cases, engine), engine);
	return Object.entries(cases[engine]);
};

const profiles = {
	pypi: ["python"], cpan: ["perl"], maven: ["java","kotlin"], nuget: ["dotnet"]
	, rubygems: ["ruby"], cargo: ["rust"], "php-native": ["php-native"]
	, "wit-wasi": ["wit-wasi"], c: ["c"], cpp: ["cpp"], "php-wasm": ["php-wasm"]
	, npm: ["node-javascript","node-typescript","browser-javascript","browser-react","browser-worker"]
};
/**
 * Map package managers to applications exercising those packages.
 *
 * @param targets - Package targets.
 */
export const profileSet = targets => targets.flatMap(target => profiles[target]).sort();
/**
 * Return outputs which must actually run.
 *
 * @param engine - Matrix entry.
 */
export const engineOutputs = engine => engine === "mixed"
	? ["component-build-engine","native-build-engine-managed","php-wasm-build-engine"] : [engine];
export const browserEngines = ["chromium", "firefox", "webkit"];
/**
 * List installed clients the scenario must exercise.
 *
 * @param scenario - Fixture name.
 * @param targets - Selected package ecosystems.
 */
export const expectedClients = (scenario,targets) =>
	["owned","imports","tasks","streams","mixed"].includes(scenario)
		? [...profileSet(targets.filter(t => t !== "npm")), "node-javascript"].sort()
		: profileSet(targets);
const digest = /^[a-f0-9]{64}$/u;

/**
 * Reject partial, duplicated, cross-run or skipped results. A green job is not an observation.
 *
 * @param reports - One report per matrix leg.
 * @param identity - Trusted checkout and run identity.
 */
export const qualify = (reports, identity) => {
	const errors = [];
	const clients = new Set(), targets = new Set();
	assert.match(identity.revision,/^[0-9a-f]{40}$/u);
	assert.match(identity.definition,digest);
	assert.match(identity.cli,digest);
	assert.match(identity.run,/^[1-9]\d*$/u);
	assert.deepEqual(reports.map(r=>r.engine).sort(), [...imageEngines,"mixed"].sort());
	assert.equal(new Set(reports.filter(r=>r.engine!=="mixed").map(r=>r.digest)).size,imageEngines.length);
	for(const report of reports)
	{
		try
		{
			assert.deepEqual(report.identity,identity);
			assert.equal(report.status,"passed");
			const engine = report.engine;
			if(engine !== "mixed")
			{
				assert.match(report.digest,/^sha256:[a-f0-9]{64}$/u);
				assert.ok(report.rebuilt > 0 && Number.isInteger(report.rebuilt));
				assert.match(report.enginePath,/^\/nix\/store\/[a-z0-9]{32}-[\w.+-]+$/u);
				assert.equal(report.engineDefinitionSha256,identity.definition);
				assert.equal(report.published,false);
				assert.match(report.streamSha256,digest);
				assert.equal(report.tag,engine+"-"+report.enginePath.split("/").at(-1).slice(0,32));
				for(const field of ["compressedBytes","diskKiB","sourceMs","coldPullMs","warmInspectMs"])
					assert.ok(Number.isSafeInteger(report[field])&&report[field]>0,field);
			}
			assert.deepEqual(report.rows.map(row=>row.scenario),scenarios(engine).map(([name])=>name));
			for(const [name,requested] of scenarios(engine))
			{
				const row=report.rows.find(item=>item.scenario===name);
				assert.equal(row.status,"passed");
				assert.deepEqual(row.targets,requested);
				assert.deepEqual(row.profiles,expectedClients(name,requested));
				assert.deepEqual(row.browsers,name==="copied"?browserEngines:[]);
				assert.deepEqual(row.outputs,engineOutputs(engine));
				assert.match(row.inventory,digest);
				assert.match(row.source,/^[a-f0-9]{40}$/u);
				assert.deepEqual(row.transports,["docker","nix"]);
				assert.equal(row.cleanBuilds,4);
				assert.deepEqual(row.installed,["docker","nix"].map(transport=>({
					transport,profiles: row.profiles,browsers: row.browsers
				})));
				assert.equal(row.refusals,true);
				if(engine!=="mixed")assert.ok(Number.isInteger(row.runs)&&row.runs>=2);
				assert.equal(row.elapsedMs.length,2);
				assert.equal(row.buildMs.length,4);
				for(const duration of [...row.elapsedMs,...row.buildMs])assert.ok(Number.isFinite(duration)&&duration>0);
				row.profiles.forEach(id=>clients.add(id));
				requested.forEach(id=>targets.add(id));
			}
		}
		catch(error)
		{ errors.push(`${report.engine}: ${error.message}`); }
	}
	assert.equal(errors.length,0,errors.join("\n"));
	assert.equal(targets.size,12);
	assert.equal(clients.size,17);
	return {schemaVersion: 1,identity,profiles: [...clients].sort(),targets: [...targets].sort(),reports};
};

/** @file Prepare the original three npm gap projects and optional independent Gauge peer, without using a producer output. */
import assert from "node:assert/strict";
import {copyFile,cp,mkdir,readFile,unlink,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";

const reviews={Pulls: "62fc1424546cb147a85d2cb96b9a24754c69b74d7bda0e66233f8a600860082b",Workshop: "442a7745bd2411c0060d0965a1fb2db63511abdb5476ff342d0a963c47bf1014",Gauge: "893001a7bc05a28b0c751e6866ff1ab96eec9a70544251562abb5c80cfd70fac"};
/**
 * Read the pre-existing verifier-side interface, without access to an ordinary release.
 *
 * @param module - Reviewed author project; the independent Gauge peer is not a reviewed release.
 */
export async function readNpmGapReview(module)
{
	assert.ok(Object.hasOwn(reviews,module));const bytes=await readFile(new URL("../../tests/fixtures/candidate-npm-gap-reviews/"+module+".binding-ir.json",import.meta.url));
	assert.equal(sha256(bytes),reviews[module]);return bytes;
}

const lake=module=>'name="'+module.toLowerCase()+'"\nversion="1.0.0"\n[[lean_lib]]\nname="'+module+'"\n';
/**
 * Construct an ordinary project, or take a reviewed document prepared independently before the build.
 *
 * @param cwd - Pinned candidate, also the working directory for its original fixture helper.
 * @param project - Fresh destination.
 * @param module - Pulls, Workshop, Gauge or its separate Inspector package.
 * @param review - Optional pre-existing canonical Binding IR bytes (never read from the ordinary release).
 */
export async function prepareNpmGapProject(cwd,project,module,review=null)
{
	assert.equal(process.cwd(),cwd);assert.ok(["Pulls","Workshop","Gauge","Inspector"].includes(module));
	const fixture=join(cwd,"tests/fixtures"),configFile=join(project,"lean-bridge.exports.json");let config;
	if(module==="Pulls")
	{
		await mkdir(project);await copyFile(join(fixture,"javascript-immediate/Pulls.lean"),join(project,"Pulls.lean"));
		await writeFile(join(project,"lean-toolchain"),"leanprover/lean4:v4.32.2\n");await writeFile(join(project,"lakefile.toml"),lake(module));
		const iterators=[["sequence","next"],["checked","nextChecked"],["units","nextUnit"],["replies","nextReply"]].map(([a,b])=>({open: "Pulls."+a,next: "Pulls."+b,close: "Pulls.finish"}));
		config={schemaVersion: 1,modules: [module],nativeEffects: [],iterators,exports: ["Pulls.counts",...iterators.map(i=>i.open)],targets: {npm: {name: "@example/pulls",version: "1.0.0"}}};
	}
	else if(module==="Workshop")
	{
		const {prepareThreadedHostProject}=await import(pathToFileURL(join(cwd,"tests/helpers/javascript-threaded-host-source.mjs")).href);
		({config}=await prepareThreadedHostProject(project));
	}
	else
	{
		const peer=module==="Inspector";await cp(join(fixture,"javascript-host-meter"),project,{recursive: true,errorOnExist: true,force: false});
		const original=await readFile(join(fixture,peer?"rust-host-record/Inspector.lean":"dotnet-host-record/Workshop.lean"),"utf8");
		const owner="LeanBridge.Host."+(peer?"Rust":"Dotnet");assert.ok(original.includes(owner));await unlink(join(project,"Workshop.lean"));
		await writeFile(join(project,module+".lean"),original.replaceAll(owner,"LeanBridge.Host.Javascript"));
		await writeFile(join(project,"lakefile.toml"),lake(module));config=JSON.parse(await readFile(configFile));
		config.targets.npm.name=peer?"@example/record-peer":"@example/gauge-records";config.modules=[module];
		config.exports=peer?["Inspector.increment"]:["Gauge.createPair","Gauge.flip","Gauge.sumRead","Gauge.choose","Gauge.duplicateSample"];
	}
	if(review!==null)
	{
		assert.equal(canonicalJson(JSON.parse(review)),review.toString());
		delete config.exports;await writeFile(join(project,"api.binding-ir.json"),review,{flag: "wx"});
	}
	// The original threaded fixture already ships its authored configuration bytes.
	if(module!=="Workshop" || review!==null) await writeFile(configFile,canonicalJson(config));return config;
}

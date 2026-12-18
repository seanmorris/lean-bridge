/** @file Reconstruct the four frozen Station authors and authenticate actual host-record compiler captures. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdir,mkdtemp,readFile,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {hostPublicHash} from "../../src/analyze/host-records.mjs";
import {workshopPackageProduct as product} from "./workshop-package-repair.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {stationInputs,stationLanes,stationFieldSites} from "./candidate-station-fields.mjs";
const hash=v=>sha256(canonicalJson(v));
export const stationRoutes=["ordinary","reviewed"];
export const stationBuildPins={
	"php": {
		"ordinary": {
			"config": "3c0c927bd17c9b790467928f3bc4c561b15d074d02e9790ab3fb2ab40660f34a"
			, "snapshot": "b018826150b4b45e94a0cead95acd9c7747ca95466114a2c1eecd850c51d3cc5"
			, "tree": "0f2fb56702c99138fbda9a37a2cd59e910ff444e6d6ca0b2c9c33328570b4ec3"
			, "ir": "6276ba83242cce0edb46e260269f8879dc07e99194df01c6edd2650d3496528c"
			, "elaboration": "91e6bb0c6cc7c50b76b56b327f1ea27df97c991c881034b7066de70091355cf1"
			, "binding": "81da6a7400a28c43edda3d79ad4b27c7bf43f9a2b96175103ada0b31215047e4"
			, "receipt": "07611bb9dc6849ad81a9ff9a19beb7fc2fe08b13a6cdd6190979e754f254f630"
			, "archive": "8b34fd6783c046afc0811280ef8938cf614499d431edbe0ed645cfb7698bb9eb"
			, "facts": "cb2f8705881ac01ff65d02f5c3ef017c72b276975dadd2af8c47f16422278810"
		}
		, "reviewed": {
			"config": "dc263c0eb32785b0767680ae786fb83c124a1d43802b5e131c21f4409c805788"
			, "snapshot": "f7392175520b344e9c11238301b95381a295076cc0a24083fe85a3103f859d4a"
			, "tree": "9ccac3032706ca0839e2fee2e5d38b9da52aec74e108ec9af33c4e4dd8420952"
			, "ir": "e8930750d3e415047a8a217c338cd05ef4559b09aeaa730f3ddafab374e863da"
			, "elaboration": "741973d0c4ba2ed61819414b8861441aede9119823b4991aa77e999ebdd82a80"
			, "binding": "dedee736d181d4a9446809cd3f47b89f57b18ea7bca89729c55229fe89e93acc"
			, "receipt": "ad99063098677b0e7e38a4bfeb36f58da4299626050cade67b269ef24679edb8"
			, "archive": "a9f6f9cd8ed19c8885fb7af05e1bbc37f023504835ad65db88f393a694407f48"
			, "facts": "9a9d0594f87577ffc1e7d37bdb8e4fd6923997812309c05c5cce8558da9d080e"
		}
	}
	, "ruby": {
		"ordinary": {
			"config": "3747afb6219ad57a44cfbd3822b863e1682ab70b8813b6aa8328955c740568f4"
			, "snapshot": "d6713fa191d5d24f611c9f96b0865b10e5759cb0f18add11ca7bf2cda5cf9cbb"
			, "tree": "26d9ad6cba65f826950f451c429be2283156b69f460f80ab1e1dda9e09ca2fd8"
			, "ir": "7c0b44dbd1aedaf034f4a4b49d7fd403bad43fe0c1292859bb357868d3b637f3"
			, "elaboration": "6de53fb891d7e41aa2b4d14f50f982f4c22cad52e9cbc16ba768e872423768b6"
			, "binding": "035ae3b71dbcfa8b49ab5751d1ac52d473fcd2431c9f9a6f106174278fa9b6e6"
			, "receipt": "ac107e559ca13b45795daefbdfb707b362bc72b233151039ee1d442ebf801d28"
			, "archive": "1fa9e649708ba2605b1e3ad7cfb9cfdc661087f70ef13391cf03391d0ba6a307"
			, "facts": "ec3e7d519e8e67ee81c354a9246c9348ab2d9b89c26c635605f6272dbb312cb2"
		}
		, "reviewed": {
			"config": "26e4560f8afb5b0bf47604fd8f73d8b1f4099ef2454e924ba01ca156249d8efa"
			, "snapshot": "138e48c0cb6ce86a2568be81805dcb8c756d490cbfe107e2079ad6eda19899ef"
			, "tree": "f95ba4e4dbe61983ba8a71cab1baad92af0c921e7e718496b74777dd29746f1a"
			, "ir": "872ec72f3e5ef42550c8addbd31c858d7a92f6fa451531a23fab191205673333"
			, "elaboration": "fd08acfdc69b3156f3c0ce233d9c4641eb853d1aa2b422c39fe06e5bbf52583e"
			, "binding": "e1bdb6d840b20c8175c905ae3852e3b720955b5ed5d35afc74ad140dc2132876"
			, "receipt": "3ce7d8aa36f2ae8c233fd8e898e35a91ae1089f25ec6be8a5cb68ec906b257fc"
			, "archive": "dcf8ee8946320c09642bcd77d5a09eece447d4e7b111d1bfdee7713a17a18fc6"
			, "facts": "90afa7bb722448b62d85136c11b85c31627cb85d1a39c4b1d7e2f75bd35e47ce"
		}
	}
};
/**
 * Load only verified product inputs and independently frozen reviews, not output from an earlier build in this invocation.
 *
 * @param cwd - Working directory of the source checkout.
 * @param revision - Git revision supplying the source files.
 */
export async function repairedStationInputs(cwd,revision=product)
{
	assert.ok([product,corpusCandidate].includes(revision));assert.equal(await realpath(process.cwd()),await realpath(cwd));
	const git=(...a)=>execFileSync("git",a,{cwd});assert.equal(git("rev-parse","HEAD").toString().trim(),revision);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);
	const bytes={},get=p=>bytes[p]??=(git("show","HEAD:"+p));
	const inputs={},reviews={},reviewBytes={};
	for(const lane of ["php","ruby"])
	{
		inputs[lane]=stationInputs(lane,get,revision===product);
		for(const [p,h] of Object.entries(inputs[lane].sources))
		{assert.deepEqual(await readFile(join(cwd,p)),get(p));assert.equal(sha256(get(p)),h);}
		const raw=await readFile(new URL("../../tests/fixtures/candidate-station-fields/"+lane+".binding-ir.json",import.meta.url)),ir=JSON.parse(raw);
		assert.equal(raw.toString(),canonicalJson(ir));assert.equal(sha256(raw),inputs[lane].reviewedInput);stationFieldSites(lane,ir);
		reviews[lane]=ir;reviewBytes[lane]=raw;
	}
	const load=p=>import(pathToFileURL(join(cwd,p)).href),{inspectLeanProject}=await load("src/analyze/lean-project.mjs"),{prepareLakeDependencySnapshot}=await load("src/build/lake-dependency-snapshot.mjs");
	return {
		load
		, inputs
		, reviews
		, reviewBytes
		, clients: Object.fromEntries(["php","ruby"].map(l=>[l,get(inputs[l].clients[stationLanes[l].host].path)]))

		, /**
		 * Stage an isolated Station author project for a downstream target.
		 *
		 * @param lane - Target selected from the Station build profiles.
		 * @param route - Ordinary source or reviewed binding route.
		 */
		async prepare(lane,route){
			assert.ok(Object.hasOwn(stationLanes,lane)&&stationRoutes.includes(route));const directory=await mkdtemp(join(tmpdir(),"lb-station-author-")),projectRoot=join(directory,"source"),pin=stationBuildPins[lane][route];await mkdir(projectRoot);
			try
			{
				const base="tests/fixtures/ruby-host-meter/";
				for(const n of ["lean-toolchain","lakefile.toml"])await writeFile(join(projectRoot,n),get(base+n),{flag: "wx"});
				await writeFile(join(projectRoot,"Workshop.lean"),get("tests/fixtures/"+lane+"-host-record/Workshop.lean"),{flag: "wx"});await writeFile(join(projectRoot,"LICENSE"),get("LICENSE"),{flag: "wx"});
				const hosts=JSON.parse(get(base+"lean-bridge.hosts.json"));
				if(lane==="php")
				{hosts.types[0].host.targets=["php"];hosts.types[0].documentation.summary="An application-owned PHP meter.";}
				await writeFile(join(projectRoot,"lean-bridge.hosts.json"),lane==="php"?canonicalJson(hosts):get(base+"lean-bridge.hosts.json"),{flag: "wx"});
				const configuration=JSON.parse(get(base+"lean-bridge.exports.json"));
				if(lane==="php")configuration.targets={"php-native": {name: "lean-bridge/workshop",version: "1.0.0"}};
				if(route==="ordinary")configuration.exports=lane==="php"?["Station.mirror","Station.swap","Station.combined","Station.banner","Station.chooseMeter"]:["Station.mirror","Station.switchMeters","Station.current","Station.combined"];
				else
				{delete configuration.exports;await writeFile(join(projectRoot,"public.binding-ir.json"),reviewBytes[lane],{flag: "wx"});}
				await writeFile(join(projectRoot,"lean-bridge.exports.json"),canonicalJson(configuration),{flag: "wx"});
				assert.equal(hash(configuration),pin.config);assert.equal((await inspectLeanProject(projectRoot)).sourceTreeSha256,pin.tree);
				const lakeSnapshot=await prepareLakeDependencySnapshot({projectRoot,includeProject: true,allowMissingLock: true});assert.equal(lakeSnapshot.sha256,pin.snapshot);
				return {directory,projectRoot,configuration,lakeSnapshot};
			}catch(e)
			{await rm(directory,{recursive: true});throw e;}}
	};
}
/**
 * The real snapshot object must reach the standalone native compiler.
 *
 * @param prepared - Prepared project and compiler inputs.
 * @param lane - Target-specific installation and verification settings.
 * @param route - Ordinary Lean source or reviewed binding route.
 * @param outputRoot - Destination for this independent release.
 */
export function stationBuildOptions(prepared,lane,route,outputRoot)
{
	assert.ok(Object.hasOwn(stationLanes,lane)&&stationRoutes.includes(route));assert.equal(prepared.lakeSnapshot?.sha256,stationBuildPins[lane][route].snapshot);
	return {projectRoot: prepared.projectRoot,outputRoot,targets: [stationLanes[lane].target],lakeSnapshot: prepared.lakeSnapshot,cache: {policy: "off",directory: null}};
}
/**
 * Authenticate all compiler-owned facts and exact historical package identities; reject reused roots.
 *
 * @param c - Recorded application or producer evidence.
 * @param d - Decoded manifest, configuration and package evidence.
 * @param roots - Previously seen build roots used to check isolation.
 */
export function checkStationCapture(c,d,roots)
{
	const {lane,route,pass}=c,s=stationLanes[lane],pin=stationBuildPins[lane]?.[route];assert.ok(s&&pin&&["first","second"].includes(pass));
	const {configuration,manifest,receipt,ir,elaboration: ev,archiveFacts}=d,[p]=receipt.packages,binding=hostPublicHash(ir),review=route==="reviewed"?stationBuildPins[lane].reviewed.ir:null;
	assert.deepEqual([hash(configuration),hash(receipt),hash(ir),hash(ev),hash(archiveFacts)],[pin.config,pin.receipt,pin.ir,pin.elaboration,pin.facts]);
	assert.equal(binding,pin.binding);assert.equal(p.artifacts[0].sha256,pin.archive);assert.deepEqual(archiveFacts.sites,stationFieldSites(lane,ir));
	assert.deepEqual(manifest,{schemaVersion: 1,profile: s.profile,component: ir.component,packages: receipt.packages,configurationSha256: pin.config,nativeRuntimeIdentity: p.runtimeIdentity,bindingIrSha256: binding,...review?{reviewedBindingIrSha256: binding}:{}});
	assert.deepEqual([receipt.source,receipt.component,receipt.profiles],[{treeSha256: pin.tree},ir.component,[{id: s.profile,bindingIrSha256: binding,runtimeIdentity: p.runtimeIdentity}]]);
	assert.deepEqual([ev.sourceTreeSha256,ev.configurationSha256,ev.reviewedSourceSha256,ev.lake.snapshotSha256,ev.lake.resolution.snapshotSha256],[pin.tree,pin.config,review,pin.snapshot,pin.snapshot]);assert.equal(hash(ev.lake.resolution),ev.lake.resolutionSha256);
	assert.deepEqual(c,{product,lane,route,pass,author: c.author,output: c.output,cache: {policy: "off",directory: null},targets: [s.target],tree: pin.tree,snapshot: pin.snapshot,review,config: pin.config,manifest: hash(manifest),binding,receipt: pin.receipt,elaboration: pin.elaboration,archives: p.artifacts});
	for(const id of [c.author,c.output])
	{assert.match(id,/^[a-f0-9]{64}$/u);assert.ok(!roots.has(id),"reused Station compiler root");roots.add(id);}
}
/**
 * Check the actual native compiler result and source/output bytes before deleting either directory.
 *
 * @param options - Inputs and settings for the selected operation.
 * @param built - Output from the completed package build.
 * @param data - Producer outputs for the selected route.
 * @param lane - Target-specific installation and verification settings.
 * @param route - Ordinary Lean source or reviewed binding route.
 * @param pass - First or second isolated build.
 * @param roots - Previously seen build roots used to check isolation.
 */
export async function captureStationBuild(options,built,data,lane,route,pass,roots)
{
	const author=await realpath(options.projectRoot),output=await realpath(options.outputRoot),s=stationLanes[lane],pin=stationBuildPins[lane][route];
	assert.equal(options.lakeSnapshot?.sha256,pin.snapshot);assert.deepEqual(options.cache,{policy: "off",directory: null});assert.deepEqual(options.targets,[s.target]);assert.deepEqual(built,{...data.manifest,project: author,output,targets: options.targets});
	for(const [path,value] of [[join(author,"lean-bridge.exports.json"),data.configuration],[join(output,"native-release.json"),data.manifest],[join(output,"package-set-receipt.json"),data.receipt],[join(output,"binding-ir.json"),data.ir],[join(output,"host-export-evidence.json"),data.elaboration]])assert.deepEqual(await readFile(path),Buffer.from(canonicalJson(value)));
	if(route==="reviewed")assert.equal(sha256(await readFile(join(author,"public.binding-ir.json"))),pin.ir);
	const c={product,lane,route,pass,author: sha256(author),output: sha256(output),cache: options.cache,targets: options.targets,tree: pin.tree,snapshot: options.lakeSnapshot.sha256,review: route==="reviewed"?pin.ir:null,config: hash(data.configuration),manifest: hash(data.manifest),binding: hostPublicHash(data.ir),receipt: hash(data.receipt),elaboration: hash(data.elaboration),archives: data.receipt.packages[0].artifacts};
	checkStationCapture(c,data,roots);return c;
}

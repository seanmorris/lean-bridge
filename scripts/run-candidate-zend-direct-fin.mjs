/** @file Two independent wasm32 builds per author route, installed independently in PHP-Wasm's supported arrangements. */
import assert from "node:assert/strict";
import {mkdir,mkdtemp,readFile,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {runDirectFinHosts} from "./lib/run-direct-fin-hosts.mjs";
import {managedSignatureRevision} from "./lib/managed-signature-cold-build.mjs";
import {observeZendSignatureBuild,repairedZendSignatureSources,signatureSnapshots} from "./lib/repaired-zend-signature-build.mjs";
import {checkZendCallbackDeclarations,zendCallbackInputs,zendCallbackInstallSources,zendCallbackPins} from "./lib/candidate-zend-refined-callbacks.mjs";
import {checkZendCallbackRun,checkZendCallbackRows} from "./lib/candidate-zend-callback-clients.mjs";
import {prepareZendFinAuthor,zendDirectFinInputs,zendDirectFinObserved,zendFinArchives,zendFinBoundarySource,zendFinHosts,zendFinSettings,zendFinSources,zendFinTrees,repairedZendFinSources} from "./lib/candidate-zend-direct-fin.mjs";
const [checkout,dest,suite,...extraArgs]=process.argv.slice(2);assert.ok(checkout&&dest);
const product=managedSignatureRevision(extraArgs),repair=extraArgs.length>0,direct=suite==="direct-fin";
if(repair)assert.ok(["direct-fin","defaults","dependent","specializations"].includes(suite));
const sub=suite==="subtype"?await import("./lib/candidate-zend-subtype.mjs"):null;
const cb=["callback-fin","callback-subtype"].includes(suite)?suite.slice(9):null;
const sig=suite&&!sub&&!cb&&!direct?await import("./lib/candidate-zend-signatures.mjs"):null;
if(sig)assert.ok(Object.hasOwn(sig.zendSignaturePins,suite));
const inputs=cb?await zendCallbackInputs(checkout,cb):sub?await sub.zendSubtypeInputs(checkout):sig?await sig.zendSignatureInputs(checkout,suite,product):direct?await zendDirectFinInputs(checkout,product):null;
const settings=cb?inputs.settings:sub?sub.zendSubtypeSettings:sig?sig.zendSignatureSettings(suite):zendFinSettings;
const wrap=cb?inputs.adapt:suite&&!direct?(await import("./lib/candidate-zend-signatures.mjs")).wrapSignaturePhp:null;
const hash=x=>sha256(canonicalJson(x)),digest=async p=>sha256(await readFile(p));
const tools=async env=>({node: process.version,nodeSha: await digest(process.execPath),chromium: await digest(env.CHROMIUM_PATH),lock: await digest("build/php-wasm-host/package-lock.json"),runtime: await digest(join(env.LEAN_BRIDGE_PHP_COPIED_RUNTIME,"runtime.json"))});
const packageSet=async(output,model)=>{
	assert.deepEqual([model.profile,model.pointerBits,model.byteOrder],["php-wasm-copied-v1",32,"little"]);
	assert.equal(model.schemaVersion,(cb?4:2)+(model.sourceIdentity.reviewedBindingIr?1:0));
	return JSON.parse(await readFile(join(output,"packages/php-wasm/php-wasm-package-set.json")));
};
const run=async({profile,load,receipt,extra: set,packages,records,handoff,environment,source,bounds,route})=>{
	const {copiedCleanEnvironment}=await load("tests/helpers/copied-fixture-install.mjs"),{installedPhpWasmCorpus}=await load("tests/helpers/type-corpus-php-wasm-install.mjs");
	const {retainPackageSetEvidence}=await load("tests/helpers/package-set.mjs");
	const caller=wrap?{source: m=>wrap(source,m),request: cb||sub?inputs.request:a=>sig.zendSignatureRequest(suite,a)}
		:await (await load("tests/helpers/php-wasm-fin-fixtures.mjs")).phpWasmFinCaller((await load("tests/helpers/php-wasm-fin-direct-fixtures.mjs")).phpWasmDirectScalar);
	const clean={...copiedCleanEnvironment,LEAN_BRIDGE_PHP_SOURCE: "/unavailable/php",LEAN_BRIDGE_PHP_EMSDK: "/unavailable/compiler",LEAN_BRIDGE_PHP_COPIED_RUNTIME: "/unavailable/runtime"};
	const archives=zendFinArchives(packages,settings[profile]),scratch=await mkdtemp(join(tmpdir(),"lb-direct-fin-zend-")),second=join(scratch,"boundary-handoff"),rows=[];await mkdir(records);
	try
	{
		await retainPackageSetEvidence(handoff,second);
		for(const [id,bytes] of [["original",source],["boundary",bounds]])
		{
			const consumer=join(scratch,id),path=id==="original"?handoff:second;
			const fixture={settings: settings[profile],request: caller.request,source: id==="original"?caller.source:m=>wrap?wrap(bytes,m):zendFinBoundarySource(bytes,m),removeHandoff: true};
			const result=await installedPhpWasmCorpus({t: {diagnostic: console.log},library: {id: (suite??"direct-fin")+"-"+id},consumer,handoff: path,receipt,packageSet: set,environment,clean,sourcePath: route==="reviewed-ir"?"reviewed-source":route,fixture});
			const {phpWasm: e}=result;for(const k of ["offlineInstall","emptyCaches","lockedInstall","relocated","publicApiOnly","repeatExecution","unchangedDeployment","compilerFreeExecution"])assert.equal(e[k],true);
			if(cb)
			{if(id==="original")inputs.checkOriginal(e);checkZendCallbackRun(cb,id,e);}
			assert.deepEqual(e.consumerSources,Object.fromEntries(["weak","strict"].map(m=>[m,sha256(fixture.source(m))])));
			assert.deepEqual(e.requests,Object.fromEntries(["composer","embedded"].map(k=>[k,sha256(caller.request(k))])));
			const executions=e.executions.map(x=>({at: [x.realm,x.arrangement,x.loading,x.mode].join("/"),observation: x.observation})).sort((a,b)=>a.at.localeCompare(b.at));
			await writeFile(join(records,id+".json"),canonicalJson(result),{flag: "wx"});rows.push({id,source: sha256(bytes),record: hash(result),executions});
			await rm(consumer,{recursive: true});
		}
		const client={archives: Object.fromEntries(Object.entries(archives).map(([k,a])=>[k,a.sha256])),rows};observed(profile,client);return client;
	}finally
	{await rm(scratch,{recursive: true});}
};
const observed=suite&&!direct?(profile,c)=>{
	assert.deepEqual(c.rows.map(r=>[r.id,r.source]),[["original",sha256(inputs.client[profile])],["boundary",sha256(inputs.bounds[profile])]]);
	for(const r of c.rows)
	{assert.match(r.record,/^[a-f0-9]{64}$/u);if(cb)checkZendCallbackRows(cb,r.id,r.executions);else if(sub)sub.checkZendSubtypeExecutions(r.id,r.executions);else sig.checkZendSignatureExecutions(suite,r.id,r.executions);}
	return {archives: c.archives,observations: c.rows.map(({id,source,executions})=>({id,source,executions}))};
}:zendDirectFinObserved;
const composer=sig?await import("./lib/candidate-composer-signatures.mjs"):null;
const lane=cb?{
	name: "Zend callback "+cb
	, kind: "directional refinement"
	, sources: zendCallbackInstallSources[cb]
	, reviewSha: zendCallbackPins[cb].review
	, trees: zendCallbackPins[cb].trees
	, inputs: async()=>inputs
	, configure: (_cwd,root,route)=>inputs.configure(root,route)
	, checkDeclarations: ir=>checkZendCallbackDeclarations(cb,ir)
	, checkModel: inputs.checkModel
	, retainSecond: true
	, collectClientFailures: true}:sub?{
	name: "Zend direct Subtype",kind: "constructor and projected result"
	, ...sub.zendSubtypePins
	, inputs: async()=>inputs
	, configure: (_cwd,root,route)=>inputs.configure(root,route)
	, checkDeclarations: ir=>sub.zendSubtypeDeclarations(ir,inputs.refinements)
	, retainSecond: true
	, checkModel: model=>{
		const actual=Object.fromEntries(model.exports.map(e=>[e.name,e.refinements]));assert.equal(model.exports.length,12);assert.deepEqual(actual,inputs.refinements);return actual;
	}}:sig?{name: "Zend "+suite,kind: "signature"
	, ...sig.zendSignaturePins[suite]
	, inputs: async()=>inputs
	, configure: (_cwd,root,route)=>inputs.configure(root,route)
	, checkDeclarations: ir=>composer.composerDeclarations(suite,ir)
	, checkModel: (...args)=>sig.zendSignatureModel(suite,...args)
	, retainSecond: true}
	:{
		name: "Zend WASM"
		, sources: zendFinSources
		, trees: zendFinTrees
		, inputs: direct?async()=>inputs:zendDirectFinInputs
		, prepareAuthor: async(root,c,route)=>{
			const configured=await prepareZendFinAuthor(root,c,route);
			if(direct&&repair)
			{const {prepareLakeEntryIntent}=await inputs.load("src/build/lake-entry-intent.mjs");assert.equal((await prepareLakeEntryIntent({projectRoot: root,purpose: "analysis",ownedGraphs: true})).lakeSnapshot.sha256,signatureSnapshots["direct-fin"][route]);}
			return configured;
		}
	};
const roots=new Set();
await runDirectFinHosts(checkout,dest,{...lane,product,...repair?{sources: direct?repairedZendFinSources(inputs.sources):repairedZendSignatureSources(inputs.sources,lane.sources),captureBuild: observeZendSignatureBuild(suite,roots)}:{},hosts: zendFinHosts,settings,archives: ps=>zendFinArchives(ps,settings["php-wasm"]),modelPath: "php-wasm/component/model.json",packageSet,tools,run,observed});
if(repair&&dest!=="--preflight")assert.equal(roots.size,8);

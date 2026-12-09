/** @file Two independent wasm32 builds per author route, installed independently in PHP-Wasm's supported arrangements. */
import assert from "node:assert/strict";
import {link,mkdir,mkdtemp,readFile,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {runDirectFinHosts} from "./lib/run-direct-fin-hosts.mjs";
import {prepareZendFinAuthor,zendDirectFinInputs,zendDirectFinObserved,zendFinArchives,zendFinBoundarySource,zendFinHosts,zendFinSettings,zendFinSources,zendFinTrees} from "./lib/candidate-zend-direct-fin.mjs";
const [checkout,dest,...extraArgs]=process.argv.slice(2);assert.ok(checkout&&dest&&!extraArgs.length);
const hash=x=>sha256(canonicalJson(x)),digest=async p=>sha256(await readFile(p));
const tools=async env=>({node: process.version,nodeSha: await digest(process.execPath),chromium: await digest(env.CHROMIUM_PATH),lock: await digest("build/php-wasm-host/package-lock.json"),runtime: await digest(join(env.LEAN_BRIDGE_PHP_COPIED_RUNTIME,"runtime.json"))});
const packageSet=async(output,model)=>{
	assert.deepEqual([model.profile,model.pointerBits,model.byteOrder],["php-wasm-copied-v1",32,"little"]);assert.equal(model.schemaVersion,model.sourceIdentity.reviewedBindingIr?3:2);
	return JSON.parse(await readFile(join(output,"packages/php-wasm/php-wasm-package-set.json")));
};
const run=async({profile,load,receipt,extra: set,packages,records,handoff,environment,source,bounds,route})=>{
	const {phpWasmDirectScalar}=await load("tests/helpers/php-wasm-fin-direct-fixtures.mjs"),{phpWasmFinCaller}=await load("tests/helpers/php-wasm-fin-fixtures.mjs");
	const {copiedCleanEnvironment}=await load("tests/helpers/copied-fixture-install.mjs"),{installedPhpWasmCorpus}=await load("tests/helpers/type-corpus-php-wasm-install.mjs");
	const caller=await phpWasmFinCaller(phpWasmDirectScalar),clean={...copiedCleanEnvironment,LEAN_BRIDGE_PHP_SOURCE: "/unavailable/php",LEAN_BRIDGE_PHP_EMSDK: "/unavailable/compiler",LEAN_BRIDGE_PHP_COPIED_RUNTIME: "/unavailable/runtime"};
	const archives=zendFinArchives(packages),scratch=await mkdtemp(join(tmpdir(),"lb-direct-fin-zend-")),second=join(scratch,"boundary-handoff"),rows=[];await mkdir(records);
	try
	{
		await mkdir(join(second,"archives"),{recursive: true});for(const p of ["package-set-receipt.json","package-set-receipt.json.sha256",...Object.values(archives).map(a=>a.path)])await link(join(handoff,p),join(second,p));
		for(const [id,bytes] of [["original",source],["boundary",bounds]])
		{
			const consumer=join(scratch,id),path=id==="original"?handoff:second;
			const fixture={settings: zendFinSettings[profile],request: caller.request,source: id==="original"?caller.source:m=>zendFinBoundarySource(bytes,m),removeHandoff: true};
			const result=await installedPhpWasmCorpus({t: {diagnostic: console.log},library: {id: "direct-fin-"+id},consumer,handoff: path,receipt,packageSet: set,environment,clean,sourcePath: route==="reviewed-ir"?"reviewed-source":route,fixture});
			const {phpWasm:e}=result;for(const k of ["offlineInstall","emptyCaches","lockedInstall","relocated","publicApiOnly","repeatExecution","unchangedDeployment","compilerFreeExecution"])assert.equal(e[k],true);
			assert.deepEqual(e.consumerSources,Object.fromEntries(["weak","strict"].map(m=>[m,sha256(fixture.source(m))])));
			assert.deepEqual(e.requests,Object.fromEntries(["composer","embedded"].map(k=>[k,sha256(caller.request(k))])));
			const executions=e.executions.map(x=>({at: [x.realm,x.arrangement,x.loading,x.mode].join("/"),observation: x.observation})).sort((a,b)=>a.at.localeCompare(b.at));
			await writeFile(join(records,id+".json"),canonicalJson(result),{flag: "wx"});rows.push({id,source: sha256(bytes),record: hash(result),executions});
			await rm(consumer,{recursive: true});
		}
		const client={archives: Object.fromEntries(Object.entries(archives).map(([k,a])=>[k,a.sha256])),rows};zendDirectFinObserved(profile,client);return client;
	}finally{await rm(scratch,{recursive: true});}
};
await runDirectFinHosts(checkout,dest,{name: "Zend WASM",hosts: zendFinHosts,settings: zendFinSettings,sources: zendFinSources,trees: zendFinTrees,inputs: zendDirectFinInputs,prepareAuthor: prepareZendFinAuthor,archives: zendFinArchives,modelPath: "php-wasm/component/model.json",packageSet,tools,run,observed: zendDirectFinObserved});

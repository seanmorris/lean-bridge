/** @file Compile only downstream C clients, run the WIT component, move the deployment and run it again. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {lstat,mkdir,mkdtemp,readFile,realpath,rename,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {runDirectFinHosts} from "./lib/run-direct-fin-hosts.mjs";
import {checkWitFinExports,prepareWitFinAuthor,witFinReview,witFinHosts,witFinSources,witFinSettings,witFinTrees,witDirectFinInputs,witDirectFinObserved} from "./lib/candidate-wit-direct-fin.mjs";
const [checkout,dest,...rest]=process.argv.slice(2);assert.ok(checkout&&dest&&!rest.length);
const hash=v=>sha256(canonicalJson(v)),read=async f=>sha256(await readFile(f));
const tools=async env=>{
	const wasm=await realpath(env.LEAN_BRIDGE_WASM_TOOLS),version=execFileSync(wasm,["--version"],{encoding: "utf8"}).trim();assert.match(version,/^wasm-tools 1\.245\.1\b/u);
	return {wasmVersion: version,wasm: await read(wasm),wasmtime: await read(join(env.LEAN_BRIDGE_WASMTIME_C_API,"lib/libwasmtime.so"))};
};
const run=async({profile,load,pkg,handoff,environment,source,bounds,records})=>{
	const {installedWitCorpus}=await load("tests/helpers/type-corpus-wit.mjs"),{copiedCleanEnvironment,runCopied}=await load("tests/helpers/copied-fixture-install.mjs");
	const {nativeArtifactPaths,verifyNativeFiles}=await load("src/build/native-artifacts.mjs");
	const scratch=await mkdtemp(join(tmpdir(),"lb-direct-fin-wasmtime-")),rows=[];await mkdir(records);
	try
	{
		for(const [id,bytes] of [["original",source],["boundary",bounds]])
		{
			const consumer=join(scratch,id),installed=await installedWitCorpus({library: {cModule: "nativefin"},consumer,handoff,pkg,environment,clean: copiedCleanEnvironment,fixture: {source: bytes.toString(),validateSignatures: checkWitFinExports}});
			const wit=installed.wit,old=resolve(consumer,"wit-wasi/relocated");assert.equal(wit.deploymentRoot,old);assert.equal(wit.repeatExecutions,2);assert.equal(wit.sourceSha256,sha256(bytes));
			const moved=join(scratch,id+"-moved");await rename(old,moved);await assert.rejects(lstat(old),{code: "ENOENT"});
			const names=[...Object.keys(wit.libraries),"consumer","component.wasm"].sort();assert.deepEqual(await nativeArtifactPaths(moved),names);
			await verifyNativeFiles(moved,wit.libraries);assert.equal(await read(join(moved,"component.wasm")),wit.packageReceipt.componentSha256);assert.equal(await read(join(moved,"consumer")),wit.executableSha256);
			const result=await runCopied(join(moved,"consumer"),[],moved,copiedCleanEnvironment);assert.equal(result.stderr,"");const repeated=JSON.parse(result.stdout);
			const normalize=(report,dir)=>{
				const {loadedLibraries,...observation}=report;assert.equal(new Set(loadedLibraries).size,loadedLibraries.length);
				assert.deepEqual(loadedLibraries.filter(p=>p.startsWith(dir+"/")).sort(),Object.keys(wit.libraries).map(k=>join(dir,k)).sort());return observation;
			};
			assert.ok(!repeated.loadedLibraries.some(p=>p.startsWith(old+"/")));const cold=normalize(installed.observation,old),relocated=normalize(repeated,moved);assert.deepEqual(cold,relocated);
			await assert.rejects(lstat(old),{code: "ENOENT"});await verifyNativeFiles(moved,wit.libraries);
			const evidence={installed,moved,repeated};await writeFile(join(records,id+".json"),canonicalJson(evidence),{flag: "wx"});
			rows.push({id,source: wit.sourceSha256,coldRuns: wit.repeatExecutions,cold,relocated,record: hash(evidence)});
		}
		const client={archive: pkg.artifacts[0].sha256,rows};witDirectFinObserved(profile,client);return client;
	}finally
	{await rm(scratch,{recursive: true});}
};
await runDirectFinHosts(checkout,dest,{name: "WIT",hosts: witFinHosts,settings: witFinSettings,sources: witFinSources,trees: witFinTrees,reviewSha: witFinReview,prepareAuthor: prepareWitFinAuthor,inputs: witDirectFinInputs,tools,run,observed: witDirectFinObserved});

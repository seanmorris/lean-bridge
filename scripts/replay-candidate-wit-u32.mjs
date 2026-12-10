/** @file Test signedness, round trips and failure recovery in the original relocated Workshop packages. */
import assert from "node:assert/strict";
import {mkdtemp,readFile,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {dirname,join,resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {exchangeUpload} from "./lib/candidate-wit-exchange-origin.mjs";
import {installedWorkshop,workshopClient,workshopOrigin,workshopOriginHash} from "./lib/candidate-workshop-delivery-replay.mjs";

const [input,output,...extra]=process.argv.slice(2);assert.ok(input&&output&&!extra.length,"Expected original Workshop upload and unused report filename");
const repo=fileURLToPath(new URL("../",import.meta.url)),zip=await realpath(input),wasm=process.env.LEAN_BRIDGE_WASM_TOOLS??"wasm-tools";
const origin=await workshopOrigin(repo,zip,wasm),priorBytes=await readFile(join(repo,"docs/evidence/candidate-226b7fe8/wit-immediate.json"));
const prior=JSON.parse(priorBytes),priorHash=sha256(priorBytes);assert.equal(priorHash,"10dee034d54ef67f01b4bd3eee3adda986bfc3052dd1a5e41691d5a0ce27dbdd");
const source=await readFile(join(repo,"tests/fixtures/candidate-wit-exchange/immediate.wat.in"),"utf8");assert.equal(sha256(source),prior.fixture);
const high=source.replaceAll("(i32.const -1)","(i32.const 0x80000000)");assert.equal(source.split("(i32.const -1)").length,4);
const change=(from,to)=>{assert.equal(source.split(from).length,2);return source.replace(from,()=>to);};
// These are valid downstream components with the same flat i32 ABI but incompatible public types.
const signature='(export "update" (func (param "box" (borrow $ab)) (param "value" u32) (result (result u32 (error $af)))))';
const wrongParameter=change(signature,signature.replace('(param "value" u32)','(param "value" s32)'));
const wrongResult=change(signature,signature.replace("(result (result u32","(result (result s32"));
const wrongBits=change("(call $eq (call $ok) (i32.const -1))\n      (call $mapped","(call $eq (call $ok) (i32.const 0x7fffffff))\n      (call $mapped");
const root=await mkdtemp(join(tmpdir(),"workshop-u32-")),routes={};
try
{
	for(const route of ["ordinary","reviewed"])
	{
		const sdk=await installedWorkshop({repo,zip,wasm,root,route,origin});
		const bytes=await readFile(join(dirname(dirname(sdk.runner)),"share/lean-bridge/binding-ir.json"));assert.equal(sha256(bytes),sdk.ir);
		const decls=JSON.parse(bytes).declarations.filter(d=>d.id==="lean:Workshop.update");assert.equal(decls.length,1);
		const [d]=decls,scalar={kind: "primitive",name: "uint32"};
		assert.deepEqual([d.parameters.map(p=>[p.name,p.type]),d.result.type],[[["box",{kind: "named",id: "host:meter.Box"}],["value",scalar]],scalar]);
		const results={};
		for(const [id,wat,value] of [["maximum",source,4294967295],["high-bit",high,2147483648]])
		{
			const {guest,launch}=await workshopClient(sdk,wasm,id,wat),{stdout,stderr}=await launch();
			assert.deepEqual([stdout,stderr],[value+"\n",""]);
			if(id==="maximum")assert.equal(guest,prior.routes[route].results.original.guest);
			results[id]={guest,observation: Number(stdout.trim())};
		}
		for(const [id,wat] of [["signed-parameter",wrongParameter],["signed-result",wrongResult],["wrong-bits",wrongBits]])
		{
			const {guest,launch}=await workshopClient(sdk,wasm,id,wat);
			await assert.rejects(launch,e=>{
				assert.deepEqual([e.code,e.signal,e.killed,e.stdout],[1,null,false,""]);
				const site=id==="signed-parameter"?"type mismatch in function parameter `value`":"type mismatch with result type";
				const markers=id==="wrong-bits"?["code!eq","wasm trap: wasm `unreachable` instruction executed"]:["type mismatch in instance export `update`",site,"expected primitive `s32` found primitive `u32`"];
				for(const marker of markers)assert.ok(e.stderr.includes(marker),e.stderr);
				results[id]={guest,exit: e.code,diagnostic: e.stderr.trim()};return true;
			});
		}
		routes[route]={archive: sdk.archive,receipt: sdk.receipt,ir: sdk.ir,results};
	}
	assert.deepEqual(routes.ordinary.results,routes.reviewed.results);
	const replay=sha256(await readFile(fileURLToPath(import.meta.url))),helper=sha256(await readFile(new URL("./lib/candidate-workshop-delivery-replay.mjs",import.meta.url)));
	const report={schemaVersion: 1,scope: "relocated-workshop-uint32",candidate: origin.candidate,baseline: workshopOriginHash,immediate: priorHash,upload: exchangeUpload.digest,fixture: prior.fixture,replay,helper,routes};
	await writeFile(resolve(output),canonicalJson(report),{flag: "wx"});
}
finally
{await rm(root,{recursive: true,force: true});}

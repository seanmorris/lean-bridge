/** @file Reproduce callback disposal and re-entry on both original Workshop package routes. */
import assert from "node:assert/strict";
import {mkdir,mkdtemp,readFile,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {dirname,join,resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {callbackTrial} from "./lib/candidate-wit-callback-client.mjs";
import {exchangeUpload} from "./lib/candidate-wit-exchange-origin.mjs";
import {installedWorkshop,workshopOrigin,workshopOriginHash} from "./lib/candidate-workshop-delivery-replay.mjs";

const [input,output,...extra]=process.argv.slice(2);
assert.ok(input&&output&&!extra.length,"Expected original Workshop ZIP and a new output file");
const repo=dirname(dirname(fileURLToPath(import.meta.url))),zip=await realpath(input);
const wasm=process.env.LEAN_BRIDGE_WASM_TOOLS??"wasm-tools",origin=await workshopOrigin(repo,zip,wasm);
const sources={};
for(const file of ["tests/fixtures/candidate-wit-exchange/application.wat.in","tests/fixtures/candidate-wit-exchange/reentrant-provider.wat.in","scripts/lib/candidate-wit-callback-client.mjs"])
	sources[file]=sha256(await readFile(join(repo,file)));
const routes={};
for(const route of ["ordinary","reviewed"])
{
	const root=await mkdtemp(join(tmpdir(),"workshop-callback-"));
	try
	{
		const sdk=await installedWorkshop({repo,zip,wasm,root,route,origin});
		const ir=JSON.parse(await readFile(join(dirname(dirname(sdk.runner)),"share/lean-bridge/binding-ir.json")));
		const relay=ir.declarations.find(d=>d.id==="lean:Jobs.relay"),parameter=relay.parameters[1];
		assert.deepEqual([parameter.name,parameter.ownership,parameter.type.id],["f","lease","bridge:Retained_host3_Box_to_host3_Box"]);
		const t=ir.types.find(x=>x.id===parameter.type.id),c=t.callable;
		assert.deepEqual([t.kind,c.invocation,c.reentry,c.selfDisposal,c.parameters.map(p=>p.type.id),c.result.type.id,c.failure.errors],
			["callback","many","same-agent","defer",["host:meter.Box"],"host:meter.Box",["error:WitCallbackError"]]);
		const cases={};
		for(const [id,provider,control] of [["echo","echo","none"],["swap","swap","none"],["wrong-count","echo","observation"],["wrong-type","echo","signature"]])
		{
			const dir=join(root,id);await mkdir(dir);const {adapter,consumer,launch}=await callbackTrial(sdk,wasm,dir,provider,control);
			if(control==="none")
			{
				const {stdout,stderr}=await launch();assert.equal(stderr,"");assert.equal(stdout,(provider==="echo"?101:202)+"\n");
				cases[id]={adapter,consumer,output: stdout.trim()};continue;
			}
			await assert.rejects(launch,e=>{
				assert.deepEqual([e.code,e.stdout,e.signal],[1,"",null]);
				const diagnostic=e.stderr.trim(),markers=control==="observation"?["!verify-observations","wasm trap: wasm `unreachable` instruction executed"]
					: ["type mismatch in instance export `relay`","type mismatch in function parameter `f`","resource types are not the same"];
				for(const m of markers)assert.ok(diagnostic.includes(m),diagnostic);
				cases[id]={adapter,consumer,exit: e.code,diagnostic};return true;
			});
		}
		routes[route]={archive: sdk.archive,receipt: sdk.receipt,ir: sdk.ir,cases};
	}
	finally
	{
		await rm(root,{recursive: true});
	}
}
assert.deepEqual(routes.ordinary.cases,routes.reviewed.cases);
const report={
	schemaVersion: 1
	, scope: "relocated-wit-host-callback-parameter"
	, candidate: origin.candidate
	, baseline: workshopOriginHash
	, upload: exchangeUpload.digest
	, wasmTools: origin.tools.wasmTools
	, sources
	, routes
};
await writeFile(resolve(output),canonicalJson(report),{flag: "wx"});

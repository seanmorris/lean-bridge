/** @file Verify a UInt64 result through the unchanged relocated Workshop command, including the upper 32 bits. */
import assert from "node:assert/strict";
import {mkdtemp,readFile,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {dirname,join,resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {exchangeUpload} from "./lib/candidate-wit-exchange-origin.mjs";
import {installedWorkshop,workshopClient,workshopOrigin,workshopOriginHash} from "./lib/candidate-workshop-delivery-replay.mjs";

const [input,output,...extra]=process.argv.slice(2);assert.ok(input&&output&&!extra.length,"Expected original Workshop ZIP and unused output filename");
const repo=fileURLToPath(new URL("../",import.meta.url)),zip=await realpath(input),wasm=process.env.LEAN_BRIDGE_WASM_TOOLS??"wasm-tools";
const origin=await workshopOrigin(repo,zip,wasm);
const raw=await readFile(join(repo,"docs/evidence/candidate-226b7fe8/wit-delivery.json")),baseline=sha256(raw);
assert.equal(baseline,"5526f2bfab6347e3df434f53e8c56b8b23831f3c41ea5aebff74b32eb3a9ffa6");
const delivery=JSON.parse(raw),src=await readFile(join(repo,"tests/fixtures/candidate-wit-exchange/stream-delivery.wat.in"),"utf8");
assert.equal(sha256(src),delivery.fixtures.stream);
const replace=(s,a,b)=>{assert.equal(s.split(a).length,2,a);return s.replace(a,()=>b);};
const stream=replace(src,"@CANCEL@","0"),cancel=replace(src,"@CANCEL@","1");
const signed=replace(stream,'(export "cursor-counts" (func (result u64)))','(export "cursor-counts" (func (result s64)))');
const truncated=replace(stream,"(local.set $n (call $counts))","(local.set $n (i64.extend_i32_u (i32.wrap_i64 (call $counts))))");
const root=await mkdtemp(join(tmpdir(),"workshop-counter-")),routes={};
try
{
	for(const route of ["ordinary","reviewed"])
	{
		const sdk=await installedWorkshop({repo,zip,wasm,root,route,origin});
		const ir=await readFile(join(dirname(dirname(sdk.runner)),"share/lean-bridge/binding-ir.json"));assert.equal(sha256(ir),sdk.ir);
		const ds=JSON.parse(ir).declarations.filter(d=>d.id==="lean:Jobs.cursorCounts");assert.equal(ds.length,1);
		assert.deepEqual([ds[0].parameters,ds[0].result.type],[[],{kind: "primitive",name: "uint64"}]);
		const cases={};
		for(const [id,wat] of [["stream",stream],["cancel",cancel],["signed",signed],["truncated",truncated]])
		{
			const {guest,launch}=await workshopClient(sdk,wasm,id,wat);
			if(id==="stream"||id==="cancel")
			{
				assert.equal(guest,delivery.routes[route].results[id].guest);
				const {stdout,stderr}=await launch();assert.equal(stderr,"");
				const expected=id==="stream"?(2n<<32n)+1n:(3n<<32n)+2n;assert.equal(stdout,expected+"\n");
				cases[id]={guest,output: stdout.trim()};
			}
			else await assert.rejects(launch,e=>{
				assert.deepEqual([e.code,e.signal,e.stdout],[1,null,""]);const diagnostic=e.stderr.trim();
				const markers=id==="signed"?["type mismatch in instance export `cursor-counts`","type mismatch with result type","expected primitive `s64` found primitive `u64`"]:["client!stats","wasm trap: wasm `unreachable` instruction executed"];
				for(const m of markers)assert.ok(diagnostic.includes(m),diagnostic);
				cases[id]={guest,exit: 1,diagnostic};return true;
			});
		}
		routes[route]={archive: sdk.archive,receipt: sdk.receipt,ir: sdk.ir,cases};
	}
	assert.deepEqual(routes.ordinary.cases,routes.reviewed.cases);
	await writeFile(resolve(output),canonicalJson({schemaVersion: 1,scope: "relocated-counter-uint64-result",candidate: origin.candidate,origin: workshopOriginHash,baseline,upload: exchangeUpload.digest,fixture: sha256(src),routes}),{flag: "wx"});
}
finally
{await rm(root,{recursive: true,force: true});}

/** @file Exercise public scalar arguments and results in the original, relocated Workshop distribution. */
import assert from "node:assert/strict";
import {mkdtemp,readFile,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {exchangeUpload} from "./lib/candidate-wit-exchange-origin.mjs";
import {installedWorkshop,workshopClient,workshopOrigin,workshopOriginHash} from "./lib/candidate-workshop-delivery-replay.mjs";

const [input,output,...extra]=process.argv.slice(2);assert.ok(input&&output&&!extra.length,"Expected the original Workshop upload and an unused report filename");
const repo=fileURLToPath(new URL("../",import.meta.url)),zip=await realpath(input),wasm=process.env.LEAN_BRIDGE_WASM_TOOLS??"wasm-tools";
const origin=await workshopOrigin(repo,zip,wasm);
const template=await readFile(new URL("../tests/fixtures/candidate-wit-exchange/scalars.wat.in",import.meta.url),"utf8");
const vectors={
	empty: [[],0,"",[]]
	, maximum32: [[0xffffffff],0,"ASCII",[0,127,128,255]]
	, wide: [[1,0,0xffffffff,0,0,0,0x80000000],1,"a\0é水🙂",[255,0,195,40,128]]
	, positive: [[0,0,1],0,"e\u0301",[128,0]]
};
const literal=b=>Array.from(b,v=>"\\"+v.toString(16).padStart(2,"0")).join("");
const source=(vector,overrides={})=>{
	const [limbs,sign,s,bytes]=vector,mag=Buffer.alloc(limbs.length*4),str=Buffer.from(s);
	limbs.forEach((n,i)=>mag.writeUInt32LE(n,i*4));
	const args={
		MAG: literal(mag)
		, M: mag.length
		, L: limbs.length
		, SIGN: sign
		, EXPECTSIGN: sign
		, NATLEN: limbs.length
		, INTLEN: limbs.length
		, TEXT: literal(str)
		, T: str.length
		, BYTES: literal(bytes)
		, B: bytes.length
		, ...overrides
	};
	return template.replace(/@(?!OBJECTS@|API@)([A-Z]+)@/gu,(_,k)=>{assert.ok(Object.hasOwn(args,k),k);return args[k];});
};
const trap="wasm trap: wasm `unreachable` instruction executed";
const negative=[
	["nat-padding","maximum32",{NATLEN: 2},["invalid WIT argument or conversion limit: natural"]]
	, ["int-padding","maximum32",{INTLEN: 2},["invalid WIT argument or conversion limit: shift"]]
	, ["negative-zero","empty",{SIGN: 1},["invalid WIT argument or conversion limit: shift"]]
	, ["wrong-sign","wide",{EXPECTSIGN: 0},["client!eq",trap]]
	, ["malformed-utf8","positive",{TEXT: literal([0xc3,0x28]),T: 2},["invalid utf8 encoding"]]
	, ["wrong-byte-result","wide",{},["type mismatch in instance export `bytes`","expected primitive `s8` found primitive `u8`"]]
	, ["wrong-natural-result","wide",{},["type mismatch in instance export `natural`","expected primitive `s32` found primitive `u32`"]]
	, ["wrong-text-content","wide",{},["client!eq","client!check",trap]]
	, ["wrong-byte-content","wide",{},["client!eq","client!check",trap]]
];
const root=await mkdtemp(join(tmpdir(),"workshop-scalars-")),routes={};
try
{
	for(const route of ["ordinary","reviewed"])
	{
		const sdk=await installedWorkshop({repo,zip,wasm,root,route,origin}),results={};
		for(const [id,v] of Object.entries(vectors))
		{
			const {guest,launch}=await workshopClient(sdk,wasm,id,source(v)),{stdout,stderr}=await launch();
			const observation=[v[0].length,v[0].length,Buffer.byteLength(v[2]),v[3].length].reduce((n,x)=>n*257+x,0);
			assert.deepEqual([stdout,stderr],[observation+"\n",""]);results[id]={guest,observation};
		}
		for(const [id,vector,overrides,markers] of negative)
		{
			let wat=source(vectors[vector],overrides);
			const edits={
				"wrong-byte-result": ["(result (result (list u8) (error $af)))","(result (result (list s8) (error $af)))"]
				, "wrong-natural-result": ["(result (result (list u32) (error string)))","(result (result (list s32) (error string)))"]
				, "wrong-text-content": ["(call $text (local.get $box)","(i32.store8 (i32.const 256) (i32.const 0)) (call $text (local.get $box)"]
				, "wrong-byte-content": ["(call $bytes (local.get $box)","(i32.store8 (i32.const 384) (i32.const 0)) (call $bytes (local.get $box)"]
			};
			if(edits[id])
			{
				const [from,to]=edits[id];assert.equal(wat.split(from).length,2);wat=wat.replace(from,()=>to);
			}
			const {guest,launch}=await workshopClient(sdk,wasm,id,wat);
			await assert.rejects(launch,e=>{
				assert.deepEqual([e.code,e.signal,e.killed,e.stdout],[1,null,false,""]);let rest=e.stderr;
				const diagnostic=markers.map(m=>{const i=rest.indexOf(m);assert.notEqual(i,-1,e.stderr);const observed=rest.slice(i,i+m.length);rest=rest.slice(i+m.length);return observed;});
				results[id]={guest,exit: e.code,diagnostic};return true;
			});
		}
		routes[route]={receipt: sdk.receipt,archive: sdk.archive,ir: sdk.ir,results};console.log(route+": "+Object.keys(results).length+" installed caller outcomes checked");
	}
	assert.deepEqual(routes.ordinary.results,routes.reviewed.results);
	const report={
		schemaVersion: 1
		, scope: "relocated-workshop-scalars"
		, candidate: origin.candidate
		, baseline: workshopOriginHash
		, upload: exchangeUpload.digest
		, replay: sha256(await readFile(fileURLToPath(import.meta.url)))
		, fixture: sha256(template)
		, helper: sha256(await readFile(new URL("./lib/candidate-workshop-delivery-replay.mjs",import.meta.url)))
		, routes
	};
	await writeFile(resolve(output),canonicalJson(report),{flag: "wx"});
} finally
{await rm(root,{recursive: true,force: true});}

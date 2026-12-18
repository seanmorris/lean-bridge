/** @file Check task, stream and cancellation behavior through the two shipped, relocated Workshop launchers. */
import assert from "node:assert/strict";
import {mkdtemp,readFile,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {exchangeUpload} from "./lib/candidate-wit-exchange-origin.mjs";
import {workshopClient,installedWorkshop,workshopOrigin,workshopOriginHash} from "./lib/candidate-workshop-delivery-replay.mjs";

const [input,output,...extra]=process.argv.slice(2);
assert.ok(input&&output&&!extra.length,"Expected original hosted ZIP and absent output JSON");
const repo=fileURLToPath(new URL("../",import.meta.url)),zip=await realpath(input),wasm=process.env.LEAN_BRIDGE_WASM_TOOLS??"wasm-tools";
const origin=await workshopOrigin(repo,zip,wasm),templates={};
for(const kind of ["future","stream"])templates[kind]=await readFile(join(repo,"tests/fixtures/candidate-wit-exchange/"+kind+"-delivery.wat.in"),"utf8");
const cancel=templates.stream.replace("@CANCEL@","1"),stream=templates.stream.replace("@CANCEL@","0"),future=templates.future;
const trap="wasm trap: wasm `unreachable` instruction executed";
const cases=[
	["future",future,4294967295]
	, ["stream",stream,8589934593]
	, ["cancel",cancel,12884901890]
	, ["wrong-future-error",future,["(call $tag (i32.const 1)) (call $error-box) (call $dt","(call $tag (i32.const 0)) (call $error-box) (call $dt"],["client!tag","client!settled",trap]]
	, ["wrong-future-import",future,["(type $number (future u32))","(type $number (future s32))"],["type mismatch in instance export `reject`","type mismatch in future","expected primitive `s32` found primitive `u32`"]]
	, ["wrong-stream-error",stream,["(func $terminal-error (call $eq (i32.load8_u (i32.const 32)) (i32.const 1)))","(func $terminal-error (call $eq (i32.load8_u (i32.const 32)) (i32.const 0)))"],["client!terminal-error",trap]]
	, ["wrong-stream-import",stream,["(result (stream $v))))","(result (stream u32))))"],["type mismatch in instance export `finite`","type mismatch in stream","expected u32, found own"]]
	, ["missing-cancel",cancel,["(call $cancel (global.get $s))","(i32.const 2)"],["client!advance","cannot remove busy stream"]]
	, ["wrong-close-count",cancel,["(call $stats (i32.const 3) (i32.const 2)) (call $eq (call $gate","(call $stats (i32.const 3) (i32.const 1)) (call $eq (call $gate"],["client!stats",trap]]
	, ["wrong-read-buffer",cancel,["(func $untouched (call $eq (i32.load (i32.const 96)) (i32.const 0x12345678)))","(func $untouched (call $eq (i32.load (i32.const 96)) (i32.const 0x12345679)))"],["client!untouched",trap]]
];
const root=await mkdtemp(join(tmpdir(),"workshop-delivery-")),routes={};
try
{
	for(const route of ["ordinary","reviewed"])
	{
		const sdk=await installedWorkshop({repo,zip,wasm,root,route,origin}),results={};
		for(const [id,source,expectation,markers] of cases)
		{
			let wat=source;
			if(Array.isArray(expectation))
			{
				const [from,to]=expectation;assert.equal(source.split(from).length,2);
				wat=source.replace(from,()=>to);
			}
			const {guest,launch}=await workshopClient(sdk,wasm,id,wat);
			if(typeof expectation==="number")
			{
				const {stdout,stderr}=await launch();assert.deepEqual([stdout,stderr],[expectation+"\n",""]);
				results[id]={guest,observation: Number(stdout)};continue;
			}
			await assert.rejects(launch,err=>{
				assert.deepEqual([err.code,err.signal,err.killed,err.stdout],[1,null,false,""]);
				// Backtrace addresses and scheduler frames are not part of the contract.
				// Keep the actual matching guest frames, loader errors or terminal trap, in order.
				let rest=err.stderr;
				const diagnostic=markers.map(marker=>{
					const offset=rest.indexOf(marker);assert.notEqual(offset,-1,err.stderr);
					const observed=rest.slice(offset,offset+marker.length);rest=rest.slice(offset+marker.length);return observed;
				});
				results[id]={guest,exit: err.code,diagnostic};return true;
			});
		}
		routes[route]={archive: sdk.archive,receipt: sdk.receipt,ir: sdk.ir,results};
	}
	assert.deepEqual(routes.ordinary.results,routes.reviewed.results);
	const report={
		schemaVersion: 1
		, scope: "installed-wit-task-stream-cancellation"
		, candidate: origin.candidate
		, baseline: workshopOriginHash
		, upload: exchangeUpload.digest
		, replay: sha256(await readFile(fileURLToPath(import.meta.url)))
		, helper: sha256(await readFile(new URL("./lib/candidate-workshop-delivery-replay.mjs",import.meta.url)))
		, fixtures: Object.fromEntries(Object.entries(templates).map(([k,v])=>[k,sha256(v)]))
		, routes
	};
	await writeFile(resolve(output),canonicalJson(report),{flag: "wx"});
} finally
{await rm(root,{recursive: true,force: true});}

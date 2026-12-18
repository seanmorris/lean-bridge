/** @file Exercise the same shipped Workshop installation for immediate effects, delivery and cancellation. */
import assert from "node:assert/strict";
import {execFile} from "node:child_process";
import {readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {promisify} from "node:util";
import {sha256} from "../../src/capsule/node.mjs";
import {workshopClient} from "./candidate-workshop-delivery-replay.mjs";
import {workshopDiagnostic} from "./workshop-diagnostic.mjs";

const run=promisify(execFile),env={PATH: "/no-author-tools",LANG: "C",LEAN_NUM_THREADS: "1",RAYON_NUM_THREADS: "1"};
const fixture=n=>readFile(new URL("../../tests/fixtures/candidate-wit-exchange/"+n+".wat.in",import.meta.url),"utf8");
/**
 * Exercise typed immediate errors and a provider trap without recompiling the package.
 *
 * @param client - The relocated runner and the prepared owner and callback providers.
 * @param wasm - Compiler for independent downstream guests only.
 */
async function immediateEffects(client,wasm)
{
	const {sdk,runner,app,names}=client;
	const template=await fixture("immediate");
	const source=template.replace(/@(OBJECTS|API)@/gu,(_,key)=>names[key]),results={};
	for(const [id,from,to] of [
		["original",null,null]
		, ["wrong-io-message","meter disconnected","meter disconnecteD"]
		, ["wrong-message","host read failed","host read faileD"]
		, ["wrong-import","(result (result u32 (error string)))","(result (result u32 (error u64)))"]
	]){
		if(from)assert.equal(source.split(from).length,2);
		await writeFile(join(app,id+".wat"),from?source.replace(from,()=>to):source,{flag: "wx"});
		await run(wasm,["parse",id+".wat","-o",id+".wasm"],{cwd: app});
		await run(wasm,["validate","--features","all",id+".wasm"],{cwd: app});
		const guest=sha256(await readFile(join(app,id+".wasm")));
		const launch=()=>run(runner,["owner.wasm","echo.wasm",id+".wasm"],{cwd: app,env,timeout: 60000});
		if(id==="original")
		{
			const {stdout,stderr}=await launch();assert.deepEqual([stdout,stderr],["4294967295\n",""]);
			results[id]={guest,observation: 4294967295};continue;
		}
		await assert.rejects(launch,err=>{
			assert.equal(err.code,1);assert.equal(err.signal,null);assert.equal(err.stdout,"");
			if(id==="wrong-import")
			{
				assert.match(err.stderr,/type mismatch in instance export `mapped`/u);
				assert.match(err.stderr,/expected primitive `u64` found primitive `string`/u);
			}
			else
			{
				assert.match(err.stderr,/code!eq\n[^\n]*code!string/u);
				assert.match(err.stderr,/wasm trap: wasm `unreachable` instruction executed/u);
			}
			results[id]={guest,exit: err.code,diagnostic: workshopDiagnostic(id,err.stderr)};return true;
		});
	}
	// A provider trap is not a declared EIO or a value. Inject it at the first
	// read of 23; keep the published SDK and the entire positive client unchanged.
	const hook=";; @installed-drop-observer@",owner=await readFile(join(app,"owner.wat"),"utf8");
	assert.equal(owner.split(hook).length,2);
	await writeFile(join(app,"trap.wat"),owner.replace(hook,()=>"(if (i32.eq (i32.load (local.get $p)) (i32.const 23)) (then unreachable))"));
	const wit=join(sdk,"wit/deps/objects.wit");
	await run(wasm,["component","embed",wit,"--world","owner","trap.wat","-o","trap.core"],{cwd: app});
	await run(wasm,["component","new","trap.core","-o","trap.wasm"],{cwd: app});
	await run(wasm,["component","targets",wit,"--world","owner","trap.wasm"],{cwd: app});
	await assert.rejects(()=>run(runner,["trap.wasm","echo.wasm","original.wasm"],{cwd: app,env,timeout: 60000}),err=>{
		assert.equal(err.stdout,"");assert.equal(err.code,1);assert.equal(err.signal,null);
		assert.match(err.stderr,/0:\s*0x[0-9a-f]+ - <unknown>!read\n/u);
		assert.match(err.stderr,/wasm trap: wasm `unreachable` instruction executed/u);
		results["provider-trap"]={diagnostic: workshopDiagnostic("provider-trap",err.stderr),exit: err.code};return true;
	});
	results["provider-trap"].owner=sha256(await readFile(join(app,"trap.wasm")));
	return results;
}
/**
 * Exercise streams, futures and cancellation, preserving the original guest diagnostics.
 *
 * @param sdk - Relocated installation and prepared consumer directory.
 * @param wasm - Downstream component compiler.
 */
async function deliveryEffects(sdk,wasm)
{
	const templates={future: await fixture("future-delivery"),stream: await fixture("stream-delivery")},results={};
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
	return results;
}
/**
 * Qualify both effects paths against the same installed archive as object exchange.
 *
 * @param client - Unmodified, moved installation and its consumer.
 * @param wasm - Downstream component compiler.
 */
export async function workshopEffects(client,wasm)
{
	return {immediate: await immediateEffects(client,wasm),delivery: await deliveryEffects(client,wasm)};
}

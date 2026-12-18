/** @file Exercise a public callback through the original relocated Workshop launcher. */
import assert from "node:assert/strict";
import {execFile} from "node:child_process";
import {readFile,writeFile} from "node:fs/promises";
import {dirname,join} from "node:path";
import {promisify} from "node:util";
import {sha256} from "../../src/capsule/node.mjs";

const run=promisify(execFile);
const fixture=name=>new URL("../../tests/fixtures/candidate-wit-exchange/"+name+".wat.in",import.meta.url);
const once=(source,from,to)=>{
	assert.equal(source.split(from).length,2,"expected one fixture anchor: "+from);
	return source.replace(from,()=>to);
};
const launchEnv={PATH: "/no-author-tools",LANG: "C",LEAN_NUM_THREADS: "1",RAYON_NUM_THREADS: "1"};

/**
 * Build and run a consumer-owned callback adapter. No producer code or package metadata is changed.
 *
 * @param sdk - Authenticated relocated package and original application guests.
 * @param wasm - Consumer's wasm-tools executable.
 * @param scratch - Private empty directory for the new consumer.
 * @param provider - Original echo or swap delegate.
 * @param control - Optional wrong observation or wrong nominal callback type.
 */
export async function callbackTrial(sdk,wasm,scratch,provider,control="none")
{
	assert.ok(["echo","swap"].includes(provider));assert.ok(["none","observation","signature"].includes(control));
	const {names,runner,app}=sdk,owner=join(app,"owner.wasm"),delegate=join(app,provider+".wasm");
	const rendered=source=>source.replace(/@(OBJECTS|CALLS|API|TASKS)@/gu,(_,k)=>names[k]);
	const tool=(...args)=>run(wasm,args,{cwd: scratch});
	const compile=async(id,source)=>{
		assert.ok(!/@[A-Z_]+@/u.test(source));await writeFile(join(scratch,id+".wat"),source,{flag: "wx"});
		await tool("parse",id+".wat","-o",id+".wasm");await tool("validate","--features","all",id+".wasm");
		return sha256(await readFile(join(scratch,id+".wasm")));
	};
	const {stdout}=await tool("print",delegate);
	assert.match(stdout,/^\(component\s/u);
	const adapter=rendered(await readFile(fixture("reentrant-provider"),"utf8")).replace("@DELEGATE@",()=>stdout.replace(/^\(component/u,"(component $delegate"));
	const adapterHash=await compile("adapter",adapter);
	await tool("component","targets",join(dirname(dirname(runner)),"wit"),"--world","registrations","adapter.wasm");
	let client=await readFile(fixture("application"),"utf8");
	for(const [a,b] of [
		['(export "released-captures" (func (result u32)))','(export "park-self" (func (param "value" (own $c)))) (export "observations" (func (result u32))) ']
		, ["(core func $relay","(core func $park (canon lower (func $cb \"park-self\"))) (core func $stats (canon lower (func $cb \"observations\"))) "]
		, ['(import "" "relay"','(import "" "park" (func $park (param i32))) (import "" "stats" (func $stats (result i32))) ']
		, ['(export "relay" (func $relay))','(export "park" (func $park)) (export "stats" (func $stats)) ']
	])client=once(client,a,b+a);
	const relay="(global.set $f (call $relay (global.get $a) (global.get $registration)))";
	client=once(client,relay,relay+" (if (global.get $retried) (then (call $park (global.get $registration))))");
	client=once(client,"(func $submit","(func $verify-observations (if (i32.ne (call $stats) (i32.const "+(control==="observation"?212:211)+")) (then unreachable)))\n    (func $submit");
	client=once(client,"(call $dc (global.get $registration))","(call $verify-observations)"
		+" (call $level (global.get $a) (i32.const 0)) (call $eq (call $ok) (i32.const 73))"
		+" (call $level (global.get $b) (i32.const 0)) (call $eq (call $ok) (i32.const 37))");
	client=once(client,"(call $eq (call $ok) (i32.const @LEVEL@))","(call $eq (call $ok) (i32.const "+(provider==="echo"?73:37)+"))");
	if(control==="signature")client=once(client,'(param "f" (borrow $jc))','(param "f" (borrow $jb))');
	const clientHash=await compile("consumer",rendered(client.replaceAll("@LEVEL@","37")));
	const args=[owner,join(scratch,"adapter.wasm"),join(scratch,"consumer.wasm")];
	const launch=()=>run(runner,args,{cwd: scratch,env: launchEnv,timeout: 20000});
	return {adapter: adapterHash,consumer: clientHash,launch};
}

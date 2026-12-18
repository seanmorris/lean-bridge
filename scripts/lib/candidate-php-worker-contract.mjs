/** @file Scope the native PHP worker lane to its original call sites; a second binding is not a second package. */
import assert from "node:assert/strict";
import {sha256} from "../../src/capsule/node.mjs";
export const phpWorkerTest="tests/helpers/php-host-task-installed.mjs";
export const phpWorkerTitle="installed PHP bindings deliver Lean workers through Amp and Revolt";
export const phpWorkerCaller="tests/fixtures/php-host-tasks/installed.php";
export const phpWorkerProfile="native-php-host-task-v1";
/**
 * Read the PHP worker application sources.
 *
 * @param get - Read the named input from the candidate.
 */
export const phpWorkerSources=get=>{
	const client=get(phpWorkerCaller);assert.equal(sha256(client),"c89e0f18bbcf5919b2f2b93c42b647eff448aa2f213a67b779da957832396f8d");
	const text=client.toString();
	for(const fragment of ["$x===$a && $peer->read($x)===11","return $b;","$x===$b","$f->await()===$a","$err->declaration==='Workshop.checked' && $err->payload===$a","$values===[$a] && $err->payload===$a","$early->close();","CancelledException::class","References::count()===0"])assert.ok(text.includes(fragment),fragment);
	for(const fragment of ["$either instanceof Err && $either->value===$a","$cancelled->await()","Late reply invoked the second callback","$late===1 && $peer->read($b)===37","$cleaned","$weak->get()===null","$api->read($a)===11","$api->project(new stdClass()","fn($v)=>new stdClass()"])assert.ok(text.includes(fragment),fragment);
	const paths=[phpWorkerTest,phpWorkerCaller,"tests/fixtures/php-host-tasks/Workshop.lean","tests/fixtures/php-host-tasks/lean-bridge.exports.json","tests/helpers/native-host-import-check.mjs","tests/helpers/php-io-install.mjs","tests/helpers/php-task-feed.mjs","tests/helpers/brick-math.mjs","tests/helpers/native-effect-consumers.mjs","src/release/package-set-receipt.mjs"];
	return Object.fromEntries(paths.map(p=>[p,sha256(get(p))]));
};
/**
 * Identify the worker call sites selected by Lean.
 *
 * @param ir - Public binding IR for this author route.
 * @param e - Lean elaboration evidence for the selected worker.
 */
export function phpWorkerSites(ir,e)
{
	assert.equal(e.selection.phpNativeTaskObjects,true);return phpWorkerInterfaceSites(ir,e);
}
/**
 * These declaration and delivery checks apply after verifying the native or wasm host profile independently.
 *
 * @param ir - Public binding IR for this author route.
 * @param e - Lean elaboration evidence for the selected worker.
 */
export function phpWorkerInterfaceSites(ir,e)
{
	const named=id=>({kind: "named",id}),box=named("host:meter.Box");
	const type=id=>{const t=ir.types.filter(t=>t.id===id);assert.equal(t.length,1);return t[0];};
	const b=type(box.id);assert.deepEqual([b.kind,b.representation,b.host.targets],["resource","identity",["php"]]);
	const sites={},task=[
		["read","value","IO"]
		, ["checked","promise","EIO"]
		, ["either","promise","pure"]
		, ["faulty","promise","BaseIO"]
		, ["prepare","promise","IO"]
		, ["relay","promise","BaseIO"]
		, ["select","promise","BaseIO"]
		, ["openCursor","async-iterator","BaseIO"]
		, ["openBroken","async-iterator","BaseIO"]
	];
	for(const [name,mode,effect] of task)
	{
		const key="Workshop."+name,ds=ir.declarations.filter(d=>d.source.declaration===key);assert.equal(ds.length,1);const [d]=ds;
		assert.deepEqual([d.id,d.source.producer,d.resultMode,d.source.extensions["lean-lang.org/effect"]],["lean:"+key,"lean",mode,effect]);
		sites[name]={id: d.id,mode,effect,errors: d.failure.errors};
		if(name==="either")assert.equal(d.failure.mode,"none");else assert.equal(d.failure.mode,"declared");
		if(name==="checked"||name==="openCursor")
		{
			const error="error:"+(name==="checked"?"EIO.":"AsyncStep.")+key;
			assert.deepEqual(d.failure.errors,[error]);assert.deepEqual(ir.errors.filter(v=>v.id===error).map(v=>v.payload),[box]);
		}
		if(name==="relay")
		{
			const cb=named("bridge:Retained_host3_Box_to_host3_Box");assert.deepEqual(d.parameters.map(p=>p.type),[box,cb,cb]);assert.deepEqual(d.result.type,box);
			const t=type(cb.id);assert.deepEqual([t.kind,t.representation,t.callable.invocation,t.callable.parameters.map(p=>p.type),t.callable.result.type],["callback","identity","many",[box],box]);
		}
		if(mode==="async-iterator")
		{
			const broken=name==="openBroken",p={open: key,next: "Workshop.pull"+(broken?"Broken":""),close: "Workshop.close"+(broken?"Broken":"")};
			assert.deepEqual(d.source.extensions["lean-bridge.dev/pull-protocol"],p);assert.ok(e.selection.asyncIterators.some(v=>v.open===p.open&&v.close===p.close&&v.next===p.next));sites[name].protocol=p;
		}
	}
	return sites;
}
/**
 * Verify a PHP worker application result.
 *
 * @param x - Observed downstream execution record.
 */
export function phpWorkerObservation(x)
{
	assert.match(x.php,/^8\.3\.\d+$/u);assert.equal(typeof x.fork,"boolean");
	assert.deepEqual(x,{php: x.php,fork: x.fork,checks: x.fork?43:42,livePhpReferences: 0});return x;
}

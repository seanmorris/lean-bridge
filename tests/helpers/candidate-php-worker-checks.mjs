import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import test from "node:test";
import {corpusCandidate} from "../../scripts/lib/candidate-npm-corpus.mjs";
import {phpWorkerObservation,phpWorkerSites,phpWorkerSources} from "../../scripts/lib/candidate-php-worker-contract.mjs";
import {phpWorkerArchive} from "../../scripts/lib/candidate-php-worker-archive.mjs";
test("frozen native PHP caller observes both callback objects, typed errors, cancellation and final release",()=>{
	const get=f=>execFileSync("git",["show",corpusCandidate+":"+f]);
	assert.ok(Object.keys(phpWorkerSources(get)).length>=10);
	assert.throws(()=>phpWorkerSources(f=>f.endsWith("installed.php")?Buffer.from(get(f).toString().replace("$f->await()===$a","true")):get(f)));
});
test("the native PHP client must finish all checks and release every PHP reference",()=>{
	const good={php:"8.3.6",fork:true,checks:43,livePhpReferences:0};phpWorkerObservation(good);
	phpWorkerObservation({...good,fork:false,checks:42});
	for(const change of [{php:"8.2.35"},{checks:42},{livePhpReferences:1},{fork:false},{fork:1}])assert.throws(()=>phpWorkerObservation({...good,...change}));
});
const source=process.env.LEAN_BRIDGE_PHP_WORKER_HANDOFF;
if(source)test("the archived PHP worker must ship the actual callback object, async pulls and all declared native files",async()=>{
	const r=await phpWorkerArchive(source,"ordinary");assert.ok(r.hashes["src/Api.php"]);assert.equal(r.sites.openCursor.protocol.next,"Workshop.pull");
	await assert.rejects(phpWorkerArchive(source,"reviewed"));
	const read=async f=>JSON.parse(await readFile(join(source,f))),ir=await read("binding-ir.json"),e=await read("host-export-evidence.json");
	for(const mutate of [x=>{x.types.find(t=>t.id==="host:meter.Box").host.targets=["jvm"];},
		x=>{x.types.find(t=>t.id==="bridge:Retained_host3_Box_to_host3_Box").callable.result.type={kind:"primitive",name:"uint32"};},
		x=>{x.declarations.find(d=>d.source.declaration==="Workshop.openCursor").source.extensions["lean-bridge.dev/pull-protocol"].next="Workshop.pullBroken";}]){
		const x=structuredClone(ir);mutate(x);assert.throws(()=>phpWorkerSites(x,e));
	}
});

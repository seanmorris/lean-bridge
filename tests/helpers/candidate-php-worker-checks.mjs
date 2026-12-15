/** @file Check the native PHP worker caller and its cancellation and error paths. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import test from "node:test";
import {corpusCandidate} from "../../scripts/lib/candidate-npm-corpus.mjs";
import {phpWorkerObservation,phpWorkerSites,phpWorkerSources} from "../../scripts/lib/candidate-php-worker-contract.mjs";
import {phpWorkerArchive} from "../../scripts/lib/candidate-php-worker-archive.mjs";
import {phpWorkerInstall,phpWorkerLane} from "../../scripts/lib/candidate-php-worker-replay.mjs";
import {installedArtifactName} from "../../scripts/lib/candidate-installed-origin.mjs";
test("frozen native PHP caller observes both callback objects, typed errors, cancellation and final release",()=>{
	const get=f=>execFileSync("git",["show",corpusCandidate+":"+f]);
	assert.ok(Object.keys(phpWorkerSources(get)).length>=10);
	assert.throws(()=>phpWorkerSources(f=>f.endsWith("installed.php")?Buffer.from(get(f).toString().replace("$f->await()===$a","true")):get(f)));
});
test("the native PHP client must finish all checks and release every PHP reference",()=>{
	const good={php: "8.3.6",fork: true,checks: 43,livePhpReferences: 0};phpWorkerObservation(good);
	phpWorkerObservation({...good,fork: false,checks: 42});
	for(const change of [{php: "8.2.35"},{checks: 42},{livePhpReferences: 1},{fork: false},{fork: 1}])assert.throws(()=>phpWorkerObservation({...good,...change}));
});
test("the offline Composer lock must select these exact upstreams and the actual component ZIP",()=>{
	const o={php: "8.3.6",fork: true,checks: 43,livePhpReferences: 0},sha1="1".repeat(40),p={archive: {sha256: "2".repeat(64)}};
	const x={original: o,installed: {...o},relocated: {...o},deps: [["amphp/amp","v3.1.3","981377c41bb4b8f678876f5c9f7aba1a56604a0e"],["brick/math","1.0.0","e20e8331979e666b341940339c75f2fb0e9244ea"],["lean-bridge/workshop","1.0.0",sha1],["revolt/event-loop","v1.1.0","01b94470b2e463249178fadc949be29fa7af610e"]]};
	phpWorkerInstall(x,p,o.php,sha1);assert.throws(()=>phpWorkerInstall(x,p,o.php,"3".repeat(40)));
	for(const change of [v=>{v.deps.pop();},v=>{v.deps[0][1]="v3.1.4";},v=>{v.deps[1][2]=sha1;},v=>{v.relocated.checks=0;}])
{
		const y=structuredClone(x);change(y);assert.throws(()=>phpWorkerInstall(y,p,o.php,sha1));
}
});
test("a verifier-named upload is opt-in; established lanes still require the candidate SHA",()=>{
	const tag="php-workers-first-reviewed",lane={...phpWorkerLane,artifactPrefix: ""};
	assert.equal(installedArtifactName(lane,tag),tag+"-"+lane.verifier);
	assert.equal(installedArtifactName({...lane,verifierNamedUpload: false},tag),tag+"-"+corpusCandidate+"-"+lane.verifier);
});
const source=process.env.LEAN_BRIDGE_PHP_WORKER_HANDOFF;
if(source)test("the archived PHP worker must ship the actual callback object, async pulls and all declared native files",async()=>{
	const r=await phpWorkerArchive(source,"ordinary");assert.ok(r.hashes["src/Api.php"]);assert.equal(r.sites.openCursor.protocol.next,"Workshop.pull");
	await assert.rejects(phpWorkerArchive(source,"reviewed"));
	const read=async f=>JSON.parse(await readFile(join(source,f))),ir=await read("binding-ir.json"),e=await read("host-export-evidence.json");
	for(const mutate of [x=>{x.types.find(t=>t.id==="host:meter.Box").host.targets=["jvm"];}
		, x=>{x.types.find(t=>t.id==="bridge:Retained_host3_Box_to_host3_Box").callable.result.type={kind: "primitive",name: "uint32"};}
		, x=>{x.declarations.find(d=>d.source.declaration==="Workshop.openCursor").source.extensions["lean-bridge.dev/pull-protocol"].next="Workshop.pullBroken";}]){
		const x=structuredClone(ir);mutate(x);assert.throws(()=>phpWorkerSites(x,e));
		}
});

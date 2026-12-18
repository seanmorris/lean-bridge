/** @file Validate Packet handoffs and the XS objects loaded by the Perl client. */
import assert from "node:assert/strict";
import {mkdtemp,mkdir,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import test from "node:test";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {corpusCandidate} from "../scripts/lib/candidate-npm-corpus.mjs";
import {checkTrialBatches} from "../scripts/lib/candidate-trial-origin.mjs";
import {checkLoadedPacketFiles,openPacketOriginals,packetSpec} from "../scripts/lib/candidate-perl-packet-replay.mjs";

test("the reported module and both compiled XS objects must match the files that were actually installed",()=>{
	const api="x86_64/LeanBridge/Variants.pm",runtime="x86_64/auto/LeanBridge/Runtime/Runtime.so",component="x86_64/auto/LeanBridge/Variants/Variants.so";
	const module=sha256("public code"),xs=sha256("compiled XS"),rt=sha256("runtime XS");
	const result={api,native_libraries: {[component]: xs,[runtime]: rt}};
	const files=Object.fromEntries([[api,module],[component,xs],[runtime,rt]].map(([path,sha256])=>["lib/perl5/"+path,{bytes: 100,sha256}]));
	checkLoadedPacketFiles("variants",result,files,module);
	for(const path of [api,component,runtime])
{
		const bad=structuredClone(files);bad["lib/perl5/"+path].sha256=sha256("other build");assert.throws(()=>checkLoadedPacketFiles("variants",result,bad,module));
		delete bad["lib/perl5/"+path];assert.throws(()=>checkLoadedPacketFiles("variants",result,bad,module));
}
	assert.throws(()=>checkLoadedPacketFiles("aliases",result,files,module));
	assert.throws(()=>checkLoadedPacketFiles("variants",{...result,api: "../LeanBridge/Variants.pm"},files,module));
});
test("each suite has its own ordered producer window and both distinct uploaded handoffs",()=>{
	const {groups,batches,uploads}=packetSpec,events=[];
	for(const [s,b] of Object.entries(batches))
{
		for(const g of groups)for(const p of ["first","second"])events.push(g+"/"+p+": "+b.start,g+"/"+p+" verified "+sha256(s+g));
		events.push(b.finish+sha256(s));
}
	const order=checkTrialBatches(events,groups,batches);assert.deepEqual(Object.keys(order.series),["compounds","aliases","variants"]);
	assert.equal(Object.keys(uploads).length,6);assert.equal(new Set(Object.values(uploads).map(v=>v[0])).size,6);
	for(const bad of [events.slice(1),[...events,...events],events.toReversed()])assert.throws(()=>checkTrialBatches(bad,groups,batches));
});
test("a route containing just the first handoff cannot pass as a second independent build",async()=>{
	const root=await mkdtemp(join(tmpdir(),"lb-packet-handoff-test-")),route="ordinary-source",inputs={sources: {},bounds: {perl: Buffer.from("edge")}};
	try
{
		for(const d of ["handoff","first","second"])await mkdir(join(root,d));
		const g={candidate: corpusCandidate,verifier: packetSpec.verifier,route,sources: {},bounds: {perl: sha256(inputs.bounds.perl)},tools: {},trials: [{},{}]};
		await writeFile(join(root,"group.json"),canonicalJson(g));
		await assert.rejects(openPacketOriginals("aliases",route,root,{},inputs,{}),e=>e.code==="ERR_ASSERTION"&&e.expected.includes("second-handoff"));
}finally
{await rm(root,{recursive: true});}
});

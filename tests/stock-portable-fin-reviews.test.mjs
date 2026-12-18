/** @file Bind installed Fin callback positions to their own hosted uploads. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {finReplayLane} from "../scripts/lib/candidate-fin-replay-lanes.mjs";
import {checkNamedPortableFin,stockPortableFinReview} from "../scripts/lib/stock-portable-fin-reviews.mjs";
import {stockPortableCaller,stockPortableProgram} from "../scripts/lib/stock-portable-caller.mjs";
import {portableFinBaseline} from "../scripts/lib/stock-portable-fin-origin.mjs";
import {checkStockFinApplications} from "../scripts/lib/stock-portable-fin-handoff.mjs";
import {checkStockFinRoute,pinnedStockFinUploads,qualifyStockFinPair} from "../scripts/lib/stock-portable-fin-evidence.mjs";
import {installedStockPortableFinPositions} from "../scripts/lib/stock-portable-fin-install-index.mjs";
import {portableFinUploadComparisons} from "../scripts/lib/repaired-portable-fin-uploads.mjs";
const historical=s=>JSON.parse(readFileSync(new URL("../docs/evidence/candidate-226b7fe8/"+s+".json",import.meta.url)));
const repairedEvidence=new URL("../docs/evidence/package-repair-f3376a0/",import.meta.url);
const readRepaired=name=>readFileSync(new URL(name,repairedEvidence));
test("the stock-installed portable callback index qualifies twelve distinct Python, Ruby and Rust positions",async()=>{
	const positions=await installedStockPortableFinPositions(readRepaired,new Set());
	assert.equal(positions.length,12);assert.equal(new Set(positions).size,12);
	const raw=readRepaired("portable-bounded-callback-installs.json"),bad=Buffer.from(raw);bad[bad.length-2]^=1;
	await assert.rejects(()=>installedStockPortableFinPositions(name=>name==="portable-bounded-callback-installs.json"?bad:readRepaired(name),new Set()));
	await assert.rejects(()=>installedStockPortableFinPositions(readRepaired,new Set(positions)));
});
test("a hosted build comparison belongs only to its own bounded-callback upload",async()=>{
	const pinned=await pinnedStockFinUploads(),events=[],uploads={};
	for(const [suite,{origin,comparisons}] of Object.entries(pinned))
{
		const u=origin.upload,a={name: suite,expired: false,id: u.id,size_in_bytes: u.bytes,digest: u.digest};uploads[suite]=a;
		for(const route of ["ordinary","reviewed"])events.push(route+" candidate language Fin receipt "+comparisons[route]);
		events.push("SHA256 digest of uploaded artifact is "+u.digest.slice(7),"Artifact "+suite+" has been successfully uploaded! Final size is "+u.bytes+" bytes. Artifact ID is "+u.id);
}
	const check=e=>portableFinUploadComparisons(e,uploads);assert.deepEqual(check(events),Object.fromEntries(Object.entries(pinned).map(([s,v])=>[s,v.comparisons])));
	assert.throws(()=>check([...events.slice(1),events[0]]));assert.throws(()=>check([...events,events[0]]));
	const reused=[...events];reused[4]=events[0];assert.throws(()=>check(reused));
});
test("four stock-installed applications reproduce the ordinary bounded-argument control before and after relocation",async()=>{
	const raw=readFileSync(new URL("../docs/evidence/package-repair-f3376a0/portable-fin-argument-ordinary-stock-control.json",import.meta.url));
	assert.equal(sha256(raw),"4a9c59476406419a2fba26db27a20d3d7cce72f4ae08a832c1e25238ec35d8f3");
	const r=JSON.parse(raw),s="language-fin",old=portableFinBaseline(s),base=old.routes.find(v=>v.route==="ordinary");
	await checkStockFinRoute(s,"ordinary",r);
	for(const edit of [
		v=>v.comparison=v.release.receipt
		, v=>v.captures.push({})
		, v=>v.hosts.rust.trials[0].archive=v.hosts.python.trials[0].archive

		, v=>v.packages.python.requires.push("private-runtime")
		, v=>v.release.archives.cargo.bytes--]){
		const bad=structuredClone(r);edit(bad);await assert.rejects(checkStockFinRoute(s,"ordinary",bad));
		}
	await assert.rejects(checkStockFinRoute("option-fin","ordinary",r));await assert.rejects(qualifyStockFinPair(s,[r],[r],{},new Set()));
	assert.deepEqual([r.scope,r.suite,r.route,r.product],["stock-portable-bounded-callbacks",s,base.route,old.candidate]);
	assert.deepEqual(r.origin,{run: old.hosted.run,job: old.hosted.job,attempt: 1,verifier: old.verifier,log: old.log,upload: old.hosted.uploads.ordinary});
	for(const profile of ["python","ruby","rust"])
{
		const app=r.hosts[profile];assert.deepEqual([app.product,app.suite,app.route,app.profile,app.receipt],[old.candidate,s,base.route,profile,base.receipt]);
		await checkStockFinApplications(s,profile,base,r.packages[profile],r.vendor,app.trials);
}
});
test("the submitted callback-argument and optional callback-reply contracts are distinct historical author inputs",async()=>{
	for(const suite of ["language-fin","option-fin"])
{
		const lane=finReplayLane(suite),review=await stockPortableFinReview(suite);
		assert.equal(sha256(canonicalJson(review)),lane.reviewSha);
		for(const r of historical(suite).routes)
{
			assert.equal(r.sourceSet,lane.sourceSet);assert.deepEqual(lane.contract(review),r.contract);
}
}
	await assert.rejects(stockPortableFinReview("unknown"));
});
test("a successful callback argument cannot satisfy a callback reply or hide an incorrect relocated result",()=>{
	const inputs={};
	for(const suite of ["language-fin","option-fin"])
{
		const r=historical(suite).routes[0],name=finReplayLane(suite).packageName,full=name+"-1.0.0-x86_64-linux";
		const trace=structuredClone(r.runs.ruby),pkg={name,version: "1.0.0",artifacts: [{path: "archives/"+full+".gem",sha256: r.packages.ruby.archive}]};
		assert.throws(()=>checkNamedPortableFin(suite,{profile: "ruby",trace,pkg,client: trace.source,bounds: trace.bounds}));
		// A resolver fixture exercises the oracle only; no historical by-name installation is implied.
		trace.resolution={
			requested: [name+"=1.0.0"]
			, selected: name
			, version: "1.0.0"
			, file: full+".gem"
			, archive: trace.archive
			, manager: "gem"
			, toolVersion: "3.5.22"
			, stdout: "Successfully installed "+full+"\n1 gem installed\n"
			, specs: [full+".gemspec"]};
		inputs[suite]={profile: "ruby",trace,pkg,client: trace.source,bounds: trace.bounds};checkNamedPortableFin(suite,inputs[suite]);
}
	assert.throws(()=>checkNamedPortableFin("option-fin",inputs["language-fin"]));
	const v=structuredClone(inputs["option-fin"]);v.trace.observations[1].outputs[1]="invalid reply accepted";assert.throws(()=>checkNamedPortableFin("option-fin",v));
});
test("the offline guest ships the exact original and boundary programs, with the correct package and call direction",async()=>{
	for(const suite of ["language-fin","option-fin"])
{
		const old=portableFinBaseline(suite),lane=finReplayLane(suite);
		for(const host of ["python","ruby","rust"])
{
			const caller=stockPortableCaller(suite,host),{source,bounds,policy}=await stockPortableProgram(suite,host,p=>readFileSync(new URL("../"+p,import.meta.url)));
			assert.equal(caller.name,lane.packageName);assert.equal(caller.negative,null);assert.equal(policy.resolvePython,true);
			for(const row of old.routes)for(const run of host==="python"?row.runs.python:[row.runs[host]])
{
				assert.deepEqual([sha256(source),sha256(bounds)],[run.source,run.bounds]);
				const outputs=[policy.success+":"+policy.checks+"\n",policy.boundary];
				assert.deepEqual(run.observations,[false,true].map(relocated=>({relocated,outputs})));
				assert.deepEqual(outputs,lane.expected(host));
}
}
}
});

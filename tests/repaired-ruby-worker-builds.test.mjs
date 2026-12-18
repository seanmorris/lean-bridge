/** @file Distinguish two actual Ruby worker builds from a warm cache, sibling gem or historical installation. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import test from "node:test";
import {sha256} from "../src/capsule/node.mjs";
import {checkRubyWorkerBuilds} from "../scripts/lib/repaired-ruby-worker-builds.mjs";
import {rubyWorkerRoutes} from "../scripts/lib/candidate-ruby-worker-evidence.mjs";
import {checkNamedRubyWorkerPair,installedRubyWorkerInventory,repairedRubyWorkerPositions} from "../scripts/lib/repaired-ruby-worker-installs.mjs";
import {repairedRubyWorkerSpec} from "../scripts/lib/repaired-ruby-worker-origin.mjs";
const old=JSON.parse(await readFile(new URL("../docs/evidence/candidate-226b7fe8/ruby-workers.json",import.meta.url)));
test("two uncached Ruby primary, reviewed and peer build invocations require disjoint pass directories",()=>{
	const events=["first","second"].map(pass=>({pass
	, builds: rubyWorkerRoutes.map(route=>{
		const r=old.releases[route];return {
			route
			, cache: {policy: "off",directory: null}
			, targets: ["rubygems"]
			, tree: r.source
			, receipt: r.receiptSha256
			, binding: r.bindingIr
			, runtime: r.runtime
			, gem: r.archive.sha256
			, author: sha256(pass+(route==="peer"?"peer":"primary"))
			, output: sha256(pass+route+"output")};
	})}));
	checkRubyWorkerBuilds(events,old.releases);
	for(const change of [
		p=>{p.pop();}
		, p=>{p[0].builds[1].receipt=old.releases.ordinary.receiptSha256;}
		, p=>{p[0].builds[2].gem=old.releases.ordinary.archive.sha256;}

		, p=>{p[1].builds[2].author=p[0].builds[1].output;}
		, p=>{p[0].builds[1].targets=["npm"];}
		, p=>{p[1].builds[0].cache.policy="use";}]){const copy=structuredClone(events);change(copy);assert.throws(()=>checkRubyWorkerBuilds(copy,old.releases));}
});
test("the two real named Ruby gem controls rerun the original worker applications after moving and never qualify a repair",async()=>{
	const raw=await readFile(new URL("../docs/evidence/package-repair-f3376a0/ruby-worker-install-control.json",import.meta.url));
	assert.equal(sha256(raw),"e1f30b67c2f03af1b9724f1b475006a1634bd897a452cc42d34f6590d02097fa");
	const r=JSON.parse(raw),{named,...prior}=r;assert.deepEqual({...prior,scope: old.scope},old);
	for(const route of ["ordinary","reviewed"])checkNamedRubyWorkerPair(named,route,r);
	await assert.rejects(repairedRubyWorkerPositions(r));
	for(const mutate of [
		v=>{v.resolution[0].requested=["/tmp/workshop.gem"];}
		, v=>{v.resolution[1].archive=v.resolution[0].archive;}

		, v=>{v.relocated["error-policy.rb forward catch"]="";}
		, v=>{delete v.cold["private-tokens.rb"];}
		, v=>{v.sources["identity-positions.rb"]=v.sources["consumer.rb"];}]){const copy=structuredClone(named);mutate(copy.ordinary);assert.throws(()=>checkNamedRubyWorkerPair(copy,"ordinary",r));}
});
test("Ruby capture markers belong to their original hosted build pass",()=>{
	const {group,start,finish,checkOrder}=repairedRubyWorkerSpec;
	const log=["first","second"].flatMap(p=>[group+"/"+p+": "+start,"Ruby worker CLI builds "+p+" "+sha256(p),group+"/"+p+" verified "+sha256("trial")]);log.push(finish+sha256("comparison"));
	assert.deepEqual(checkOrder(log).captures,{first: sha256("first"),second: sha256("second")});
	assert.throws(()=>checkOrder(log.toSpliced(1,1)));const misplaced=[...log];[misplaced[1],misplaced[4]]=[misplaced[4],misplaced[1]];assert.throws(()=>checkOrder(misplaced));
});
test("the repaired Ruby cases require both original terminals, installed peer identities and moved applications",async()=>{
	const raw=await readFile(new URL("../docs/evidence/package-repair-f3376a0/ruby-workers.json",import.meta.url)),r=JSON.parse(raw);
	const ids=await installedRubyWorkerInventory(raw,new Set());assert.equal(ids.length,20);
	await assert.rejects(installedRubyWorkerInventory(raw,new Set([ids[0]])));
	const wrong=structuredClone(r);wrong.hosted.uploads=old.hosted.uploads;await assert.rejects(installedRubyWorkerInventory(JSON.stringify(wrong),new Set()));
	for(const mutate of [v=>{v.evidence.captures[1].builds[1].receipt=v.evidence.captures[0].builds[0].receipt;}
		, v=>{delete v.named.reviewed;}
		, v=>{delete v.named.ordinary.relocated["consumer.rb"];}
		, v=>{v.evidence.passes[0].positionTerminal=v.evidence.passes[1].positionTerminal;}]){const copy=structuredClone(r);mutate(copy);await assert.rejects(repairedRubyWorkerPositions(copy));}
});

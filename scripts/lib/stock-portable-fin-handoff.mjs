/** @file Read the compiler and closed wheel/gem/crate, then check that each independently installed application used them. */
import assert from "node:assert/strict";
import {readFile,readdir} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {readVerifiedPackageSetReceipt} from "../../src/release/package-set-receipt.mjs";
import {finReplayLane} from "./candidate-fin-replay-lanes.mjs";
import {finLanguages} from "./candidate-language-fin.mjs";
import {checkFinVendor,inspectLanguageFinPackage} from "./candidate-language-fin-archives.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {checkNamedPortableFin,stockPortableFinReview} from "./stock-portable-fin-reviews.mjs";
import {portableFinBaseline,portableFinVerifier} from "./stock-portable-fin-origin.mjs";
import {stockPortableProgram} from "./stock-portable-caller.mjs";
import {comparePortableInstalls} from "./successor-portable-checked-replay.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
const hash=v=>sha256(canonicalJson(v)),hosts=Object.keys(finLanguages),passNames=["first","second"];
const readCaller=name=>readFile(new URL("../../"+name,import.meta.url));
/**
 * Open the portable Fin handoff and validate the recorded build.
 *
 * @param root - Root directory for this isolated replay.
 * @param suite - Selected application or signature suite.
 * @param route - Ordinary Lean source or reviewed binding route.
 * @param repair - Select the repaired product instead of the original control.
 * @param events - Ordered events from the hosted job.
 */
export async function openStockPortableFin(root,suite,route,repair,events)
{
	const old=portableFinBaseline(suite),lane=finReplayLane(suite),base=old.routes.find(r=>r.route===route),review=await stockPortableFinReview(suite);
	const reviewed=route==="reviewed",product=repair?workshopPackageProduct:corpusCandidate,verifier=repair?portableFinVerifier:lane.verifier;
	const names=["comparison.json","handoff","lean-bridge.exports.json","model.json","vendor",...reviewed?["api.binding-ir.json"]:[]];
	assert.deepEqual((await readdir(root)).sort(),names.sort());if(reviewed)assert.equal(await readFile(join(root,"api.binding-ir.json"),"utf8"),canonicalJson(review));
	const raw=await readFile(join(root,"comparison.json")),c=JSON.parse(raw);assert.equal(raw.toString(),canonicalJson(c));
	const once=line=>assert.equal(events.filter(e=>e===line).length,1,line);once(route+" candidate language Fin receipt "+sha256(raw));
	assert.deepEqual([c.schemaVersion,c.route,c.candidate,c.verifier,hash(c.sources),c.contract,c.tools],[1,route,product,verifier,lane.sourceSet,base.contract,base.tools]);
	if(!repair)assert.equal(sha256(raw),base.comparison);else assert.deepEqual([c.suite,c.reviewSha256],[suite,lane.reviewSha]);
	const targets=Object.fromEntries(Object.values(finLanguages).map(({target})=>[target,{name: lane.packageName,version: "1.0.0"}]));
	const cfg={...lane.configure(route),targets};assert.equal(await readFile(join(root,"lean-bridge.exports.json"),"utf8"),canonicalJson(cfg));
	const modelBytes=await readFile(join(root,"model.json")),m=JSON.parse(modelBytes);assert.deepEqual([sha256(modelBytes),m.bindingIrSha256,m.sourceIdentity.sourceTreeSha256],[base.model,base.binding,base.sourceTree]);
	assert.deepEqual(lane.contract(m.bindingIr),base.contract);
	if(reviewed)assert.deepEqual([m.sourceIdentity.reviewedBindingIr.source,m.sourceIdentity.reviewedBindingIr.sourceSha256],[canonicalJson(review),lane.reviewSha]);
	else assert.equal(Boolean(m.sourceIdentity.reviewedBindingIr),false);
	const handoff=join(root,"handoff"),{receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(handoff,"package-set-receipt.json")});
	assert.deepEqual([result.archives,result.receiptSha256,receipt.source.treeSha256,receipt.profiles],[3,base.receipt,base.sourceTree,[{id: "native-library-v1",bindingIrSha256: base.binding,runtimeIdentity: base.runtime}]]);
	const packages={},archives={};let vendor;
	for(const host of hosts)
	{
		const {target}=finLanguages[host],pkg=receipt.packages.find(p=>p.target===target);assert.ok(pkg);
		assert.deepEqual([pkg.name,pkg.version,pkg.role,pkg.runtimeDelivery,pkg.requires,pkg.artifacts.length],[lane.packageName,"1.0.0","component","embedded",[],1]);
		const {facts,lock}=await inspectLanguageFinPackage(handoff,pkg,route,suite);
		assert.deepEqual(facts,base.packages[host]);packages[host]=pkg;[archives[target]]=pkg.artifacts;
		if(host==="rust")
		{
			vendor=JSON.parse(await readFile(join(root,"vendor/dependencies.json")));assert.deepEqual(await checkFinVendor(join(root,"vendor"),lock,vendor),base.vendor);
		}
	}
	const identity={sourceTree: base.sourceTree,receipt: base.receipt,model: base.model,binding: base.binding,archives: receipt.packages.map(p=>p.artifacts[0])};
	assert.deepEqual(c.builds,[identity,identity]);const roots=new Set(),compiledArchives=Object.fromEntries(Object.entries(archives).map(([k,a])=>[k,[a]]));
	for(const [i,pass] of passNames.entries())
	{
		once(route+" "+pass+" verified canonical Fin packages "+base.receipt);if(!repair)continue;
		assert.equal(c.captures.length,2);const b=c.captures[i];
		assert.deepEqual(b,{
			product
			, route
			, pass
			, tree: base.sourceTree
			, author: b.author
			, output: b.output
			, cache: {policy: "off",directory: null}
			, targets: ["cargo","pypi","rubygems"]
			, config: hash(cfg)
			, binding: base.binding
			, model: base.model
			, review: reviewed?lane.reviewSha:null
			, runtime: base.runtime
			, receipt: base.receipt
			, archives: compiledArchives});
		for(const id of [b.author,b.output])
		{assert.match(id,/^[0-9a-f]{64}$/u);assert.ok(!roots.has(id));roots.add(id);}
	}
	assert.deepEqual(Object.keys(c.runs).sort(),[...hosts].sort());
	for(const host of hosts)
	{
		once(route+" "+host+" installed and relocated Fin callers "+hash(c.runs[host]));
		if(!repair)assert.deepEqual(c.runs[host],base.runs[host]);
		else await checkStockFinApplications(suite,host,base,packages[host],vendor,host==="python"?c.runs[host]:[c.runs[host]]);
	}
	return {release: {receipt: base.receipt,archives},vendor,packages,comparison: sha256(raw),captures: c.captures??[],producerRuns: c.runs};
}
/**
 * Check the installed Fin applications and their runtime traces.
 *
 * @param suite - Selected application or signature suite.
 * @param profile - Selected host and toolchain profile.
 * @param base - Original application results for the selected route.
 * @param pkg - Package record from the release receipt.
 * @param vendor - Vendored dependencies for the offline consumer.
 * @param traces - Recorded module loading traces.
 * @param producer - Verified producer receipt.
 */
export async function checkStockFinApplications(suite,profile,base,pkg,vendor,traces,producer)
{
	const {source,bounds}=await stockPortableProgram(suite,profile,readCaller),prior=profile==="python"?base.runs[profile]:[base.runs[profile]];
	assert.equal(traces.length,profile==="python"?2:1);
	for(const [i,trace] of traces.entries())
	{
		const client=sha256(source),bound=sha256(bounds);
		assert.deepEqual([client,bound,trace.archive,trace.observations],[prior[i].source,prior[i].bounds,base.packages[profile].archive,prior[i].observations]);
		if(profile!=="ruby")assert.equal(trace.inner,base.packages[profile].inner);
		// inspectLanguageFinPackage rejects dependencies on these two historical wheels; no manual runtime or optional typing package belongs here.
		checkNamedPortableFin(suite,{profile,trace,pkg,vendor,version: ["3.11.18","3.12.16"][i],requires: [],client,bounds: bound});
		if(producer)comparePortableInstalls(profile,profile==="python"?producer[i]:producer,trace);
	}
	if(profile==="python")assert.notEqual(traces[0].interpreter,traces[1].interpreter);
}

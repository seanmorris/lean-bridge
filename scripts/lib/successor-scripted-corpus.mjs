/** @file Qualify only caller directions executed on the required Ruby or Python interpreter(s). */
import assert from "node:assert/strict";
import {joinCallableCorpus} from "./candidate-callable-join.mjs";
import {assertPythonCorpusRoute} from "./candidate-python-cells.mjs";
import {rubyFixtures} from "./candidate-ruby-corpus.mjs";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
import {compareRubyInstalls} from "./repaired-ruby-observations.mjs";
import {comparePythonInstalls} from "./repaired-python-observations.mjs";

const versions=["3.11.18","3.12.16"],rubyVersion="ruby 3.3.12 (2026-07-16 revision 0581089df9) [x86_64-linux]";
const digest=h=>assert.match(h,/^[a-f0-9]{64}$/u);
/**
 * Select one exact producer tag. Each host has its own interpreter setup and run.
 *
 * @param profile - Python or Ruby.
 * @param run - Original Actions run ID.
 * @param job - Only job in its first attempt.
 */
export function scriptedCorpusLane(profile,run,job)
{
	assert.ok(["python","ruby"].includes(profile)&&[run,job].every(x=>Number.isSafeInteger(x)&&x>0));
	const py=profile==="python",only=profile+"-corpus";
	return {
		artifactProduct: "c601940973e36c37c08b118f29538180f435b2ae"
		, verifier: "ddd0eb682ab1ab09c6757a7fab40181c38c0aa28"
		, workflow: "candidate-successor-system-corpus.yml",run,job,only
		, tag: "unified-"+only
		, title: "Installed successor "+(py?"Python":"Ruby")+" corpus"
		, setup: ["Check out the immutable successor","Prepare pinned producer and consumer tools",...py?["Select CPython 3.11","Select CPython 3.12","Prepare the isolated Python type checker"]:["Select MRI Ruby 3.3"]]
		, execution: "Build twice and execute the original public consumers"
		, uploadStep: "Retain exact archives and both consumer reports"
		, requireSuccess: true,maxMiB: 500
	};
}
/**
 * Select only the immutable repaired RubyGems producer; archived evidence additionally pins run and upload.
 *
 * @param run - Run of this exact tagged producer.
 * @param job - Single original hosted job.
 */
export function repairedRubyLane(run,job)
{
	assert.deepEqual([run,job],[48970260033,150619229213],"Expected the first repaired RubyGems producer");
	return {...scriptedCorpusLane("ruby",run,job),artifactProduct: workshopPackageProduct,tag: "repaired-ruby-corpus",verifier: "87f3ad947b29bc8d5ff018943670e3bac08d4fa1",title: "Install repaired Ruby corpus by gem name"};
}
/**
 * Select the repaired product's original hosted interpreter job, never a historical run.
 *
 * @param profile - Installed scripting language.
 * @param run - Original run.
 * @param job - Original job.
 */
export function repairedScriptedLane(profile,run,job)
{
	if(profile==="ruby")return repairedRubyLane(run,job);
	assert.equal(profile,"python");
	assert.deepEqual([run,job],[48971693713,150623752374],"Expected the first repaired Python wheel producer");
	const lane=scriptedCorpusLane(profile,run,job);
	return {...lane,artifactProduct: workshopPackageProduct,tag: "repaired-python-corpus",verifier: "1c7ad5b204995f82a580db0ad64e024983141d39",title: "Install repaired wheels by name on both CPythons"};
}
/**
 * Use the actual version and digest output lines; shell command text is not evidence.
 *
 * @param profile - Requested interpreter family.
 * @param events - Original log lines after removing runner timestamps.
 */
export function scriptedCorpusTools(profile,events)
{
	const tool=(where,end)=>{
		const hits=events.map(e=>e.match(/^([a-f0-9]{64}) {2}(\/\S+)$/u)).filter(m=>m&&m[2].includes(where)&&m[2].endsWith(end));
		assert.equal(hits.length,1,where+" "+end);return {path: hits[0][2],sha256: hits[0][1]};
	};
	if(profile==="python")return versions.map(version=>{
		assert.ok(events.includes("Python "+version));return {version,...tool("/Python/"+version+"/","/bin/python")};
	});
	assert.equal(profile,"ruby");assert.ok(events.includes(rubyVersion));return {version: rubyVersion,interpreter: tool("/Ruby/3.3.12/","/bin/ruby"),gems: tool("/Ruby/3.3.12/","/bin/gem")};
}
/**
 * Independently compare source digests and tool identities on each recorded path.
 * A Python position observed on just one interpreter is never sufficient.
 *
 * @param profile - Target host.
 * @param r - Package comparisons, probes and two sets of original reports.
 */
export function scriptedCorpusPositions(profile,r)
{
	assert.ok(["python","ruby"].includes(profile));const py=profile==="python",exact=new Map(),fixtures=Object.keys(rubyFixtures).sort(),expectedRelocations=[];
	for(const k of ["inputs","originals"])assert.deepEqual(Object.keys(r[k]).sort(),fixtures);
	for(const f of fixtures)
	{
		const i=r.inputs[f];for(const s of Object.values(i.callers))digest(s);if(f==="structured-callables")digest(i.example);
		assert.deepEqual(Object.keys(r.originals[f]).sort(),["first","second"]);
		for(const [pass,p] of Object.entries(r.originals[f]))
		{
			for(const k of ["tap","report","test"])digest(p[k]);assert.equal(p.test,i.test);
			if(py&&f!=="structured-callables")for(const route of ["ordinary-source","reviewed-ir"])expectedRelocations.push([f,pass,route].join("/"));
		}
	}
	assert.deepEqual(Object.keys(r.relocations).sort(),expectedRelocations.sort());for(const h of Object.values(r.relocations))digest(h);
	const validate=(row,f)=>{
		const i=r.inputs[f],facts=row.facts;
		assert.equal(facts.caller,i.callers[py?"python.py":"ruby.rb"]);
		if(py)
		{
			assertPythonCorpusRoute(row,f,r.tools);
			if(f==="structured-callables")for(const floor of facts.floors)
			{assert.deepEqual(floor.sources,i.callers);assert.equal(floor.documentation.sourceSha256,i.example);}
		}
		else
		{
			assert.equal(r.tools.version,rubyVersion);digest(r.tools.gems.sha256);digest(r.tools.interpreter.sha256);
			assert.equal(row.archive.path,"archives/"+rubyFixtures[f][1]+"-1.0.0-x86_64-linux.gem");
			assert.ok(facts.checks>10000);assert.equal(facts.interpreter??facts.relocation.interpreterSha256,r.tools.interpreter.sha256);
			if(f==="structured-callables")
			{
				assert.deepEqual(facts.sourceHashes,i.callers);assert.equal(facts.documentation.sourceSha256,i.example);
				assert.ok(facts.documentation.executed&&facts.public.rejected>=300&&facts.faults.faults>0);
			}
			else if(f==="compounds")
			{assert.equal(facts.probe,i.callers["ruby-faults.rb"]);assert.ok(facts.faults.checks>100);}
			else
			{
				const x=facts.relocation;assert.deepEqual([x.caller,x.archive,x.receiptSha256],[facts.caller,row.archive.sha256,row.inner]);
				assert.deepEqual(x.runs,[false,true].map(relocated=>({relocated,stdout: "callable-ruby-ok:"+facts.checks+"\n"})));
			}
		}
	};
	joinCallableCorpus(exact,r,{profile,prefix: profile,unitCompared: true,validate});return [...exact.keys()].sort();
}
/**
 * Bind the projection to the original hosted receipt before the matrix can use it.
 *
 * @param profile - Installed runtime.
 * @param lane - Exact trusted producer and first job.
 * @param r - Compact replay of the authenticated archive.
 */
export function scriptedCorpusClaims(profile,lane,r)
{
	const repair=lane.artifactProduct===workshopPackageProduct;
	if(repair)
	{
		assert.deepEqual(lane,repairedScriptedLane(profile,lane.run,lane.job));
		for(const b of [r.named,r.namedDigests,r.installs,r.results])assert.deepEqual(Object.keys(b).sort(),Object.keys(rubyFixtures).sort());
		for(const [suite,rows] of Object.entries(r.results))
		{
			assert.equal(sha256(canonicalJson(r.named[suite])),r.namedDigests[suite]);
			for(const b of [r.named,r.installs])assert.deepEqual(Object.keys(b[suite]).sort(),["ordinary-source","reviewed-ir"]);
			for(const row of rows)
			{
				const hosted=r.named[suite][row.path],local=r.installs[suite][row.path];
				if(profile==="python")comparePythonInstalls(suite,row,hosted,local,r.tools);
				else compareRubyInstalls(suite,row,hosted,local,r.tools.interpreter.sha256);
			}
		}
	}
	else assert.deepEqual(lane,scriptedCorpusLane(profile,lane.run,lane.job));
	const h=r.hosted;
	const scope=repair?"repaired-installed-"+(profile==="python"?"pypi":"rubygems")+"-corpus":"successor-installed-scripted-corpus";
	assert.deepEqual([r.scope,r.profile,r.product,r.verifier,h.run,h.job,h.attempt],[scope,profile,lane.artifactProduct,lane.verifier,lane.run,lane.job,1]);
	assert.match(h.digest,/^sha256:[0-9a-f]{64}$/u);digest(h.log);assert.ok(h.id>0&&h.bytes>0&&h.bytes<=lane.maxMiB*1024**2);
	assert.equal(r.comparison,sha256(canonicalJson({candidate: r.product,verifier: r.verifier,results: r.results,failures: []})));
	return scriptedCorpusPositions(profile,r);
}

/**
 * Compare first-attempt installed deliveries and their public outputs with earlier originals.
 *
 * @param profile - Target interpreter.
 * @param raw - Earlier corpus receipt.
 * @param r - Independently restored repaired corpus.
 */
export function compareScriptedDeliveries(profile,raw,r)
{
	assert.ok(["python","ruby"].includes(profile));const py=profile==="python";
	assert.equal(sha256(raw),py?"c1a3e8c8867849dab3af85a7de238478a13d600a5dada617afa2518646b54e6d":"f3a5d39da8356ed4c572c2a2c419f5bc5af79b7437a6e5a90d8687de1c20bf49");
	const old=JSON.parse(raw);assert.deepEqual(scriptedCorpusClaims(profile,scriptedCorpusLane(profile,py?48929744331:48930025283,py?150488809134:150489737164),old),old.positions);
	assert.deepEqual(scriptedCorpusClaims(profile,repairedScriptedLane(profile,r.hosted.run,r.hosted.job),r),r.positions);
	const rows=[];for(const f of Object.keys(rubyFixtures))for(const [i,row] of r.results[f].entries())
	{
		const earlier=old.results[f][i];assert.equal(earlier.path,row.path);
		const facts=v=>({...v.results[f][i],inputs: v.inputs[f],positions: v.scopes[f]}),a=facts(old),b=facts(r);
		assert.deepEqual(Object.keys(a).sort(),Object.keys(b).sort());
		rows.push({suite: f,route: row.path,earlier: earlier.archive.sha256,repaired: row.archive.sha256,changed: Object.keys(a).filter(k=>canonicalJson(a[k])!==canonicalJson(b[k])).sort()});
	}
	return {earlierProduct: old.product,earlierUpload: old.hosted.id,repairedUpload: r.hosted.id,rows};
}

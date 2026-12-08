/** @file Check Unit observations and the dynamic libraries actually selected by a relocated C-family caller. */
import assert from "node:assert/strict";
import {posix} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {unitImage,unitRoutes} from "./candidate-jvm-unit.mjs";

export const nativeUnitOutcome={
	c: "c: canonical zero x5; nonzero and null rejected; declared error; recovered"
	, cpp: "cpp: std::monostate x5; same exception; recovered"
};
/**
 * Resolve each shipped SONAME to the moved installation, excluding unrelated system libraries.
 *
 * @param profile - C or C++.
 * @param stdout - Full isolated execution log.
 * @param exe - Compiled public caller digest.
 * @param libs - Every shared library in this exact installed archive.
 */
export function checkNativeUnitLog(profile,stdout,exe,libs)
{
	assert.ok(Object.hasOwn(nativeUnitOutcome,profile));assert.match(exe,/^[a-f0-9]{64}$/u);
	const lines=stdout.trimEnd().split("\n"),stages=[];assert.equal(lines.shift(),"glibc 2.43");assert.equal(lines.shift(),"x86_64");
	for(const stage of ["first","moved"])
	{
		assert.equal(lines.shift(),stage);assert.equal(lines.shift(),exe+"  caller");
		const names=Object.keys(libs).sort();for(const n of names)
		{assert.match(n,/^lib[a-z0-9_]+\.so(?:\.\d+)*$/u);assert.equal(lines.shift(),libs[n]+"  lib/"+n);}
		const loaded={};let count=0;
		while(lines.length && lines[0]!==nativeUnitOutcome[profile])
		{
			const l=lines.shift().trim();assert.ok(!l.includes("not found"));assert.ok(++count<=48);
			const m=/^(\S+) => (\/\S+) \((?:0x[a-f0-9]+|address)\)$/u.exec(l);
			if(m && names.includes(m[1]))
			{
				assert.ok(!Object.hasOwn(loaded,m[1]));assert.equal(posix.normalize(m[2]),"/tmp/"+stage+"/lib/"+m[1]);loaded[m[1]]=libs[m[1]];
			}
		}
		assert.equal(lines.shift(),nativeUnitOutcome[profile]);assert.ok(Object.hasOwn(loaded,"libcallables.so") && Object.hasOwn(loaded,"libleanshared.so") && Object.keys(loaded).some(n=>/^libcomponent_[a-f0-9]+\.so$/u.test(n)));
		stages.push({stage,loaded,outcome: nativeUnitOutcome[profile],observed: 5,recovered: true});
	}
	assert.deepEqual(lines,[]);assert.deepEqual(stages[0].loaded,stages[1].loaded);
	// ASLR changes addresses on every invocation. Keep the exact SONAMEs, paths and all other output.
	const log=stdout.replace(/\(0x[a-f0-9]+\)$/gmu,"(address)");
	return {libc: "glibc 2.43",architecture: "x86_64",stages,trace: sha256(log),log};
}

/**
 * Admit each distinct host and source route once, after checking both original distributions
 * and both executions. Never leave a partially accepted pair in the caller's map.
 *
 * @param exact - Cells already accepted.
 * @param ledger - Candidate and immutable receipt pins.
 * @param read - Compact evidence reader.
 */
export function addNativeUnitCells(exact,ledger,read)
{
	const pins=ledger.nativeUnitCallbacks;if(!pins) return 0;
	const ids=new Map(),hash=x=>assert.match(x,/^[a-f0-9]{64}$/u);
	const callers={c: "319acd38dada2628718af54c28c3838ab08ce6af0baba3d850e6a640262a3588",cpp: "cccaa024c66c0a5e5608a56931ecec2556215f067440342bd4d74a6cf1245762"};
	assert.deepEqual(Object.keys(pins).sort(),["c","cpp"]);
	for(const [profile,pin] of Object.entries(pins))
	{
		const name=profile+"-unit-callback",suite=profile+"-callables",raw=read(name),r=JSON.parse(raw),b=read("c-family-"+suite),base=JSON.parse(b),parent=ledger.cFamilyCorpus[suite];
		assert.equal(raw.toString(),canonicalJson(r));assert.equal(sha256(raw),pin.sha256);assert.ok(Number.isSafeInteger(pin.voComment) && pin.voComment>0);
		assert.deepEqual([r.candidate,base.candidate,ledger.candidate,r.schemaVersion,r.scope,r.profile],[corpusCandidate,corpusCandidate,corpusCandidate,1,"installed-"+profile+"-unit-callback-parameter",profile]);
		assert.deepEqual([base.suite,base.scope,base.hosted.conclusion,sha256(b),r.parent,r.upload,r.zip],[suite,"installed-native-corpus-archive","success",parent.sha256,parent.sha256,parent.upload,parent.digest]);
		assert.deepEqual([r.upload,r.zip,r.distribution,r.image],[base.hosted.upload,base.hosted.digest,unitImage,"sha256:febc1a2eec1fdaad5db7e542ce1fefaee9656b6e3a177f0c703d616e77b86a62"]);
		assert.deepEqual([r.caller,r.script],[callers[profile],"fb5d1721cb180dad4068d94329b7d751540ac4f22640289ed674814e788f9b4f"]);
		hash(r.compiler.sha256);assert.match(r.compiler.version,/^\d+\.\d+(?:\.\d+)?$/u);
		assert.deepEqual(r.routes.map(row=>row.route),unitRoutes);assert.deepEqual(base.rows.map(row=>[row.profile,row.path]),unitRoutes.map(x=>[profile,x]));
		for(const [i,row] of r.routes.entries())
		{
			const old=base.rows[i];assert.deepEqual([row.archive,row.receipt,row.binding,row.model,row.manifest,row.header,row.runtime],[old.archive.sha256,old.receipt,old.binding,old.model,old.manifest,old.header,old.runtime]);
			assert.deepEqual(row.contract,{shape: "unit",position: "callback-parameter",callback: "bridge:Callback931987aafb5308e9a820",exports: ["lean:Callables.callUnit","lean:Callables.twiceUnit"]});
			hash(row.executable);for(const digest of Object.values(row.libs)) hash(digest);
			const observed=checkNativeUnitLog(profile,row.observation.log,row.executable,row.libs);assert.deepEqual(observed,row.observation);
			assert.deepEqual(Object.keys(observed.stages[0].loaded).sort(),[...old.libraries].sort());
			const id=profile+"/unit/"+row.route+"/callback-parameter";assert.ok(!exact.has(id));ids.set(id,{evidence: name,voComment: pin.voComment});
		}
		assert.notEqual(r.routes[0].archive,r.routes[1].archive);
	}
	for(const [id,record] of ids) exact.set(id,record);return ids.size;
}

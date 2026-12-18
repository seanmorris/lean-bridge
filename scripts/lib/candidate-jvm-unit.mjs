/** @file Require the borrowed callback to receive Unit, not just to return it or appear in a declaration. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";

export const unitJvmProfiles=["java","kotlin"];
export const unitRoutes=["ordinary-source","reviewed-ir"];
export const unitImage="ubuntu@sha256:6a06111c3b0a8600feadb270aec771dc239bf407b25625f93f44ab00e11f4d3c";
const clients={
	"UnitCaller.java": "6058c67d12d2011d0cb794998f39afd3a96f5aab97647b0a4e8665c29be89fbf"
	, "UnitCaller.kt": "afa29120a4fa4229197cd694f7777883105a058d44b5ff4c15c354319011b9ae"
	, "run-jvm.sh": "81a7697a2901de851532dd1ac00e5aeacd8106a73b4aa230aae978815764c916"
};

/**
 * Bind both invoked exports to exactly the public unary Unit callback.
 *
 * @param ir - Compiler model authenticated against both original Maven builds.
 */
export function unitCallbackContract(ir)
{
	const one=xs=>{assert.equal(xs.length,1);return xs[0];},unit={kind: "primitive",name: "unit"};
	let callback;
	for(const name of ["callUnit","twiceUnit"])
	{
		const d=one(ir.declarations.filter(x=>x.id==="lean:Callables."+name && x.name===name));
		assert.equal(d.source.declaration,"Callables."+name);assert.equal(d.parameters.length,2);
		const [v,f]=d.parameters;assert.deepEqual(v.type,unit);assert.deepEqual(d.result.type,unit);
		assert.equal(f.type.kind,"named");assert.equal(f.ownership,"borrow");
		const c=one(ir.types.filter(x=>x.id===f.type.id && x.kind==="callback"));
		assert.deepEqual(c.callable.parameters.map(p=>p.type),[unit]);assert.deepEqual(c.callable.result.type,unit);
		if(callback) assert.equal(c.id,callback);else callback=c.id;
	}
	return {shape: "unit",position: "callback-parameter",callback,exports: ["lean:Callables.callUnit","lean:Callables.twiceUnit"]};
}

/**
 * Match every successful consumer invocation to its ordered route, deployment and JAR digest.
 *
 * @param stdout - Output of the isolated runtime, not compiler output.
 * @param routes - Expected archives from the authenticated original.
 */
export function checkJvmUnitLog(stdout,routes)
{
	const lines=stdout.trimEnd().split("\n");
	const libc=lines.shift();assert.match(libc,/^glibc 2\.\d+$/u);assert.ok(Number(libc.slice(8))>=38);
	assert.equal(lines.shift(),"x86_64");const jre=lines.splice(0,3);assert.match(jre[0],/^openjdk 22[. ]/u);
	const runs=[];
	for(const row of routes) for(const stage of ["first","moved"])
	{
		if(row.resolved)for(const path of row.resolved.paths)assert.equal(lines.shift(),row.resolved.closure[path]+"  /tmp/"+stage+"/"+path);
		else assert.equal(lines.shift(),row.archive+"  /tmp/"+stage+"/org/leanbridge/callables/1.0.0/callables-1.0.0.jar");
		for(const profile of unitJvmProfiles)
		{
			assert.equal(lines.shift(),row.route+" "+stage+" "+profile);
			assert.equal(lines.shift(),profile+": Unit.INSTANCE x5; same exception; recovered");
			runs.push({route: row.route,stage,profile,observed: 5,sameException: true,recovered: true});
		}
	}
	assert.deepEqual(lines,[]);return {libc,jre,runs};
}

/**
 * One checked callback parameter per JVM language and author route, even with repeated executions.
 *
 * @param exact - Existing accepted inventory cells.
 * @param ledger - Candidate pins including the pre-existing reproducible Maven release.
 * @param read - Reader for compact canonical evidence.
 */
export function addJvmUnitCells(exact,ledger,read)
{
	const p=ledger.jvmUnitCallback;if(!p) return 0;
	const key="jvm-unit-callback",raw=read(key),r=JSON.parse(raw),b=read("jvm-partial-corpus"),base=JSON.parse(b),h=x=>assert.match(x,/^[a-f0-9]{64}$/u);
	assert.equal(sha256(raw),p.sha256);assert.equal(raw.toString(),canonicalJson(r));
	assert.equal(sha256(b),ledger.jvmPartial["jvm-partial-corpus"]);assert.ok(Number.isSafeInteger(p.voComment) && p.voComment>0);
	assert.deepEqual([r.candidate,ledger.candidate,base.candidate,r.schemaVersion,r.scope],[corpusCandidate,corpusCandidate,corpusCandidate,1,"installed-jvm-unit-callback-parameter"]);
	assert.deepEqual([r.parent,r.upload,"sha256:"+r.zip,r.distribution],[sha256(b),base.hosted.artifact.id,base.hosted.artifact.apiDigest,unitImage]);assert.equal(base.scope,"partial-jvm-callables-compounds");
	assert.equal(r.image,"sha256:febc1a2eec1fdaad5db7e542ce1fefaee9656b6e3a177f0c703d616e77b86a62");assert.deepEqual(r.caller,clients);
	assert.deepEqual(r.routes.map(x=>x.route),unitRoutes);assert.deepEqual(base.results.callables.map(x=>x.path),unitRoutes);
	assert.equal(r.observation.libc,"glibc 2.43");assert.equal(r.observation.jre.length,3);assert.equal(r.observation.jre[0],r.tools.jdk);assert.match(r.tools.javac,/^javac 22[. ]/u);
	h(r.tools.stdlib);h(r.tools.kotlinCompiler);
	const lines=[r.observation.libc,"x86_64",...r.observation.jre],cells=[];
	for(const [i,row] of r.routes.entries())
	{
		const old=base.results.callables[i];assert.deepEqual([row.archive,row.pom,row.receipt,row.binding,row.model,row.runtime],[...old.artifacts.map(x=>x.sha256),old.receipt,old.bindingIr,old.model,old.runtime]);
		assert.deepEqual(row.contract,{shape: "unit",position: "callback-parameter",callback: "bridge:Callback931987aafb5308e9a820",exports: ["lean:Callables.callUnit","lean:Callables.twiceUnit"]});
		for(const stage of ["first","moved"])
		{
			lines.push(row.archive+"  /tmp/"+stage+"/org/leanbridge/callables/1.0.0/callables-1.0.0.jar");
			for(const profile of unitJvmProfiles) lines.push(row.route+" "+stage+" "+profile,profile+": Unit.INSTANCE x5; same exception; recovered");
		}
		for(const profile of unitJvmProfiles)
		{h(row.classes[profile]);cells.push([profile,"unit",row.route,"callback-parameter"].join("/"));}
	}
	const stdout=lines.join("\n");assert.equal(sha256(stdout),r.stdout);assert.deepEqual(checkJvmUnitLog(stdout,r.routes),r.observation);
	assert.notEqual(r.routes[0].archive,r.routes[1].archive);assert.ok(cells.every(id=>!exact.has(id)));
	for(const id of cells) exact.set(id,{evidence: key,voComment: p.voComment});return cells.length;
}

/** @file Admit the intersection of two genuine installed managed release routes, one signature per property and language. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {specializationShapes} from "./candidate-specialization.mjs";
import {managedSignatureExt,managedSignatureSources,managedSignatureTrees} from "./candidate-managed-specialization-clients.mjs";
import {checkManagedSignatureTrace,managedSignatureVerifier} from "./candidate-managed-specialization-replay.mjs";

const name="managed-specializations",paths=["ordinary-source","reviewed-ir"],hosts=Object.keys(managedSignatureExt);
const digest=x=>assert.match(x,/^[a-f0-9]{64}$/u),hash=x=>sha256(canonicalJson(x));
/**
 * A compiled package is not a caller observation, and passing Java cannot stand in for Kotlin.
 *
 * @param exact - Already accepted matrix positions.
 * @param ledger - Pinned replays and their hosted provenance.
 * @param read - Local evidence reader.
 */
export function addManagedSignatureCells(exact,ledger,read)
{
	const pin=ledger.managedSpecializations;if(!pin)return 0;
	const raw=read(name),r=JSON.parse(raw),donor=read("npm-specializations");assert.equal(sha256(donor),ledger.npmSpecializations.sha256);
	assert.equal(raw.toString(),canonicalJson(r));assert.equal(sha256(raw),pin.sha256);assert.equal(r.log,pin.log);digest(r.log);assert.ok(Number.isSafeInteger(pin.voComment) && pin.voComment>0);
	assert.deepEqual([ledger.candidate,r.candidate,r.verifier,r.scope,r.schemaVersion],[corpusCandidate,corpusCandidate,managedSignatureVerifier,"installed-"+name,1]);
	const h=r.hosted;assert.deepEqual([h.run,h.job,h.attempt],[48187109215,147904979417,1]);assert.ok(["success","failure"].includes(h.conclusion));
	assert.deepEqual(h.uploads,pin.uploads);assert.deepEqual(Object.keys(h.uploads),paths);assert.notEqual(h.uploads[paths[0]].id,h.uploads[paths[1]].id);
	for(const a of Object.values(h.uploads))
	{assert.ok(Number.isSafeInteger(a.id) && a.id>0 && a.bytes>0 && a.bytes<=180*1024**2);assert.match(a.digest,/^sha256:[a-f0-9]{64}$/u);}
	assert.deepEqual(r.routes.map(x=>x.route),paths);const [a,b]=r.routes;
	assert.deepEqual(r.routes.map(x=>x.comparison),pin.comparisons);
	for(const k of ["model","sourceTree","receipt","comparison"])assert.notEqual(a[k],b[k]);
	assert.deepEqual(a.tools,b.tools);assert.deepEqual(a.sources,b.sources);
	const qualified=hosts.filter(host=>r.routes.every(x=>Object.hasOwn(x.rows,host)));assert.ok(qualified.length);if(h.conclusion==="success")assert.deepEqual(qualified,hosts);
	const keys=[];for(const x of r.routes)
	{
		assert.equal(x.sourceTree,managedSignatureTrees[x.route]);assert.equal(hash(x.sources),managedSignatureSources);assert.deepEqual(x.contract,JSON.parse(donor).rows.find(s=>s.route===x.route).contract);
		assert.deepEqual(x.unavailable,hosts.filter(host=>!Object.hasOwn(x.rows,host)));assert.deepEqual(Object.keys(x.rows).sort(),hosts.filter(host=>!x.unavailable.includes(host)).sort());
		for(const k of ["model","binding","receipt","comparison"])digest(x[k]);assert.equal(x.archives.length,3);assert.deepEqual(Object.keys(x.packages),["maven","nuget"]);
		assert.match(x.tools.java,/22\.0\.2/u);assert.match(x.tools.javac,/22\.0\.2/u);assert.equal(x.tools.kotlin,"2.2.0");assert.ok(x.tools.dotnet.includes("8.0.424"));
		for(const [target,p] of Object.entries(x.packages))
		{
			const jvm=target==="maven";for(const k of ["archive","manifest","fileSet","runtime","component"])digest(p[k]);
			const suffix=jvm?".jar":".nupkg",archives=x.archives.filter(v=>v.path.endsWith(suffix));assert.equal(archives.length,1);assert.equal(archives[0].sha256,p.archive);assert.ok(archives[0].bytes>0);
			if(jvm)
			{digest(p.pom);assert.ok(x.archives.some(v=>v.path.endsWith(".pom") && v.sha256===p.pom && v.bytes>0));}
			const api=Object.keys(p.api);if(jvm)assert.deepEqual(api,["org/leanbridge/specialized/Api.class","org/leanbridge/specialized/kotlin/Api.class"]);
			else
			{assert.equal(api.length,1);assert.match(api[0],/^lib\/net8\.0\/[A-Za-z.]+\.dll$/u);}
			for(const v of Object.values(p.api))digest(v);
			assert.notEqual(a.packages[target].archive,b.packages[target].archive);
		}
		assert.equal(x.packages.maven.runtime,x.packages.nuget.runtime);assert.equal(x.packages.maven.component,x.packages.nuget.component);
		for(const [host,t] of Object.entries(x.rows))checkManagedSignatureTrace(host,t,x.packages[host==="dotnet"?"nuget":"maven"],x.sources);
		for(const host of qualified)for(const shape of specializationShapes)keys.push([host,shape,x.route,"signature"].join("/"));
	}
	assert.equal(new Set(keys).size,qualified.length*6);for(const key of keys)assert.ok(!exact.has(key),key);for(const key of keys)exact.set(key,{evidence: name,voComment: pin.voComment});return keys.length;
}

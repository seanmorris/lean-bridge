/** @file Only credit direct Fin inputs/results after joining both original archives to all four trials. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {directFinContract,directFinRoutes} from "./candidate-direct-fin.mjs";
import {managedFinHosts,managedFinTrees,managedFinSources} from "./candidate-managed-direct-fin.mjs";
import {managedDirectVerifier} from "./candidate-managed-direct-fin-replay.mjs";
import {managedDirectFinTrial,managedFinBounds,checkFinClr,checkManagedFinTools} from "./candidate-managed-direct-fin-trial.mjs";

const hash=v=>sha256(canonicalJson(v)),digest=h=>assert.match(h,/^[a-f0-9]{64}$/u),positive=n=>assert.ok(Number.isSafeInteger(n)&&n>0);
const apis=["org.leanbridge.native_fin.Api","org.leanbridge.native_fin.kotlin.Api"],big="Ljava/math/BigInteger;",str="Ljava/lang/String;";
const descriptors=Object.fromEntries(Object.keys(directFinContract).map(n=>[n.split(".").at(-1),n==="NativeFin.label"?"("+big+big+str+")"+str:"("+big+")"+big]));
/**
 * Register verified positions for direct managed Fin arguments and results.
 *
 * @param exact - Map from qualified matrix positions to their evidence.
 * @param ledger - Candidate ledger with the accepted receipt and upload identities.
 * @param read - Read the original receipt bytes by name.
 */
export function addManagedDirectFinCells(exact,ledger,read)
{
	const p=ledger.managedDirectFin;if(!p)return 0;const name="managed-direct-fin",raw=read(name),r=JSON.parse(raw);
	assert.equal(raw.toString(),canonicalJson(r));assert.equal(sha256(raw),p.receipt);
	assert.deepEqual([ledger.candidate,r.scope,r.schemaVersion,r.hosted.run,r.hosted.job,r.hosted.attempt],[corpusCandidate,"replayed-managed-direct-fin",1,p.run,p.job,1]);
	[p.run,p.job,p.voComment].forEach(positive);digest(p.log);digest(p.comparison);assert.deepEqual([r.log,r.comparison],[p.log,p.comparison]);
	const groups={},keys=[],ids=new Set(),trials=new Set(),receipts=new Set(),jars=new Set(),dlls=new Set();
	for(const v of [r.routes,r.hosted.uploads,p.uploads,p.originals,p.packageFacts])assert.deepEqual(Object.keys(v).sort(),directFinRoutes);
	for(const route of directFinRoutes)
	{
		const {group,release,packages,surfaces,originals}=r.routes[route],u=p.uploads[route];
		assert.deepEqual(r.hosted.uploads[route],u);positive(u.id);positive(u.bytes);assert.ok(u.bytes<=256*2**20);assert.match(u.zip,/^sha256:[0-9a-f]{64}$/u);ids.add(u.id);
		groups[route]=hash(group);assert.deepEqual([group.route,group.candidate,group.verifier,hash(group.sources),group.bounds],[route,corpusCandidate,managedDirectVerifier,managedFinSources,managedFinBounds]);checkManagedFinTools(group.tools);
		assert.equal(release.sourceTree,managedFinTrees[route]);["binding","model","receipt"].forEach(k=>digest(release[k]));receipts.add(release.receipt);
		assert.equal(hash({release,packages,surfaces}),p.packageFacts[route]);for(const x of [release.archives,packages])assert.deepEqual(Object.keys(x).sort(),["maven","nuget"]);
		const {maven,nuget}=packages;assert.deepEqual(Object.keys(surfaces.jvm).sort(),apis);assert.deepEqual(Object.keys(maven.api).sort(),apis.map(n=>n.replaceAll(".","/")+".class"));
		for(const n of apis)
		{assert.deepEqual(surfaces.jvm[n],descriptors);digest(maven.api[n.replaceAll(".","/")+".class"]);}
		for(const pkg of [maven,nuget])for(const key of ["archive","component","fileSet","manifest","runtime"])digest(pkg[key]);
		assert.deepEqual([maven.component,maven.runtime],[nuget.component,nuget.runtime]);checkFinClr(surfaces.clr,nuget);
		const refs=[...release.archives.maven,...release.archives.nuget];assert.deepEqual(refs.map(a=>a.path),["archives/native-fin-1.0.0.jar","archives/native-fin-1.0.0.pom","archives/native-fin.1.0.0.nupkg"]);
		assert.deepEqual(refs.map(a=>a.sha256),[maven.archive,maven.pom,nuget.archive]);for(const a of refs)
		{digest(a.sha256);positive(a.bytes);assert.ok(a.bytes<=u.bytes);}
		jars.add(maven.archive);dlls.add(nuget.archive);assert.equal(originals.length,2);
		const rows=originals.map((t,i)=>managedDirectFinTrial(t,route,["first","second"][i],release,packages));assert.deepEqual(group.trials,rows);
		assert.equal(rows[0].semantic,rows[1].semantic);assert.deepEqual(rows.map(v=>v.original),p.originals[route]);rows.forEach(v=>trials.add(v.original));
		for(const h of Object.keys(managedFinHosts))for(const pos of ["parameter","result"])keys.push(h+"/fin/"+route+"/"+pos);
	}
	assert.equal(hash(groups),r.comparison);assert.deepEqual([ids.size,trials.size,receipts.size,jars.size,dlls.size],[2,4,2,2,2]);
	for(const k of keys)assert.ok(!exact.has(k),k);for(const k of keys)exact.set(k,{evidence: name,voComment: p.voComment});return keys.length;
}

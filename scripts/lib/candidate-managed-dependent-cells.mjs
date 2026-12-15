/** @file Admit only installed value-dependent signatures, never direct fixed-size Fin cells. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate as candidate} from "./candidate-npm-corpus.mjs";
import {dependentManagedHosts as hosts,liveOutputs,livePins,liveRefinements} from "./candidate-managed-dependent.mjs";
import {checkManagedPackageTrace} from "./candidate-managed-specialization-replay.mjs";
const hash=v=>sha256(canonicalJson(v)),hex=v=>assert.match(v,/^[a-f0-9]{64}$/u),positive=v=>assert.ok(Number.isSafeInteger(v)&&v>0);
const routes=["ordinary-source","reviewed-ir"],passes=["first","second"],name="managed-dependent",verifier="4c81a48cf9ab62b75ed2d58ac0cb1daf09250204";
/**
 * Validate the installed evidence for managed dependent signatures.
 *
 * @param r - Recorded package and application evidence for managed dependent signatures.
 */
export function managedDependentKeys(r)
{
	assert.deepEqual([r.schemaVersion,r.candidate,r.verifier,r.scope],[1,candidate,verifier,"installed-managed-dependent-signatures"]);
	assert.deepEqual(r.contract,liveRefinements);assert.deepEqual([r.hosted.run,r.hosted.job,r.hosted.attempt],[48268816464,148181034597,1]);hex(r.log);
	const uploads=r.hosted.uploads,ids=new Set();assert.deepEqual(Object.keys(uploads).sort(),["control","first-ordinary","first-reviewed","second-ordinary","second-reviewed"]);
	for(const [k,v] of Object.entries(uploads))
	{positive(v.upload);positive(v.bytes);assert.ok(v.bytes<=(k==="control"?16:220)*2**20);assert.match(v.digest,/^sha256:[0-9a-f]{64}$/u);ids.add(v.upload);}assert.equal(ids.size,5);
	for(const map of [r.groups,r.records])assert.deepEqual(Object.keys(map).sort(),routes);
	const groupHashes={},trialHashes=new Set(),receipts=new Set(),jars=new Set(),nugets=new Set(),keys=[];
	for(const route of routes)
	{
		const g=r.groups[route],rs=r.records[route];groupHashes[route]=hash(g);
		assert.deepEqual([g.candidate,g.verifier,g.route,hash(g.sources)],[candidate,verifier,route,livePins.sources]);
		assert.match(g.tools.java,/22\.0\.2/u);assert.equal(g.tools.javac,"javac 22.0.2");assert.equal(g.tools.dotnet,"8.0.424");
		assert.deepEqual(Object.keys(rs).sort(),passes);assert.deepEqual(Object.keys(g.bounds).sort(),Object.keys(hosts).sort());
		assert.deepEqual(rs.first.packages,rs.second.packages);assert.deepEqual(rs.first.trial.release,rs.second.trial.release);
		const groupTrials=[];
		for(const pass of passes)
		{
			const {trial: t,packages}=rs[pass],{maven,nuget}=packages,rel=t.release;
			assert.deepEqual([t.route,t.pass,rel.sourceTree],[route,pass,livePins.trees[route]]);
			for(const v of [rel.binding,rel.model,rel.receipt])hex(v);
			assert.deepEqual(Object.keys(rel.archives).sort(),["maven","nuget"]);
			assert.deepEqual(Object.keys(packages).sort(),["maven","nuget"]);assert.deepEqual([maven.runtime,maven.component],[nuget.runtime,nuget.component]);
			const refs=[...rel.archives.maven,...rel.archives.nuget];assert.deepEqual(refs.map(x=>x.sha256),[maven.archive,maven.pom,nuget.archive]);
			assert.deepEqual(refs.map(x=>x.path),["archives/dependentfin-1.0.0.jar","archives/dependentfin-1.0.0.pom","archives/DependentFin.Api.1.0.0.nupkg"]);
			for(const f of refs)
			{hex(f.sha256);positive(f.bytes);}for(const pkg of [maven,nuget])for(const k of ["manifest","fileSet","runtime","component"])hex(pkg[k]);
			assert.deepEqual(Object.keys(maven.api).sort(),["org/leanbridge/dependentfin/Api.class","org/leanbridge/dependentfin/kotlin/Api.class"]);
			assert.deepEqual(Object.keys(nuget.api),["lib/net8.0/LeanBridge.Dependentfin.dll"]);
			for(const v of [...Object.values(maven.api),...Object.values(nuget.api)])hex(v);
			receipts.add(rel.receipt);jars.add(maven.archive);nugets.add(nuget.archive);
			assert.deepEqual(Object.keys(t.clients).sort(),Object.keys(hosts).sort());const observations={};
			for(const [h,{target,ext}] of Object.entries(hosts))
			{
				const cl=t.clients[h],out=cl.observations.map(o=>[o.original,o.relocated]),boundary=g.sources["verifier:bounds."+ext];assert.equal(g.bounds[h],boundary);
				checkManagedPackageTrace(h,cl,packages[target],"org/leanbridge/dependentfin/1.0.0/dependentfin-1.0.0.jar",[g.sources["tests/fixtures/dependent-fin-consumers/"+h+"."+ext],boundary]);
				assert.equal(cl.checks,liveOutputs(h,out));observations[h]={archive: cl.archive,checks: cl.checks,outputs: out};
			}
			const original=hash(t);trialHashes.add(original);groupTrials.push({original,semantic: hash({release: rel,observations})});
		}
		assert.deepEqual(g.trials,groupTrials);assert.equal(g.trials[0].semantic,g.trials[1].semantic);
		for(const h of Object.keys(hosts))keys.push(h+"/dependent/"+route+"/signature");
	}
	assert.deepEqual([trialHashes.size,receipts.size,jars.size,nugets.size],[4,2,2,2]);assert.equal(hash(groupHashes),r.comparison);return keys;
}
/**
 * Register verified positions for managed dependent signatures.
 *
 * @param exact - Map from qualified matrix positions to their evidence.
 * @param ledger - Candidate ledger with the accepted receipt and upload identities.
 * @param read - Read the original receipt bytes by name.
 */
export function addManagedDependentCells(exact,ledger,read)
{
	const p=ledger.managedDependent;if(!p)return 0;const b=read(name),r=JSON.parse(b);
	assert.equal(ledger.candidate,candidate);assert.equal(b.toString(),canonicalJson(r));assert.equal(sha256(b),p.sha256);
	assert.equal(p.sha256,"43d2c1289aa3db44b25e394a35b02f184090e4f16316badc6437d16259d185a5");
	assert.deepEqual([r.hosted,r.log,r.comparison],[p.hosted,p.log,p.comparison]);positive(p.voComment);
	const keys=managedDependentKeys(r);for(const k of keys)assert.ok(!exact.has(k),k);for(const k of keys)exact.set(k,{evidence: name,voComment: p.voComment});return keys.length;
}

/** @file Count only public optional arguments observed on the original installed managed packages. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {managedDefaultHosts,managedDefaultPins,defaultValues} from "./candidate-managed-defaults.mjs";
import {defaultsLane,defaultWitness,factsHash as hash} from "./candidate-managed-defaults-observations.mjs";
const routes=["ordinary","reviewed"],passes=["first","second"],name="managed-defaults",hex=v=>assert.match(v,/^[a-f0-9]{64}$/u),positive=v=>assert.ok(Number.isSafeInteger(v)&&v>0);
/**
 * Validate the installed evidence for managed default arguments.
 *
 * @param r - Recorded package and application evidence for managed default arguments.
 */
export function managedDefaultKeys(r)
{
	assert.deepEqual([r.schemaVersion,r.scope,r.candidate,r.verifier],[1,"installed-managed-optional-parameters",corpusCandidate,defaultsLane.verifier]);assert.deepEqual(r.contract,defaultValues);
	assert.deepEqual([r.hosted.run,r.hosted.job,r.hosted.attempt],[defaultsLane.run,defaultsLane.job,1]);hex(r.log);
	const uploads=r.hosted.uploads,ids=new Set();assert.deepEqual(Object.keys(uploads).sort(),["control","first-ordinary","first-reviewed","second-ordinary","second-reviewed"]);
	for(const [k,v] of Object.entries(uploads))
	{positive(v.upload);positive(v.bytes);assert.ok(v.bytes<=(k==="control"?16:220)*2**20);assert.match(v.digest,/^sha256:[a-f0-9]{64}$/u);ids.add(v.upload);}assert.equal(ids.size,5);
	for(const m of [r.groups,r.records])assert.deepEqual(Object.keys(m).sort(),routes);
	const invalid=Object.fromEntries(Object.entries(managedDefaultHosts).map(([h,{ext}])=>[h,readFileSync(new URL("../../tests/fixtures/optional-parameter-consumers/"+h+"-invalid."+ext,import.meta.url))]));
	const groups={},receipts=new Set(),jars=new Set(),nugets=new Set(),trials=new Set(),keys=[];
	for(const route of routes)
	{
		const g=r.groups[route],rs=r.records[route];groups[route]=hash(g);
		assert.deepEqual([g.route,g.candidate,g.verifier,hash(g.sources)],[route,corpusCandidate,defaultsLane.verifier,managedDefaultPins.sources]);
		assert.equal(g.tools.javac,"javac 22.0.2");assert.equal(g.tools.dotnet,"8.0.424");assert.match(g.tools.java,/22\.0\.2/u);assert.deepEqual(Object.keys(rs).sort(),passes);
		assert.deepEqual(rs.first.packages,rs.second.packages);assert.deepEqual(rs.first.trial.release,rs.second.trial.release);const expected=[];
		for(const pass of passes)
		{
			const {trial: t,packages}=rs[pass],rel=t.release,c=rel.component,{maven,nuget}=packages;
			assert.deepEqual([t.route,t.pass,rel.tree,rel.sites],[route,pass,managedDefaultPins.trees[route],hash(defaultValues)]);
			assert.deepEqual([c.bindingIrSha256,c.modelSha256,c.authenticatedDefaults,c.declarations],[rel.binding,rel.model,7,7]);hex(rel.receipt);
			for(const k of ["artifacts","bindingIrFile","bindingIr","componentReceipt","generatedLean","metadata","model"])hex(c[k+"Sha256"]);
			assert.deepEqual(Object.keys(rel.archives).sort(),["maven","nuget"]);assert.deepEqual(Object.keys(packages).sort(),["maven","nuget"]);
			assert.deepEqual([maven.runtime,maven.component],[nuget.runtime,nuget.component]);for(const p of [maven,nuget])for(const k of ["manifest","fileSet","runtime","component"])hex(p[k]);
			const refs=[...rel.archives.maven,...rel.archives.nuget];assert.deepEqual(refs.map(x=>x.path),["archives/optionalparameters-1.0.0.jar","archives/optionalparameters-1.0.0.pom","archives/OptionalParameters.Api.1.0.0.nupkg"]);
			assert.deepEqual(refs.map(x=>x.sha256),[maven.archive,maven.pom,nuget.archive]);for(const x of refs)
			{positive(x.bytes);hex(x.sha256);}
			assert.deepEqual(Object.keys(maven.api).sort(),["org/leanbridge/defaults/Api.class","org/leanbridge/defaults/kotlin/Api.class"]);assert.deepEqual(Object.keys(nuget.api),["lib/net8.0/LeanBridge.Defaults.dll"]);
			for(const v of [...Object.values(maven.api),...Object.values(nuget.api)])hex(v);
			const original=hash(t),semantic=hash({release: rel,witness: defaultWitness(t,g.sources,invalid,packages)});expected.push({original,semantic});trials.add(original);receipts.add(rel.receipt);jars.add(maven.archive);nugets.add(nuget.archive);
		}
		assert.deepEqual(expected,g.trials);assert.equal(expected[0].semantic,expected[1].semantic);
		for(const h of Object.keys(managedDefaultHosts))keys.push(h+"/optional-parameter/"+(route==="ordinary"?"ordinary-source":"reviewed-ir")+"/signature");
	}
	assert.equal(hash(groups),r.comparison);assert.deepEqual([receipts.size,jars.size,nugets.size,trials.size],[2,2,2,4]);return keys;
}
/**
 * Register verified positions for managed default arguments.
 *
 * @param exact - Map from qualified matrix positions to their evidence.
 * @param ledger - Candidate ledger with the accepted receipt and upload identities.
 * @param read - Read the original receipt bytes by name.
 */
export function addManagedDefaultCells(exact,ledger,read)
{
	const p=ledger.managedDefaults;if(!p)return 0;assert.equal(ledger.candidate,corpusCandidate);const b=read(name),r=JSON.parse(b);
	assert.equal(b.toString(),canonicalJson(r));assert.equal(sha256(b),p.sha256);assert.equal(p.sha256,"d732ce0b91f2fc6cb821177954c1075f85a85440956e2cfc8c7aa28c6d88416d");
	assert.deepEqual([r.hosted,r.log,r.comparison],[p.hosted,p.log,p.comparison]);positive(p.voComment);const keys=managedDefaultKeys(r);
	for(const k of keys)assert.ok(!exact.has(k),k);for(const k of keys)exact.set(k,{evidence: name,voComment: p.voComment});return keys.length;
}

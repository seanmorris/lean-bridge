/** @file Derive installed collection fields from the public callers, their resolved packages and all browser realms. */
import assert from "node:assert/strict";
import {checkDependentBrowserRun,dependentBrowsers,dependentPaths} from "./candidate-dependent-contract.mjs";
import {npmContractProfiles} from "./candidate-npm-contracts.mjs";
import {checkFieldOutcome,fieldPackages,successorNpmProduct} from "./candidate-npm-corpus.mjs";
import {checkFieldCalls} from "./candidate-npm-field-positions.mjs";
import {npmFieldLane,npmFieldProducer} from "./successor-npm-field-origin.mjs";

const hash=v=>assert.match(v,/^[0-9a-f]{64}$/u),rt="@lean-bridge/runtime";
/**
 * Tie a plain or React application's exact dependency graph to the two installed Lean archives.
 *
 * @param pkg - Public component requested by name.
 * @param graph - Resolved application dependencies and installed package identities.
 * @param facts - Reopened original component and runtime facts.
 * @param framework - Empty for plain callers; the three original locked framework packages for React.
 */
export function checkFieldResolution(pkg,graph,facts,framework)
{
	const {direct,packages}=graph,react=framework.length>0;
	assert.deepEqual(framework.map(x=>x.name),react?["react","react-dom","scheduler"]:[]);
	assert.deepEqual(direct,{[pkg]: "1.0.0",...react?{react: packages.react.version,"react-dom": packages["react-dom"].version}:{}});
	assert.deepEqual(Object.keys(packages).sort(),[pkg,rt,...framework.map(x=>x.name)].sort());
	assert.deepEqual([packages[pkg].archive,packages[rt].archive,packages[pkg].version],[facts.component,facts.runtime,"1.0.0"]);
	assert.deepEqual(packages[pkg].dependencies,{[rt]: packages[rt].version});assert.deepEqual(packages[rt].dependencies,{});
	assert.equal(packages[rt].version,"0.0.0-abi2."+facts.runtimeIdentity);
	for(const e of Object.values(packages))
	{hash(e.files);hash(e.archive);assert.match(e.integrity,/^sha512-[A-Za-z0-9+/]{86}==$/u);}
	if(react)
	{
		for(const f of framework)assert.deepEqual([f.sha256,f.version,f.archive],[packages[f.name].archive,packages[f.name].version,"framework/"+f.name+"-"+f.version+".tgz"]);
		assert.ok(packages["react-dom"].dependencies.scheduler);
	}
}
/**
 * Read only observations on the selected field, route and language; each independently rehearsed
 * install has its own entry in the authenticated original. Original uploads are verified by the CLI.
 *
 * @param r - Compact field-suite receipt.
 * @param [repair] - Require the independently selected job for this repaired release.
 */
export function namedFieldPositions(r,repair=false)
{
	const {suite,product,verifier,checked: b,hosted: h}=r;
	assert.ok(Object.hasOwn(fieldPackages,suite));
	const lane=repair?npmFieldLane(suite,h.run,h.job,true):{artifactProduct: successorNpmProduct,verifier: npmFieldProducer};
	assert.deepEqual([r.scope,product,verifier,h.attempt,h.suiteConclusion],[repair?"replayed-repaired-installed-npm-fields":"replayed-successor-installed-npm-fields",lane.artifactProduct,lane.verifier,1,"success"]);
	assert.ok(["success","failure"].includes(h.conclusion));assert.match(h.digest,/^sha256:[a-f0-9]{64}$/u);
	assert.ok([h.run,h.job,h.upload,h.bytes].every(n=>Number.isSafeInteger(n)&&n>0));assert.ok(h.bytes<=64*2**20);
	assert.deepEqual([b.schemaVersion,b.scope,b.candidate,b.verifier,b.pkg],[1,"component-only-installed-npm-fields",product,verifier,suite]);
	hash(r.log);return installedFieldRows(suite,b);
}
/**
 * Validate the consumers separately from the origin so an old upload can exercise this checker
 * without masquerading as current release evidence.
 *
 * @param suite - Expected field suite.
 * @param b - Authenticated comparison and public application records.
 */
export function installedFieldRows(suite,b)
{
	assert.ok(Object.hasOwn(fieldPackages,suite));assert.equal(b.pkg,suite);
	hash(b.comparison);assert.deepEqual(Object.keys(b.originals).sort(),["first","second"]);
	for(const orig of Object.values(b.originals))
	{hash(orig.report);hash(orig.tap);}
	assert.equal(b.originals.first.report,b.originals.second.report);
	assert.deepEqual(b.rows.map(row=>row.path),dependentPaths);assert.deepEqual(Object.keys(b.calls).sort(),dependentPaths);
	for(const k of ["typed","helper","caller","author"])hash(b.sources[k]);
	const keys=[];
	for(const {path,facts,result} of b.rows)
	{
		checkFieldOutcome(suite,result);const call=b.calls[path],p=call.profiles,js=p["node-javascript"],ts=p["node-typescript"];
		for(const k of ["component","runtime","sourceTree","binding","ir","declarations","receipt","wasm","core","runtimeIdentity"])hash(facts[k]);
		assert.equal(call.original,b.sources.caller);hash(call.source);assert.deepEqual(Object.keys(p).sort(),[...npmContractProfiles].sort());
		assert.deepEqual([js.observation,js.relocated,ts.relocated],[result,true,true]);assert.match(js.node,/^v22\.\d+\.\d+$/u);assert.equal(ts.node,js.node);hash(js.runner);
		assert.deepEqual([ts.component,ts.runtime,ts.receiptSha256,ts.declarationsSha256,ts.sourceSha256,ts.helper],[facts.component,facts.runtime,facts.receipt,facts.declarations,b.sources.typed,b.sources.helper]);
		for(const k of ["compilerSha256","emittedSha256","emittedHelper"])hash(ts[k]);
		checkFieldCalls(suite,ts.result);
		const sites=rows=>rows.map(({shape,field,method})=>[shape,field,method]);assert.deepEqual(sites(ts.result),sites(facts.positions));
		checkFieldResolution(suite,js.resolved,facts,[]);assert.deepEqual(ts.resolved,js.resolved);
		for(const profile of dependentBrowsers)
		{
			const realm=p[profile],react=profile==="browser-react",framework=realm.browser.framework;
			assert.equal(framework.length,react?3:0);checkFieldResolution(suite,realm.resolved,facts,framework);
			for(const pkg of [suite,rt])assert.deepEqual(realm.resolved.packages[pkg],js.resolved.packages[pkg]);
			checkDependentBrowserRun(profile,realm,facts,(obs,host)=>{
				assert.match(obs.hostVersion,/^\d+\.\d+/u);
				assert.deepEqual(obs,{schemaVersion: 1,profile: host,module: suite,realm: host==="browser-worker"?"dedicated-worker":"window",results: result,hostVersion: obs.hostVersion});
			});
		}
		for(const {shape} of ts.result)for(const host of npmContractProfiles)keys.push([host,shape,path,"field"].join("/"));
	}
	const [a,c]=b.rows;assert.deepEqual(a.result,c.result);assert.deepEqual(a.facts.positions,c.facts.positions);
	for(const k of ["component","receipt"])assert.notEqual(a.facts[k],c.facts[k]);assert.equal(a.facts.runtime,c.facts.runtime);
	assert.equal(new Set(keys).size,keys.length);assert.deepEqual(keys.sort(),b.positions);return keys;
}

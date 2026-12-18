/** @file Qualify the direct Subtype argument only when the clean stock npm applications actually use it. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {structuralSubtypeReview} from "../../tests/helpers/structural-subtype-installed-fixture.mjs";
import {npmContractProfiles} from "./candidate-npm-contracts.mjs";
import {checkDependentBrowserRun,dependentBrowsers,engines} from "./candidate-dependent-contract.mjs";
import {checkStructuralNpmRoots,structuralNpmArgument,structuralNpmInputs,structuralNpmOrigin} from "./repaired-structural-npm.mjs";
import {checkFieldResolution} from "./successor-npm-field-positions.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
const pkg="structuralsubtypes",result={checks: 3028,rejections: 1020};
const js="b3cb460391e0b65f23a6b59b73beacd9643e33821345ffd730d82d7050c9c632",typed="36a97b25793bbbc8e7c8880a7bc092aee7adec4fcc51992a30ccc9ca3eceb2f8";
const digest=v=>assert.match(v,/^[a-f0-9]{64}$/u),hash=v=>sha256(canonicalJson(v));
/**
 * Check the direct component request, installed runtime, executable TypeScript and browser recovery phases.
 * A field or return position is not interchangeable with an argument, even if its carrier is also Nat.
 *
 * @param row - Observations from the named component installations on one product author route.
 */
export function checkStructuralClients(row)
{
	const {route,facts: f,clients,original}=row,{profiles: p}=clients,node=p["node-javascript"],ts=p["node-typescript"];
	assert.deepEqual(f.positions,["parameter"]);assert.deepEqual(Object.keys(p).sort(),npmContractProfiles.toSorted());
	assert.deepEqual(original,{lane: "node-browser",route,producerCommit: workshopPackageProduct,engines,profiles: dependentBrowsers,nodeExecutions: 2,browserExecutions: 12,lifecycleObservations: 51,...result,dispatchObserved: false});
	for(const k of ["tap","report","browser"])digest(row[k]);
	assert.deepEqual([clients.original,clients.source],[js,sha256('import { checkStructuralSubtypes as check } from "./original.mjs";\nexport const executeCorpus = (_request,api) => check(api);\n')]);
	assert.deepEqual([node.observation,node.relocated],[result,true]);digest(node.runner);
	assert.deepEqual([ts.component,ts.runtime,ts.receiptSha256,ts.declarationsSha256,ts.sourceSha256,ts.relocated],[f.component,f.runtime,f.receipt,f.declarations,typed,true]);
	assert.deepEqual(ts.result,{valid: String(1n<<100n),rejected: true,recovered: "1"});
	assert.deepEqual([ts.resolved,ts.node],[node.resolved,node.node]);assert.match(node.node,/^v22\.\d+\.\d+$/u);
	assert.equal(ts.tsc,"Version 5.9.3");for(const k of ["emittedSha256","compilerSha256"])digest(ts[k]);
	checkFieldResolution(pkg,node.resolved,f,[]);
	for(const profile of dependentBrowsers)
	{
		const v=p[profile],framework=v.browser.framework;assert.equal(framework.length,profile==="browser-react"?3:0);
		checkFieldResolution(pkg,v.resolved,f,framework);
		for(const name of [pkg,"@lean-bridge/runtime"])assert.deepEqual(v.resolved.packages[name],node.resolved.packages[name]);
		for(const item of framework)assert.equal(item.version,item.name==="scheduler"?"0.27.0":"19.2.8");
		checkDependentBrowserRun(profile,v,f,o=>{
			assert.match(o.hostVersion,/^\d+\.\d+/u);assert.deepEqual(o,{schemaVersion: 1,profile,module: pkg,realm: profile==="browser-worker"?"dedicated-worker":"window",hostVersion: o.hostVersion,results: result});
		});
	}
}
/**
 * Combine actual package receipts and the shared repaired runtime with both independent author builds.
 * The inventory caller additionally pins the complete bytes of the receipt and original Actions upload.
 *
 * @param r - Reinstallation receipt bound to the original hosted comparison.
 * @param corpus - Authenticated repaired shared-runtime anchors.
 * @param occupied - Already witnessed matrix positions.
 */
export function structuralNpmPositions(r,corpus,occupied)
{
	const {product,verifier,input,routes,site,rootHash,hosted,rows}=r;
	assert.deepEqual(hosted,{...structuralNpmOrigin,upload: 16638839018,bytes: 6985737,digest: "sha256:dab29ea58f423cf1e012576c79002ea624f7d161e83487df9018272ccb1817a9",log: "e79846216394db992d2d52c5230459a96074330689a374c65fea05bdc054b466"});
	assert.deepEqual([r.scope,product,verifier,hosted.verifier,hosted.run,hosted.job],["repaired-stock-structural-npm",workshopPackageProduct,structuralNpmOrigin.verifier,verifier,structuralNpmOrigin.run,structuralNpmOrigin.job]);
	assert.equal(rootHash,checkStructuralNpmRoots(routes));assert.equal(input,hash(structuralNpmInputs));assert.deepEqual(site,structuralNpmArgument(structuralSubtypeReview()));
	assert.equal(r.comparison,hash({product,verifier,input,routes,site,rootHash}));assert.deepEqual(rows.map(i=>i.route),["ordinary","reviewed"]);
	assert.equal(sha256(corpus),"198317ec5df2218aefc90cca0adad4ff407be4a93b54c4f07eb538c2d8b22438");
	const anchors=JSON.parse(corpus).documents["npm-direct-corpus"].results.records,ids=[];
	for(const [i,row] of rows.entries())
	{
		const f=row.facts,route=i?"reviewed-ir":"ordinary-source",c=routes[row.route][0];checkStructuralClients(row);
		for(const k of ["binding","ir","component","receipt","runtime"])assert.equal(f[k],c[k]);
		assert.deepEqual([anchors[i].path,anchors[i].runtime],[route,f.runtime]);
		for(const k of ["sourceTree","declarations","core","wasm","runtimeIdentity"])digest(f[k]);
		for(const host of npmContractProfiles)ids.push([host,"subtype",route,"parameter"].join("/"));
	}
	for(const k of ["component","receipt","sourceTree"])assert.notEqual(rows[0].facts[k],rows[1].facts[k]);
	assert.equal(new Set(ids).size,10);for(const id of ids)assert.ok(!occupied.has(id),id);return ids.sort();
}

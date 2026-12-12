/** @file Project only observed public signature, value or callback positions from independently replayed npm suites. */
import assert from "node:assert/strict";
import {dependentBrowsers,dependentOutcome,dependentPackage,dependentPaths,engines} from "./candidate-dependent-contract.mjs";
import {finOutcome,finPackage,finPositions} from "./candidate-npm-fin-callbacks.mjs";
import {npmContractProfiles,npmContractSuites} from "./candidate-npm-contracts.mjs";
import {specializedNode,specializedPackage,specializationShapes} from "./candidate-specialization.mjs";
import {successorNpmProduct} from "./candidate-npm-corpus.mjs";
import {npmSignatureProducer,npmSignatureSuites,repairedSignatureProducer,repairedSignatureJob} from "./successor-npm-signature-origin.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";

/**
 * Require a transcript that actually ran this host's consumer against these component and runtime bytes.
 *
 * @param report - Receipt from the original authenticated run, subsequently pinned by digest in the matrix.
 * @param repair - Require the repaired release and its own hosted producer.
 */
export function signatureClaims(report,repair=false)
{
	const {suite,hosted}=report;
	assert.ok(npmSignatureSuites.includes(suite));
	assert.deepEqual([report.candidate,report.verifier,report.scope,hosted.attempt,hosted.suiteConclusion],[repair?workshopPackageProduct:successorNpmProduct,repair?repairedSignatureProducer:npmSignatureProducer,(repair?"reinstalled-repaired-npm-":"installed-by-name-npm-")+suite,1,"success"]);
	if(repair)
	{
		assert.equal(hosted.conclusion,"success");assert.deepEqual([hosted.run,hosted.job],repairedSignatureJob);
	}
	assert.ok([hosted.run,hosted.job,hosted.upload,hosted.bytes].every(n=>Number.isSafeInteger(n)&&n>0));
	assert.match(hosted.digest,/^sha256:[a-f0-9]{64}$/u);assert.match(report.comparison,/^[a-f0-9]{64}$/u);assert.match(report.log,/^[a-f0-9]{64}$/u);
	const values=Object.hasOwn(npmContractSuites,suite),nullable=suite==="host-null",fin=suite==="fin-callbacks",specialized=suite==="specializations";
	const rows=values?report.routes:report.rows,pkg=values?npmContractSuites[suite].name:fin?finPackage:specialized?specializedPackage:dependentPackage;
	const positions=nullable?["parameter","result","field","callback-parameter","callback-result"]:fin?finPositions:["signature"];
	const shapes=values?[suite]:fin?["fin"]:specialized?specializationShapes:["dependent"];
	const keys=[];assert.deepEqual(rows.map(r=>r.path??r.route),dependentPaths);
	for(const r of rows)
	{
		assert.deepEqual(r.positions,positions);
		for(const k of ["component","runtime","receipt","declarations","binding","sourceTree","ir","wasm","core","runtimeIdentity"])assert.match(r[k],/^[a-f0-9]{64}$/u);
		const p=r.named?.profiles,node=values?p["node-javascript"]:r.node,typed=r.typed;
		const expected=values?nullable?{checks: 39,rejections: 17,positions: 5,nestedOptionDistinct: true}:{checks: 27,rejections: 7}:fin?finOutcome:specialized?specializedNode:dependentOutcome;
		assert.deepEqual(node.observation,expected);
		const typedResult=nullable?{positions: 5,nestedOptionDistinct: true,calls: 2,invalid: 6,recovered: 17}:values?{defaults: 7,invalid: 5,recovered: 11}:expected;
		assert.deepEqual(typed.result,typedResult);assert.equal(typed.relocated,true);assert.equal(node.relocated,true);
		assert.deepEqual([typed.component,typed.runtime,typed.receiptSha256,typed.declarationsSha256],[r.component,r.runtime,r.receipt,r.declarations]);
		assert.match(typed.sourceSha256,/^[a-f0-9]{64}$/u);assert.match(typed.emittedSha256,/^[a-f0-9]{64}$/u);
		if(values)
		{assert.deepEqual(r.result,expected);assert.deepEqual(typed,p["node-typescript"]);assert.equal(r.named.original,report.caller);}
		if(specialized)assert.deepEqual(r.contract.shapes,shapes);
		if(fin)assert.deepEqual(r.contract.positions,positions);
		if(!values&&!specialized&&!fin)assert.deepEqual([r.contract.boundParameter,r.contract.finParameter],[0,1]);
		const graph=node.resolved,rt="@lean-bridge/runtime";assert.deepEqual(graph.direct,{[pkg]: "1.0.0"});
		assert.deepEqual(Object.keys(graph.packages).sort(),[pkg,rt].sort());
		assert.deepEqual([graph.packages[pkg].archive,graph.packages[rt].archive],[r.component,r.runtime]);
		assert.deepEqual(graph.packages[pkg].dependencies,{[rt]: graph.packages[rt].version});assert.deepEqual(typed.resolved,graph);
		for(const profile of dependentBrowsers)
		{
			const b=values?p[profile]:r.browsers[profile],g=b.resolved;
			if(profile==="browser-react")
			{
				assert.deepEqual(Object.keys(g.direct).sort(),[pkg,"react","react-dom"].sort());
				assert.deepEqual(Object.keys(g.packages).sort(),[pkg,rt,"react","react-dom","scheduler"].sort());
				assert.deepEqual([g.packages[pkg],g.packages[rt]],[graph.packages[pkg],graph.packages[rt]]);
				assert.ok(g.packages["react-dom"].dependencies.scheduler);
			}
			else assert.deepEqual(g,graph);
			assert.deepEqual(values?b.browser.requestedEngines:Object.keys(b.engines).sort(),engines);
			assert.equal(values?b.phases.length:b.phases,{"browser-javascript": 9,"browser-react": 30,"browser-worker": 12}[profile]);
		}
		for(const host of npmContractProfiles)for(const shape of shapes)for(const position of positions)keys.push([host,shape,r.path??r.route,position].join("/"));
	}
	const [a,b]=rows;assert.notEqual(a.receipt,b.receipt);assert.notEqual(a.component,b.component);assert.equal(a.runtime,b.runtime);
	assert.equal(new Set(keys).size,keys.length);return keys.sort();
}

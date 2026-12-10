/** @file The exact-archive check is a decision, not a successful report-generation exit. */
import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {readFileSync} from "node:fs";
import test from "node:test";
import {fileURLToPath} from "node:url";
import {inventoryPreflight,matrixPreflight} from "../../scripts/lib/candidate-matrix-preflight.mjs";

const cli=fileURLToPath(new URL("../../scripts/candidate-release-gaps.mjs",import.meta.url));
const check=(...args)=>spawnSync(process.execPath,[cli,...args],{encoding: "utf8",maxBuffer: 4<<20});

test("matrix preflight returns a blocked status with disjoint row IDs, independent of published execution counts",()=>{
	const result=check("--check");assert.equal(result.signal,null);assert.equal(result.status,2,result.stderr);
	const v=JSON.parse(result.stdout),all=Object.values(v.cells).flat();
	assert.equal(v.status,"blocked");assert.equal(v.required,6732);assert.equal(Object.keys(v.profiles).length,17);
	assert.equal(all.length,new Set(all).size);assert.equal(all.length,v.unresolved);
	assert.equal(v.required-v.withInstalledReceipt,v.cells.compilerRefusal.length+v.cells.missingInstalledReceipt.length);
	assert.ok(v.cells.compilerRefusal.every(id=>id.includes("/proof/")&&id.endsWith("/result")));
	assert.ok(v.cells.missingDefaultRelocationWitness.length>0);
	assert.ok(v.cells.missingDefaultRelocationWitness.every(id=>/^(?:c|cpp|wit-wasi)\//u.test(id)));
	assert.ok(v.defaultDeployment.failedDefaultLaunches.every(r=>r.isDefault&&r.first===0&&r.moved===127));
	assert.equal(v.localCMakeInstall.failedInstallTreeCases.length,10);
	assert.equal(v.localCMakeInstall.failedInstallTreeCases.filter(r=>r.installed===127).length,4);
	assert.equal(v.localSynchronousIterator.status,"blocked");assert.equal(v.localSynchronousIterator.contributesInstalledRows,0);
	assert.deepEqual(v.localSynchronousIterator.blocked.map(b=>b.route),["ordinary","reviewed"]);
	for(const path of ["ordinary-source","reviewed-ir"])assert.ok(v.cells.missingInstalledReceipt.includes("wit-wasi/iterator/"+path+"/signature"));
	assert.equal(v.inventory.allEvidenceBytesVerified,false);assert.ok(v.inventory.mismatchedPaths.length>0);
	assert.equal(check("--check","node-typescript").status,1);
	assert.equal(check("--candidate","95fcc027","--check").status,1);
});

test("a complete row set cannot mask missing provenance or a failed launch; filtered and relabeled rows are errors",()=>{
	const names=["c","cpp","wit-wasi"],doc={
		profiles: names.map(id=>({id}))
		, shapes: [{id: "uint32",family: "primitive"}]
		, families: {primitive: {positions: ["parameter"]}}
		, paths: ["ordinary-source"]
		, baseline: {exclusions: []}
	};
	const rows=names.map(profile=>({
		id: profile+"/uint32/ordinary-source/parameter"
		, profile,shape: "uint32",family: "primitive"
		, path: "ordinary-source"
		, position: "parameter"
		, requirement: "required"
		, candidateSlices: [{evidence: "trial"}]
	}));
	const profile={observed: 1,onlyReviewedNonqualifyingWitnesses: 0,hasUnreviewedWitness: 0};
	const results=[{isDefault: true,first: 0,moved: 0}];
	const audit={
		candidate: "example",groups: {trial: {kind: "relocated-shipped-launcher"}}
		, defaultWitnessById: Object.fromEntries(rows.map(r=>[r.id,"trial"]))
		, profiles: Object.fromEntries(names.map(n=>[n,profile]))
		, defaultDeployment: {status: "passed",results}
		, installTree: {status: "passed",results: [{built: 0,installed: 0,moved: 0}]}
		, cursorInvestigation: {observed: []}
		, dials: {status: "passed",blocked: []}
	};
	const inventory={missingTargets: [],mismatchedPaths: [],allEvidenceBytesVerified: true};
	assert.equal(matrixPreflight(doc,rows,audit,inventory).status,"passed");
	for(const status of ["blocked","passed"])
	{
		const failing=structuredClone(audit);failing.dials={status,blocked: [{route: "reviewed",reason: "loader"}]};
		const result=matrixPreflight(doc,rows,failing,inventory);assert.equal(result.status,"blocked");assert.equal(result.unresolved,0);
	}
	for(const stage of ["installed","moved"])
	{
		const failing=structuredClone(audit);failing.installTree.results[0][stage]=127;
		const v=matrixPreflight(doc,rows,failing,inventory);
		assert.equal(v.status,"blocked");assert.equal(v.unresolved,0);
	}
	// An otherwise qualified group cannot lend a passing deployment to an unlisted position.
	const missing=structuredClone(audit);
	delete missing.defaultWitnessById[rows[0].id];
	missing.profiles[names[0]]={...profile,onlyReviewedNonqualifyingWitnesses: 1};
	const partial=matrixPreflight(doc,rows,missing,inventory);
	assert.equal(partial.status,"blocked");assert.deepEqual(partial.cells.missingDefaultRelocationWitness,[rows[0].id]);
	for(const fact of [{missingTargets: ["cpp"]},{mismatchedPaths: ["path"]},{allEvidenceBytesVerified: false}])
		assert.equal(matrixPreflight(doc,rows,audit,{...inventory,...fact}).status,"blocked");
	audit.defaultDeployment.results[0].moved=127;
	const failed=matrixPreflight(doc,rows,audit,inventory);assert.equal(failed.status,"blocked");assert.equal(failed.unresolved,0);
	assert.throws(()=>matrixPreflight(doc,rows.slice(1),audit,inventory),/Incomplete profile/u);
	assert.throws(()=>matrixPreflight(doc,[...rows,rows[0]],audit,inventory));
	assert.throws(()=>matrixPreflight(doc,[{...rows[0],requirement: "reviewed-exclusion"},...rows.slice(1)],audit,inventory));
});

test("an edited diagnosis cannot clear the frozen inventory check",()=>{
	const b=readFileSync(new URL("../../docs/evidence/candidate-226b7fe8/inventory-live-drift.json",import.meta.url));
	const r=JSON.parse(b);r.mismatches=[];r.allEvidenceBytesVerified=true;
	assert.throws(()=>inventoryPreflight(Buffer.from(JSON.stringify(r)),r.candidate),/Inventory diagnosis/u);
	assert.throws(()=>inventoryPreflight(b,"wrong-candidate"));
});

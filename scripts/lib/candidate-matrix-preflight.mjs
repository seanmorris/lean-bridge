/** @file Decide the installed-matrix preflight; do not treat a successful inventory read as acceptance. */
import assert from "node:assert/strict";
import {sha256} from "../../src/capsule/node.mjs";

const inventoryDigest="032fef3f208a863a0d6594cdec6334dc2f4b7b57f6f03484d62746d89c0a0873";

/**
 * Read the frozen inventory diagnosis. The live-path scan is not a full evidence verification.
 *
 * @param bytes - Original retained diagnosis.
 * @param candidate - Commit being checked.
 */
export function inventoryPreflight(bytes,candidate)
{
	assert.equal(sha256(bytes),inventoryDigest,"Inventory diagnosis differs from reviewed receipt");
	const r=JSON.parse(bytes);
	assert.deepEqual([r.candidate,r.scope,r.mode],[candidate,"inventory-diagnosis-no-installed-cells","--live"]);
	return {
		receipt: "inventory-live-drift",sha256: inventoryDigest
		, missingTargets: r.missing
		, mismatchedPaths: r.mismatches.flatMap(m=>m.paths).sort()
		, allEvidenceBytesVerified: r.allEvidenceBytesVerified
	};
}

/**
 * Give a required row one reason it remains open, without turning a compiler refusal into an execution.
 *
 * @param row - Required installed position.
 * @param audit - Source-reviewed systems witnesses.
 */
function disposition(row,audit)
{
	if(row.compilerRefusal)
	{
		assert.deepEqual([row.family,row.position,row.candidateSlices.length],["proof","result",0]);
		return "compilerRefusal";
	}
	if(!row.candidateSlices.length)return "missingInstalledReceipt";
	if(!Object.hasOwn(audit.profiles,row.profile))return null;
	// Rows may have an additional deployment witness without changing the original behavioral receipt.
	if(Object.hasOwn(audit.defaultWitnessById,row.id))return null;
	const kinds=row.candidateSlices.map(s=>audit.groups[s.evidence]?.kind);
	if(kinds.some(k=>!k||k==="unreviewed"))return "unreviewedSystemWitness";
	return "missingDefaultRelocationWitness";
}

/**
 * Partition all required rows; count launch failures as executions, never as extra matrix rows.
 *
 * @param doc - Pinned type inventory.
 * @param rows - Complete output of the authenticated candidate joins (no profile filter).
 * @param audit - Deployment review of those same rows.
 * @param inventory - Verified inventory diagnosis.
 * @param phpWasmIterators - Paired package-build and named-install verdict for a matrix containing PHP-Wasm.
 * @param perlFinReplies - Installed application callback result verdict for a matrix containing Perl.
 */
export function matrixPreflight(doc,rows,audit,inventory,phpWasmIterators=null,perlFinReplies=null)
{
	const profiles=Object.fromEntries(doc.profiles.map(p=>[p.id,{required: 0,excluded: 0,withInstalledReceipt: 0}]));
	const cells={missingInstalledReceipt: [],compilerRefusal: [],missingDefaultRelocationWitness: [],unreviewedSystemWitness: []};
	const seen=new Set(),shapes=new Map(doc.shapes.map(s=>[s.id,s.family]));
	const excluded=new Set(doc.baseline.exclusions.map(e=>e.profile+"/"+e.shape));
	const period=doc.shapes.reduce((n,s)=>n+doc.families[s.family].positions.length*doc.paths.length,0);
	assert.ok(period>0&&doc.profiles.length>0);
	assert.deepEqual(Object.keys(audit.profiles).sort(),["c","cpp","wit-wasi"]);
	for(const row of rows)
	{
		assert.ok(!seen.has(row.id),row.id);seen.add(row.id);
		const p=profiles[row.profile];assert.ok(p,row.profile);
		assert.equal(row.id,[row.profile,row.shape,row.path,row.position].join("/"));
		assert.equal(shapes.get(row.shape),row.family);assert.ok(doc.paths.includes(row.path)&&doc.families[row.family].positions.includes(row.position));
		assert.equal(row.requirement,excluded.has(row.profile+"/"+row.shape)?"reviewed-exclusion":row.family==="proof"?"required-erasure":"required");
		if(row.requirement==="reviewed-exclusion")
		{
			assert.equal(row.candidateSlices.length,0);
			p.excluded++;continue;
		}
		p.required++;if(row.candidateSlices.length)p.withInstalledReceipt++;
		const reason=disposition(row,audit);if(reason)cells[reason].push(row.id);
	}
	for(const p of Object.values(profiles))assert.equal(p.required+p.excluded,period,"Incomplete profile");
	for(const [name,p] of Object.entries(audit.profiles))
	{
		assert.equal(p.observed,profiles[name].withInstalledReceipt);
		for(const [reason,total] of [["missingDefaultRelocationWitness",p.onlyReviewedNonqualifyingWitnesses],["unreviewedSystemWitness",p.hasUnreviewedWitness]])
			assert.equal(cells[reason].filter(id=>id.startsWith(name+"/")).length,total);
	}
	const required=Object.values(profiles).reduce((n,p)=>n+p.required,0);
	const withInstalledReceipt=Object.values(profiles).reduce((n,p)=>n+p.withInstalledReceipt,0);
	assert.equal(required-withInstalledReceipt,cells.compilerRefusal.length+cells.missingInstalledReceipt.length);
	const unresolved=Object.values(cells).reduce((n,ids)=>n+ids.length,0);
	const failedDefaultLaunches=audit.defaultDeployment.results.filter(r=>r.isDefault&&(r.first!==0||r.moved!==0));
	const failedLocalMoves=audit.cursorInvestigation.observed.filter(r=>r.afterMove==="loader-failure");
	const failedInstallTreeCases=audit.installTree.results.filter(r=>r.built!==0||r.installed!==0||r.moved!==0);
	if(Object.hasOwn(profiles,"php-wasm"))assert.ok(phpWasmIterators,"Missing PHP-Wasm iterator package comparison");
	if(Object.hasOwn(profiles,"perl"))
	{
		assert.ok(perlFinReplies,"Missing CPAN optional Fin callback result diagnosis");
		assert.deepEqual(perlFinReplies.affectedPositions,["perl/fin/ordinary-source/callback-result","perl/fin/reviewed-ir/callback-result"]);
		for(const id of perlFinReplies.affectedPositions)assert.ok(seen.has(id));
	}
	const failedPerl=perlFinReplies!==null&&(perlFinReplies.status!=="passed"||perlFinReplies.failures.length>0);
	const failedPhp=phpWasmIterators!==null&&(phpWasmIterators.status!=="passed-local-check"||Object.keys(phpWasmIterators.changed).length>0);
	const blocked=unresolved>0||failedDefaultLaunches.length>0||failedLocalMoves.length>0||audit.defaultDeployment.status!=="passed"
		||failedPhp||failedPerl||audit.oracle.status!=="passed"||audit.oracle.failed.length>0||audit.witSdk.status!=="passed"||audit.witSdk.failed.length>0
		||failedInstallTreeCases.length>0||audit.installTree.status!=="passed"||audit.dials.status!=="passed"||audit.dials.blocked.length>0
		||audit.nativeDials.status!=="passed"||audit.nativeDials.failures.length>0
		||audit.nativeCallbacks.status!=="passed"||audit.nativeCallbacks.failed.length>0
		||inventory.missingTargets.length>0||inventory.mismatchedPaths.length>0||inventory.allEvidenceBytesVerified!==true;
	const {receipt,status}=audit.defaultDeployment;
	return {
		schemaVersion: 1,scope: "installed-matrix-preflight"
		, candidate: audit.candidate,status: blocked?"blocked":"passed"
		, required,withInstalledReceipt,unresolved,profiles,cells,inventory
		, defaultDeployment: {receipt,status,failedDefaultLaunches}
		, localCMakeInstall: {receipt: audit.installTree.receipt,status: audit.installTree.status,failedInstallTreeCases}
		, localNativeOracleDeployment: audit.oracle
		, localNativeCallbackDeployment: audit.nativeCallbacks
		, localWitSdkDeployment: audit.witSdk
		, localCursorMoves: {receipt: audit.cursorInvestigation.receipt,failedLocalMoves}
		, localSynchronousIterator: audit.dials
		, localNativeSynchronousIterators: audit.nativeDials
		, localPhpWasmIterators: phpWasmIterators
		, localPerlFinReplies: perlFinReplies
	};
}

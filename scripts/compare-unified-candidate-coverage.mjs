/** @file Count exact successor evidence against, but never change, the frozen release verdict. */
import assert from "node:assert/strict";
import {execFileSync,spawnSync} from "node:child_process";
import {mkdtemp,readFile,rename,rm,writeFile} from "node:fs/promises";
import {dirname,join,resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {callbackRun} from "./lib/successor-callback-runs.mjs";
import {callbackMovePins} from "./lib/candidate-callback-sdk-verdict.mjs";
import {witQualification,witReference} from "./lib/successor-wit-fixtures.mjs";
import {stockSubtypePositions,subtypeOrigin} from "./lib/successor-subtype-upload.mjs";
import {pullsOrigin,verifiedPullsSignatures} from "./lib/successor-php-wasm-pulls.mjs";
import {ownerOrigin,verifiedOwnershipPositions} from "./lib/successor-owned-native.mjs";
import {perlFinOrigin,verifiedPerlFinPositions} from "./lib/successor-perl-fin.mjs";
import {recursiveOrigin,verifiedRecursiveSdkPositions} from "./lib/successor-recursive-sdk.mjs";
import {variantOrigin,verifiedVariantPositions} from "./lib/successor-variant-sdk.mjs";
import {ownedWitOrigin,verifiedOwnedWitPositions} from "./lib/successor-owned-wit-upload.mjs";
import {recursiveWitOrigin,verifiedRecursiveWitPositions} from "./lib/successor-recursive-wit-upload.mjs";
import {nativeFunctionsLane,verifiedNativeFunctionPositions} from "./lib/successor-native-functions-upload.mjs";
import {tariffLane,verifiedTariffPositions} from "./lib/successor-tariff-upload.mjs";
import {defaultsLane,proofSdkUploadSpec,verifiedDefaultsPositions} from "./lib/successor-native-defaults-upload.mjs";
import {liveSdkLane,verifiedLiveSdkPositions} from "./lib/successor-dependent-sdk-replay.mjs";
import {witSpecialLane,witValueUploads,verifiedWitSpecialPositions} from "./lib/successor-wit-specializations-replay.mjs";
import {effectUploads,verifiedEffectPositions} from "./lib/successor-effect-upload.mjs";
import {unitLane,verifiedUnitPositions} from "./lib/successor-native-unit-upload.mjs";
import {workshopMoveLane,verifiedWorkshopPositions} from "./lib/successor-workshop-upload.mjs";
import {nestedSdkLane,stockSdkReplaySpec,verifiedNestedSdkPositions} from "./lib/successor-native-nested-upload.mjs";
import {hostLanes,verifiedNativeHost} from "./lib/successor-native-host-uploads.mjs";
import {successorMatrixObservations} from "./lib/successor-matrix-observations.mjs";

const [folder,output,mode,...extra]=process.argv.slice(2);assert.ok(output&&!extra.length&&(mode===undefined||mode==="--refresh"));
const listRemaining=output==="--remaining";if(listRemaining)assert.equal(mode,undefined);
const fullMatrix=["--full-summary","--full-worklist"].includes(output);if(fullMatrix)assert.equal(mode,undefined);
const product="c601940973e36c37c08b118f29538180f435b2ae",baseline="226b7fe8db2bfef130b0587bcfabd9b218e1f759";
const cwd=fileURLToPath(new URL("..",import.meta.url)),result=spawnSync(process.execPath,["scripts/candidate-release-gaps.mjs","--check"],{cwd,encoding: "utf8",maxBuffer: 16<<20});
assert.ifError(result.error);assert.equal(result.status,2,result.stderr);const gate=JSON.parse(result.stdout);
assert.deepEqual([gate.candidate,gate.status],[baseline,"blocked"]);
const baselineIds={deployment: new Set([...gate.cells.missingDefaultRelocationWitness,...gate.cells.unreviewedSystemWitness]),installed: new Set(gate.cells.missingInstalledReceipt)};
const refused=new Set(gate.cells.compilerRefusal),covered={deployment: new Set(),installed: new Set()},sources={};
assert.equal(new Set([...baselineIds.deployment,...baselineIds.installed,...refused]).size,gate.unresolved);
const slices=[
	["native-oracle-coverage.json",48869299929,"deployment",r=>r.attributed]
	, ["component-oracle/coverage.json",48873820878,"deployment",r=>r.attributed]
	, ["native-values/coverage.json",48874426941,"deployment",r=>r.attributed]
	, ["systems-host-null.json",48877917885,"installed",r=>r.formerlyMissingInstalled]
	, ["systems-iterators.json",48879036841,"installed",r=>r.positions]
];
// Only already-reconciled uploads contribute. A partial matrix is explicitly a progress
// report, not a complete suite or release verdict. Use actual assigned, directly observed IDs.
const sdkRuns=[["native-callbacks",callbackRun("--unified"),Object.keys(callbackMovePins)],["wit-sdk",witQualification("--unified"),["wit-callables","wit-structured-callables","wit-compounds","wit-collections"]]];
const rows=execFileSync(process.execPath,["scripts/candidate-release-gaps.mjs","--rows"],{cwd,encoding: "utf8",maxBuffer: 64<<20}).trim().split("\n").map(line=>JSON.parse(line));
const pending=[];
for(const [dir,ref,suites] of sdkRuns)for(const suite of suites)
{
	const file=dir+"/"+suite+"-hosted.json";
	try
	{await readFile(join(folder,file));}
	catch(error)
	{
		if(error.code!=="ENOENT")throw error;pending.push(suite);continue;
	}
	const evidence=dir==="wit-sdk"?(await witReference(suite)).id:"c-family-"+suite;
	const assigned=rows.filter(row=>baselineIds.deployment.has(row.id)&&row.candidateSlices.some(s=>s.evidence===evidence)).map(row=>row.id);
	slices.push([file,ref.runId,"deployment",r=>{
		assert.deepEqual([r.suite,r.product,r.verifier,r.hosted.run,r.hosted.attempt],[suite,ref.product,ref.verifier,ref.runId,1]);
		assert.deepEqual(Object.keys(r.routes).sort(),["ordinary-source","reviewed-ir"]);
		assert.deepEqual(Object.keys(r.taps).sort(),["first","second"]);
		assert.match(r.hosted.digest,/^sha256:[0-9a-f]{64}$/u);
		assert.equal(new Set(r.observedPositions).size,r.observedPositions.length);
		const observed=new Set(r.observedPositions);for(const id of assigned)assert.ok(observed.has(id),"No executed witness: "+id);
		return assigned;
	}]);
}
const pendingInstalledSuites=[];
const fixedWit=witValueUploads["--fixed-fin-wit"];
for(const [file,suite,category,run,positions] of [
	["native-callback-subtypes.json","c-cpp-callback-subtypes","installed",subtypeOrigin.run,stockSubtypePositions]
	, ["php-wasm-iterator-hosted.json","php-wasm-iterators","installed",pullsOrigin.run,verifiedPullsSignatures]
	, ["native-ownership-hosted.json","c-cpp-ownership","deployment",ownerOrigin.run,verifiedOwnershipPositions]
	, ["perl-fin-replies-hosted.json","perl-optional-fin-replies","installed",perlFinOrigin.run,verifiedPerlFinPositions]
	, ["native-recursive-sdk-hosted.json","c-cpp-recursive-sdk","deployment",recursiveOrigin.run,verifiedRecursiveSdkPositions]
	, ["native-variant-fields-hosted.json","c-cpp-variant-fields","installed",variantOrigin.run,verifiedVariantPositions]
	, ...Object.entries(hostLanes).map(([s,lane])=>["native-"+s+"-hosted.json","native-"+s,"installed",lane.run,r=>verifiedNativeHost(r,s)])
	, ["wit-ownership-hosted.json","wit-ownership","deployment",ownedWitOrigin.run,verifiedOwnedWitPositions]
	, ["wit-recursive-sdk-hosted.json","wit-recursive-sdk","deployment",recursiveWitOrigin.run,verifiedRecursiveWitPositions]
	, ["native-functions-hosted.json","c-cpp-wit-application-functions","installed",nativeFunctionsLane.run,verifiedNativeFunctionPositions]
	, ["native-tariff-fields-hosted.json","c-cpp-wit-tariff-fields","installed",tariffLane.run,verifiedTariffPositions]
	, ...["fin-callback-input","fin-callback-reply","recursive-field"].map(s=>["native-"+s+"-hosted.json","c-cpp-"+s,"installed",stockSdkReplaySpec(s).lane.run,r=>verifiedNestedSdkPositions(r,s)])
	, ["native-defaults-hosted.json","c-cpp-wit-optional-parameters","installed",defaultsLane.run,verifiedDefaultsPositions]
	, ["native-dependent-hosted.json","c-cpp-wit-dependent-signatures","installed",liveSdkLane.run,verifiedLiveSdkPositions]
	, ["native-proof-sdk-hosted.json","c-cpp-wit-proof-erasure","deployment",proofSdkUploadSpec.lane.run,r=>verifiedDefaultsPositions(r,proofSdkUploadSpec)]
	, ["wit-specializations-hosted.json","wit-specialized-signatures","installed",witSpecialLane.run,verifiedWitSpecialPositions]
	, ["wit-fixed-fin-hosted.json","wit-fixed-fin","deployment",fixedWit.lane.run,r=>verifiedWitSpecialPositions(r,fixedWit.lane,fixedWit.suite)]
	, ...["aliases","lists","variants"].map(name=>{
		const {lane,suite}=witValueUploads["--fields-wit-"+name];
		return ["wit-"+name+"-fields-hosted.json","wit-"+name+"-fields","installed",lane.run,r=>verifiedWitSpecialPositions(r,lane,suite)];
	})
	, ...["subtype","fin-field","subtype-callback","fin-callback","fin-reply","recursive-field"].map(name=>{
		const {lane,suite}=witValueUploads["--values-wit-"+name];
		return ["wit-"+name+"-hosted.json","wit-"+name,"installed",lane.run,r=>verifiedWitSpecialPositions(r,lane,suite)];
	})
	, ["native-unit-hosted.json","c-cpp-unit-callback","deployment",unitLane.run,verifiedUnitPositions]
	, ["workshop-moves-hosted.json","workshop-peer","deployment",workshopMoveLane.run,verifiedWorkshopPositions]
	, ...[["pulse","c-cpp-task-cancel-stream"],["journal","c-cpp-sync-io-errors"]].map(([s,name])=>["native-"+s+"-hosted.json",name,"deployment",effectUploads[s].lane.run,r=>verifiedEffectPositions(effectUploads[s],r)])
	, ["native-nested-sdk-hosted.json","c-cpp-nested-records","deployment",nestedSdkLane.run,verifiedNestedSdkPositions]
	, ...["subtype-scalar","subtype-field","specializations","aliases","lists","fixed-fin"].map(s=>["native-"+s+"-hosted.json","c-cpp-"+s,"deployment",stockSdkReplaySpec(s).lane.run,r=>verifiedNestedSdkPositions(r,s)])
]) {
	try
	{await readFile(join(folder,file));}
	catch(error)
	{
		if(error.code!=="ENOENT")throw error;(category==="installed"?pendingInstalledSuites:pending).push(suite);continue;
	}
	slices.push([file,run,category,positions]);
}
const coveredByFile=new Map();
for(const [file,run,category,positions] of slices)
{
	const bytes=await readFile(join(folder,file)),r=JSON.parse(bytes),ids=await positions(r);
	assert.equal(r.product??r.successor??r.candidate,product);if(r.baseline!==undefined)assert.equal(r.baseline,baseline);
	assert.equal(r.run??r.hosted?.run??r.provenance?.run,run);
	assert.ok(ids.length>0);assert.equal(new Set(ids).size,ids.length);const before=covered[category].size;
	for(const id of ids)
	{
		assert.ok(baselineIds[category].has(id)&&!refused.has(id),"Unexpected "+category+" position "+id);
		covered[category].add(id);
	}
	sources[file]={run,category,sha256: sha256(bytes),positions: ids.length,additional: covered[category].size-before};
	if(fullMatrix)coveredByFile.set(file,ids);
}
const counts=Object.fromEntries(Object.entries(baselineIds).map(([k,set])=>[k,{baseline: set.size,verifiedOnSuccessor: covered[k].size,withoutSuccessorMatch: set.size-covered[k].size}]));
const matched=new Set([...covered.deployment,...covered.installed]).size;
const scope="successor-evidence-versus-frozen-open-positions-not-a-release-verdict";
const record={scope,product,baseline,baselineStatus: gate.status,sources,counts,distinctPreviouslyOpen: matched,compilerRefusalsNotCredited: refused.size,pendingSdkSuites: pending,pendingInstalledSuites};
if(fullMatrix)
{
	assert.deepEqual(JSON.parse(await readFile(join(folder,"coverage.json"))),record);
	// Structural host classifications were corrected on the successor. Check that the
	// matrix itself is identical instead of assuming positions can be joined by name.
	const dimensions=rev=>{
		const d=JSON.parse(execFileSync("git",["show",rev+":docs/type-surface.v1.json"],{cwd,maxBuffer: 160<<20}));
		return {profiles: d.profiles.map(p=>p.id),shapes: d.shapes.map(s=>[s.id,s.family]),families: Object.fromEntries(Object.entries(d.families).map(([k,v])=>[k,v.positions])),paths: d.paths,baseline: d.baseline};
	};
	assert.deepEqual(dimensions(product),dimensions(baseline));
	console.log(canonicalJson(await successorMatrixObservations({folder,ledger: record,rows,gate,covered: coveredByFile,remaining: output==="--full-worklist"})).trimEnd());
}
else if(listRemaining)
{
	// Derive the checklist from exactly the same witnessed IDs as the published count.
	// Historical source names locate potential callers; they are not successor passes.
	const existing=JSON.parse(await readFile(join(folder,"coverage.json")));assert.deepEqual(existing,record,"Refresh the published coverage before listing unmatched cases");
	const remaining={};
	for(const [category,ids] of Object.entries(baselineIds))
	{
		const open=rows.filter(r=>ids.has(r.id)&&!covered[category].has(r.id));
		assert.equal(open.length,counts[category].withoutSuccessorMatch);
		remaining[category]=open.map(r=>({id: r.id,previousSources: [...new Set(r.candidateSlices.map(s=>s.evidence))].sort()}));
	}
	console.log(JSON.stringify({product,baseline,remaining,compilerRefusals: [...refused].sort()}));
}
else if(mode==="--refresh")
{
	assert.equal(resolve(output),resolve(folder,"coverage.json"));
	const old=JSON.parse(await readFile(resolve(output)));
	assert.deepEqual([old.scope,old.product,old.baseline],[scope,product,baseline]);
	assert.ok(matched>=old.distinctPreviouslyOpen);
	for(const [f,s] of Object.entries(old.sources))assert.equal(sources[f]?.sha256,s.sha256,"Previously recorded source missing or changed: "+f);
	const stage=await mkdtemp(join(dirname(resolve(output)),".coverage-"));
	try
	{
		const next=join(stage,"next.json");await writeFile(next,canonicalJson(record),{flag: "wx",flush: true});await rename(next,resolve(output));
	}
	finally
	{await rm(stage,{recursive: true,force: true});}
}
else await writeFile(resolve(output),canonicalJson(record),{flag: "wx"});
if(!listRemaining&&!fullMatrix)console.log(matched+" distinct previously open positions: "+covered.deployment.size+" deployment and "+covered.installed.size+" installed; no compiler refusal credited");

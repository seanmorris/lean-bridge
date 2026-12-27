/** @file Exercise the original compiled protocol refusals against the actual authored Counting module. */
import assert from "node:assert/strict";
import {execFileSync,spawnSync} from "node:child_process";
import {readFile,rm,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {resolveNativeHostEffects} from "../../src/analyze/native-host-effects.mjs";
import {reconcileHostExports} from "../../src/analyze/host-export-model.mjs";
// The immutable f3376a0 Counting project was compiled with Lean 4.32.2.
const countingLeanCommit="f3b06c705e6c85f5314019d5d3baab0fec5b580c";
const hash=v=>sha256(canonicalJson(v));
/**
 * Classify the exact 4.32.2 reference write as the in-memory swap that
 * implements set in 4.37.1. Only the replay sees this view; preserve the
 * original compiler records for all digest, identity, and source checks.
 *
 * @param audit - Native leaves emitted for the historical Counting module.
 */
const countingAudit=audit=>{
	const copy=structuredClone(audit);
	for(const root of copy.roots)for(const leaf of root.leaves)if(leaf.symbol==="lean_st_ref_set")
	{
		assert.deepEqual(leaf,{module: "Init.System.ST",name: "ST.Prim.Ref.set",symbol: "lean_st_ref_set"});
		leaf.name="ST.Prim.Ref.swap";
		leaf.symbol="lean_st_ref_swap";
	}
	return copy;
};
/**
 * Check grants and refusals for the original Python iterator.
 *
 * @param selection - Counting exports and native grants.
 * @param audit - Compiler observations, including the changed close operation.
 */
export const resolveCountingEffects=(selection,audit)=>resolveNativeHostEffects(selection,countingAudit(audit));
/**
 * Reconcile a reviewed API only against the original four Counting builds.
 *
 * @param options - Compiled exports and the API under review.
 */
export const reconcileCountingExports=options=>{
	const {metadata}=options;
	assert.equal(hash(metadata.nativeEffectAudit),"c516a33f31270c652756d135c74f350386e5a632dfd64fdb35fe0410c5e773b3");
	return reconcileHostExports({...options,metadata: {...metadata,nativeEffectAudit: countingAudit(metadata.nativeEffectAudit)}});
};
/**
 * Require the actual Lean type error, compiled native-effect audit and stale review refusal, not a source-string simulation.
 *
 * @param cwd - Immutable producer checkout.
 * @param project - The authored Counting module from a successful captured build.
 * @param evidence - Actual compiler elaboration.
 * @param api - Its actual public model.
 */
export async function checkCountingCompiledProtocols(cwd,project,evidence,api)
{
	assert.equal(sha256(await readFile(join(project,"Counting.lean"))),"73520a9340c6ed7e0e2b052616b6044068ddedd91461af71c9e04ec06817e2b5");const lean=join(process.env.LEAN_BRIDGE_LEAN_PREFIX,"bin/lean"),version=execFileSync(lean,["--version"],{encoding: "utf8"}).trim();assert.ok(version.includes(countingLeanCommit)&&version.includes("4.32.2"));const env={...process.env,LEAN_PATH: project},request=join(project,"request.json"),changed=field=>({...evidence.selection,iterators: evidence.selection.iterators.map(s=>s.open==="Counting.numbers"?{...s,...field}:s)});execFileSync(lean,["-j1","-o","Counting.olean","Counting.lean"],{cwd: project,env});
	try
	{
		const threaded=changed({next: "Counting.threaded"});await writeFile(request,canonicalJson(threaded),{flag: "wx"});const failed=spawnSync(lean,["-j1","--run",join(cwd,"src/analyze/HostExports.lean"),request],{cwd: project,env,encoding: "utf8",timeout: 180000,maxBuffer: 4<<20});assert.ifError(failed.error);assert.equal(failed.signal,null);assert.ok(Number.isInteger(failed.status)&&failed.status!==0);assert.match(failed.stderr+failed.stdout,/immediate Option, not a Task/u);const ungranted={...changed({close: "Counting.writes"}),nativeEffects: []};await writeFile(request,canonicalJson(ungranted));const raw=execFileSync(lean,["-j1","--run",join(cwd,"src/analyze/HostExports.lean"),request],{cwd: project,env,encoding: "utf8",timeout: 180000,maxBuffer: 4<<20}),metadata=JSON.parse(raw);let refused;try
		{resolveCountingEffects(ungranted,metadata.nativeEffectAudit);}catch(e)
		{refused={name: e.name,message: e.message};}assert.match(refused?.message,/Counting\.writes requires nativeEffects "filesystem"/u);const granted={...ungranted,nativeEffects: ["filesystem"]},{phases}=resolveCountingEffects(granted,metadata.nativeEffectAudit);assert.deepEqual(phases.get("Counting.numbers"),{close: ["capability:native.filesystem"]});const stale=structuredClone(api);stale.declarations.find(d=>d.source.declaration==="Counting.numbers").source.extensions["lean-bridge.dev/pull-protocol"].next="Counting.threaded";let staleRefusal;try
		{reconcileCountingExports({ir: null,selection: evidence.selection,metadata: evidence.metadata,component: api.component,review: {source: canonicalJson(stale)}});}catch(e)
		{staleRefusal={name: e.name,message: e.message};}assert.match(staleRefusal?.message,/Reviewed API differs from compiled host exports/u);return {lean: sha256(await readFile(lean)),version,source: sha256(await readFile(join(project,"Counting.lean"))),threaded: {selection: hash(threaded),status: failed.status,stdout: failed.stdout,stderr: failed.stderr},effects: {selection: hash(ungranted),metadata,refused,granted: Object.fromEntries(phases)},stale: {review: hash(stale),refused: staleRefusal}};
	}finally
	{await rm(request);await rm(join(project,"Counting.olean"));}
}
/**
 * Independently replay the granted/ungranted/stale comparisons and bind the actual Lean refusal to its selected source/compiler.
 *
 * @param r - Actual hosted compiled protocol observations.
 * @param evidence - Actual canonical compiler elaboration for this same authored module.
 * @param api - Its independently reviewed public model.
 */
export function checkCountingProtocolObservation(r,evidence,api)
{
	assert.deepEqual(Object.keys(r).sort(),["effects","lean","source","stale","threaded","version"]);assert.equal(r.source,"73520a9340c6ed7e0e2b052616b6044068ddedd91461af71c9e04ec06817e2b5");assert.equal(r.lean,evidence.lake.resolution.leanCompilerSha256);assert.ok(r.version.includes(countingLeanCommit)&&r.version.includes("4.32.2"));const changed=field=>({...evidence.selection,iterators: evidence.selection.iterators.map(s=>s.open==="Counting.numbers"?{...s,...field}:s)}),threaded=changed({next: "Counting.threaded"});assert.deepEqual(Object.keys(r.threaded).sort(),["selection","status","stderr","stdout"]);assert.equal(r.threaded.selection,hash(threaded));assert.ok(Number.isInteger(r.threaded.status)&&r.threaded.status>0);assert.equal(typeof r.threaded.stdout,"string");assert.equal(typeof r.threaded.stderr,"string");assert.match(r.threaded.stderr+r.threaded.stdout,/immediate Option, not a Task/u);const ungranted={...changed({close: "Counting.writes"}),nativeEffects: []};assert.equal(r.effects.selection,hash(ungranted));assert.deepEqual(Object.keys(r.effects).sort(),["granted","metadata","refused","selection"]);let refused;try
	{resolveCountingEffects(ungranted,r.effects.metadata.nativeEffectAudit);}catch(e)
	{refused={name: e.name,message: e.message};}assert.match(refused?.message,/Counting\.writes requires nativeEffects "filesystem"/u);assert.deepEqual(r.effects.refused,refused);const {phases}=resolveCountingEffects({...ungranted,nativeEffects: ["filesystem"]},r.effects.metadata.nativeEffectAudit);assert.deepEqual(phases.get("Counting.numbers"),{close: ["capability:native.filesystem"]});assert.deepEqual(r.effects.granted,Object.fromEntries(phases));const stale=structuredClone(api);stale.declarations.find(d=>d.source.declaration==="Counting.numbers").source.extensions["lean-bridge.dev/pull-protocol"].next="Counting.threaded";let staleRefusal;try
	{reconcileCountingExports({ir: null,selection: evidence.selection,metadata: evidence.metadata,component: api.component,review: {source: canonicalJson(stale)}});}catch(e)
	{staleRefusal={name: e.name,message: e.message};}assert.match(staleRefusal?.message,/Reviewed API differs from compiled host exports/u);assert.deepEqual(r.stale,{review: hash(stale),refused: staleRefusal});return r;
}

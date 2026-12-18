/** @file Reconstruct the original handoffs; keep nondeterministic downstream binary hashes out of build comparisons. */
import assert from "node:assert/strict";
import {mkdtemp,readFile,rm} from "node:fs/promises";
import {join} from "node:path";
import {tmpdir} from "node:os";
import {sha256} from "../../src/capsule/node.mjs";
import {checkCorpusTap} from "./candidate-npm-corpus.mjs";
import {assertTrialNames,readTrialJson,restoreTrialHandoff} from "./candidate-trial-handoff.mjs";
import {openRustPairHandoff,pairHash,pairRoutes} from "./candidate-rust-pair-archives.mjs";
import {rustPairOrders,rustPairOutput} from "./candidate-rust-pair-inputs.mjs";
export const pairTest="installed Cargo records preserve application Rc identity and reclaim incomplete native output";
const routes=["ordinary","reviewed"];
/**
 * Verify the captured Rust application against its Gauge and Inspector inputs.
 *
 * @param trial - Recorded application trial.
 * @param inputs - Pinned source files and tool inputs.
 */
export async function readRustPairTrial(trial,inputs)
{
	const temp=await mkdtemp(join(tmpdir(),"lb-rust-pair-reopen-")),inventory={},releases={},clients={},binaries={};
	try
	{
		const original=join(trial,"original"),crates=join(trial,"crates");
		await assertTrialNames(trial,[
			"reviewed-input.json","refusal.json","run.tap","original","crates"

			, ...pairRoutes.flatMap(k=>["-receipt.json","-receipt.sha256","-ir.json","-elaboration.json"].map(v=>k+v))
			, ...routes.flatMap(k=>rustPairOrders.map(o=>k+"-"+o+".json"))]);
		await assertTrialNames(original,["peer.package-set.json",...routes.flatMap(r=>[r+".execution.json",r+".package-set.json"])]);
		const tap=await readFile(join(trial,"run.tap"));checkCorpusTap(tap.toString(),pairTest);
		assert.deepEqual(await readTrialJson(join(trial,"refusal.json")),{reordered: true,noRelease: true});
		const review=await readFile(join(trial,"reviewed-input.json"));assert.equal(sha256(review),inputs.reviewedInput);
		assert.deepEqual(review,await readFile(join(trial,"reviewed-ir.json")));
		for(const route of pairRoutes)
		{
			const dir=join(temp,route);await restoreTrialHandoff("crate",crates,trial,route,dir,inventory);
			const ir=await readFile(join(trial,route+"-ir.json")),ev=await readFile(join(trial,route+"-elaboration.json"));
			const f=await openRustPairHandoff(dir,route,inputs,ir,ev);releases[route]=f;
			assert.equal(f.receipt,sha256(await readFile(join(original,route+".package-set.json"))));
		}
		await assertTrialNames(crates,Object.keys(inventory));assert.equal(Object.keys(inventory).length,4);
		const {ordinary,reviewed,peer}=releases;
		for(const k of ["receipt","source","componentIdentity"])assert.equal(new Set(Object.values(releases).map(f=>f[k])).size,3);
		for(const k of ["runtime","compiler","support"])for(const f of [reviewed,peer])assert.deepEqual(f[k],ordinary[k]);
		assert.deepEqual(ordinary.contract,reviewed.contract);assert.equal(peer.contract,null);
		for(const route of routes)
		{
			const f=releases[route],e=await readTrialJson(join(original,route+".execution.json"));
			assert.deepEqual(e,{
				route
				, observations: rustPairOrders.map(order=>({order,observed: rustPairOutput(order)}))
				, consumerSha256: inputs.clients.rust.sha256
				, reviewedSourceSha256: f.reviewed
				, packageSetSha256: f.receipt
				, peerReceiptSha256: peer.receipt});
			const calls=[],ids=[];
			for(const order of rustPairOrders)
			{
				const row=await readTrialJson(join(trial,route+"-"+order+".json")),{binary,...semantic}=row;
				assert.deepEqual(Object.keys(row.graph).sort(),["lock","provider","registry"]);assert.equal(row.graph.provider,"1.0.0-r"+f.support);
				for(const h of [binary,row.graph.lock,row.graph.registry])assert.match(h,/^[0-9a-f]{64}$/u);
				assert.deepEqual(semantic,{order,client: e.consumerSha256,graph: row.graph,cold: rustPairOutput(order),relocated: rustPairOutput(order),wrongOwnerRejected: true});
				ids.push(binary);calls.push(semantic);
			}
			assert.equal(ids[0],ids[1]);assert.deepEqual(calls[0].graph,calls[1].graph);
			clients[route]=calls;binaries[route]=ids[0];
		}
		return {semantic: {releases,clients,crates: inventory},original: {tap: sha256(tap),binaries},routeHashes: Object.fromEntries(routes.map(r=>[r,pairHash({workshop: releases[r],peer,clients: clients[r]})]))};
	}finally
	{await rm(temp,{recursive: true});}
}

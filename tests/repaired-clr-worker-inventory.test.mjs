/** @file Check installed CLR worker identities and coverage. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {createHash} from "node:crypto";
import test from "node:test";
import {compareClrWorkerConsumers,installedClrWorkerPositions} from "../scripts/lib/repaired-clr-worker-inventory.mjs";
import {repairedClrDeliveryVerifier} from "../scripts/lib/candidate-clr-delivery-observations.mjs";
import {workshopPackageProduct} from "../scripts/lib/workshop-package-repair.mjs";
import {repairedClrWorkerReceipt} from "../scripts/lib/repaired-clr-worker-builds.mjs";
const bytes=p=>readFile(new URL("../docs/evidence/"+p,import.meta.url));
test("the separate stock NuGet application qualifies precisely the twenty original worker and cursor sites",async()=>{
	const file=p=>bytes("package-repair-f3376a0/"+p),real=JSON.parse(await file("clr-worker-delivery.json"));
	const ids=await installedClrWorkerPositions(file,new Set());assert.equal(ids.length,20);assert.deepEqual(ids,real.positions);
	await assert.rejects(installedClrWorkerPositions(file,new Set([ids.at(-1)])),/already credited/u);
	for(const name of ["clr-worker-delivery.json","clr-worker-builds.json","../candidate-226b7fe8/clr-worker-delivery.json","../candidate-226b7fe8/clr-async-iterator.json"])
		await assert.rejects(installedClrWorkerPositions(async p=>p===name?Buffer.concat([await file(p),Buffer.from(" ")]):file(p),new Set()));
});
test("a C# delivery report cannot substitute an old run, a different restore, the peer stream or a missing relocated client",async()=>{
	const records={
		oldBuilds: await bytes("candidate-226b7fe8/clr-workers.json")
		, oldDelivery: await bytes("candidate-226b7fe8/clr-worker-delivery.json")
		, oldCursor: await bytes("candidate-226b7fe8/clr-async-iterator.json")
		, newBuilds: await bytes("package-repair-f3376a0/clr-worker-builds.json")};
	const builds=JSON.parse(records.newBuilds),old=JSON.parse(records.oldDelivery).report;
	const report={...structuredClone(old),candidate: workshopPackageProduct,verifier: repairedClrDeliveryVerifier,donor: repairedClrWorkerReceipt,ids: {...builds.hosted.uploads}};
	delete report.ids.control;const hashes=Object.fromEntries(["peer","ordinary","reviewed"].map(r=>[r,createHash("sha512").update(r).digest("base64")]));
	for(const pair of Object.values(report.records))for(const [route,r] of Object.entries(pair))
{
		r.resolution=Object.fromEntries([["Acme.Workshop",route],["Acme.Peer","peer"]].map(([n,k])=>[n,{requested: "[1.0.0, 1.0.0]",resolved: n+"/1.0.0",sha512: hashes[k],feed: "prepared-only"}]));
}
	const check=(r,seen=new Set())=>compareClrWorkerConsumers(records,r,hashes,seen);
	const {ids}=check(report);assert.equal(ids.length,20);assert.throws(()=>check(report,new Set([ids[19]])));assert.throws(()=>check(old));
	for(const change of [
		r=>r.donor=old.donor
		, r=>r.ids=old.ids
		, r=>r.records.second.reviewed.resolution["Acme.Workshop"].sha512=hashes.ordinary

		, r=>delete r.records.first.ordinary.outputs.relocated.ba
		, r=>r.site.reviewed.sites={}
		, r=>r.records.second.ordinary.files["Client.dll"]="0".repeat(64)]){
		const bad=structuredClone(report);change(bad);assert.throws(()=>check(bad));
		}
});
